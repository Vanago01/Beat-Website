"use client";

import { useCurrency } from "@/stores/currency";
import { discountPercent, type PluginPrices } from "@/lib/plugin-catalog";

/**
 * "75% off" during a sale, worked out in the currency the visitor picked (an
 * admin may set prices whose discount differs a little from one currency to
 * another). Outside a sale, the fallback, or nothing at all.
 */
export function SaleLabel({
  price,
  listPrice,
  className,
  fallback,
}: {
  price: PluginPrices | null;
  listPrice: PluginPrices | null;
  className?: string;
  fallback?: string;
}) {
  const currency = useCurrency((s) => s.currency);
  const off = discountPercent(price?.[currency], listPrice?.[currency]);
  if (!off && !fallback) return null;
  return <span className={className}>{off ? `${off}% off` : fallback}</span>;
}

const endFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long" });

/** When a sale ends, on the visitor's own calendar. */
export function SaleEnds({ at, className }: { at: string; className?: string }) {
  const date = new Date(at);
  if (Number.isNaN(date.getTime())) return null;
  return (
    // The server's calendar may be a day off the visitor's: the browser's date wins.
    <span className={className} suppressHydrationWarning>
      Sale price until {endFmt.format(date)}
    </span>
  );
}
