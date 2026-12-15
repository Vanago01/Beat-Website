"use client";

import { useCallback, useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import Link from "next/link";
import { ExternalLink, Heart, Play, RotateCcw, Shuffle, Undo2, X } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/components/providers/auth-provider";
import { Waveform } from "@/components/player/waveform";
import { Button, buttonVariants } from "@/components/ui/button";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { Modal } from "@/components/ui/overlay";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import {
  DECK_SIZE,
  REFILL_AT,
  clearLocalTaste,
  loadLocalTaste,
  saveLocalTaste,
  startPoint,
  type LocalTaste,
  type QuickDeck,
  type QuickItem,
  type QuickProfile,
} from "@/lib/quick-search";
import { cn, errorMessage } from "@/lib/utils";
import { useFavorites } from "@/stores/favorites";
import { toPlayerBeat, usePlayer } from "@/stores/player";
import { SwipeCard, type SwipeDirection } from "./swipe-card";
import { TastePanel } from "./taste-panel";

type Status = "loading" | "ready" | "empty" | "error" | "unavailable";
interface Done {
  item: QuickItem;
  action: SwipeDirection;
}

/** The database doesn't have Quick Search yet (update 21). */
const missingUpdate = (error: { code?: string; message: string }) =>
  error.code === "PGRST202" || error.code === "42883" || /quick_search_deck|beat_skips|schema cache/i.test(error.message);

const prefersReducedMotion = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** A click from the mouse or a finger (not the keyboard): let go of focus so Space pauses instead of pressing again. */
const releaseFocus = (e: MouseEvent<HTMLElement>) => {
  if (e.detail > 0) e.currentTarget.blur();
};

/**
 * Quick Search: one beat at a time, playing from its best part. Like it or
 * skip it (buttons, swipes or arrow keys); the next beats are picked from
 * what you liked and skipped.
 */
export function QuickSearch({ intro }: { intro?: ReactNode }) {
  const { user, loading: authLoading } = useAuth();
  const me = user?.id ?? null;

  const [deck, setDeckState] = useState<QuickItem[]>([]);
  const [profile, setProfile] = useState<QuickProfile | null>(null);
  const [status, setStatus] = useState<Status>("loading");
  const [problem, setProblem] = useState<string | null>(null);
  const [started, setStarted] = useState(false);
  const [history, setHistory] = useState<Done[]>([]);
  const [likedNow, setLikedNow] = useState<QuickItem[]>([]);
  /** Goes up on every like (button, swipe or →), so the Like button's heart pops and bursts. */
  const [likePops, setLikePops] = useState(0);
  const [flying, setFlying] = useState<{ item: QuickItem; direction: SwipeDirection; from: number } | null>(null);
  const [confirmStartOver, setConfirmStartOver] = useState(false);
  const [again, setAgain] = useState(false);

  const current = deck[0] ?? null;
  const next = deck[1] ?? null;
  const playing = usePlayer((s) => !!current && s.current?.id === current.id && s.isPlaying);

  const deckRef = useRef<QuickItem[]>([]);
  /** Beats shown or waiting in this visit (not fetched again). */
  const seen = useRef(new Set<string>());
  /** This visit's likes and skips (sent along, in case they haven't been saved yet). */
  const session = useRef<LocalTaste>({ liked: [], skipped: [] });
  /** Signed out: likes and skips kept in this browser. */
  const local = useRef<LocalTaste>({ liked: [], skipped: [] });
  const againRef = useRef(false);
  const fetching = useRef<Promise<void> | null>(null);
  const loadTicket = useRef(0);
  const startedRef = useRef(false);
  const flyTimer = useRef<number | null>(null);
  const signInHinted = useRef(false);

  const setDeck = (items: QuickItem[]) => {
    deckRef.current = items;
    setDeckState(items);
  };

  // ----------------------------------------------------------------- audio
  const play = useCallback((item: QuickItem | null | undefined) => {
    if (!item) return;
    const beat = toPlayerBeat(item);
    usePlayer.getState().play(beat, [beat], { startAt: startPoint(item) });
  }, []);

  /** Seconds heard of this beat (from where it started). */
  const listened = (item: QuickItem) => {
    const p = usePlayer.getState();
    if (p.current?.id !== item.id) return 0;
    return Math.max(0, Math.min(3600, p.currentTime - startPoint(item)));
  };

  const start = () => {
    startedRef.current = true;
    setStarted(true);
    play(deckRef.current[0]);
  };

  // ----------------------------------------------------------------- deck
  const fetchMore = useCallback(async () => {
    if (fetching.current) return fetching.current;
    const ticket = loadTicket.current;
    const job = (async () => {
      const signedIn = !!me;
      const liked = signedIn ? session.current.liked : local.current.liked;
      const skipped = signedIn ? session.current.skipped : local.current.skipped;
      const { data, error } = await getSupabaseBrowserClient().rpc("quick_search_deck", {
        p_liked: liked.slice(-300),
        p_skipped: skipped.slice(-300),
        p_seen: Array.from(seen.current).slice(-500),
        p_limit: DECK_SIZE,
        p_again: againRef.current,
      });
      if (ticket !== loadTicket.current) return;
      if (error) {
        if (missingUpdate(error)) setStatus("unavailable");
        else if (deckRef.current.length === 0) {
          setProblem(errorMessage(error));
          setStatus("error");
        }
        return;
      }
      const result = data as unknown as QuickDeck;
      const fresh = (result.items ?? []).filter((i) => !seen.current.has(i.id));
      fresh.forEach((i) => seen.current.add(i.id));
      setProfile(result.profile ?? null);
      const items = [...deckRef.current, ...fresh];
      setDeck(items);
      setStatus(items.length ? "ready" : "empty");
      // The deck ran out while these were on their way: play the next one now.
      if (startedRef.current && fresh.length && items.length === fresh.length) play(items[0]);
    })();
    fetching.current = job;
    try {
      await job;
    } finally {
      if (fetching.current === job) fetching.current = null;
    }
  }, [me, play]);

  // Start (and start again when someone signs in or out).
  useEffect(() => {
    if (authLoading) return;
    const ticket = ++loadTicket.current;
    fetching.current = null;
    seen.current = new Set();
    session.current = { liked: [], skipped: [] };
    againRef.current = false;
    setAgain(false);
    setDeck([]);
    setHistory([]);
    setLikedNow([]);
    setStatus("loading");
    (async () => {
      if (me) {
        // Likes and skips from before signing in go to the account.
        const kept = loadLocalTaste();
        if (kept.liked.length || kept.skipped.length) await saveToAccount(me, kept);
      } else {
        local.current = loadLocalTaste();
      }
      if (ticket === loadTicket.current) await fetchMore();
    })();
  }, [authLoading, me, fetchMore]);

  // ---------------------------------------------------------- like / skip
  const decide = (direction: SwipeDirection, from = 0) => {
    const item = deckRef.current[0];
    if (!item) return;
    const heard = listened(item);
    if (direction === "like") {
      setLikePops((n) => n + 1);
      session.current.liked.push(item.id);
      setLikedNow((l) => [...l.filter((b) => b.id !== item.id), item]);
      if (me) void like(me, item.id);
      else {
        local.current.liked = [...local.current.liked.filter((id) => id !== item.id), item.id];
        local.current.skipped = local.current.skipped.filter((id) => id !== item.id);
        saveLocalTaste(local.current);
        if (!signInHinted.current) {
          signInHinted.current = true;
          toast("Liked — kept in this browser for now", {
            description: "Sign in to save your likes to Favorites.",
            action: { label: "Sign in", onClick: () => (window.location.href = "/login?next=/quick-search") },
          });
        }
      }
    } else {
      session.current.skipped.push(item.id);
      if (me) {
        void getSupabaseBrowserClient()
          .from("beat_skips")
          .upsert({ user_id: me, beat_id: item.id, listened_seconds: Math.round(heard) }, { onConflict: "user_id,beat_id" })
          .then(({ error }) => error && console.warn("Skip not saved", error.message));
      } else {
        local.current.skipped = [...local.current.skipped.filter((id) => id !== item.id), item.id];
        saveLocalTaste(local.current);
      }
    }
    setHistory((h) => [...h.slice(-29), { item, action: direction }]);

    // The card flies off; the next one plays straight away (this tap counts as permission to play).
    if (!prefersReducedMotion()) {
      if (flyTimer.current) window.clearTimeout(flyTimer.current);
      setFlying({ item, direction, from });
      flyTimer.current = window.setTimeout(() => setFlying(null), 320);
    }
    const rest = deckRef.current.slice(1);
    setDeck(rest);
    startedRef.current = true;
    setStarted(true);
    if (rest[0]) play(rest[0]);
    else usePlayer.getState().pause();
    if (rest.length <= REFILL_AT) void fetchMore();
    if (!rest.length) setStatus("loading");
  };

  const undo = () => {
    const last = history[history.length - 1];
    if (!last) return;
    setHistory((h) => h.slice(0, -1));
    const { item, action } = last;
    if (action === "like") {
      session.current.liked = session.current.liked.filter((id) => id !== item.id);
      setLikedNow((l) => l.filter((b) => b.id !== item.id));
      if (me) void unlike(me, item.id);
      else {
        local.current.liked = local.current.liked.filter((id) => id !== item.id);
        saveLocalTaste(local.current);
      }
    } else {
      session.current.skipped = session.current.skipped.filter((id) => id !== item.id);
      if (me) {
        void getSupabaseBrowserClient()
          .from("beat_skips")
          .delete()
          .eq("user_id", me)
          .eq("beat_id", item.id)
          .then(({ error }) => error && console.warn("Skip not undone", error.message));
      }
      else {
        local.current.skipped = local.current.skipped.filter((id) => id !== item.id);
        saveLocalTaste(local.current);
      }
    }
    setDeck([item, ...deckRef.current.filter((b) => b.id !== item.id)]);
    setStatus("ready");
    startedRef.current = true;
    setStarted(true);
    play(item);
  };

  const togglePlay = () => {
    const item = deckRef.current[0];
    if (!item) return;
    const p = usePlayer.getState();
    if (p.current?.id === item.id) p.toggle();
    else {
      startedRef.current = true;
      setStarted(true);
      play(item);
    }
  };

  // Keyboard: → like, ← skip, Backspace undo (Space pauses, like everywhere on the site).
  const decideRef = useRef(decide);
  const undoRef = useRef(undo);
  useEffect(() => {
    decideRef.current = decide;
    undoRef.current = undo;
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName))) return;
      if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
      if (document.querySelector('[role="dialog"]')) return;
      if (e.key === "ArrowRight") {
        e.preventDefault();
        decideRef.current("like");
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        decideRef.current("skip");
      } else if (e.key === "Backspace") {
        e.preventDefault();
        undoRef.current();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(
    () => () => {
      if (flyTimer.current) window.clearTimeout(flyTimer.current);
    },
    [],
  );

  // ------------------------------------------------------- start over / again
  const startOver = async () => {
    setConfirmStartOver(false);
    if (me) {
      const { error } = await getSupabaseBrowserClient().from("beat_skips").delete().eq("user_id", me);
      if (error) return void toast.error("Couldn't start over", { description: errorMessage(error) });
    } else {
      local.current = { liked: local.current.liked, skipped: [] };
      saveLocalTaste(local.current);
    }
    session.current.skipped = [];
    seen.current = new Set(deckRef.current.map((b) => b.id));
    setHistory((h) => h.filter((d) => d.action === "like"));
    toast.success("Starting over", { description: "Beats you skipped can come up again." });
    await fetchMore();
  };

  const hearSkippedAgain = async () => {
    againRef.current = true;
    setAgain(true);
    seen.current = new Set();
    setStatus("loading");
    await fetchMore();
  };

  // ------------------------------------------------------------------ view
  if (status === "unavailable" || status === "error") {
    return (
      <div className="space-y-6">
        {intro}
        {status === "unavailable" ? (
          <EmptyState
            icon={<Shuffle className="h-6 w-6" />}
            title="Quick Search isn't switched on yet"
            description="It needs the site's database update 21."
          />
        ) : (
          <EmptyState
            title="Couldn't load beats"
            description={problem ?? undefined}
            action={
              <Button
                onClick={() => {
                  setStatus("loading");
                  void fetchMore();
                }}
              >
                Try again
              </Button>
            }
          />
        )}
      </div>
    );
  }

  return (
    // Phones: title, card, taste. Computers: the card on the left; title and taste on the right.
    <div className="grid gap-6 lg:grid-cols-[auto_minmax(0,1fr)] lg:grid-rows-[auto_1fr] lg:gap-x-12 lg:gap-y-6">
      {intro && <div className="lg:col-start-2 lg:row-start-1">{intro}</div>}
      <section className="qs-stage mx-auto lg:col-start-1 lg:row-span-2 lg:row-start-1" aria-label="Quick Search">
        {status === "empty" && !current ? (
          <EmptyState
            icon={<Heart className="h-6 w-6" />}
            title={again ? "That's every beat for now" : "You've heard every beat for now"}
            description={
              again
                ? "New beats arrive all the time. Come back soon, or browse the whole catalogue."
                : "New beats arrive all the time. You can also go through the ones you skipped."
            }
            action={
              <div className="flex flex-wrap justify-center gap-2">
                {!again && (
                  <Button onClick={() => void hearSkippedAgain()}>
                    <RotateCcw className="h-4 w-4" /> Hear skipped beats again
                  </Button>
                )}
                <Link href="/beats" className={buttonVariants({ variant: "secondary" })}>
                  Explore all beats
                </Link>
              </div>
            }
          />
        ) : !current ? (
          <div aria-busy="true" aria-label="Loading beats">
            <Skeleton className="aspect-square w-full rounded-[2rem]" />
            <Skeleton className="mx-auto mt-6 h-16 w-56 rounded-full" />
          </div>
        ) : (
          <>
            <div className="relative">
              {/* The next beat waits underneath. */}
              {next && (
                <div className="pointer-events-none absolute inset-0 translate-y-3 scale-[0.95] opacity-60" aria-hidden>
                  <div className="aspect-square w-full rounded-[2rem] border border-white/[0.06] bg-ink-900" />
                </div>
              )}
              <SwipeCard key={current.id} item={current} playing={playing} onSwipe={(d, from) => decide(d, from)} onTap={togglePlay} />
              {flying && (
                <div
                  key={`fly-${flying.item.id}`}
                  className={cn(
                    "pointer-events-none absolute inset-0 z-10",
                    flying.direction === "like" ? "animate-[qs-fly-right_320ms_ease-in_forwards]" : "animate-[qs-fly-left_320ms_ease-in_forwards]",
                  )}
                  style={{ ["--from" as string]: `${flying.from}px`, ["--rot" as string]: `${flying.from / 18}deg` }}
                  aria-hidden
                >
                  <SwipeCard item={flying.item} playing={false} onSwipe={() => {}} onTap={() => {}} className="shadow-none" />
                </div>
              )}
              {!started && (
                <div className="absolute inset-0 z-20 grid place-items-center rounded-[2rem] bg-black/45 backdrop-blur-[2px]">
                  <div className="px-8 text-center">
                    <Button size="xl" onClick={start} data-testid="quick-start">
                      <Play className="h-5 w-5 fill-current" /> Start listening
                    </Button>
                    <p className="mx-auto mt-4 max-w-[17rem] text-sm leading-relaxed text-white/85">
                      Each beat plays from its best part. Like it or skip it, and the next ones get closer to your taste.
                    </p>
                    <p className="mt-2 text-xs text-white/70 [@media(pointer:fine)]:hidden">Swipe right to like, left to skip. Tap to pause.</p>
                  </div>
                </div>
              )}
            </div>

            <div className="qs-wave mt-4">
              <Waveform beatId={current.id} peaks={current.waveform} duration={current.duration_seconds} bars={72} height={36} />
            </div>

            <div className="mt-5 flex items-center justify-center gap-5">
              <button
                type="button"
                onClick={(e) => {
                  releaseFocus(e);
                  undo();
                }}
                disabled={!history.length}
                className="grid h-11 w-11 place-items-center rounded-full border border-white/[0.1] text-ink-200 transition hover:border-white/25 hover:text-white disabled:opacity-30"
                aria-label="Undo"
                title="Undo (Backspace)"
              >
                <Undo2 className="h-[18px] w-[18px]" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  releaseFocus(e);
                  decide("skip");
                }}
                className="grid h-16 w-16 place-items-center rounded-full border-2 border-danger/70 text-danger transition hover:scale-105 hover:bg-danger/10 active:scale-95"
                aria-label={`Skip ${current.title}`}
                title="Skip (←)"
                data-testid="quick-skip"
              >
                <X className="h-7 w-7" strokeWidth={2.5} />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  releaseFocus(e);
                  decide("like");
                }}
                className="relative grid h-16 w-16 place-items-center rounded-full bg-heart text-white shadow-[0_10px_30px_-8px_var(--color-heart)] transition hover:scale-105 active:scale-95"
                aria-label={`Like ${current.title}`}
                title="Like (→)"
                data-testid="quick-like"
              >
                {likePops > 0 && (
                  <span key={`b${likePops}`} className="pointer-events-none absolute inset-0" aria-hidden>
                    <span className="heart-ring" />
                    <span className="heart-sparks [--spark-dot:5px] [--spark-r:44px]" />
                  </span>
                )}
                <Heart key={`i${likePops}`} className={cn("h-7 w-7 fill-current", likePops > 0 && "heart-pop")} />
              </button>
              <Link
                href={`/beats/${current.slug}`}
                className="grid h-11 w-11 place-items-center rounded-full border border-white/[0.1] text-ink-200 transition hover:border-white/25 hover:text-white"
                aria-label={`Open ${current.title}`}
                title="Open the beat"
              >
                <ExternalLink className="h-[18px] w-[18px]" />
              </Link>
            </div>
            <p className="mt-4 hidden text-center text-xs text-ink-400 [@media(pointer:fine)]:block">
              ← skip · → like · Space pause · Backspace undo — or drag the card
            </p>
            <p className="sr-only" aria-live="polite">
              {started ? `Now playing ${current.title} by ${current.producer_name}` : ""}
            </p>
          </>
        )}
      </section>

      <TastePanel
        profile={profile}
        liked={likedNow}
        signedIn={!!me}
        onStartOver={() => setConfirmStartOver(true)}
        className="lg:col-start-2 lg:row-start-2 lg:self-start"
      />

      <Modal
        open={confirmStartOver}
        onClose={() => setConfirmStartOver(false)}
        title="Start over?"
        size="sm"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setConfirmStartOver(false)}>
              Cancel
            </Button>
            <Button onClick={() => void startOver()}>Start over</Button>
          </div>
        }
      >
        <p className="text-sm leading-relaxed text-ink-200">
          Quick Search forgets the beats you skipped, so they can come up again. Your likes stay in Favorites and keep shaping
          your picks.
        </p>
      </Modal>
    </div>
  );
}

// ------------------------------------------------------------------ saving
async function like(me: string, beatId: string) {
  const favorites = useFavorites.getState();
  if (favorites.userId === me && favorites.loaded) {
    if (!favorites.ids.has(beatId)) await favorites.toggle(beatId);
    return;
  }
  const { error } = await getSupabaseBrowserClient().from("favorites").insert({ user_id: me, beat_id: beatId });
  if (error && !/duplicate key/i.test(error.message)) toast.error("Couldn't save your like", { description: errorMessage(error) });
}

async function unlike(me: string, beatId: string) {
  const favorites = useFavorites.getState();
  if (favorites.userId === me && favorites.loaded) {
    if (favorites.ids.has(beatId)) await favorites.toggle(beatId);
    return;
  }
  await getSupabaseBrowserClient().from("favorites").delete().eq("user_id", me).eq("beat_id", beatId);
}

/** After signing in: the likes and skips kept in the browser are saved to the account. */
async function saveToAccount(me: string, kept: LocalTaste) {
  const client = getSupabaseBrowserClient();
  const ids = Array.from(new Set([...kept.liked, ...kept.skipped]));
  // Only beats still on sale can be liked.
  const { data } = await client.from("beat_cards").select("id").in("id", ids).eq("status", "published");
  const live = new Set((data ?? []).map((b) => b.id as string));
  const liked = kept.liked.filter((id) => live.has(id));
  const skipped = kept.skipped.filter((id) => live.has(id) && !kept.liked.includes(id));
  let saved = 0;
  if (liked.length) {
    const { error } = await client
      .from("favorites")
      .upsert(liked.map((beat_id) => ({ user_id: me, beat_id })), { onConflict: "user_id,beat_id", ignoreDuplicates: true });
    if (!error) saved = liked.length;
  }
  if (skipped.length) {
    await client
      .from("beat_skips")
      .upsert(skipped.map((beat_id) => ({ user_id: me, beat_id })), { onConflict: "user_id,beat_id", ignoreDuplicates: true });
  }
  clearLocalTaste();
  if (saved) {
    void useFavorites.getState().load(me, true);
    toast.success(saved === 1 ? "Your like from Quick Search is saved" : `Your ${saved} likes from Quick Search are saved`, {
      description: "Find them in Favorites.",
    });
  }
}
