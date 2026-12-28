"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, useTransition } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { FileArchive, FileAudio, ImagePlus, Info, Music, Pause, Play, Send, Sparkles, Waves } from "lucide-react";
import { toast } from "sonner";
import { FileSlot, MoodPicker, TagInput, TapTempo, type FileState } from "./form-parts";
import { CollabCard } from "./collaborations";
import { BeatPreview, type PreviewProducer } from "./card-preview";
import { inviteCollaborator } from "@/actions/collaborations";
import type { Collaboration } from "@/lib/data/collaborations";
import { LicenseEditor, suggestUsd } from "./license-editor";
import { Waveform } from "@/components/player/waveform";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Card } from "@/components/ui/misc";
import { Segmented } from "@/components/ui/controls";
import { saveBeat } from "@/actions/beats";
import { analyzeAudio } from "@/lib/audio-analysis";
import { buildPath, uploadResumable, uploadSmall, type Bucket } from "@/lib/upload";
import { prepareCover, slimMovingCover } from "@/lib/shrink-image";
import { coverFiles, coverUrl, isPackCover, previewUrl } from "@/lib/storage";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { formatDuration } from "@/lib/format";
import { FIRST_BEAT_MAX_BAR, FIRST_BEAT_MAX_SECONDS, START_AFTER_BARS, firstBeatAt, silenceBefore, startPoint } from "@/lib/quick-search";
import { usePlayer } from "@/stores/player";
import { BPM_MAX, BPM_MIN, DEFAULT_LICENSES, LICENSE_ORDER, NOTE_NAMES, UNTITLED_BEAT, type LicenseDraft, type PriceRates } from "@/lib/constants";
import type { BeatCard, BeatLicense, BeatRow } from "@/lib/types";

type Kind = "cover" | "preview" | "mp3" | "wav" | "stems";

const SPEC: Record<Kind, { bucket: Bucket; accept: string; max: number; types: RegExp; label: string }> = {
  cover: { bucket: "covers", accept: "image/png,image/jpeg,image/webp,image/gif", max: 10 * 1024 ** 2, types: /\.(png|jpe?g|webp|gif)$/i, label: "Cover artwork" },
  preview: { bucket: "previews", accept: "audio/mpeg,audio/wav,audio/x-wav,.mp3,.wav,.m4a,.ogg", max: 50 * 1024 ** 2, types: /\.(mp3|wav|m4a|ogg|aac)$/i, label: "Preview" },
  mp3: { bucket: "beat-files", accept: "audio/mpeg,.mp3", max: 100 * 1024 ** 2, types: /\.mp3$/i, label: "MP3" },
  wav: { bucket: "beat-files", accept: "audio/wav,audio/x-wav,.wav,.aif,.aiff,.flac", max: 500 * 1024 ** 2, types: /\.(wav|aiff?|flac)$/i, label: "WAV" },
  stems: { bucket: "beat-files", accept: ".zip,.rar,.7z,application/zip", max: 500 * 1024 ** 2, types: /\.(zip|rar|7z)$/i, label: "Stems" },
};

/** The form's files once the beat is saved: every uploaded one belongs to the beat. */
function asSaved(files: Record<Kind, FileState | null>) {
  const saved = { ...files };
  for (const kind of Object.keys(saved) as Kind[]) {
    const f = saved[kind];
    if (f?.status === "done") saved[kind] = { ...f, existing: true };
  }
  return saved;
}

export function mergeLicenses(saved: unknown, rates: PriceRates): LicenseDraft[] {
  const list = Array.isArray(saved) ? (saved as Partial<LicenseDraft>[]) : [];
  return LICENSE_ORDER.map((type) => {
    const base = DEFAULT_LICENSES.find((d) => d.type === type)!;
    const s = list.find((l) => l?.type === type);
    if (!s) return { ...base };
    // Defaults saved before USD existed have no dollar price yet: suggest one.
    const price_usd = typeof s.price_usd === "number" ? s.price_usd : suggestUsd(s.price_eur ?? base.price_eur, rates.usd);
    return { ...base, ...s, price_usd, terms: s.terms ?? "" };
  });
}

/** A saved beat's licenses as editable drafts: every tier, those never saved switched off. */
export function licensesFromSaved(
  existing: (Omit<Partial<LicenseDraft>, "terms"> & { type: string; terms?: string | null })[],
  rates: PriceRates,
): LicenseDraft[] {
  return mergeLicenses(
    LICENSE_ORDER.map((type) => {
      const l = existing.find((x) => x.type === type);
      return l ? { ...l, terms: l.terms ?? "" } : { ...DEFAULT_LICENSES.find((d) => d.type === type)!, enabled: false };
    }),
    rates,
  );
}

export interface BeatFormProps {
  producerId: string;
  beat?: BeatRow | null;
  licenses?: BeatLicense[];
  licenseDefaults?: unknown;
  genres: { slug: string; name: string }[];
  rates: PriceRates;
  canSelfPublish: boolean;
  isAdmin?: boolean;
  returnTo: string;
  /** Show the Collaboration card (the producer's own beats). */
  showCollaboration?: boolean;
  collaboration?: Collaboration | null;
  /** Whose name the preview card shows. */
  producer?: PreviewProducer;
}

/**
 * Upload a new beat, or edit one.
 *
 * Next.js keeps a page alive for a while after you leave it, as you left it, so a beat that is
 * still being filled in is there when you come back. Once a new beat is saved, though, the form
 * starts over as you leave the page: the next upload starts empty, as a new beat, instead of
 * showing (and saving over) the one just saved.
 */
export function BeatForm(props: BeatFormProps) {
  const [round, setRound] = useState(0);
  // Default licenses saved with the last beat (the page's copy of them is from before that).
  const [savedDefaults, setSavedDefaults] = useState<LicenseDraft[] | null>(null);
  const startOver = useRef<{ defaults: LicenseDraft[] | null } | null>(null);

  // Runs as the page is hidden (or closed), so the saved beat is never shown again.
  useLayoutEffect(
    () => () => {
      const next = startOver.current;
      if (!next) return;
      startOver.current = null;
      setSavedDefaults(next.defaults);
      setRound((r) => r + 1);
    },
    [],
  );

  if (props.beat) return <BeatEditor {...props} />;
  return (
    <BeatEditor
      // Someone else signing in on this browser starts from an empty form too.
      key={`${props.producerId}:${round}`}
      {...props}
      licenseDefaults={savedDefaults ?? props.licenseDefaults}
      onSaved={(defaults) => (startOver.current = { defaults })}
    />
  );
}

function BeatEditor({
  producerId,
  beat,
  licenses: existingLicenses,
  licenseDefaults,
  genres,
  rates,
  canSelfPublish,
  isAdmin,
  returnTo,
  showCollaboration,
  collaboration,
  producer,
  onSaved,
}: BeatFormProps & {
  /** A new beat was saved: with the licenses if they were saved as the producer's defaults. */
  onSaved?: (defaults: LicenseDraft[] | null) => void;
}) {
  const router = useRouter();
  const [beatId] = useState(() => beat?.id ?? crypto.randomUUID());
  // A draft saved without a title is stored as "Untitled beat": show the box empty again.
  const [title, setTitle] = useState(beat?.status === "draft" && beat.title === UNTITLED_BEAT ? "" : (beat?.title ?? ""));
  const [genre, setGenre] = useState(beat?.genre ?? "");
  const [bpm, setBpm] = useState<number | "">(beat?.bpm ?? "");
  const [keyNote, setKeyNote] = useState<number>(beat?.key_note ?? 9);
  const [keyMode, setKeyMode] = useState<"major" | "minor">((beat?.key_mode as "major" | "minor") ?? "minor");
  const [moods, setMoods] = useState<string[]>(beat?.moods ?? []);
  const [tags, setTags] = useState<string[]>(beat?.tags ?? []);
  const [description, setDescription] = useState(beat?.description ?? "");
  const [waveform, setWaveform] = useState<number[] | null>(Array.isArray(beat?.waveform) ? (beat!.waveform as number[]) : null);
  const [duration, setDuration] = useState<number | null>(beat?.duration_seconds ?? null);
  const [analyzing, setAnalyzing] = useState(false);
  // The bar the beat comes in at, counted from where the preview's sound starts (1: straight away).
  const [firstBar, setFirstBar] = useState(() => String(beat?.first_beat_bar ?? 1));
  // Seconds of silence before the sound starts: measured when a preview is uploaded,
  // and for a saved beat what's left of its first beat after the bars before it.
  const [silence, setSilence] = useState(() =>
    beat ? silenceBefore(Number(beat.first_beat_seconds) || 0, beat.first_beat_bar ?? 1, beat.bpm) : 0,
  );
  const [listening, setListening] = useState(false);
  const listenRef = useRef<HTMLAudioElement | null>(null);
  const [licenses, setLicenses] = useState<LicenseDraft[]>(() =>
    existingLicenses?.length ? licensesFromSaved(existingLicenses, rates) : mergeLicenses(licenseDefaults, rates),
  );
  // Pre-checked only for a producer's first upload; afterwards saving defaults is opt-in.
  const [saveDefaults, setSaveDefaults] = useState(!beat && !Array.isArray(licenseDefaults));
  const [pending, startTransition] = useTransition();
  const [localCover, setLocalCover] = useState<string | null>(null);
  // New beat: a collaborator to invite once the beat is saved.
  const [collabInvite, setCollabInvite] = useState({ username: "", share: 50 });

  const initialFile = (kind: Kind, path: string | null | undefined): FileState | null =>
    path ? { status: "done", progress: 1, name: `Current ${SPEC[kind].label.toLowerCase()} file`, size: 0, path, existing: true } : null;

  const [files, setFiles] = useState<Record<Kind, FileState | null>>({
    cover: initialFile("cover", beat?.cover_path),
    preview: initialFile("preview", beat?.preview_path),
    mp3: initialFile("mp3", beat?.mp3_path),
    wav: initialFile("wav", beat?.wav_path),
    stems: initialFile("stems", beat?.stems_path),
  });
  const rawFiles = useRef<Partial<Record<Kind, File>>>({});
  const aborters = useRef<Partial<Record<Kind, AbortController>>>({});
  const replaced = useRef<{ bucket: Bucket; path: string }[]>([]);
  const dirty = useRef(false);

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (dirty.current) e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);

  const stopListening = () => {
    listenRef.current?.pause();
    listenRef.current = null;
    setListening(false);
  };
  useEffect(() => () => listenRef.current?.pause(), []);

  const barNumber = Number(firstBar);
  const barOk = firstBar.trim() !== "" && Number.isInteger(barNumber) && barNumber >= 1 && barNumber <= FIRST_BEAT_MAX_BAR;
  const tempo = typeof bpm === "number" && bpm >= BPM_MIN && bpm <= BPM_MAX ? bpm : null;
  const firstBeatSeconds = firstBeatAt(silence, barOk ? barNumber : 1, tempo);
  // A bar after 1 can only be found with the tempo.
  const needsTempo = barOk && barNumber > 1 && !tempo;
  const firstBeatError = !barOk
    ? `Enter a bar from 1 to ${FIRST_BEAT_MAX_BAR}.`
    : firstBeatSeconds > FIRST_BEAT_MAX_SECONDS
      ? `At ${tempo} BPM bar ${barNumber} is ${Math.round(firstBeatSeconds)} seconds in: the first beat can be at most ${FIRST_BEAT_MAX_SECONDS} seconds in.`
      : null;

  // Plays the preview from the first beat, to hear that it lands on the drums.
  const listen = () => {
    if (listening) return stopListening();
    if (firstBeatError) return void toast.error(firstBeatError);
    if (needsTempo) return void toast.error("Set the BPM first", { description: `The tempo tells the site where bar ${barNumber} is.` });
    const file = rawFiles.current.preview;
    const src = file ? URL.createObjectURL(file) : previewUrl(files.preview?.path);
    if (!src) return;
    usePlayer.getState().pause();
    const audio = new Audio(src);
    listenRef.current = audio;
    setListening(true);
    const done = () => {
      if (listenRef.current === audio) stopListening();
      if (file) URL.revokeObjectURL(src);
    };
    audio.addEventListener("ended", done);
    audio.addEventListener("error", () => {
      done();
      toast.error("Couldn't play the preview");
    });
    audio.addEventListener(
      "loadedmetadata",
      () => {
        audio.currentTime = firstBeatSeconds;
        audio.play().catch(done);
      },
      { once: true },
    );
  };

  const setFile = (kind: Kind, state: FileState | null) => setFiles((prev) => ({ ...prev, [kind]: state }));

  const discard = (kind: Kind) => {
    aborters.current[kind]?.abort();
    const current = files[kind];
    // A beat pack's cover is shared by the pack and its beats: never delete it from here.
    if (current?.path && !isPackCover(current.path)) {
      const { bucket } = SPEC[kind];
      const paths = kind === "cover" ? coverFiles(current.path) : [current.path];
      if (current.existing) replaced.current.push(...paths.map((path) => ({ bucket, path })));
      else getSupabaseBrowserClient().storage.from(bucket).remove(paths).then(() => undefined);
    }
  };

  const upload = async (kind: Kind, file: File) => {
    const spec = SPEC[kind];
    if (!spec.types.test(file.name)) return void toast.error(`Unsupported file type for ${spec.label}.`);
    if (file.size > spec.max) return void toast.error(`${spec.label} must be under ${Math.round(spec.max / 1024 ** 2)} MB.`);
    dirty.current = true;
    discard(kind);
    rawFiles.current[kind] = file;
    const controller = new AbortController();
    aborters.current[kind] = controller;
    setFile(kind, { status: "uploading", progress: 0, name: file.name, size: file.size, path: null });

    if (kind === "cover") setLocalCover(URL.createObjectURL(file));
    if (kind === "preview") {
      stopListening();
      setAnalyzing(true);
      analyzeAudio(file)
        .then(({ peaks, duration: d, leadingSilence }) => {
          setWaveform(peaks);
          setDuration(d);
          // A new file: bar 1 starts where its sound does.
          setSilence(leadingSilence);
        })
        .catch(() => toast.warning("Couldn't analyse this audio file", { description: "The beat will use a generic waveform." }))
        .finally(() => setAnalyzing(false));
    }

    try {
      // Covers are shown as they are (the site doesn't resize pictures), so make them small first.
      // A moving GIF goes up as it is and the site makes it smaller afterwards.
      let moving = false;
      if (kind === "cover") ({ file, moving } = await prepareCover(file));
      if (controller.signal.aborted) return;
      let path = buildPath(producerId, beatId, kind, file);
      if (kind === "cover") await uploadSmall(spec.bucket, path, file);
      else await uploadResumable(spec.bucket, path, file, (p) => setFiles((prev) => (prev[kind] ? { ...prev, [kind]: { ...prev[kind]!, progress: p } } : prev)), controller.signal);
      if (moving) path = await slimMovingCover(path);
      // Another cover was picked while this one was on its way: don't leave this one behind.
      if (controller.signal.aborted) {
        if (kind === "cover") void getSupabaseBrowserClient().storage.from(spec.bucket).remove(coverFiles(path));
        return;
      }
      setFile(kind, { status: "done", progress: 1, name: file.name, size: file.size, path });
    } catch (err) {
      if (controller.signal.aborted) return;
      setFile(kind, { status: "error", progress: 0, name: file.name, size: file.size, path: null, error: err instanceof Error ? err.message : "Upload failed" });
    }
  };

  const remove = (kind: Kind) => {
    dirty.current = true;
    discard(kind);
    delete rawFiles.current[kind];
    if (kind === "cover") setLocalCover(null);
    if (kind === "preview") stopListening();
    setFile(kind, null);
  };

  const available = { mp3: files.mp3?.status === "done", wav: files.wav?.status === "done", stems: files.stems?.status === "done" };
  const uploading = Object.values(files).some((f) => f?.status === "uploading");
  const isPublished = beat?.status === "published";

  const problems = useMemo(() => {
    const p: string[] = [];
    if (files.preview?.status !== "done") p.push("Upload a preview audio file.");
    const enabled = licenses.filter((l) => l.enabled);
    if (!enabled.length) p.push("Enable at least one license.");
    for (const l of enabled) {
      if (l.type !== "free" && (l.price_eur < 50 || l.price_pln < 200 || l.price_usd < 50)) p.push(`Set a price for ${l.name} (min €0.50 / 2 zł / $0.50).`);
      if (l.type === "free") continue;
      if (l.includes_mp3 && !available.mp3) p.push(`${l.name} needs the MP3 file.`);
      if (l.includes_wav && !available.wav) p.push(`${l.name} needs the WAV file.`);
      if (l.includes_stems && !available.stems) p.push(`${l.name} needs the stems file.`);
    }
    return [...new Set(p)];
  }, [files.preview, licenses, available.mp3, available.wav, available.stems]);

  const submit = (status: "draft" | "pending" | "published") => {
    // A draft can be saved at any point; submitting or publishing needs the details.
    if (status !== "draft") {
      if (!title.trim()) return void toast.error("Give your beat a title.");
      if (!genre) return void toast.error("Choose a genre.");
      if (bpm === "") return void toast.error(`Set the BPM (${BPM_MIN}–${BPM_MAX}).`);
    }
    if (bpm !== "" && (bpm < BPM_MIN || bpm > BPM_MAX)) return void toast.error(`BPM must be between ${BPM_MIN} and ${BPM_MAX}.`);
    if (firstBeatError) return void toast.error("Check the first beat", { description: firstBeatError });
    if (uploading) return void toast.error("Please wait for uploads to finish.");
    if (status !== "draft" && problems.length) return void toast.error("Almost there", { description: problems[0] });

    startTransition(async () => {
      const res = await saveBeat({
        beat: {
          id: beatId,
          title: title.trim(),
          description,
          genre: genre || null,
          moods,
          tags,
          bpm: bpm === "" ? null : Number(bpm),
          key_note: keyNote,
          key_mode: keyMode,
          cover_path: files.cover?.path ?? null,
          preview_path: files.preview?.path ?? null,
          mp3_path: files.mp3?.path ?? null,
          wav_path: files.wav?.path ?? null,
          stems_path: files.stems?.path ?? null,
          duration_seconds: duration,
          waveform,
          first_beat_seconds: firstBeatSeconds,
          first_beat_bar: barNumber,
        },
        licenses: licenses.map((l) => ({ ...l, terms: l.terms ?? "" })),
        status,
        saveDefaults,
      });
      if (!res.ok) return void toast.error("Couldn't save the beat", { description: res.error });

      // Clean up files that were replaced in this edit.
      const byBucket = new Map<Bucket, string[]>();
      for (const r of replaced.current) byBucket.set(r.bucket, [...(byBucket.get(r.bucket) ?? []), r.path]);
      await Promise.all([...byBucket].map(([b, paths]) => getSupabaseBrowserClient().storage.from(b).remove(paths)));
      replaced.current = [];
      dirty.current = false;

      if (!beat && collabInvite.username.trim().replace(/^@/, "").length >= 2) {
        const inv = await inviteCollaborator(res.data.id, collabInvite.username, collabInvite.share);
        if (inv.ok)
          toast.success(`Invite sent to @${inv.data.username}`, {
            description: `Once they accept, they get ${inv.data.share}% of every sale and you keep ${100 - inv.data.share}%.`,
          });
        else toast.error("The beat was saved, but the invite wasn't sent", { description: inv.error });
      }

      const s = res.data.status;
      toast.success(
        s === "published" ? "Beat published — it's live in the marketplace" : s === "pending" ? "Submitted for review" : "Draft saved",
        { description: s === "pending" ? "You'll see it go live once an admin approves it." : undefined },
      );
      if (beat) {
        // The page stays as it is for a while: files uploaded in this visit are the beat's own now,
        // so replacing one later keeps it until the beat is saved again.
        setFiles((prev) => asSaved(prev));
      } else onSaved?.(saveDefaults ? licenses : null);
      router.push(returnTo);
      router.refresh();
    });
  };

  const coverSrc = localCover ?? coverUrl(files.cover?.path);

  // The beat as the marketplace will show it, from what's in the form right now.
  const onSale = licenses.filter((l) => l.enabled);
  const lowest = (price: "price_eur" | "price_pln" | "price_usd") => (onSale.length ? Math.min(...onSale.map((l) => l[price])) : null);
  const accepted = collaboration?.status === "accepted" ? collaboration.other : null;
  const previewBeat: BeatCard = {
    id: beatId,
    slug: beat?.slug ?? "",
    title: title.trim() || UNTITLED_BEAT,
    genre,
    genre_name: genres.find((g) => g.slug === genre)?.name ?? null,
    moods,
    tags,
    // No tempo yet shows as "— BPM".
    bpm: tempo as number,
    key_note: keyNote,
    key_mode: keyMode,
    key_group: 0,
    cover_path: files.cover?.path ?? null,
    preview_path: files.preview?.path ?? null,
    duration_seconds: duration,
    waveform,
    status: beat?.status ?? "draft",
    is_featured: beat?.is_featured ?? false,
    featured_at: null,
    plays_count: 0,
    favorites_count: 0,
    sales_count: 0,
    rating_avg: null,
    rating_count: 0,
    min_price_eur: lowest("price_eur"),
    min_price_pln: lowest("price_pln"),
    min_price_usd: lowest("price_usd"),
    has_free: onSale.some((l) => l.type === "free"),
    has_exclusive: onSale.some((l) => l.type === "exclusive"),
    exclusive_sold_at: beat?.exclusive_sold_at ?? null,
    published_at: null,
    created_at: "",
    producer_id: producerId,
    producer_username: producer?.username ?? "",
    producer_name: producer?.name ?? "You",
    producer_avatar_path: null,
    producer_verified: producer?.verified ?? false,
    collaborator_username: accepted?.username ?? null,
    collaborator_name: accepted?.name ?? null,
  };

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
      <div className="space-y-6">
        <Card className="p-5 md:p-6">
          <h2 className="mb-1 font-display text-lg font-bold">Audio & artwork</h2>
          <p className="mb-5 text-sm text-ink-400">Large files upload in resumable chunks — you can keep filling in details while they upload.</p>
          <div className="grid grid-cols-1 gap-3">
            <FileSlot
              label="Cover artwork"
              hint="Square JPG/PNG/WEBP (at least 1000×1000 px) or a moving GIF, max 10 MB."
              accept={SPEC.cover.accept}
              icon={<ImagePlus className="h-5 w-5" />}
              preview={coverSrc ? <Image src={coverSrc} alt="" width={44} height={44} className="h-full w-full object-cover" unoptimized={!!localCover} /> : undefined}
              state={files.cover}
              onSelect={(f) => upload("cover", f)}
              onRemove={() => remove("cover")}
            />
            <FileSlot
              label="Preview (tagged)"
              hint="Streamed publicly on the marketplace. Use a tagged MP3 so it can't be ripped. Max 50 MB."
              accept={SPEC.preview.accept}
              icon={<Waves className="h-5 w-5" />}
              state={files.preview}
              required
              onSelect={(f) => upload("preview", f)}
              onRemove={() => remove("preview")}
              extra={
                !files.preview && rawFiles.current.mp3 ? (
                  <button type="button" onClick={() => upload("preview", rawFiles.current.mp3!)} className="self-start text-xs text-accent-300 underline-offset-4 hover:underline">
                    Use my untagged MP3 as the public preview
                  </button>
                ) : null
              }
            />
            <div className="grid grid-cols-1 gap-3">
              <FileSlot label="MP3 (untagged)" hint="Delivered with Basic and higher." accept={SPEC.mp3.accept} icon={<FileAudio className="h-5 w-5" />} state={files.mp3} onSelect={(f) => upload("mp3", f)} onRemove={() => remove("mp3")} />
              <FileSlot label="WAV" hint="Delivered with Premium and higher." accept={SPEC.wav.accept} icon={<Music className="h-5 w-5" />} state={files.wav} onSelect={(f) => upload("wav", f)} onRemove={() => remove("wav")} />
              <FileSlot label="Stems (ZIP)" hint="Track-outs for Trackout+." accept={SPEC.stems.accept} icon={<FileArchive className="h-5 w-5" />} state={files.stems} onSelect={(f) => upload("stems", f)} onRemove={() => remove("stems")} />
            </div>
          </div>
          {(waveform || analyzing) && (
            <div className="mt-5 rounded-2xl border border-white/[0.06] bg-white/[0.02] p-4">
              <div className="mb-2 flex items-center justify-between font-mono text-[11px] uppercase tracking-wider text-ink-400">
                <span>{analyzing ? "Analysing audio…" : "Waveform"}</span>
                {duration != null && <span>{formatDuration(duration)}</span>}
              </div>
              {waveform && <Waveform beatId={`draft-${beatId}`} peaks={waveform} duration={duration} interactive={false} height={48} bars={120} />}
            </div>
          )}

          {files.preview && (
            <Field
              label="First beat at"
              htmlFor="first-beat"
              className="mt-5"
              error={firstBeatError}
              hint={
                <>
                  {silence
                    ? `The file is silent for its first ${silence} s, so bar 1 starts when the sound does. `
                    : "Bar 1 is the start of the preview. After a count-in or a tag, enter the bar where the beat comes in. "}
                  {needsTempo
                    ? `Set the BPM so the site can find bar ${barNumber}.`
                    : tempo
                      ? `Quick Search plays this beat from ${formatDuration(startPoint({ bpm: tempo, waveform, duration_seconds: duration, first_beat_seconds: firstBeatSeconds }))}, ${START_AFTER_BARS} bars after bar ${barOk ? barNumber : 1}.`
                      : `Quick Search plays this beat ${START_AFTER_BARS} bars after bar ${barOk ? barNumber : 1}.`}
                </>
              }
            >
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative w-32">
                  <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-sm text-ink-400">Bar</span>
                  <Input
                    id="first-beat"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={FIRST_BEAT_MAX_BAR}
                    step={1}
                    value={firstBar}
                    onChange={(e) => {
                      dirty.current = true;
                      setFirstBar(e.target.value);
                    }}
                    className="pl-12"
                  />
                </div>
                <Button variant="secondary" size="md" onClick={listen} disabled={files.preview.status !== "done" && !rawFiles.current.preview}>
                  {listening ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                  {listening ? "Stop" : "Listen from here"}
                </Button>
              </div>
            </Field>
          )}
        </Card>

        <Card className="p-5 md:p-6">
          <h2 className="mb-5 font-display text-lg font-bold">Details</h2>
          <div className="grid gap-5 md:grid-cols-2">
            <Field label="Beat title" htmlFor="title" className="md:col-span-2">
              <Input id="title" value={title} onChange={(e) => { dirty.current = true; setTitle(e.target.value); }} maxLength={100} placeholder={beat?.status === "draft" ? UNTITLED_BEAT : "e.g. Midnight Run"} />
            </Field>
            <Field label="Genre" htmlFor="genre">
              <Select
                id="genre"
                value={genre}
                onChange={setGenre}
                placeholder="Select a genre"
                options={genres.map((g) => ({ value: g.slug, label: g.name }))}
              />
            </Field>
            <Field label="Tempo (BPM)" htmlFor="bpm" hint={`${BPM_MIN}–${BPM_MAX}. Not sure? Tap along.`}>
              <div className="flex gap-2">
                <Input id="bpm" type="number" inputMode="numeric" min={BPM_MIN} max={BPM_MAX} value={bpm} onChange={(e) => setBpm(e.target.value === "" ? "" : Math.round(Number(e.target.value)))} placeholder="140" />
                <TapTempo onBpm={(b) => setBpm(b)} />
              </div>
            </Field>
            <Field label="Key" htmlFor="key" className="md:col-span-2" hint="Buyers filter by relative major/minor pairs, e.g. A Minor matches C Major / A Minor.">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <div className="flex flex-wrap gap-1.5">
                  {NOTE_NAMES.map((n, i) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setKeyNote(i)}
                      className={`h-10 w-11 rounded-xl border font-mono text-sm transition ${keyNote === i ? "border-white bg-white text-ink-950" : "border-white/[0.08] text-ink-200 hover:border-white/25"}`}
                      aria-pressed={keyNote === i}
                    >
                      {n}
                    </button>
                  ))}
                </div>
                <Segmented<"major" | "minor"> value={keyMode} onChange={setKeyMode} options={[{ value: "minor", label: "Minor" }, { value: "major", label: "Major" }]} />
              </div>
            </Field>
            <Field label="Mood" className="md:col-span-2" hint="Pick what fits, or type your own words (e.g. dreamy, late night) and press Enter. Up to 8.">
              <MoodPicker value={moods} onChange={setMoods} />
            </Field>
            <Field label="Tags" className="md:col-span-2" hint="Up to 12. Press Enter or comma to add. Tags power search.">
              <TagInput value={tags} onChange={setTags} />
            </Field>
            <Field label="Description" htmlFor="description" className="md:col-span-2" optional hint={`${description.length}/5000`}>
              <Textarea id="description" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={5000} rows={5} placeholder="Inspiration, instruments, what artists it suits…" />
            </Field>
          </div>
        </Card>

        <Card className="p-5 md:p-6">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold">Licenses & pricing</h2>
              <p className="mt-1 text-sm text-ink-400">
                PLN and USD prices are suggested from EUR (€1 ≈ {rates.pln.toFixed(2)} zł ≈ ${rates.usd.toFixed(2)}) — override any of them.
              </p>
            </div>
            <label className="flex cursor-pointer items-center gap-2 text-sm text-ink-300">
              <input type="checkbox" checked={saveDefaults} onChange={(e) => setSaveDefaults(e.target.checked)} className="h-4 w-4 accent-[var(--color-accent)]" />
              Save as my default licenses
            </label>
          </div>
          <LicenseEditor licenses={licenses} onChange={setLicenses} rates={rates} available={available} />
        </Card>
      </div>

      {/* On a short screen the column scrolls by itself, so Publish is never out of reach. */}
      <aside className="space-y-4 xl:sticky xl:top-24 xl:max-h-[calc(100dvh-7.5rem)] xl:self-start xl:overflow-y-auto">
        <BeatPreview beat={previewBeat} coverSrc={localCover} />
        <Card className="p-5">
          <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-ink-400">Publishing</p>
          <p className="mt-2 text-sm text-ink-200">
            {canSelfPublish
              ? isPublished
                ? "This beat is live. Changes are visible immediately after saving."
                : "Publishing makes this beat instantly visible in the marketplace."
              : "New beats are reviewed by the team before they appear in the marketplace."}
          </p>
          {problems.length > 0 && (
            <ul className="mt-4 space-y-1.5 rounded-xl border border-white/[0.06] bg-white/[0.02] p-3 text-xs text-ink-300">
              {problems.map((p) => (
                <li key={p} className="flex gap-2">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" /> {p}
                </li>
              ))}
            </ul>
          )}
          <div className="mt-5 grid gap-2">
            {canSelfPublish ? (
              <Button size="lg" onClick={() => submit("published")} loading={pending} disabled={uploading}>
                <Sparkles className="h-4 w-4" /> {isPublished ? "Save changes" : "Publish beat"}
              </Button>
            ) : (
              <Button size="lg" onClick={() => submit("pending")} loading={pending} disabled={uploading}>
                <Send className="h-4 w-4" /> {beat?.status === "pending" ? "Update submission" : "Submit for review"}
              </Button>
            )}
            <Button variant="secondary" onClick={() => submit("draft")} disabled={pending || uploading}>
              {isPublished ? "Unpublish & save as draft" : "Save draft"}
            </Button>
          </div>
          {!isPublished && (
            <p className="mt-3 text-center text-xs text-ink-400">Save a draft at any time, even before filling in the details. Finish it later from My beats → Drafts.</p>
          )}
          {uploading && <p className="mt-3 text-center text-xs text-ink-400">Waiting for uploads to finish…</p>}
          {beat?.status === "rejected" && beat.rejection_reason && (
            <div className="mt-4 rounded-xl border border-danger/30 bg-danger/10 p-3 text-xs text-danger">
              <strong className="block">Rejected by an admin:</strong> {beat.rejection_reason}
            </div>
          )}
        </Card>
        {showCollaboration && (
          <CollabCard
            beatId={beat ? beat.id : null}
            producerId={producerId}
            collaboration={collaboration ?? null}
            value={collabInvite}
            onValueChange={setCollabInvite}
            locked={!!beat?.exclusive_sold_at || !!beat?.admin_locked}
          />
        )}
      </aside>
    </div>
  );
}
