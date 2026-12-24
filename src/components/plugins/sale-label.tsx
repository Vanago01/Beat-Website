"use client";

import { useCurrency } from "@/stores/currency";
import { discountPercent, type PluginPrices } from "@/lib/plugin-catalog";
import { LocalTime } from "@/components/ui/local-time";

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

/** When a sale ends, on the visitor's own calendar. */
export function SaleEnds({ at, className }: { at: string; className?: string }) {
  if (Number.isNaN(new Date(at).getTime())) return null;
  return (
    // On the visitor's own calendar: the server's (UTC) can be a day off.
    <span className={className}>
      Sale price until <LocalTime value={at} show="day-month" />
    </span>
  );
}
