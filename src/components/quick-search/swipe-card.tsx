"use client";

import { useRef, type PointerEvent as ReactPointerEvent } from "react";
import Link from "next/link";
import { BadgeCheck, Pause, Play, Sparkles } from "lucide-react";
import { BeatCover } from "@/components/beats/cover";
import { Price } from "@/components/beats/price";
import { keyName } from "@/lib/format";
import { moodLabel } from "@/lib/constants";
import { reasonText, type QuickItem } from "@/lib/quick-search";
import { cn } from "@/lib/utils";
import { easedFade, veil } from "@/lib/eased-gradient";

// Dark under the title at the bottom, easing out to a light veil over the rest of the cover.
const CARD_SHADE = `${easedFade("to top", "#000", 0.85, 0, 75)}, ${veil("#000", 0.1)}`;

/** How far (px) a card has to be dragged to count as a like or a skip. */
const COMMIT_DISTANCE = 110;

export type SwipeDirection = "like" | "skip";

/**
 * The beat on screen: drag it right to like, left to skip (or use the
 * buttons); tap it to pause or play.
 */
export function SwipeCard({
  item,
  playing,
  onSwipe,
  onTap,
  className,
}: {
  item: QuickItem;
  playing: boolean;
  /** `from` is where the drag left the card, for the fly-off animation. */
  onSwipe: (direction: SwipeDirection, from: number) => void;
  onTap: () => void;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; x: number; y: number; t: number; dx: number; moved: boolean; onLink: boolean } | null>(null);
  /** The click that ends a drag isn't a tap (on the title link, say). */
  const suppressClick = useRef(false);

  const place = (dx: number, animate: boolean) => {
    const el = ref.current;
    if (!el) return;
    el.style.transition = animate ? "transform 220ms cubic-bezier(.2,.8,.2,1)" : "none";
    el.style.transform = dx ? `translateX(${dx}px) rotate(${dx / 18}deg)` : "";
    el.style.setProperty("--like", String(Math.max(0, Math.min(1, dx / COMMIT_DISTANCE))));
    el.style.setProperty("--skip", String(Math.max(0, Math.min(1, -dx / COMMIT_DISTANCE))));
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    // A swipe can start anywhere, even on the title; a plain tap on a link still opens it.
    const onLink = !!(e.target as HTMLElement).closest("a, button");
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), dx: 0, moved: false, onLink };
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (!d.moved) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      // Mostly up or down: that's scrolling the page, not a swipe.
      if (Math.abs(dy) > Math.abs(dx)) {
        drag.current = null;
        return;
      }
      d.moved = true;
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {}
    }
    d.dx = dx;
    place(dx, false);
  };

  const finish = (e: ReactPointerEvent<HTMLDivElement>, cancelled: boolean) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    if (!d.moved) {
      if (!cancelled && !d.onLink) onTap();
      return;
    }
    suppressClick.current = true;
    window.setTimeout(() => (suppressClick.current = false), 0);
    const speed = Math.abs(d.dx) / Math.max(1, performance.now() - d.t);
    const far = Math.abs(d.dx) >= COMMIT_DISTANCE || (Math.abs(d.dx) >= 40 && speed > 0.6);
    if (!cancelled && far) {
      onSwipe(d.dx > 0 ? "like" : "skip", d.dx);
      return;
    }
    place(0, true);
  };

  const reason = reasonText(item.reason);
  const showMatch = item.match != null && item.match >= 60 && item.reason?.kind !== "new";
  const moods = (item.moods ?? []).slice(0, 2);

  return (
    <div
      ref={ref}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={(e) => finish(e, false)}
      onPointerCancel={(e) => finish(e, true)}
      onClickCapture={(e) => {
        if (!suppressClick.current) return;
        suppressClick.current = false;
        e.preventDefault();
        e.stopPropagation();
      }}
      // No dragging the cover picture or the links out of the card: the card itself moves.
      onDragStart={(e) => e.preventDefault()}
      className={cn(
        "relative aspect-square w-full touch-pan-y select-none overflow-hidden rounded-[2rem] border border-white/[0.08] bg-ink-900 shadow-2xl [-webkit-touch-callout:none]",
        className,
      )}
      style={{ ["--like" as string]: 0, ["--skip" as string]: 0 }}
      data-testid="swipe-card"
      data-beat={item.id}
    >
      <BeatCover path={item.cover_path} title={item.title} seed={item.id} className="absolute inset-0 h-full w-full" sizes="(max-width: 640px) 92vw, 440px" showTitle={false} priority />
      <div className="pointer-events-none absolute inset-0" style={{ backgroundImage: CARD_SHADE }} />

      {showMatch && (
        <span className="pointer-events-none absolute left-4 top-4 rounded-full bg-black/55 px-3 py-1 text-xs font-semibold text-white backdrop-blur-md" data-testid="match">
          {item.match}% match
        </span>
      )}

      {item.min_price_eur != null && (
        <span className="pointer-events-none absolute right-4 top-4 rounded-full bg-black/55 px-3 py-1 text-xs text-white backdrop-blur-md">
          <Price eur={item.min_price_eur} pln={item.min_price_pln} usd={item.min_price_usd} prefix="from" className="font-semibold" />
        </span>
      )}

      {/* Stamps that fade in while dragging. */}
      <span
        className="pointer-events-none absolute right-5 top-14 rotate-12 rounded-xl border-[3px] border-success px-3 py-1 font-display text-2xl font-black uppercase tracking-widest text-success"
        style={{ opacity: "var(--like)" }}
        aria-hidden
      >
        Like
      </span>
      <span
        className="pointer-events-none absolute left-5 top-14 -rotate-12 rounded-xl border-[3px] border-danger px-3 py-1 font-display text-2xl font-black uppercase tracking-widest text-danger"
        style={{ opacity: "var(--skip)" }}
        aria-hidden
      >
        Skip
      </span>

      <span
        className={cn(
          "pointer-events-none absolute left-1/2 top-1/2 grid h-16 w-16 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-black/45 text-white backdrop-blur-md transition-opacity duration-200",
          playing ? "opacity-0" : "opacity-100",
        )}
        aria-hidden
      >
        {playing ? <Pause className="h-7 w-7 fill-current" /> : <Play className="h-7 w-7 translate-x-[2px] fill-current" />}
      </span>

      <div className="absolute inset-x-0 bottom-0 p-5 sm:p-6">
        {reason && (
          <p className="mb-2 flex items-center gap-1.5 text-xs font-medium text-white/85" data-testid="reason">
            <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden /> {reason}
          </p>
        )}
        <h2 className="font-display text-[clamp(1.6rem,6vw,2.3rem)] font-extrabold leading-[1.02] tracking-[-0.03em] text-white">
          <Link href={`/beats/${item.slug}`} className="hover:underline" draggable={false}>
            {item.title}
          </Link>
        </h2>
        <p className="mt-1.5 flex items-center gap-1 text-sm text-white/80">
          <Link href={`/producers/${item.producer_username}`} className="truncate hover:underline" draggable={false}>
            {item.producer_name}
            {item.collaborator_name ? ` & ${item.collaborator_name}` : ""}
          </Link>
          {item.producer_verified && <BadgeCheck className="h-4 w-4 shrink-0 text-white" aria-label="Verified" />}
        </p>
        <ul className="mt-3 flex flex-wrap gap-1.5 font-mono text-[10.5px] uppercase tracking-wider text-white/90" aria-label="About this beat">
          {item.genre_name && <li className="rounded-full bg-white/15 px-2.5 py-1 backdrop-blur-md">{item.genre_name}</li>}
          <li className="rounded-full bg-white/15 px-2.5 py-1 backdrop-blur-md">{item.bpm} BPM</li>
          <li className="rounded-full bg-white/15 px-2.5 py-1 backdrop-blur-md">{keyName(item.key_note, item.key_mode)}</li>
          {moods.map((m) => (
            <li key={m} className="rounded-full bg-white/15 px-2.5 py-1 backdrop-blur-md">
              {moodLabel(m)}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
