import type { Metadata } from "next";
import { Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import { Activity, ArrowLeft, Layers, Lock, MessageSquareText, ScrollText, SlidersHorizontal } from "lucide-react";
import { getPluginDownloads, PLUGINS } from "@/lib/plugins";
import { PluginDownload } from "@/components/plugins/plugin-download";
import { Skeleton } from "@/components/ui/misc";

const plugin = PLUGINS.nebula;

export const metadata: Metadata = {
  title: "NEBULA - free vocal mixing plug-in (VST3, Audio Unit)",
  description:
    "NEBULA builds a vocal chain for your song: it measures your vocal and your instrumental, switches on the effects the voice needs, sets them and says why. Fourteen effects, four mixes to compare. Free for members, for Windows and Mac.",
  openGraph: {
    title: "NEBULA - free vocal mixing plug-in",
    description: "Measures your vocal and your beat, builds the vocal chain and explains every setting. Free for members.",
    images: [{ url: "/plugins/nebula/share.jpg", width: 1200, height: 675, alt: "The NEBULA plug-in" }],
  },
};

const STATS = [
  { k: "14", v: "effects in one chain" },
  { k: "4", v: "mixes to compare, A to D" },
  { k: "Free", v: "for every member" },
];

const FEATURES = [
  {
    icon: Activity,
    title: "It measures first",
    body: "Drop in the vocal, the instrumental or the full song. NEBULA reads tempo and key, loudness and dynamics, sibilance, harshness and mud, and where the beat covers the voice.",
  },
  {
    icon: SlidersHorizontal,
    title: "Only what the voice needs",
    body: "Fourteen effects, from high-pass, de-esser and compressor to pitch correction, delay, reverb and limiter. One the recording does not need stays off, and NEBULA says why.",
  },
  {
    icon: Layers,
    title: "Four mixes, one click apart",
    body: "Every run builds four: natural and clean, modern commercial, atmospheric and wide, aggressive. Switch between A, B, C and D while the song plays - it crossfades, playback never stops.",
  },
  {
    icon: ScrollText,
    title: "It says why",
    body: "Open an effect and read what it is for and what each value rests on: the frequency it cuts, how much the compressor takes off, why the delay is an eighth note at your tempo.",
  },
  {
    icon: MessageSquareText,
    title: "Ask in plain words",
    body: "Type “make the vocal wider” or “reduce the reverb”. NEBULA moves the controls that do it and lists every value it changed.",
  },
  {
    icon: Lock,
    title: "Yours to finish",
    body: "A knob for every control. Lock the effects you like and regenerate the rest, or save a chain as a preset. Five characters, fifteen moods and an intensity slider decide how far it goes.",
  },
];

const NOTES = [
  {
    title: "Measurement and rules, on your computer",
    body: "The engineer in NEBULA is analysis of your audio and the checks a mixing engineer makes first, not a recording of someone else's mix. It runs inside the plug-in and uploads nothing. What you get is a starting point that explains itself - your ears make the last call.",
  },
  {
    title: "Voice and beat together",
    body: "Put a second NEBULA on the instrumental and set its role to Instrumental bus: it lowers the beat a few dB around the voice, only while the voice sings. Your files are never changed - everything happens to what is played.",
  },
];

const GALLERY = [
  { src: "/plugins/nebula/overview.webp", alt: "A mix in NEBULA as a whole, with what was measured on the recording", caption: "The mix as a whole: what it does to your recording, measured" },
  { src: "/plugins/nebula/report.webp", alt: "The report page of NEBULA", caption: "The report: every number the chain rests on, and how sure it is" },
  { src: "/plugins/nebula/ask.webp", alt: "A change asked for in words in NEBULA, with the values it moved", caption: "Ask for a change and see what moved" },
];

const INSTALL = [
  {
    system: "Windows",
    needs: "Windows 10 or later, 64-bit",
    steps: [
      "Your browser may warn that the file is not commonly downloaded. Choose to keep it: in Chrome the button reads “Download suspicious file”, in Edge open the three-dot menu beside the file and choose Keep.",
      "Unzip the download and run the Setup file inside.",
      "Windows may show “Windows protected your PC”. Click More info, then Run anyway.",
      "Open your DAW and let it look for new plug-ins. In FL Studio: OPTIONS > Manage plugins > Find installed plugins.",
      "Put NEBULA on your vocal track. Drop the vocal and the beat into it, press Analyze track, then Generate vocal mix.",
    ],
  },
  {
    system: "Mac",
    needs: "macOS 11 or later, Apple Silicon and Intel",
    steps: [
      "If your browser warns that the file is not commonly downloaded, choose to keep it.",
      "Unzip the download and open the .pkg file inside.",
      "macOS says it could not verify the package. Open System Settings > Privacy & Security, scroll down and click Open Anyway.",
      "Open your DAW. Logic and GarageBand use the Audio Unit, Ableton Live and FL Studio the VST3.",
      "Put NEBULA on your vocal track. Drop the vocal and the beat into it, press Analyze track, then Generate vocal mix.",
    ],
  },
];

// The pictures are NEBULA's own window, 1400 x 860 points.
function Screenshot({ src, alt, preload = false, sizes }: { src: string; alt: string; preload?: boolean; sizes: string }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-ink-900 shadow-[0_40px_120px_-50px_color-mix(in_oklab,var(--color-accent)_70%,transparent)] md:rounded-3xl">
      <Image src={src} alt={alt} width={1920} height={1179} sizes={sizes} preload={preload} className="h-auto w-full" />
    </div>
  );
}

export default async function NebulaPage() {
  const files = await getPluginDownloads("nebula");

  return (
    <div className="relative isolate overflow-hidden">
      <div
        className="absolute inset-x-0 top-0 -z-10 h-[760px] opacity-60 [background:radial-gradient(50%_60%_at_72%_8%,color-mix(in_oklab,var(--color-accent)_38%,transparent),transparent_70%)]"
        aria-hidden
      />

      <div className="mx-auto grid max-w-[1400px] gap-12 px-4 pb-4 pt-10 sm:px-6 md:pt-16 lg:grid-cols-[1.2fr_0.8fr] lg:gap-14 lg:px-8">
        <div>
          <Link href="/plugins" className="mb-6 inline-flex items-center gap-1.5 text-sm text-ink-300 transition-colors hover:text-white">
            <ArrowLeft className="h-4 w-4" aria-hidden /> All plugins
          </Link>
          <p className="font-mono text-[11px] uppercase tracking-[0.25em] text-accent-300">Free plug-in · VST3 · Audio Unit</p>
          {/* the second line is the long one: sized so "Mix beyond limits." stays on one line on every screen */}
          <h1 className="mt-4 font-display text-[clamp(2.1rem,5.6vw,5rem)] font-extrabold leading-[0.92] tracking-[-0.05em]">
            NEBULA.
            <br />
            <span className="text-accent-gradient">Mix beyond limits.</span>
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-ink-200">
            A vocal chain built for your song. NEBULA measures your vocal and your instrumental, switches on the effects the voice needs,
            sets them, and tells you why. Every control stays yours.
          </p>
          <dl className="mt-10 grid max-w-xl grid-cols-3 gap-4">
            {STATS.map((s) => (
              <div key={s.v} className="glass rounded-2xl p-4">
                <dt className="text-3xl font-semibold tracking-[-0.03em]">{s.k}</dt>
                <dd className="mt-1 text-xs text-ink-300">{s.v}</dd>
              </div>
            ))}
          </dl>
        </div>

        <aside id="download" className="scroll-mt-24 lg:pt-6" aria-labelledby="download-heading">
          <div className="glass-strong rounded-3xl p-6 sm:p-8">
            <p className="font-mono text-[11px] uppercase tracking-[0.25em] text-accent-300">Members only</p>
            <h2 id="download-heading" className="mt-3 font-display text-3xl font-extrabold tracking-[-0.03em]">
              Free download
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-ink-300">
              NEBULA is free for everyone with an account. Signing up takes a minute and costs nothing.
            </p>
            <div className="mt-6">
              <Suspense
                fallback={
                  <div className="grid gap-3" aria-busy>
                    <Skeleton className="h-14 rounded-full" />
                    <Skeleton className="h-14 rounded-full" />
                  </div>
                }
              >
                <PluginDownload plugin="nebula" files={files} />
              </Suspense>
            </div>
            <ul className="mt-6 space-y-1.5 border-t border-white/[0.07] pt-5 text-xs leading-relaxed text-ink-400">
              <li>Windows 10 or later, 64-bit</li>
              <li>macOS 11 or later, Apple Silicon and Intel</li>
              <li>VST3, Audio Unit and a standalone app</li>
            </ul>
          </div>
        </aside>
      </div>

      <section className="mx-auto mt-12 max-w-[1400px] px-4 sm:px-6 lg:px-8" aria-label="NEBULA">
        <Screenshot
          src="/plugins/nebula/main.webp"
          alt="NEBULA: the chain of a vocal mix as tiles, the compressor open with its knobs, and the voice against the instrumental"
          preload
          sizes="(min-width: 1400px) 1336px, 100vw"
        />
      </section>

      <section className="mx-auto mt-20 max-w-[1400px] px-4 sm:px-6 lg:px-8">
        <p className="font-mono text-[11px] uppercase tracking-[0.25em] text-accent-300">What is inside</p>
        <h2 className="mt-3 max-w-2xl font-display text-3xl font-extrabold tracking-[-0.03em] md:text-5xl">It listens before it mixes.</h2>
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => (
            <div key={f.title} className="glass rounded-3xl p-6">
              <f.icon className="h-6 w-6 text-accent-300" aria-hidden />
              <p className="mt-4 font-display text-lg font-bold">{f.title}</p>
              <p className="mt-2 text-sm leading-relaxed text-ink-300">{f.body}</p>
            </div>
          ))}
        </div>
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          {NOTES.map((n) => (
            <div key={n.title} className="rounded-3xl border border-white/[0.08] p-6">
              <p className="font-display text-lg font-bold">{n.title}</p>
              <p className="mt-2 text-sm leading-relaxed text-ink-300">{n.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto mt-20 max-w-[1400px] px-4 sm:px-6 lg:px-8" aria-label="More of NEBULA">
        <div className="grid gap-6 md:grid-cols-3">
          {GALLERY.map((shot) => (
            <figure key={shot.src}>
              <Screenshot src={shot.src} alt={shot.alt} sizes="(min-width: 768px) 33vw, 100vw" />
              <figcaption className="mt-3 text-sm text-ink-300">{shot.caption}</figcaption>
            </figure>
          ))}
        </div>
      </section>

      <section className="mx-auto mt-20 max-w-[1400px] px-4 sm:px-6 lg:px-8">
        <h2 className="font-display text-3xl font-extrabold tracking-[-0.03em] md:text-5xl">How to install it.</h2>
        <p className="mt-4 max-w-3xl text-sm leading-relaxed text-ink-300">
          {plugin.name} is new and is not signed with a paid certificate. Because of that your browser and your system each ask once
          whether you really want it. That is expected for a new program - the steps show what to click.
        </p>
        <div className="mt-8 grid gap-4 lg:grid-cols-2">
          {INSTALL.map((guide) => (
            <div key={guide.system} className="glass rounded-3xl p-6 sm:p-8">
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <h3 className="font-display text-2xl font-bold">{guide.system}</h3>
                <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-ink-400">{guide.needs}</p>
              </div>
              <ol className="mt-5 grid gap-4">
                {guide.steps.map((step, i) => (
                  <li key={step} className="grid grid-cols-[2rem_1fr] gap-3 border-t border-white/10 pt-4">
                    <span className="font-mono text-xs text-accent-300">{String(i + 1).padStart(2, "0")}</span>
                    <span className="text-sm leading-relaxed text-ink-200">{step}</span>
                  </li>
                ))}
              </ol>
            </div>
          ))}
        </div>
        <p className="mt-8 max-w-3xl text-sm leading-relaxed text-ink-400">
          {plugin.name} is free with any VBEATS account. Using it places no conditions on the music you make with it.
        </p>
      </section>
    </div>
  );
}
