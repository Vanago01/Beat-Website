"use client";

import { memo, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent, type PointerEvent } from "react";
import { getImageProps } from "next/image";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { stillCoverUrl } from "@/lib/storage";
import { cn } from "@/lib/utils";
import type { BeatCard } from "@/lib/types";
import { FeaturedBeat } from "./featured-beat";
import { HeroTilt } from "./hero-motion";

const FALLBACK_GLOW =
  "radial-gradient(circle at 30% 30%, color-mix(in oklab, var(--color-accent) 70%, transparent), transparent 60%), radial-gradient(circle at 70% 70%, color-mix(in oklab, var(--color-electric) 50%, transparent), transparent 60%)";

// Beats without artwork glow in the site's colours, fading out round the edges.
const FALLBACK_MASK = "radial-gradient(closest-side, #000 40%, transparent)";

/** How opaque the glow is from its middle (0) out to its edge (1): round, with a long soft fade. */
const GLOW_FADE: [number, number][] = [
  [0.4, 1],
  [0.5, 0.94],
  [0.6, 0.84],
  [0.7, 0.65],
  [0.77, 0.5],
  [0.85, 0.3],
  [0.92, 0.14],
  [1, 0],
];

/**
 * The artwork of one beat as the glow behind the ring: a few pixels of its colour, enlarged
 * smoothly and faded out round the edges, drawn once into a tiny canvas that the browser
 * stretches. It looks like a heavy blur, but there is nothing to blur again on any frame while
 * the cards move over it.
 */
const Glow = memo(function Glow({ path, on }: { path?: string | null; on: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const art = stillCoverUrl(path);
  const src = art ? getImageProps({ src: art, alt: "", width: 16, height: 16 }).props.src : null;

  useEffect(() => {
    const el = canvas.current;
    if (!el || !src) return;
    let gone = false;
    const img = new Image();
    img.onload = () => {
      const ctx = el.getContext("2d");
      if (gone || !ctx) return;
      const resize = (from: CanvasImageSource, size: number) => {
        const c = document.createElement("canvas");
        c.width = c.height = size;
        const x = c.getContext("2d");
        if (x) {
          x.imageSmoothingQuality = "high";
          x.drawImage(from, 0, 0, size, size);
        }
        return c;
      };
      // Down to a few pixels in halves (each one an even average), then up again in steps.
      let small: CanvasImageSource = img;
      for (const size of [16, 8, 4]) small = resize(small, size);
      const soft = resize(small, 12);
      const { width: w, height: h } = el;
      ctx.clearRect(0, 0, w, h);
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(soft, (w - h) / 2, 0, h, h);
      ctx.globalCompositeOperation = "destination-in";
      ctx.setTransform(w / 2, 0, 0, h / 2, w / 2, h / 2);
      const fade = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      for (const [at, a] of GLOW_FADE) fade.addColorStop(at, `rgba(0,0,0,${a})`);
      ctx.fillStyle = fade;
      ctx.fillRect(-1, -1, 2, 2);
    };
    img.src = src;
    return () => {
      gone = true;
    };
  }, [src]);

  // The fade from one beat's glow to the next is on the outside, the slow pulse on the inside,
  // so neither cuts the other short. Only the glow that shows pulses (and the one fading out, until
  // it is gone), all in step: they count from the same moment.
  const [pulsing, setPulsing] = useState(on);
  if (on && !pulsing) setPulsing(true);
  const pulse = useRef<HTMLDivElement>(null);
  const first = useRef(on);
  useEffect(() => {
    if (on) {
      const beat = pulse.current?.getAnimations({ subtree: true }).find((a) => "animationName" in a);
      if (beat && !first.current) beat.startTime = 0;
      return;
    }
    first.current = false;
    const t = setTimeout(() => setPulsing(false), 1500);
    return () => clearTimeout(t);
  }, [on]);
  const beating = pulsing ? "animate-glow" : "";
  return (
    <div ref={pulse} className={cn("absolute inset-0 transition-opacity duration-700", on ? "opacity-100" : "opacity-0")}>
      {src ? (
        <canvas ref={canvas} width={64} height={96} className={cn("h-full w-full", beating)} />
      ) : (
        <div className={cn("h-full w-full", beating)} style={{ background: FALLBACK_GLOW, maskImage: FALLBACK_MASK, WebkitMaskImage: FALLBACK_MASK }} />
      )}
    </div>
  );
});

/** Where a card sits on the ring: sideways shift (in card widths), size, turn, darkening, opacity. */
type Pose = { x: number; s: number; ry: number; dim: number; a: number };

// The card in front, then one and two places to either side. Further round, the cards are at
// the back of the ring: hidden, straight behind the front card.
const POSES: Pose[] = [
  { x: 0, s: 1, ry: 0, dim: 0, a: 1 },
  { x: 0.2, s: 0.84, ry: 14, dim: 0.5, a: 1 },
  { x: 0.36, s: 0.7, ry: 24, dim: 0.72, a: 1 },
];
const BACK: Pose = { x: 0, s: 0.56, ry: 0, dim: 0.9, a: 0 };

// On its way between the front and the first place to the side, a card swings out sideways
// (most at halfway, by this many card widths), so the card going back and the card coming
// forward are side by side, not on top of each other, at the moment they change places.
const SWING = 0.36;

/** How far card `i` is from the front, going round a ring of `m` cards: -m/2 up to m/2. */
function around(i: number, rotation: number, m: number) {
  const d = (((i - rotation) % m) + m) % m;
  return d >= m / 2 ? d - m : d;
}

/** The pose `o` places from the front (fractions while turning) on a ring of `m` cards. */
function pose(o: number, m: number): Pose {
  const d = Math.abs(o);
  const back = Math.min(m / 2, 3);
  const stops: [number, Pose][] = POSES.map((p, i): [number, Pose] => [i, p]).filter(([i]) => i < back);
  stops.push([back, BACK]);
  let p = BACK;
  for (let k = 1; k < stops.length; k++) {
    const [d0, p0] = stops[k - 1];
    const [d1, p1] = stops[k];
    if (d <= d1) {
      const t = (d - d0) / (d1 - d0);
      const mix = (a: number, b: number) => a + (b - a) * t;
      p = { x: mix(p0.x, p1.x), s: mix(p0.s, p1.s), ry: mix(p0.ry, p1.ry), dim: mix(p0.dim, p1.dim), a: mix(p0.a, p1.a) };
      break;
    }
  }
  if (d < 1) p = { ...p, x: p.x + SWING * Math.sin(Math.PI * d) };
  const side = Math.sign(o);
  return { ...p, x: p.x * side, ry: p.ry * side };
}

/**
 * On touch screens the cards stay flat: only a sliver of the ones behind shows there, and Safari
 * sorts turned cards by depth, so they can cut into the one in front as they pass.
 */
const TOUCH = "(hover: none), (pointer: coarse)";
const onTouchChange = (changed: () => void) => {
  const mq = matchMedia(TOUCH);
  mq.addEventListener("change", changed);
  return () => mq.removeEventListener("change", changed);
};

function cardStyle(p: Pose, z: number, flat: boolean) {
  return {
    transform: `translateX(${(p.x * 100).toFixed(2)}%) ${flat ? "" : `rotateY(${p.ry.toFixed(2)}deg) `}scale(${p.s.toFixed(4)})`,
    zIndex: z,
    opacity: p.a.toFixed(3),
  };
}

/**
 * Which card is on top of which: the nearer the front, the higher. Only the order counts, so it
 * changes just when two cards pass each other (a few times a turn), not on every frame; each
 * change makes the browser sort the whole page's layers again.
 */
function layering(rotation: number, m: number) {
  const far = Array.from({ length: m }, (_, i) => Math.abs(around(i, rotation, m)));
  const order = far.map((_, i) => i).sort((a, b) => far[a] - far[b] || a - b);
  const z: number[] = [];
  order.forEach((i, rank) => (z[i] = 50 - rank));
  return z;
}

// The ring moves like a spring that just stops at its place: it starts gently, never
// overshoots, and a new turn asked for mid-way carries on from the speed it has.
const SPRING = 7.5;

/** A critically damped spring `t` seconds on: how far from its place (x) and how fast (v). */
function springAt(x0: number, v0: number, t: number) {
  const fade = Math.exp(-SPRING * t);
  return { x: (x0 + (v0 + SPRING * x0) * t) * fade, v: (v0 - SPRING * (v0 + SPRING * x0) * t) * fade };
}

const TILT_EASE = "transform 0.8s var(--ease-out-expo)";

// How far the ring turns for a card's width of dragging. The card in front swings out faster than
// the ring turns, and at this rate it stays under the finger until it makes way for the next one.
const DRAG = 0.82;

// The cards' contents are drawn again only when what they show changes, not on every turn.
const Card = memo(FeaturedBeat);

/** How long each beat stays in front while the ring turns by itself. */
const AUTO_TURN_MS = 5000;

/**
 * The hero's featured beats on a ring: one card in front, the next ones smaller and darker
 * behind it on either side, going round without an end. Move with the arrows beside the card,
 * a swipe (touch) or sideways scroll (trackpad), a click on a card behind, the dots, or the
 * arrow keys once the ring has focus. Until then it turns by itself. The card in front leans
 * towards the mouse; the glow behind follows it.
 */
export function FeaturedCarousel({ beats, queue, label }: { beats: BeatCard[]; queue: BeatCard[]; label: string }) {
  const n = beats.length;
  const many = n > 1;
  // Two beats alone make no ring: they are drawn twice, so there is a card on each side.
  const ring = useMemo(() => (n === 2 ? [...beats, ...beats] : beats), [beats, n]);
  const m = ring.length;
  const flat = useSyncExternalStore(onTouchChange, () => matchMedia(TOUCH).matches, () => false);

  const stage = useRef<HTMLDivElement>(null);
  const cards = useRef<(HTMLDivElement | null)[]>([]);
  const shades = useRef<(HTMLDivElement | null)[]>([]);
  // What was last written to each card and its shade.
  const written = useRef<{ transform: string; zIndex: number; opacity: string; dim: string }[]>([]);
  // The ring's turn: whole numbers when at rest, fractions while turning. It is not bound to
  // 0..m-1, so going round and round keeps counting.
  const rotation = useRef(0);
  const target = useRef(0);
  // Where React draws the cards: where the ring last came to rest.
  const [settled, setSettled] = useState(0);
  const [front, setFront] = useState(0);
  const frontRef = useRef(0);

  // Only the card in front leans towards the mouse; the cards behind stay where they are.
  const section = useRef<HTMLElement>(null);
  const tilts = useRef<(HTMLDivElement | null)[]>([]);
  const mouse = useRef<{ x: number; y: number } | null>(null);
  const lean = useCallback(() => {
    const at = mouse.current;
    tilts.current.forEach((el, i) => {
      if (!el) return;
      el.style.transform =
        at && i === frontRef.current
          ? `perspective(1100px) rotateY(${(at.x * 10).toFixed(2)}deg) rotateX(${(-at.y * 8).toFixed(2)}deg) translate3d(${(at.x * 12).toFixed(1)}px, ${(at.y * 10).toFixed(1)}px, 0)`
          : "";
    });
  }, []);

  useEffect(() => {
    const el = section.current;
    if (!el || !many || matchMedia("(prefers-reduced-motion: reduce)").matches || !matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    let frame = 0;
    const move = (e: globalThis.PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const r = el.getBoundingClientRect();
      mouse.current = { x: (e.clientX - r.left) / r.width - 0.5, y: (e.clientY - r.top) / r.height - 0.5 };
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(lean);
    };
    const leave = () => {
      cancelAnimationFrame(frame);
      mouse.current = null;
      lean();
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerleave", leave);
    return () => {
      cancelAnimationFrame(frame);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerleave", leave);
    };
  }, [many, lean]);

  /**
   * The card in front at turn `r` takes over (the glow, the dots, the lean). Called as a turn
   * starts, for the card it is going to: half-way through, the page redrawing would cost a frame.
   */
  const face = useCallback(
    (r: number) => {
      const f = ((Math.round(r) % m) + m) % m;
      if (f === frontRef.current) return;
      frontRef.current = f;
      setFront(f);
      lean();
    },
    [m, lean],
  );

  /** Stack the cards as they are at turn `r`; only a changed order is written. */
  const stack = useCallback(
    (r: number) => {
      const z = layering(r, m);
      for (let i = 0; i < m; i++) {
        const el = cards.current[i];
        const was = (written.current[i] ||= { transform: "", zIndex: -1, opacity: "", dim: "" });
        if (el && was.zIndex !== z[i]) el.style.zIndex = String((was.zIndex = z[i]));
      }
    },
    [m],
  );

  /** Put the cards where they are at turn `r`, straight away (under a finger, or when a turn ends). */
  const draw = useCallback(
    (r: number) => {
      for (let i = 0; i < m; i++) {
        const p = pose(around(i, r, m), m);
        // Only what changed is written: an unchanged opacity costs the browser nothing.
        const next = cardStyle(p, 0, flat);
        const dim = p.dim.toFixed(3);
        const was = (written.current[i] ||= { transform: "", zIndex: -1, opacity: "", dim: "" });
        const el = cards.current[i];
        if (el) {
          if (was.transform !== next.transform) el.style.transform = was.transform = next.transform;
          if (was.opacity !== next.opacity) el.style.opacity = was.opacity = next.opacity;
        }
        const shade = shades.current[i];
        if (shade && was.dim !== dim) shade.style.opacity = was.dim = dim;
      }
      stack(r);
      rotation.current = r;
    },
    [m, stack, flat],
  );

  // The turn under way. Its path is worked out when it starts and handed to the browser, which
  // moves the cards itself: that stays smooth even while the page is busy with something else,
  // and the page does not have to be redrawn on every frame.
  const motion = useRef<{ anims: Animation[]; x0: number; v0: number; goal: number; seconds: number } | null>(null);
  const dragFrame = useRef(0);
  // The next change of which card is on top while a turn is under way.
  const passing = useRef(0);

  /** How far into the turn under way the browser is, in seconds. */
  const elapsed = () => {
    const t = motion.current?.anims[0]?.currentTime;
    return typeof t === "number" ? t / 1000 : 0;
  };

  /** End the turn under way: the cards stay exactly where it put them. */
  const finish = useCallback(() => {
    const mo = motion.current;
    if (!mo) return;
    clearTimeout(passing.current);
    motion.current = null;
    draw(mo.goal);
    mo.anims.forEach((a) => a.cancel());
    setSettled(mo.goal);
  }, [draw]);

  /**
   * Stop the turn under way where it is (`ahead` seconds on, for a new path that starts showing
   * on the next frame), and say where that is and how fast the ring was going.
   */
  const hold = useCallback(
    (ahead = 0) => {
      clearTimeout(passing.current);
      const mo = motion.current;
      if (!mo) return { r: rotation.current, v: 0 };
      const t = Math.min(mo.seconds, elapsed() + ahead);
      const { x, v } = springAt(mo.x0, mo.v0, t);
      motion.current = null;
      // The cards are put where the turn has got to before it is taken away, so nothing jumps.
      draw(mo.goal + x);
      mo.anims.forEach((a) => a.cancel());
      return { r: mo.goal + x, v };
    },
    [draw],
  );

  /** Turn to `to` (a whole number), starting at `withSpeed` places a second if given. */
  const turnTo = useCallback(
    (to: number, withSpeed?: number) => {
      target.current = to;
      // On from wherever the ring is and as fast as it is going, so a second click mid-turn
      // carries straight on.
      const now = hold(1 / 60);
      const x0 = now.r - to;
      let v0 = withSpeed ?? now.v;
      // Never so fast towards its place that it would shoot past it and have to come back.
      if (v0 * x0 < 0) v0 = Math.sign(v0) * Math.min(Math.abs(v0), SPRING * Math.abs(x0));
      let seconds = 0;
      while (seconds < 4) {
        const { x, v } = springAt(x0, v0, seconds);
        if (Math.abs(x) < 0.0005 && Math.abs(v) < 0.005) break;
        seconds += 1 / 120;
      }
      if (seconds === 0 || matchMedia("(prefers-reduced-motion: reduce)").matches) {
        draw(to);
        face(to);
        setSettled(to);
        return;
      }
      // The path, 60 points a second; the browser goes evenly from one to the next.
      const points = Math.max(2, Math.ceil(seconds * 60));
      const cardPath: Keyframe[][] = Array.from({ length: m }, () => []);
      const shadePath: Keyframe[][] = Array.from({ length: m }, () => []);
      // The moments two cards pass each other, when the order they are stacked in changes.
      const passes: { at: number; r: number }[] = [];
      let order = layering(now.r, m).join();
      for (let k = 0; k <= points; k++) {
        const r = k === points ? to : to + springAt(x0, v0, (k / points) * seconds).x;
        const next = layering(r, m).join();
        if (next !== order) passes.push({ at: (k / points) * seconds, r });
        order = next;
        for (let i = 0; i < m; i++) {
          const p = pose(around(i, r, m), m);
          const { transform, opacity } = cardStyle(p, 0, flat);
          cardPath[i].push({ transform, opacity });
          shadePath[i].push({ opacity: p.dim.toFixed(3) });
        }
      }
      const timing: KeyframeAnimationOptions = { duration: seconds * 1000, fill: "forwards" };
      const anims: Animation[] = [];
      for (let i = 0; i < m; i++) {
        const el = cards.current[i];
        const shade = shades.current[i];
        if (el) anims.push(el.animate(cardPath[i], timing));
        if (shade) anims.push(shade.animate(shadePath[i], timing));
      }
      const mo = { anims, x0, v0, goal: to, seconds };
      motion.current = mo;
      face(to);
      // Nothing runs on each frame meanwhile; the page only steps in when two cards pass.
      const pass = () => {
        const next = passes.shift();
        if (!next) return;
        passing.current = window.setTimeout(() => {
          if (motion.current !== mo) return;
          stack(next.r);
          pass();
        }, Math.max(0, (next.at - elapsed()) * 1000));
      };
      pass();
      anims[0]?.finished.then(
        () => motion.current === mo && finish(),
        () => {},
      );
    },
    [m, flat, hold, draw, stack, face, finish],
  );

  useEffect(
    () => () => {
      clearTimeout(passing.current);
      cancelAnimationFrame(dragFrame.current);
      motion.current?.anims.forEach((a) => a.cancel());
    },
    [],
  );

  /** Turn by a number of places (negative: back), on from wherever the ring is heading. */
  const go = useCallback((by: number) => turnTo(target.current + by), [turnTo]);
  /** Bring card `i` of the ring to the front, the short way round. */
  const bring = useCallback((i: number) => turnTo(target.current + around(i, target.current, m)), [turnTo, m]);
  /** Bring beat `b` to the front: the nearer of its cards when it is drawn twice. */
  const show = (b: number) => {
    let best = b;
    for (let i = b; i < m; i += n) if (Math.abs(around(i, target.current, m)) < Math.abs(around(best, target.current, m))) best = i;
    bring(best);
  };

  // A swipe on a touch screen: the ring follows the finger, then settles on the nearest card,
  // or on the next one for a quick flick.
  const swipe = useRef<{ id: number; x: number; y: number; from: number; width: number; moving: boolean; at: number; r: number; v: number } | null>(null);
  const swiped = useRef(false);

  // The ring turns by itself every few seconds, until the visitor takes over: a click, tap,
  // swipe or key anywhere on it stops it for good. It waits while a mouse is over it, while
  // it is off screen or the tab is hidden, and never runs for visitors who turned motion off.
  const autoTurn = useRef(true);
  const hovering = useRef(false);
  const takeOver = useCallback(() => {
    autoTurn.current = false;
  }, []);

  useEffect(() => {
    const el = section.current;
    if (!el || !many || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let inView = true;
    const seen = new IntersectionObserver(([entry]) => (inView = entry.isIntersecting), { threshold: 0.4 });
    seen.observe(el);
    let waitingSince = performance.now();
    const tick = setInterval(() => {
      const now = performance.now();
      if (!autoTurn.current) return clearInterval(tick);
      if (hovering.current || !inView || document.hidden || swipe.current) waitingSince = now;
      else if (now - waitingSince >= AUTO_TURN_MS) {
        go(1);
        waitingSince = now;
      }
    }, 200);
    return () => {
      clearInterval(tick);
      seen.disconnect();
    };
  }, [go, many]);

  // Sideways scrolling on a trackpad turns the ring a place per gesture.
  useEffect(() => {
    const el = stage.current;
    if (!el || !many) return;
    let sum = 0;
    let quietUntil = 0;
    const wheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
      e.preventDefault();
      takeOver();
      const now = performance.now();
      if (now < quietUntil) {
        // The rest of the same gesture (and its momentum) does not turn it again.
        quietUntil = now + 160;
        return;
      }
      sum += e.deltaX;
      if (Math.abs(sum) > 40) {
        go(Math.sign(sum));
        sum = 0;
        quietUntil = now + 160;
      }
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [go, many, takeOver]);


  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (!many || e.pointerType === "mouse" || (e.target as Element).closest('[role="slider"]')) return;
    swipe.current = { id: e.pointerId, x: e.clientX, y: e.clientY, from: 0, width: e.currentTarget.offsetWidth, moving: false, at: 0, r: 0, v: 0 };
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const s = swipe.current;
    if (!s || s.id !== e.pointerId) return;
    const dx = e.clientX - s.x;
    if (!s.moving) {
      if (Math.abs(dx) < 6 || Math.abs(dx) < Math.abs(e.clientY - s.y)) return;
      s.moving = true;
      hold();
      s.from = s.r = rotation.current;
      s.at = e.timeStamp;
      s.x = e.clientX;
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }
    // The card follows the finger; the ring's speed is kept for the let-go. The cards are moved
    // once per frame, however many times the finger is reported in between.
    const r = s.from - (dx / s.width) * DRAG;
    const dt = (e.timeStamp - s.at) / 1000;
    if (dt > 0) s.v = 0.7 * ((r - s.r) / dt) + 0.3 * s.v;
    s.r = r;
    s.at = e.timeStamp;
    cancelAnimationFrame(dragFrame.current);
    dragFrame.current = requestAnimationFrame(() => draw(r));
  };
  const onPointerEnd = (e: PointerEvent<HTMLDivElement>) => {
    const s = swipe.current;
    if (!s || s.id !== e.pointerId) return;
    swipe.current = null;
    if (!s.moving) return;
    cancelAnimationFrame(dragFrame.current);
    draw(s.r);
    swiped.current = true;
    setTimeout(() => (swiped.current = false), 0);
    // Settle where the ring was heading: a fifth of the way, or a flick, is enough to go on to
    // the next card. One card per swipe, however quick.
    const v = e.timeStamp - s.at > 100 ? 0 : s.v;
    const moved = s.r - s.from;
    const flick = Math.abs(v) > 0.7 && Math.abs(moved) > 0.03;
    const start = Math.round(s.from);
    let to = Math.round(s.r + v * 0.2);
    if (to === start && (flick || Math.abs(moved) > 0.2)) to = start + Math.sign(flick ? v : moved);
    turnTo(Math.max(start - 1, Math.min(start + 1, to)), v);
  };

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget) return;
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      go(e.key === "ArrowRight" ? 1 : -1);
    }
  };

  const frontBeat = front % n;
  const z = layering(settled, m);

  if (!many) {
    return (
      <HeroTilt>
        <FeaturedBeat beat={beats[0]} queue={queue} label={label} />
      </HeroTilt>
    );
  }

  return (
    <section
      ref={section}
      aria-roledescription="carousel"
      aria-label="Featured beats"
      className="relative"
      onPointerDown={takeOver}
      onKeyDown={takeOver}
      onFocus={takeOver}
      onPointerEnter={(e) => {
        if (e.pointerType === "mouse") hovering.current = true;
      }}
      onPointerLeave={(e) => {
        if (e.pointerType === "mouse") hovering.current = false;
      }}
    >
      {/* The glow from the artwork of the card in front; it fades over to the next one. */}
      {/* Kept no bigger than it needs to be: its slow pulse is redrawn on every frame. */}
      <div className="pointer-events-none absolute -inset-32 -z-10" aria-hidden>
        {beats.map((b, i) => (
          <Glow key={b.id} path={b.cover_path} on={i === frontBeat} />
        ))}
      </div>

      {/* As wide as the card in front; the cards behind reach out past its sides. */}
      <div
        ref={stage}
        tabIndex={0}
        onKeyDown={onKey}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onClickCapture={(e) => {
          if (swiped.current) {
            e.preventDefault();
            e.stopPropagation();
          }
        }}
        onDragStart={(e) => e.preventDefault()}
        aria-label="Featured beats: use the arrow keys to turn"
        className="group/ring relative mx-auto grid w-[min(400px,calc(100%_-_64px))] touch-pan-y items-center outline-none [@media(hover:hover)_and_(pointer:fine)]:[perspective:1400px] lg:w-[min(400px,calc(100%_-_96px))]"
      >
        {/* The shadow under the card in front stays put; whichever card comes to the front lands
            on it (a shadow on every card would make each one much bigger to move). */}
        <div
          className="pointer-events-none absolute inset-x-[-12%] -bottom-24 h-72"
          style={{ background: "radial-gradient(closest-side, color-mix(in oklab, var(--color-shadow) 75%, transparent), transparent)" }}
          aria-hidden
        />
        {ring.map((b, i) => {
          const p = pose(around(i, settled, m), m);
          const isFront = i === front;
          return (
            <div
              key={`${b.id}-${i}`}
              ref={(el) => {
                cards.current[i] = el;
              }}
              role="group"
              aria-roledescription="slide"
              aria-label={`${(i % n) + 1} of ${n}: ${b.title}`}
              aria-hidden={isFront ? undefined : true}
              className={cn(
                "relative rounded-[2rem] [grid-area:1/1] will-change-transform",
                // Keyboard focus on the ring shows on the card in front.
                isFront && "group-focus-visible/ring:ring-2 group-focus-visible/ring:ring-accent/60",
              )}
              style={cardStyle(p, z[i], flat)}
            >
              {/* Solid underneath the card's glass, so the cards behind never show through it
                  (and nothing behind it needs blurring while the ring turns). */}
              <div
                ref={(el) => {
                  tilts.current[i] = el;
                }}
                inert={isFront ? undefined : true}
                className={cn(
                  // Its own layer (with a mouse), so leaning towards it never redraws the card.
                  "rounded-[2rem] bg-ink-850 [@media(hover:hover)_and_(pointer:fine)]:will-change-transform",
                  // Nothing inside a moving card is frosted (blurring what is behind it again on
                  // every frame is what made the turns stutter): the small labels on the artwork
                  // get a darker plain background instead, and the shadow is drawn once, below.
                  "[&_.glass-strong]:shadow-none [&_.glass-strong]:[-webkit-backdrop-filter:none] [&_.glass-strong]:[backdrop-filter:none]",
                  "[&_.glass]:bg-ink-900/80 [&_.glass]:[-webkit-backdrop-filter:none] [&_.glass]:[backdrop-filter:none]",
                )}
                style={{ transition: TILT_EASE }}
              >
                <Card beat={b} queue={queue} label={label} glow={false} priority={i === 0} eager />
              </div>
              {/* Darkens the cards behind; a click on one brings it to the front. */}
              <div
                ref={(el) => {
                  shades.current[i] = el;
                }}
                onClick={isFront ? undefined : () => bring(i)}
                className={cn("absolute inset-0 rounded-[2rem] bg-black will-change-[opacity]", isFront ? "pointer-events-none" : "cursor-pointer")}
                style={{ opacity: p.dim.toFixed(3) }}
              />
            </div>
          );
        })}

        {/* The arrows sit on the card's sides, level with the middle of the cover. */}
        <div className="pointer-events-none absolute inset-x-0 top-0 z-[60] aspect-square">
          {[
            { by: -1, name: "Previous featured beat", Icon: ChevronLeft, place: "left-0 -translate-x-1/2" },
            { by: 1, name: "Next featured beat", Icon: ChevronRight, place: "right-0 translate-x-1/2" },
          ].map(({ by, name, Icon, place }) => (
            <button
              key={by}
              type="button"
              onClick={() => go(by)}
              aria-label={name}
              className={cn(
                "pointer-events-auto absolute top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-ink-950/85 text-white shadow-[0_8px_24px_-8px_#000] ring-1 ring-white/10 transition hover:bg-ink-900 active:scale-95",
                place,
              )}
            >
              <Icon className="h-5 w-5" />
            </button>
          ))}
        </div>
      </div>

      <div className="relative z-10 mt-6 flex items-center justify-center gap-2">
        {beats.map((b, i) => (
          <button
            key={b.id}
            type="button"
            onClick={() => show(i)}
            aria-label={`Show ${b.title}`}
            aria-current={i === frontBeat ? "true" : undefined}
            className="grid h-6 place-items-center px-0.5"
          >
            <span
              className={cn(
                "block h-1.5 rounded-full transition-all duration-300",
                i === frontBeat ? "w-5 bg-white" : "w-1.5 bg-white/30 hover:bg-white/60",
              )}
            />
          </button>
        ))}
      </div>
    </section>
  );
}
