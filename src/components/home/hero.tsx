import Link from "next/link";
import Form from "next/form";
import { ArrowRight, Search, Shuffle } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { FeaturedCarousel } from "./featured-carousel";
import { CountUp } from "./hero-motion";
import type { BeatCard } from "@/lib/types";

const QUICK = [
  { label: "Dark trap", href: "/beats?genre=trap&mood=dark" },
  { label: "UK drill", href: "/beats?genre=drill" },
  { label: "R&B", href: "/beats?genre=rnb" },
  { label: "Afrobeat", href: "/beats?genre=afrobeat" },
  { label: "140–160 BPM", href: "/beats?bpm=140-160" },
  { label: "Free beats", href: "/beats?free=1" },
  { label: "Free VST plug-in", href: "/plugins/dlay" },
];

function HeroBackdrop() {
  // Deterministic decorative spectrum (pure SVG, no runtime randomness).
  const bars = Array.from({ length: 96 }, (_, i) => {
    const x = i / 95;
    const h = 0.18 + 0.82 * Math.abs(Math.sin(x * 9.3) * Math.cos(x * 3.1 + 1.2)) * (0.5 + 0.5 * Math.sin(x * Math.PI));
    return h;
  });
  return (
    <div className="pointer-events-none absolute inset-0 -z-10 animate-fade-in overflow-hidden" aria-hidden>
      {/* A horizon of the site's colours low in the hero, with the spectrum below as its skyline
          (in place of a round glow behind the headline), and grain over it so it isn't flat. */}
      <div className="hero-horizon absolute inset-x-0 bottom-0 h-[60%]" />
      <div className="hero-grain absolute inset-0" />
      <div className="absolute inset-0 opacity-[0.07] [background-image:linear-gradient(color-mix(in_oklab,var(--color-white)_60%,transparent)_1px,transparent_1px),linear-gradient(90deg,color-mix(in_oklab,var(--color-white)_60%,transparent)_1px,transparent_1px)] [background-size:64px_64px] [mask-image:radial-gradient(ellipse_at_center,black_20%,transparent_70%)]" />
      <svg viewBox="0 0 960 120" preserveAspectRatio="none" className="absolute inset-x-0 bottom-0 h-28 w-full opacity-[0.22]">
        <defs>
          <linearGradient id="hero-bars" x1="0" x2="1">
            <stop offset="0" style={{ stopColor: "var(--color-accent)" }} stopOpacity="0" />
            <stop offset="0.5" style={{ stopColor: "var(--color-accent-300)" }} />
            <stop offset="1" style={{ stopColor: "var(--color-electric)" }} stopOpacity="0" />
          </linearGradient>
        </defs>
        {bars.map((h, i) => (
          <rect key={i} x={i * 10 + 2} y={120 - h * 110} width="5" height={h * 110} rx="2.5" fill="url(#hero-bars)" />
        ))}
      </svg>
    </div>
  );
}

export function Hero({
  featured,
  queue,
  label,
  stats,
}: {
  /** The beats shown as cards in the hero, one at a time (empty: a placeholder). */
  featured: BeatCard[];
  queue: BeatCard[];
  label: string;
  stats: { beats: number; producers: number; plays: number };
}) {
  return (
    <section className="relative isolate overflow-hidden">
      <HeroBackdrop />
      {/* Things arrive one after another: the headline first, a short hold, then the rest. */}
      <div className="mx-auto grid max-w-[1400px] items-center gap-16 px-4 pb-24 pt-12 sm:px-6 md:pt-20 lg:grid-cols-[1.15fr_0.85fr] lg:gap-20 lg:px-8 lg:pb-36 lg:pt-24">
        <div>
          <h1 className="animate-fade-up font-display text-[clamp(3.4rem,10vw,8.4rem)] font-extrabold leading-[0.92] tracking-[-0.04em]">
            <span className="text-gradient">Find Your</span>
            <br />
            <span className="text-gradient">Sound</span>
            <span className="text-accent-gradient">.</span>
          </h1>
          <p className="mt-8 max-w-xl animate-fade-up text-lg leading-relaxed text-ink-200 [animation-delay:380ms] md:text-xl">
            Discover premium beats. Create without limits.
          </p>

          <Form action="/beats" className="mt-10 max-w-xl animate-fade-up [animation-delay:480ms]">
            <div className="glass flex items-center gap-2 rounded-full p-1.5 pl-5 shadow-[0_20px_60px_-25px_color-mix(in_oklab,var(--color-accent)_60%,transparent)] transition focus-within:border-accent/50 focus-within:ring-4 focus-within:ring-accent/15">
              <Search className="h-5 w-5 shrink-0 text-ink-300" />
              <input
                name="q"
                type="search"
                placeholder="Search beats, producers, moods…"
                className="h-12 w-full min-w-0 bg-transparent text-[15px] outline-none placeholder:text-ink-400"
                aria-label="Search beats"
              />
              <button type="submit" className="h-12 shrink-0 rounded-full bg-white px-6 text-sm font-semibold text-ink-950 transition hover:bg-ink-100">
                Search
              </button>
            </div>
          </Form>
          <div className="mt-5 flex max-w-xl animate-fade-up flex-wrap gap-2 [animation-delay:540ms]">
            {QUICK.map((q) => (
              <Link key={q.label} href={q.href} className="rounded-full bg-white/[0.05] px-3.5 py-1.5 text-[13px] text-ink-300 transition hover:bg-white/[0.1] hover:text-white">
                {q.label}
              </Link>
            ))}
          </div>

          {/* One clear main action; the others are quiet links next to it. */}
          <div className="mt-14 flex animate-fade-up flex-wrap items-center gap-x-8 gap-y-5 [animation-delay:620ms]">
            <Link href="/beats" className={buttonVariants({ size: "xl", className: "h-16 px-11 text-lg font-semibold" })}>
              Explore Beats <ArrowRight className="h-5 w-5" />
            </Link>
            <Link href="/quick-search" className="inline-flex items-center gap-2 text-base font-medium text-ink-100 underline-offset-8 transition hover:text-white hover:underline">
              <Shuffle className="h-4 w-4" /> Quick Search
            </Link>
            <Link href="/sell" className="text-base text-ink-200 underline-offset-8 transition hover:text-white hover:underline">
              Start selling
            </Link>
          </div>

          {stats.beats > 0 && (
            <dl data-reveal className="mt-16 flex animate-fade-up gap-12 [animation-delay:720ms]">
              {[
                { label: "Beats", value: stats.beats },
                { label: "Producers", value: stats.producers },
                { label: "Plays", value: stats.plays },
              ].map((s) => (
                <div key={s.label}>
                  <dt className="font-mono text-[11px] uppercase tracking-[0.2em] text-ink-400">{s.label}</dt>
                  <dd className="mt-2 text-3xl font-semibold tracking-[-0.03em]">
                    <CountUp value={s.value} />
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </div>

        <div className="relative mx-auto w-full min-w-0 max-w-[560px] animate-fade-up [animation-delay:560ms] lg:mr-0">
          {featured.length > 0 ? (
            <FeaturedCarousel beats={featured} queue={queue} label={label} />
          ) : (
            <div className="glass-strong relative grid aspect-[4/5] place-items-center overflow-hidden rounded-[2rem] p-10 text-center">
              <div className="absolute inset-0 opacity-40 [background:radial-gradient(circle_at_50%_35%,color-mix(in_oklab,var(--color-accent)_55%,transparent),transparent_60%)]" />
              <div className="relative">
                <div className="mx-auto mb-8 grid h-40 w-40 place-items-center rounded-full border border-white/10">
                  <div className="grid h-28 w-28 place-items-center rounded-full border border-white/10">
                    <div className="h-14 w-14 animate-float rounded-full bg-white shadow-[0_0_60px_color-mix(in_oklab,var(--color-white)_40%,transparent)]" />
                  </div>
                </div>
                <p className="font-display text-2xl font-bold">The stage is set.</p>
                <p className="mt-2 text-sm text-ink-300">The first beats are on their way. Producers can start uploading today.</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
