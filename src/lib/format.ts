import { CURRENCY_CODES, NOTE_NAMES, type Currency, type KeyMode } from "./constants";

const formatters = new Map<string, Intl.NumberFormat>();
const LOCALE: Record<Currency, string> = { eur: "en-IE", pln: "pl-PL", usd: "en-US" };

function currencyFormatter(currency: Currency, fractionDigits: number) {
  const id = `${currency}-${fractionDigits}`;
  let f = formatters.get(id);
  if (!f) {
    f = new Intl.NumberFormat(LOCALE[currency], {
      style: "currency",
      currency: currency.toUpperCase(),
      minimumFractionDigits: fractionDigits,
      maximumFractionDigits: fractionDigits,
    });
    formatters.set(id, f);
  }
  return f;
}

/** Formats minor units (cents / grosze). Whole amounts drop the decimals. */
export function formatPrice(minor: number | null | undefined, currency: Currency, opts?: { exact?: boolean }) {
  if (minor == null) return "—";
  const digits = opts?.exact || minor % 100 !== 0 ? 2 : 0;
  return currencyFormatter(currency, digits).format(minor / 100);
}

/** Amounts in several currencies (never added together), e.g. "€120 · 450 zł · $80". */
export function formatAmounts(
  amounts: Partial<Record<Currency, number | null | undefined>>,
  opts?: { exact?: boolean; empty?: string },
) {
  const parts = CURRENCY_CODES.filter((c) => amounts[c]).map((c) => formatPrice(amounts[c], c, { exact: opts?.exact }));
  return parts.length ? parts.join(" · ") : (opts?.empty ?? formatPrice(0, "eur"));
}

export function formatDuration(totalSeconds: number | null | undefined) {
  if (totalSeconds == null || !Number.isFinite(totalSeconds) || totalSeconds < 0) return "0:00";
  const s = Math.floor(totalSeconds);
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, "0")}`;
}

/** "140 BPM", or a hint when a draft has no tempo yet. */
export const bpmLabel = (bpm: number | null | undefined) => (bpm ? `${bpm} BPM` : "BPM not set");

export function keyName(note: number, mode: KeyMode | string, style: "short" | "long" = "short") {
  const n = NOTE_NAMES[((note % 12) + 12) % 12];
  if (style === "long") return `${n} ${mode === "minor" ? "Minor" : "Major"}`;
  return `${n}${mode === "minor" ? "m" : ""}`;
}

const compact = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });
export function formatCompact(n: number | null | undefined) {
  return compact.format(n ?? 0);
}

const DATE_STYLES = {
  date: { day: "numeric", month: "short", year: "numeric" },
  datetime: { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" },
  "day-month": { day: "numeric", month: "long" },
} satisfies Record<string, Intl.DateTimeFormatOptions>;
export type DateStyle = keyof typeof DATE_STYLES;

const dateFormatters = new Map<string, Intl.DateTimeFormat>();
function dateFormatter(style: DateStyle, timeZone?: string) {
  const id = `${style}|${timeZone ?? ""}`;
  let f = dateFormatters.get(id);
  if (!f) {
    try {
      f = new Intl.DateTimeFormat("en-GB", { ...DATE_STYLES[style], timeZone });
    } catch {
      // A time zone this browser doesn't know: fall back to its default.
      f = new Intl.DateTimeFormat("en-GB", DATE_STYLES[style]);
    }
    dateFormatters.set(id, f);
  }
  return f;
}

/**
 * A date (and time) as text. `timeZone` is the viewer's ("Europe/Warsaw"); left out, it's wherever
 * this code runs, which on the server is UTC. Pages show dates with <LocalTime>, which passes the
 * device's time zone. Each date gets the offset that applied on that day, so summer and winter
 * time are always right.
 */
export function formatDateIn(value: string | Date | null | undefined, style: DateStyle, timeZone?: string) {
  if (!value) return "—";
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "—";
  return dateFormatter(style, timeZone).format(date);
}

export function formatDate(value: string | Date | null | undefined, timeZone?: string) {
  return formatDateIn(value, "date", timeZone);
}

export function formatDateTime(value: string | Date | null | undefined, timeZone?: string) {
  return formatDateIn(value, "datetime", timeZone);
}

const relative = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ["year", 31_557_600],
  ["month", 2_629_800],
  ["week", 604_800],
  ["day", 86_400],
  ["hour", 3_600],
  ["minute", 60],
];
/** "just now", "5 minutes ago", "yesterday", "3 weeks ago"… For lists drawn in the browser (it depends on the clock). */
export function timeAgo(value: string | Date, now = Date.now()) {
  const seconds = ((typeof value === "string" ? new Date(value) : value).getTime() - now) / 1000;
  const unit = UNITS.find(([, size]) => Math.abs(seconds) >= size);
  if (!unit) return "just now";
  return relative.format(Math.round(seconds / unit[1]), unit[0]);
}

export function formatLimit(value: number | null | undefined, unit: string) {
  if (value == null) return `Unlimited ${unit}`;
  if (value === 0) return `No ${unit}`;
  return `${value.toLocaleString("en")} ${unit}`;
}

/** "12.90" (major units, from a form input) -> 1290 */
export function toMinorUnits(value: string | number) {
  const n = typeof value === "number" ? value : Number(String(value).replace(",", ".").trim());
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.round(n * 100);
}

export function fromMinorUnits(minor: number) {
  return (minor / 100).toFixed(2);
}

/** A producer's name as the marketplace shows it (as the `beat_cards` view works it out). */
export function previewProducer(p: { username: string; display_name: string | null; producer_name: string | null; is_verified: boolean }) {
  return { username: p.username, name: p.producer_name || p.display_name || p.username, verified: p.is_verified };
}
