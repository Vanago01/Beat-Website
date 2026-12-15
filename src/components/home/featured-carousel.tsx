"use client";

import { memo, useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { coverUrl } from "@/lib/storage";
import { cn } from "@/lib/utils";
import type { BeatCard } from "@/lib/types";
import { FeaturedBeat } from "./featured-beat";
import { HeroTilt } from "./hero-motion";

const FALLBACK_GLOW =
  "radial-gradient(circle at 30% 30%, color-mix(in oklab, var(--color-accent) 70%, transparent), transparent 60%), radial-gradient(circle at 70% 70%, color-mix(in oklab, var(--color-electric) 50%, transparent), transparent 60%)";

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

function cardStyle(p: Pose, o: number) {
  return {
    transform: `translateX(${(p.x * 100).toFixed(2)}%) rotateY(${p.ry.toFixed(2)}deg) scale(${p.s.toFixed(4)})`,
    zIndex: Math.round(50 - Math.abs(o) * 10),
    opacity: p.a.toFixed(3),
  };
}

// The ring moves like a spring that just stops at its place: it starts gently, never
// overshoots, and a new turn asked for mid-way carries on from the speed it has.
const SPRING = 7.5;

const TILT_EASE = "transform 0.8s var(--ease-out-expo)";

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

  const stage = useRef<HTMLDivElement>(null);
  const cards = useRef<(HTMLDivElement | null)[]>([]);
  const shades = useRef<(HTMLDivElement | null)[]>([]);
  // The ring's turn: whole numbers when at rest, fractions while turning. It is not bound to
  // 0..m-1, so going round and round keeps counting.
  const rotation = useRef(0);
  const target = useRef(0);
  const raf = useRef(0);
  const speed = useRef(0);
  const moving = useRef(false);
  // Where React draws the cards; while turning they are moved directly, frame by frame.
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

  const draw = useCallback(
    (r: number) => {
      rotation.current = r;
      for (let i = 0; i < m; i++) {
        const o = around(i, r, m);
        const p = pose(o, m);
        const el = cards.current[i];
        if (el) Object.assign(el.style, cardStyle(p, o));
        const shade = shades.current[i];
        if (shade) shade.style.opacity = p.dim.toFixed(3);
      }
      const f = ((Math.round(r) % m) + m) % m;
      if (f !== frontRef.current) {
        frontRef.current = f;
        setFront(f);
        lean();
      }
    },
    [m, lean],
  );

  /** Stop where the ring is (a finger took hold of it). */
  const hold = useCallback(() => {
    cancelAnimationFrame(raf.current);
    moving.current = false;
    speed.current = 0;
  }, []);

  /** Turn to `to` (a whole number), starting at `withSpeed` places a second if given. */
  const turnTo = useCallback(
    (to: number, withSpeed?: number) => {
      target.current = to;
      if (withSpeed !== undefined) speed.current = withSpeed;
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
        hold();
        draw(to);
        setSettled(to);
        return;
      }
      if (moving.current) return;
      moving.current = true;
      let last = performance.now();
      const step = (now: number) => {
        const dt = Math.min(0.064, Math.max(0, (now - last) / 1000));
        last = now;
        // One step of a critically damped spring, worked out exactly (steady at any frame rate).
        const goal = target.current;
        const x0 = rotation.current - goal;
        const v0 = speed.current;
        const fade = Math.exp(-SPRING * dt);
        const x = (x0 + (v0 + SPRING * x0) * dt) * fade;
        const v = (v0 - SPRING * (v0 + SPRING * x0) * dt) * fade;
        if (Math.abs(x) < 0.0005 && Math.abs(v) < 0.005) {
          hold();
          draw(goal);
          setSettled(goal);
          return;
        }
        speed.current = v;
        draw(goal + x);
        raf.current = requestAnimationFrame(step);
      };
      raf.current = requestAnimationFrame(step);
    },
    [draw, hold],
  );

  useEffect(() => () => cancelAnimationFrame(raf.current), []);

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
      if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(e.clientY - s.y)) return;
      s.moving = true;
      hold();
      s.from = s.r = rotation.current;
      s.at = performance.now();
      s.x = e.clientX;
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }
    // The ring follows the finger (a card's width of dragging is a little over one place);
    // its speed is kept for the let-go.
    const r = s.from - dx / (s.width * 0.8);
    const now = performance.now();
    const dt = (now - s.at) / 1000;
    if (dt > 0) s.v = 0.7 * ((r - s.r) / dt) + 0.3 * s.v;
    s.r = r;
    s.at = now;
    draw(r);
  };
  const onPointerEnd = (e: PointerEvent<HTMLDivElement>) => {
    const s = swipe.current;
    if (!s || s.id !== e.pointerId) return;
    swipe.current = null;
    if (!s.moving) return;
    swiped.current = true;
    setTimeout(() => (swiped.current = false), 0);
    // Settle where the ring was heading: a quarter of the way, or a flick, is enough to go on to
    // the next card; never more than two away.
    const v = performance.now() - s.at > 100 ? 0 : s.v;
    const moved = rotation.current - s.from;
    const flick = Math.abs(v) > 1 && Math.abs(moved) > 0.04;
    const start = Math.round(s.from);
    let to = Math.round(rotation.current + v * 0.2);
    if (to === start && (flick || Math.abs(moved) > 0.25)) to = start + Math.sign(flick ? v : moved);
    turnTo(Math.max(start - 2, Math.min(start + 2, to)), v);
  };

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget) return;
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      go(e.key === "ArrowRight" ? 1 : -1);
    }
  };

  const frontBeat = front % n;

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
      <div className="absolute -inset-10 -z-10" aria-hidden>
        {beats.map((b, i) => {
          const art = coverUrl(b.cover_path);
          return (
            <div
              key={b.id}
              className={cn(
                "absolute inset-0 rounded-full blur-3xl transition-opacity duration-700",
                i === frontBeat ? "animate-glow opacity-70" : "opacity-0",
              )}
              style={{ background: art ? `url(${art}) center/cover` : FALLBACK_GLOW }}
            />
          );
        })}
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
        className="group/ring relative mx-auto grid w-[min(400px,calc(100%_-_64px))] touch-pan-y items-center outline-none [perspective:1400px] lg:w-[min(400px,calc(100%_-_96px))]"
      >
        {ring.map((b, i) => {
          const o = around(i, settled, m);
          const p = pose(o, m);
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
              style={cardStyle(p, o)}
            >
              {/* Solid underneath the card's glass, so the cards behind never show through it
                  (and nothing behind it needs blurring while the ring turns). */}
              <div
                ref={(el) => {
                  tilts.current[i] = el;
                }}
                inert={isFront ? undefined : true}
                className="rounded-[2rem] bg-ink-850 [&_.glass-strong]:[-webkit-backdrop-filter:none] [&_.glass-strong]:[backdrop-filter:none]"
                style={{ transition: TILT_EASE }}
              >
                <Card beat={b} queue={queue} label={label} glow={false} priority={i === 0} eager={Math.abs(around(i, front, m)) <= 2} />
              </div>
              {/* Darkens the cards behind; a click on one brings it to the front. */}
              <div
                ref={(el) => {
                  shades.current[i] = el;
                }}
                onClick={isFront ? undefined : () => bring(i)}
                className={cn("absolute inset-0 rounded-[2rem] bg-black", isFront ? "pointer-events-none" : "cursor-pointer")}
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
                "pointer-events-auto absolute top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-ink-950/75 text-white shadow-[0_8px_24px_-8px_#000] ring-1 ring-white/10 backdrop-blur-md transition hover:bg-ink-900 active:scale-95",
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
