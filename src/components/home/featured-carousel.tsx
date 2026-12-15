"use client";

import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { coverUrl } from "@/lib/storage";
import { cn } from "@/lib/utils";
import type { BeatCard } from "@/lib/types";
import { FeaturedBeat } from "./featured-beat";
import { HeroTilt } from "./hero-motion";

// The row is drawn in a frame larger than the cards (room for their shadows), and that frame
// fades out towards its edges, so a shadow is never cut off in a straight line.
const FRAME_FADE = [
  "linear-gradient(to right, transparent, #000 40px, #000 calc(100% - 40px), transparent)",
  "linear-gradient(to bottom, transparent, #000 32px, #000 calc(100% - 64px), transparent)",
].join(", ");

const FALLBACK_GLOW =
  "radial-gradient(circle at 30% 30%, color-mix(in oklab, var(--color-accent) 70%, transparent), transparent 60%), radial-gradient(circle at 70% 70%, color-mix(in oklab, var(--color-electric) 50%, transparent), transparent 60%)";

/**
 * The hero's featured beats as cards side by side, one in view at a time: swipe or scroll
 * sideways (touch, trackpad, Shift + wheel), use the arrows or the dots under them, or the
 * arrow keys once the row has focus. The glow behind follows the card in view.
 */
export function FeaturedCarousel({ beats, queue, label }: { beats: BeatCard[]; queue: BeatCard[]; label: string }) {
  const track = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const many = beats.length > 1;

  // Which card is in view: the one nearest the start of the row.
  useEffect(() => {
    const el = track.current;
    if (!el || !many) return;
    let raf = 0;
    const update = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const slide = el.firstElementChild as HTMLElement | null;
        if (!slide) return;
        const step = slide.offsetWidth + parseFloat(getComputedStyle(el).columnGap || "0");
        setActive(Math.max(0, Math.min(beats.length - 1, Math.round(el.scrollLeft / step))));
      });
    };
    el.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      cancelAnimationFrame(raf);
      el.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [beats.length, many]);

  const go = useCallback((index: number) => {
    const el = track.current;
    const slide = el?.firstElementChild as HTMLElement | null;
    if (!el || !slide) return;
    const step = slide.offsetWidth + parseFloat(getComputedStyle(el).columnGap || "0");
    const smooth = !matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollTo({ left: index * step, behavior: smooth ? "smooth" : "auto" });
  }, []);

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget) return;
    if (e.key === "ArrowRight" && active < beats.length - 1) {
      e.preventDefault();
      go(active + 1);
    } else if (e.key === "ArrowLeft" && active > 0) {
      e.preventDefault();
      go(active - 1);
    }
  };

  return (
    <section aria-roledescription="carousel" aria-label="Featured beats" className="relative">
      {/* The glow from the artwork of the card in view; it fades over to the next one. */}
      <div className="absolute -inset-10 -z-10" aria-hidden>
        {beats.map((b, i) => {
          const art = coverUrl(b.cover_path);
          return (
            <div
              key={b.id}
              className={cn(
                "absolute inset-0 rounded-full blur-3xl transition-opacity duration-700",
                i === active ? "animate-glow opacity-70" : "opacity-0",
              )}
              style={{ background: art ? `url(${art}) center/cover` : FALLBACK_GLOW }}
            />
          );
        })}
      </div>

      <HeroTilt>
        {/* The gap between cards is twice the frame's side margin: only one card is in view. */}
        <div
          ref={track}
          tabIndex={many ? 0 : -1}
          onKeyDown={onKey}
          aria-label={many ? "Featured beats: use the arrow keys to move between them" : undefined}
          className="group/track no-scrollbar -mx-10 -mb-16 -mt-8 flex snap-x snap-mandatory gap-20 overflow-x-auto overscroll-x-contain scroll-px-10 px-10 pb-16 pt-8 outline-none"
          style={{ maskImage: FRAME_FADE, WebkitMaskImage: FRAME_FADE, maskComposite: "intersect", WebkitMaskComposite: "source-in" }}
        >
          {beats.map((b, i) => (
            <div
              key={b.id}
              role="group"
              aria-roledescription="slide"
              aria-label={`${i + 1} of ${beats.length}: ${b.title}`}
              aria-hidden={many && i !== active ? true : undefined}
              inert={many && i !== active ? true : undefined}
              className={cn(
                "w-full shrink-0 snap-start snap-always rounded-[2rem]",
                // Keyboard focus on the row shows on the card in view (the frame's edges are faded out).
                i === active && "group-focus-visible/track:ring-2 group-focus-visible/track:ring-accent/60",
              )}
            >
              <FeaturedBeat beat={b} queue={queue} label={label} glow={false} priority={i === 0} eager={i <= active + 1} />
            </div>
          ))}
        </div>
      </HeroTilt>

      {many && (
        // Above the row's faded frame, which reaches down behind it.
        <div className="relative z-10 mt-4 flex items-center justify-center gap-4">
          <button
            type="button"
            onClick={() => go(active - 1)}
            disabled={active === 0}
            aria-label="Previous featured beat"
            className="grid h-9 w-9 place-items-center rounded-full bg-white/[0.06] text-ink-100 transition hover:bg-white/[0.12] hover:text-white disabled:pointer-events-none disabled:opacity-30"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <div className="flex items-center gap-2">
            {beats.map((b, i) => (
              <button
                key={b.id}
                type="button"
                onClick={() => go(i)}
                aria-label={`Show ${b.title}`}
                aria-current={i === active ? "true" : undefined}
                className="grid h-6 place-items-center px-0.5"
              >
                <span
                  className={cn(
                    "block h-1.5 rounded-full transition-all duration-300",
                    i === active ? "w-5 bg-white" : "w-1.5 bg-white/30 hover:bg-white/60",
                  )}
                />
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => go(active + 1)}
            disabled={active === beats.length - 1}
            aria-label="Next featured beat"
            className="grid h-9 w-9 place-items-center rounded-full bg-white/[0.06] text-ink-100 transition hover:bg-white/[0.12] hover:text-white disabled:pointer-events-none disabled:opacity-30"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>
      )}
    </section>
  );
}
