"use client";

import { useState } from "react";
import Link from "next/link";
import { BadgeCheck, Check, Crown, Plus, Sparkles } from "lucide-react";
import { BeatCover } from "./cover";
import { Price } from "./price";
import { NowPlayingBars, PlayButton } from "./play-button";
import { FavoriteButton } from "./favorite-button";
import { useLicenseModal } from "@/stores/license-modal";
import { useCart, useJustAdded } from "@/stores/cart";
import { toPlayerBeat, usePlayer } from "@/stores/player";
import { keyName } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { BeatCard as BeatCardType } from "@/lib/types";
import { easedFade } from "@/lib/eased-gradient";

// Darkens the bottom (for the title) and a little of the top (for the badges), with eased fades.
const COVER_SHADE = `${easedFade("to top", "#000", 0.7, 0, 50)}, ${easedFade("to bottom", "#000", 0.25, 0, 50)}`;

export function BeatMeta({
  beat,
  className,
}: {
  beat: Pick<BeatCardType, "genre_name" | "genre" | "key_note" | "key_mode"> & { bpm: number | null };
  className?: string;
}) {
  return (
    <div className={cn("flex min-w-0 items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-ink-300", className)}>
      <span className="truncate">{beat.genre_name || beat.genre || "—"}</span>
      <span className="text-ink-500">/</span>
      <span className="whitespace-nowrap">{beat.bpm ?? "—"} BPM</span>
      <span className="text-ink-500">/</span>
      <span className="whitespace-nowrap normal-case">{keyName(beat.key_note, beat.key_mode)}</span>
    </div>
  );
}

export function BeatCard({
  beat,
  queue,
  priority,
  className,
  coverSrc,
  prefetch,
}: {
  beat: BeatCardType;
  queue?: BeatCardType[];
  priority?: boolean;
  className?: string;
  /** A picture to show in place of the stored cover (the upload form's preview). */
  coverSrc?: string | null;
  /** `false`: don't load the beat's and producer's pages ahead of a tap (the upload form's preview). */
  prefetch?: false;
}) {
  const openLicenses = useLicenseModal((s) => s.openFor);
  const active = usePlayer((s) => s.current?.id === beat.id);
  const sold = !!beat.exclusive_sold_at;
  // The licence button reacts to a tap, and again when the beat lands in the cart: then its "+"
  // turns into a tick that pops in as the licence window closes.
  const inCart = useCart((s) => s.items.some((i) => i.beatId === beat.id));
  const [taps, setTaps] = useState(0);
  const react = taps + useJustAdded(beat.id);

  return (
    <article className={cn("group relative min-w-0", className)}>
      <div
        className={cn(
          "@container relative aspect-square overflow-hidden rounded-[1.35rem] border bg-ink-800 transition-all duration-500",
          active
            ? "border-accent/50 shadow-[0_20px_60px_-25px_color-mix(in_oklab,var(--color-accent)_80%,transparent)]"
            : "border-white/[0.06] group-hover:border-white/[0.14] group-hover:shadow-[0_24px_60px_-30px_color-mix(in_oklab,var(--color-shadow)_90%,transparent)]",
        )}
      >
        <Link href={`/beats/${beat.slug}`} prefetch={prefetch} className="absolute inset-0" aria-label={`${beat.title} by ${beat.producer_name}${beat.collaborator_name ? ` & ${beat.collaborator_name}` : ""}`}>
          <BeatCover path={beat.cover_path} src={coverSrc} title={beat.title} seed={beat.id} priority={priority} className="h-full w-full" />
          <span style={{ backgroundImage: COVER_SHADE }} className="absolute inset-0 opacity-80 transition-opacity duration-500 group-hover:opacity-100" />
        </Link>

        {/* Ends before the heart: on a phone "Featured" goes under "Free" instead of behind the heart. */}
        <div className="pointer-events-none absolute left-3 right-14 top-3 flex flex-wrap items-start gap-1.5">
          {sold ? (
            <span className="glass inline-flex h-6 items-center gap-1 rounded-full px-2.5 text-[10px] font-semibold uppercase tracking-wider text-warning">
              <Crown className="h-3 w-3" /> Sold
            </span>
          ) : beat.has_free ? (
            <span className="inline-flex h-6 items-center rounded-full bg-white px-2.5 text-[10px] font-bold uppercase tracking-wider text-ink-950">
              Free
            </span>
          ) : null}
          {beat.is_featured && !sold && (
            <span className="glass inline-flex h-6 items-center gap-1 rounded-full px-2.5 text-[10px] font-semibold uppercase tracking-wider text-accent-300 @max-[10.25rem]:px-2 @max-[10.25rem]:tracking-normal">
              <Sparkles className="h-3 w-3 @max-[9.5rem]:hidden" /> Featured
            </span>
          )}
        </div>

        <FavoriteButton beatId={beat.id} className="absolute right-3 top-3" />

        <div
          className={cn(
            "absolute bottom-3 left-3 transition-all duration-300",
            active ? "translate-y-0 opacity-100" : "md:translate-y-2 md:opacity-0 md:group-hover:translate-y-0 md:group-hover:opacity-100",
          )}
        >
          <PlayButton beat={toPlayerBeat(beat)} queue={queue?.map(toPlayerBeat)} size="md" />
        </div>
      </div>

      <div className="mt-3.5 px-0.5">
        <div className="flex items-start justify-between gap-3">
          <Link href={`/beats/${beat.slug}`} prefetch={prefetch} className="flex min-w-0 items-center gap-2">
            <NowPlayingBars beatId={beat.id} />
            <h3 className="truncate text-[15px] font-semibold tracking-[-0.01em] text-ink-50 transition-colors hover:text-white">
              {beat.title}
            </h3>
          </Link>
          <Price
            eur={beat.min_price_eur}
            pln={beat.min_price_pln}
            usd={beat.min_price_usd}
            className="shrink-0 text-[14px] font-semibold text-ink-50"
          />
        </div>
        <p className="mt-0.5 flex min-w-0 max-w-full items-center gap-1 text-[13px] text-ink-300">
          <Link href={`/producers/${beat.producer_username}`} prefetch={prefetch} className="inline-flex min-w-0 items-center gap-1 transition-colors hover:text-ink-50">
            <span className="truncate">{beat.producer_name}</span>
            {beat.producer_verified && <BadgeCheck className="h-3.5 w-3.5 shrink-0 text-accent-400" />}
          </Link>
          {beat.collaborator_username && (
            <>
              <span className="shrink-0 text-ink-500">&amp;</span>
              <Link href={`/producers/${beat.collaborator_username}`} prefetch={prefetch} className="inline-flex min-w-0 items-center gap-1 transition-colors hover:text-ink-50">
                <span className="truncate">{beat.collaborator_name}</span>
                {beat.collaborator_verified && <BadgeCheck className="h-3.5 w-3.5 shrink-0 text-accent-400" />}
              </Link>
            </>
          )}
        </p>
        <div className="mt-2.5 flex items-center justify-between gap-2">
          <BeatMeta beat={beat} />
          {!sold && (
            <button
              type="button"
              onClick={() => {
                setTaps((n) => n + 1);
                openLicenses({
                  id: beat.id,
                  title: beat.title,
                  slug: beat.slug,
                  cover_path: beat.cover_path,
                  producer_name: beat.producer_name,
                  producer_id: beat.producer_id,
                  exclusive_sold_at: beat.exclusive_sold_at,
                });
              }}
              className={cn(
                "hit-area relative grid h-8 w-8 shrink-0 place-items-center rounded-full border text-ink-100 transition-all hover:border-white hover:bg-white hover:text-ink-950",
                inCart ? "border-accent/50 text-accent-300" : "border-white/10",
                react > 0 && (react % 2 ? "tap-bounce-a" : "tap-bounce-b"),
              )}
              aria-label={inCart ? `License ${beat.title} (in your cart)` : `License ${beat.title}`}
              title={inCart ? "In your cart — change license" : "Choose license"}
            >
              {react > 0 && <span key={`r${react}`} className="tap-ripple" aria-hidden />}
              {inCart ? (
                <Check key={`i${react}`} className={cn("h-4 w-4", react > 0 && "icon-pop")} />
              ) : (
                <Plus key={`i${react}`} className={cn("h-4 w-4", react > 0 && "icon-pop")} />
              )}
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
