"use client";

import { useEffect } from "react";
import { unstable_isUnrecognizedActionError } from "next/navigation";
import { Button } from "@/components/ui/button";

/** Remembers the reload, so a page that keeps failing doesn't reload forever. */
const RELOADED_KEY = "vbeats:reloaded-for-update";
const RELOAD_GAP_MS = 30_000;

/**
 * True when the page was opened before the site was updated: the button it
 * pressed, or a piece of the page it still had to load, is gone from the new
 * version. Loading the page again fixes it.
 */
function isFromBeforeAnUpdate(error: Error) {
  const text = `${error.name} ${error.message}`;
  return (
    /was not found on the server|failed-to-find-server-action|ChunkLoadError|Loading chunk [\w-]+ failed|Failed to fetch dynamically imported module/i.test(text) ||
    unstable_isUnrecognizedActionError(error)
  );
}

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const updated = isFromBeforeAnUpdate(error);

  useEffect(() => {
    console.error(error);
    if (!updated) return;
    // Once: load the new version of the page straight away.
    try {
      const last = Number(sessionStorage.getItem(RELOADED_KEY) ?? 0);
      if (Date.now() - last < RELOAD_GAP_MS) return;
      sessionStorage.setItem(RELOADED_KEY, String(Date.now()));
    } catch {
      return;
    }
    window.location.reload();
  }, [error, updated]);

  if (updated) {
    return (
      <div className="mx-auto flex min-h-[60vh] max-w-xl flex-col items-center justify-center px-4 py-20 text-center">
        <p className="font-mono text-[11px] uppercase tracking-[0.3em] text-accent-300">Just updated</p>
        <h1 className="mt-4 font-display text-5xl font-extrabold tracking-[-0.04em]">New version.</h1>
        <p className="mt-4 text-ink-300">The site was updated while this page was open. Reload the page, then try again.</p>
        <Button className="mt-8" onClick={() => window.location.reload()}>
          Reload the page
        </Button>
      </div>
    );
  }

  return (
    <div className="mx-auto flex min-h-[60vh] max-w-xl flex-col items-center justify-center px-4 py-20 text-center">
      <p className="font-mono text-[11px] uppercase tracking-[0.3em] text-danger">Something broke</p>
      <h1 className="mt-4 font-display text-5xl font-extrabold tracking-[-0.04em]">Signal lost.</h1>
      <p className="mt-4 text-ink-300">An unexpected error occurred. Please try again — if it keeps happening, contact support.</p>
      {error.digest && <p className="mt-2 font-mono text-xs text-ink-500">Ref: {error.digest}</p>}
      <Button className="mt-8" onClick={reset}>
        Try again
      </Button>
    </div>
  );
}
