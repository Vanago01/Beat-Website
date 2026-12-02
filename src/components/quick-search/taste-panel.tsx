"use client";

import Link from "next/link";
import { Heart, RotateCcw, ThumbsDown } from "lucide-react";
import { BeatCover } from "@/components/beats/cover";
import { Button, buttonVariants } from "@/components/ui/button";
import { moodLabel } from "@/lib/constants";
import type { QuickItem, QuickProfile } from "@/lib/quick-search";
import { cn } from "@/lib/utils";

const chip = "rounded-full border border-white/[0.1] bg-white/[0.04] px-3 py-1 text-xs font-medium text-ink-100";

/** What Quick Search has learned about your taste, and the beats you liked this time. */
export function TastePanel({
  profile,
  liked,
  signedIn,
  onStartOver,
  className,
}: {
  profile: QuickProfile | null;
  liked: QuickItem[];
  signedIn: boolean;
  onStartOver?: () => void;
  className?: string;
}) {
  const learned = !!profile && profile.likes + profile.skips > 0;
  const into = profile ? [...profile.genres.map((g) => g.label), ...profile.moods.map((m) => moodLabel(m))] : [];
  const bpm = profile?.bpm && profile.bpm.low && profile.bpm.high ? profile.bpm : null;

  return (
    <aside className={cn("rounded-3xl border border-white/[0.07] bg-ink-900/70 p-5 sm:p-6", className)} aria-label="Your taste" data-testid="taste-panel">
      <h2 className="font-display text-lg font-bold tracking-tight">Your taste</h2>
      {!learned ? (
        <p className="mt-2 text-sm leading-relaxed text-ink-300">
          Like or skip a few beats and Quick Search learns what you&apos;re into: genres, moods, tempo and producers.
        </p>
      ) : (
        <>
          <p className="mt-1 text-xs text-ink-400">
            From {profile.likes} {profile.likes === 1 ? "like" : "likes"} and {profile.skips} {profile.skips === 1 ? "skip" : "skips"}
          </p>
          {(into.length > 0 || bpm) && (
            <div className="mt-4">
              <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-ink-400">
                <Heart className="h-3.5 w-3.5" aria-hidden /> Into
              </p>
              <ul className="flex flex-wrap gap-1.5" data-testid="taste-into">
                {into.map((label) => (
                  <li key={label} className={chip}>
                    {label}
                  </li>
                ))}
                {bpm && (
                  <li className={chip}>{bpm.low === bpm.high ? `${bpm.low} BPM` : `${bpm.low}–${bpm.high} BPM`}</li>
                )}
              </ul>
            </div>
          )}
          {profile.avoid.length > 0 && (
            <div className="mt-4">
              <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-ink-400">
                <ThumbsDown className="h-3.5 w-3.5" aria-hidden /> Not into
              </p>
              <ul className="flex flex-wrap gap-1.5" data-testid="taste-avoid">
                {profile.avoid.map((g) => (
                  <li key={g.value} className={cn(chip, "text-ink-300")}>
                    {g.label}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}

      {liked.length > 0 && (
        <div className="mt-6 border-t border-white/[0.06] pt-5">
          <p className="mb-2 text-xs font-semibold uppercase tracking-[0.14em] text-ink-400">Liked just now</p>
          <ul className="space-y-1" aria-label="Beats you liked just now">
            {liked
              .slice(-6)
              .reverse()
              .map((b) => (
                <li key={b.id}>
                  <Link href={`/beats/${b.slug}`} className="flex items-center gap-3 rounded-xl p-1.5 transition hover:bg-white/[0.05]">
                    <BeatCover path={b.cover_path} title={b.title} seed={b.id} className="h-10 w-10 shrink-0 rounded-lg" sizes="40px" showTitle={false} />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium">{b.title}</span>
                      <span className="block truncate text-xs text-ink-400">{b.producer_name}</span>
                    </span>
                  </Link>
                </li>
              ))}
          </ul>
        </div>
      )}

      <div className="mt-6 flex flex-wrap items-center gap-2">
        {signedIn ? (
          <Link href="/favorites" className={buttonVariants({ variant: "secondary", size: "sm" })}>
            <Heart className="h-4 w-4" /> All your likes
          </Link>
        ) : (
          <Link href="/login?next=/quick-search" className={buttonVariants({ variant: "secondary", size: "sm" })}>
            Sign in to save your likes
          </Link>
        )}
        {learned && onStartOver && (
          <Button variant="ghost" size="sm" onClick={onStartOver}>
            <RotateCcw className="h-4 w-4" /> Start over
          </Button>
        )}
      </div>
    </aside>
  );
}
