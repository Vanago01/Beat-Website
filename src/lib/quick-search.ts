/** Quick Search (database update 21): swipe through beats picked for you. */

import type { BeatCard } from "@/lib/types";
import { PREFERENCE_KEYS, canStorePreferences } from "@/lib/consent";
import { moodLabel } from "@/lib/constants";

/** Why a beat was picked. */
export type QuickReason =
  | { kind: "genre"; value: string; label?: string | null }
  | { kind: "mood"; value: string }
  | { kind: "bpm"; value: number }
  | { kind: "producer"; value: string }
  | { kind: "popular" }
  | { kind: "new"; value?: string | null; label?: string | null };

export interface QuickItem extends BeatCard {
  /** How well it matches your taste, 0–100 (once it has learned a little). */
  match: number | null;
  reason: QuickReason | null;
}

/** What it has learned so far. */
export interface QuickProfile {
  likes: number;
  skips: number;
  genres: { value: string; label: string }[];
  moods: string[];
  avoid: { value: string; label: string }[];
  bpm: { low: number | null; high: number | null } | null;
}

export interface QuickDeck {
  items: QuickItem[];
  profile: QuickProfile;
  /** Beats left to hear after these. */
  remaining: number;
}

/** Beats fetched at a time; more are fetched when this few are left. */
export const DECK_SIZE = 6;
export const REFILL_AT = 2;

/** How many bars of a beat play before Quick Search starts it (bars of four beats). */
export const START_AFTER_BARS = 16;
/** A preview too short to start that late starts after fewer bars, so at least this much is left to hear. */
const MIN_LEFT_SECONDS = 20;

/** The most a beat's first beat can be from the start of its preview (database update 24). */
export const FIRST_BEAT_MAX_SECONDS = 30;

/** The latest bar a beat can say its first beat is at (database update 25). */
export const FIRST_BEAT_MAX_BAR = 32;
/** Silence shorter than this is the gap every MP3 starts with, not part of the beat. */
export const MIN_SILENCE_SECONDS = 0.1;

const tempoOk = (bpm: number | null | undefined): bpm is number => typeof bpm === "number" && bpm >= 40 && bpm <= 300;

/**
 * Seconds to the first beat, from where producers say it is: the silence at the
 * start of the file, then the bars before the beat comes in (bar 1: straight
 * away, bar 2: after a one-bar count-in) at the beat's tempo. Without a tempo,
 * only the silence.
 */
export function firstBeatAt(silence: number, bar: number, bpm: number | null | undefined) {
  const bars = tempoOk(bpm) ? ((Math.max(1, bar) - 1) * 4 * 60) / bpm : 0;
  return Math.round((Math.max(0, silence) + bars) * 100) / 100;
}

/** The silence part of a saved first beat: what's left after the bars before it (0 if it's only the MP3 gap). */
export function silenceBefore(firstBeatSeconds: number, bar: number, bpm: number | null | undefined) {
  const rest = (Number(firstBeatSeconds) || 0) - firstBeatAt(0, bar, bpm);
  return rest < MIN_SILENCE_SECONDS ? 0 : Math.round(rest * 100) / 100;
}

/** Seconds from the start of the preview to the first beat: 0 unless set (silence, a count-in or a tag first). */
export function firstBeat(beat: Pick<BeatCard, "first_beat_seconds">) {
  const at = Number(beat.first_beat_seconds) || 0;
  return Math.min(FIRST_BEAT_MAX_SECONDS, Math.max(0, at));
}

/**
 * Where the preview starts: 16 bars after its first beat, worked out from the
 * beat's tempo, so it starts right on the first beat of a bar (16 bars of 4
 * beats: 27.4 seconds at 140 BPM, 42.7 at 90). The first beat is the start of
 * the file unless the beat says otherwise (silence, a count-in or a tag before
 * the drums). A preview too short for that starts after 8 or 4 bars, or on the
 * first beat. A beat without a tempo starts where its waveform gets louder.
 */
export function startPoint(beat: Pick<BeatCard, "bpm" | "waveform" | "duration_seconds" | "first_beat_seconds">) {
  const bpm = Number(beat.bpm) || 0;
  const duration = beat.duration_seconds ?? 0;
  if (bpm < 40 || bpm > 300) return loudestLift(beat);
  const first = firstBeat(beat);
  const bar = (4 * 60) / bpm;
  for (const bars of [START_AFTER_BARS, 8, 4]) {
    const at = first + bars * bar;
    if (!duration || at + MIN_LEFT_SECONDS <= duration) return Math.round(at * 1000) / 1000;
  }
  return duration && first + MIN_LEFT_SECONDS > duration ? 0 : first;
}

/**
 * For a beat without a tempo: the biggest lift in energy between 15 and 30
 * seconds in (usually the drop or the hook), from the beat's waveform. Short
 * previews start a little way in; without a waveform, at 20 seconds.
 */
function loudestLift(beat: Pick<BeatCard, "waveform" | "duration_seconds">) {
  const duration = beat.duration_seconds ?? 0;
  if (duration > 0 && duration < 40) return Math.round(Math.min(duration * 0.25, 12) * 10) / 10;
  const peaks = Array.isArray(beat.waveform) ? beat.waveform.map((p) => Number(p) || 0) : null;
  if (!peaks || peaks.length < 32 || !duration) return 20;
  const lo = 15;
  const hi = Math.min(30, duration - 10);
  const perSecond = peaks.length / duration;
  const mean = (from: number, to: number) => {
    const a = Math.max(0, Math.floor(from * perSecond));
    const b = Math.min(peaks.length, Math.max(a + 1, Math.ceil(to * perSecond)));
    let sum = 0;
    for (let i = a; i < b; i++) sum += peaks[i];
    return b > a ? sum / (b - a) : 0;
  };
  let best = 20;
  let bestScore = Number.NEGATIVE_INFINITY;
  for (let t = lo; t <= hi; t += 0.5) {
    // Louder right after than just before, and loud for a while.
    const score = 1.5 * (mean(t, t + 4) - mean(t - 3, t)) + mean(t, t + 8);
    if (score > bestScore + 1e-6) {
      bestScore = score;
      best = t;
    }
  }
  // A beat early, so the drop isn't clipped.
  return Math.max(0, best - 0.5);
}

/** "Because you like trap", "Close to the tempo you like", "Something new: R&B"… */
export function reasonText(reason: QuickReason | null | undefined): string | null {
  if (!reason) return null;
  switch (reason.kind) {
    case "genre":
      return `Because you like ${reason.label || reason.value}`;
    case "mood":
      return `Because you like ${moodLabel(reason.value).toLowerCase()} beats`;
    case "bpm":
      return `Close to the tempo you like (${reason.value} BPM)`;
    case "producer":
      return `More from ${reason.value}`;
    case "popular":
      return "Popular right now";
    case "new":
      return reason.label ? `Something new: ${reason.label}` : "Something new to try";
    default:
      return null;
  }
}

// ------------------------------------------------- signed out: this browser
/** Likes and skips of a visitor who isn't signed in (saved to the account when they sign in). */
export interface LocalTaste {
  liked: string[];
  skipped: string[];
}

const LIMIT = 300;
const KEY = PREFERENCE_KEYS.quickSearch;

function parse(raw: string | null): LocalTaste | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<LocalTaste>;
    const ids = (a: unknown) => (Array.isArray(a) ? a.filter((x): x is string => typeof x === "string").slice(-LIMIT) : []);
    return { liked: ids(v.liked), skipped: ids(v.skipped) };
  } catch {
    return null;
  }
}

/** This visit's (session storage), or from earlier visits if preferences may be remembered. */
export function loadLocalTaste(): LocalTaste {
  if (typeof window === "undefined") return { liked: [], skipped: [] };
  let session: LocalTaste | null = null;
  let saved: LocalTaste | null = null;
  try {
    session = parse(window.sessionStorage.getItem(KEY));
  } catch {}
  try {
    if (canStorePreferences()) saved = parse(window.localStorage.getItem(KEY));
  } catch {}
  const merged = (a: string[] = [], b: string[] = []) => Array.from(new Set([...a, ...b])).slice(-LIMIT);
  return { liked: merged(saved?.liked, session?.liked), skipped: merged(saved?.skipped, session?.skipped) };
}

export function saveLocalTaste(taste: LocalTaste) {
  if (typeof window === "undefined") return;
  const value = JSON.stringify({ liked: taste.liked.slice(-LIMIT), skipped: taste.skipped.slice(-LIMIT) });
  try {
    window.sessionStorage.setItem(KEY, value);
  } catch {}
  try {
    if (canStorePreferences()) window.localStorage.setItem(KEY, value);
  } catch {}
}

export function clearLocalTaste() {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(KEY);
  } catch {}
  try {
    window.localStorage.removeItem(KEY);
  } catch {}
}
