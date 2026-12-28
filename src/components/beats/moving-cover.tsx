"use client";

import { useEffect, useState, type ReactNode } from "react";
import { SafeImage } from "@/components/ui/safe-image";
import { coverUrl, stillCoverUrl } from "@/lib/storage";
import { usePlayer } from "@/stores/player";
import { cn } from "@/lib/utils";

/** How long the moving picture takes to fade in and out over the still one. */
const FADE_MS = 300;

/**
 * A cover that moves only while its beat plays: a still first frame, with the moving picture
 * fading in over it on play and out again on pause. The moving file (often much bigger) is only
 * downloaded once it's needed.
 */
export function MovingCover({
  path,
  beatId,
  packBeats,
  alt,
  sizes,
  priority,
  loading,
  className,
  fallback,
}: {
  path: string;
  beatId?: string;
  /** See BeatCover. */
  packBeats?: string[];
  alt: string;
  sizes: string;
  priority?: boolean;
  loading?: "eager" | "lazy";
  className?: string;
  /** Shown when neither picture loads. */
  fallback: ReactNode;
}) {
  const playing = usePlayer(({ current, isPlaying }) => {
    if (!isPlaying || !current) return false;
    if (packBeats) return current.cover_path === path || packBeats.includes(current.id);
    return current.id === beatId;
  });
  // The moving picture stays for the length of its fade-out.
  const [mounted, setMounted] = useState(false);
  const [loaded, setLoaded] = useState(false);
  if (playing && !mounted) setMounted(true);
  useEffect(() => {
    if (playing || !mounted) return;
    const timer = window.setTimeout(() => {
      setMounted(false);
      setLoaded(false);
    }, FADE_MS);
    return () => window.clearTimeout(timer);
  }, [playing, mounted]);

  const moving = coverUrl(path)!;
  return (
    <>
      <SafeImage
        src={stillCoverUrl(path)!}
        alt={alt}
        fill
        sizes={sizes}
        priority={priority}
        loading={priority ? undefined : loading}
        className={className}
        // No still saved for this cover: the moving one is better than none.
        fallback={<SafeImage src={moving} alt={alt} fill sizes={sizes} className={className} fallback={fallback} />}
      />
      {mounted && (
        <div
          aria-hidden
          data-moving-cover={playing ? "playing" : "stopping"}
          className={cn("absolute inset-0 transition-opacity", playing && loaded ? "opacity-100" : "opacity-0")}
          style={{ transitionDuration: `${FADE_MS}ms` }}
        >
          <SafeImage src={moving} alt="" fill sizes={sizes} loading="eager" className={className} onLoad={() => setLoaded(true)} />
        </div>
      )}
    </>
  );
}
