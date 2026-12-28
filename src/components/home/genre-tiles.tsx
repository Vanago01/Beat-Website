import Link from "next/link";
import { SafeImage } from "@/components/ui/safe-image";
import { ArrowUpRight } from "lucide-react";
import { stillCoverUrl } from "@/lib/storage";
import { hashString } from "@/lib/utils";
import type { GenreStat } from "@/lib/types";
import { easedFade } from "@/lib/eased-gradient";

const TILE_SHADE = easedFade("to top", "var(--color-ink-950)", 0.9);

/**
 * The genres on the home page: the biggest one as a large tile, the rest beside it
 * (below it on smaller screens). The small tiles stretch to fill their row, so any
 * number of genres leaves no gaps.
 */
export function GenreTiles({ genres }: { genres: GenreStat[] }) {
  const [first, ...rest] = genres;
  if (!first) return null;
  return (
    <div className="flex flex-col gap-3 md:gap-4 lg:flex-row">
      <GenreTile genre={first} large className="min-h-[220px] lg:min-h-[396px] lg:w-2/5 lg:shrink-0" />
      {rest.length > 0 && (
        <div className="flex flex-1 flex-wrap content-stretch gap-3 md:gap-4">
          {rest.map((g) => (
            <GenreTile
              key={g.slug}
              genre={g}
              className="h-32 grow basis-[calc(50%-1rem)] sm:h-40 sm:basis-[calc(33.333%-1rem)] lg:h-auto lg:min-h-[190px]"
            />
          ))}
        </div>
      )}
    </div>
  );
}

function GenreTile({ genre: g, large, className = "" }: { genre: GenreStat; large?: boolean; className?: string }) {
  const art = stillCoverUrl(g.cover_path);
  const hue = hashString(g.slug) % 360;
  const tileArt = (
    <div
      className="absolute inset-0 opacity-80 transition duration-700 group-hover:scale-105"
      style={{ background: `radial-gradient(90% 90% at 20% 10%, hsl(${hue} 70% 55% / 0.55), transparent 60%), radial-gradient(80% 80% at 90% 100%, hsl(${(hue + 60) % 360} 75% 50% / 0.45), transparent 60%)` }}
    />
  );
  return (
    <Link
      href={`/beats?genre=${g.slug}`}
      className={`group relative overflow-hidden rounded-3xl border border-white/[0.07] bg-ink-850 ${className}`}
    >
      {art ? (
        <SafeImage
          src={art}
          alt=""
          fill
          sizes={large ? "(max-width: 1024px) 100vw, 40vw" : "(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 20vw"}
          className="object-cover opacity-60 transition duration-700 group-hover:scale-105 group-hover:opacity-80"
          fallback={tileArt}
        />
      ) : (
        tileArt
      )}
      <div className="absolute inset-0" style={{ backgroundImage: TILE_SHADE }} />
      <div className="absolute inset-x-4 bottom-4 flex items-end justify-between gap-2 md:inset-x-5 md:bottom-5">
        <div>
          <p className={`font-display font-bold tracking-tight ${large ? "text-3xl md:text-5xl" : "text-lg md:text-xl"}`}>{g.name}</p>
          <p className="mt-0.5 font-mono text-[11px] uppercase tracking-[0.18em] text-ink-300">
            {g.beats_count} {g.beats_count === 1 ? "beat" : "beats"}
          </p>
        </div>
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/10 backdrop-blur transition group-hover:bg-white group-hover:text-ink-950">
          <ArrowUpRight className="h-4 w-4" />
        </span>
      </div>
    </Link>
  );
}
