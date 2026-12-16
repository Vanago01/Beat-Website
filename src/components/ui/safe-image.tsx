"use client";

import Image, { type ImageProps } from "next/image";
import { useState, type ReactNode } from "react";

/**
 * A picture that shows `fallback` (or nothing) instead of the browser's broken-picture icon when it
 * can't load. (Next.js re-sends a picture that failed before the page woke up, so this catches
 * those too.) A new `src` gets a fresh try.
 */
export function SafeImage({ fallback = null, onError, ...props }: ImageProps & { fallback?: ReactNode }) {
  const src = typeof props.src === "string" ? props.src : null;
  const [broken, setBroken] = useState<string | null>(null);
  if (src && broken === src) return <>{fallback}</>;
  return (
    // eslint-disable-next-line jsx-a11y/alt-text -- alt comes in with the props
    <Image
      {...props}
      onError={(e) => {
        setBroken(src);
        onError?.(e);
      }}
    />
  );
}
