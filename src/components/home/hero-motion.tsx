"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { formatCompact } from "@/lib/format";

const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const opacityOf = (el: Element) => parseFloat(getComputedStyle(el).opacity);

/**
 * A hero figure that counts up from 0 once it is on screen and its block has faded in (the nearest `[data-reveal]`).
 * If the figure is already on screen when the page wakes up (a slow phone), or motion is
 * turned down, it just shows the number: it never jumps back to 0 in front of someone.
 * Screen readers get the final number only.
 */
export function CountUp({ value, duration = 1400 }: { value: number; duration?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [shown, setShown] = useState(value);
  const final = formatCompact(value);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || value <= 0 || reducedMotion()) return;
    const reveal = el.closest("[data-reveal]") ?? el;
    if (opacityOf(reveal) > 0.05) return;
    setShown(0);
    let raf = 0;
    let start = 0;
    const tick = (t: number) => {
      if (!start) {
        // Wait for the block to start fading in.
        if (opacityOf(reveal) < 0.05) {
          raf = requestAnimationFrame(tick);
          return;
        }
        start = t;
      }
      const p = Math.min(1, (t - start) / duration);
      setShown(Math.round(value * (1 - Math.pow(1 - p, 4))));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    // Count only once the figures are on screen (on a short window they sit below the fold).
    const io = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return;
      io.disconnect();
      raf = requestAnimationFrame(tick);
    });
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [value, duration]);

  return (
    <span ref={ref} className="inline-block tabular-nums" style={{ minWidth: `${final.length}ch` }}>
      <span aria-hidden>{formatCompact(shown)}</span>
      <span className="sr-only">{final}</span>
    </span>
  );
}

/**
 * Tilts its contents a few degrees towards the mouse while it moves over the hero, for depth.
 * Only with a mouse or trackpad, and not when motion is turned down.
 */
export function HeroTilt({ children, className }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || reducedMotion() || !matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    const area = el.closest("section") ?? el;
    let raf = 0;
    const move = (e: PointerEvent) => {
      const r = area.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        el.style.transform = `perspective(1100px) rotateY(${(x * 10).toFixed(2)}deg) rotateX(${(-y * 8).toFixed(2)}deg) translate3d(${(x * 12).toFixed(1)}px, ${(y * 10).toFixed(1)}px, 0)`;
      });
    };
    const leave = () => {
      cancelAnimationFrame(raf);
      el.style.transform = "";
    };
    area.addEventListener("pointermove", move);
    area.addEventListener("pointerleave", leave);
    return () => {
      cancelAnimationFrame(raf);
      area.removeEventListener("pointermove", move);
      area.removeEventListener("pointerleave", leave);
    };
  }, []);

  return (
    <div ref={ref} className={className} style={{ transition: "transform 0.8s var(--ease-out-expo)" }}>
      {children}
    </div>
  );
}
