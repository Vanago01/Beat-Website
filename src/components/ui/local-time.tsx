"use client";

import { useSyncExternalStore } from "react";
import { formatDateIn, type DateStyle } from "@/lib/format";
import { cn } from "@/lib/utils";

/** The time zone the device is set to, e.g. "Europe/Warsaw". */
function deviceZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

// Looked at again when the page comes back into view and once a minute, so a phone that moves to
// another time zone shows the new local time without a reload. Summer and winter time need nothing
// extra: each date is shown with the offset that applied on that day. One check serves every date
// on the page.
const listeners = new Set<() => void>();
let stop: (() => void) | null = null;
function notify() {
  for (const l of listeners) l();
}
function subscribe(onChange: () => void) {
  listeners.add(onChange);
  if (!stop) {
    const timer = window.setInterval(notify, 60_000);
    document.addEventListener("visibilitychange", notify);
    window.addEventListener("focus", notify);
    stop = () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", notify);
      window.removeEventListener("focus", notify);
    };
  }
  return () => {
    listeners.delete(onChange);
    if (!listeners.size && stop) {
      stop();
      stop = null;
    }
  };
}

/** The device's time zone; null in the page the server sends (it can't know it). */
export function useTimeZone(): string | null {
  return useSyncExternalStore(subscribe, deviceZone, () => null);
}

/**
 * A date or time on the viewer's own clock (the phone's time zone), not the server's (UTC).
 * Until the page has started in the browser it holds its place without showing the server's guess.
 */
export function LocalTime({ value, show = "date", className }: { value: string | null | undefined; show?: DateStyle; className?: string }) {
  const zone = useTimeZone();
  if (!value) return <span className={className}>—</span>;
  return (
    <time dateTime={value} className={cn(!zone && "invisible", className)} data-local-time>
      {formatDateIn(value, show, zone ?? "UTC")}
    </time>
  );
}
