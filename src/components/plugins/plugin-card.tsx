import type { CSSProperties } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { Price } from "@/components/beats/price";
import { SaleLabel } from "@/components/plugins/sale-label";
import { pluginHref, type PluginListItem } from "@/lib/plugin-catalog";
import type { PluginPricing } from "@/lib/plugin-prices";

const LABEL = "absolute left-4 top-4 rounded-full bg-ink-50 px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.12em] text-ink-950";

/**
 * A plug-in in the /plugins list: its window, whole, in front of two records in
 * its own colour; then what it is, its name, a few words, its price. On hover the
 * card lifts, the window comes forward and the records slide out from behind it
 * and spin (on phones, a tap presses it in a little). The records are drawn in
 * globals.css (.plugin-record). The price and the label come from Admin → Plug-ins.
 */
export function PluginCard({ plugin, pricing, eager }: { plugin: PluginListItem; pricing: PluginPricing; eager?: boolean }) {
  const { price, listPrice, badge } = pricing;
  return (
    <Link
      href={pluginHref(plugin.slug)}
      style={{ "--plugin": plugin.color } as CSSProperties}
      className="group relative flex h-full flex-col overflow-hidden rounded-[1.75rem] border border-white/[0.07] bg-ink-900/70 transition duration-500 ease-out hover:-translate-y-1.5 hover:border-white/[0.15] hover:shadow-[0_36px_80px_-42px_var(--plugin)] focus-visible:outline-offset-4 active:scale-[0.985]"
      data-testid="plugin-card"
    >
      {/* The stage: a soft glow of the plug-in's colour, two records, and the window on top. */}
      <div className="relative aspect-[16/11] overflow-hidden bg-[radial-gradient(110%_80%_at_50%_15%,color-mix(in_oklab,var(--plugin)_18%,transparent),transparent_72%)]">
        <span aria-hidden className="plugin-record plugin-record-lp">
          <span className="plugin-record-disc" />
        </span>
        <span aria-hidden className="plugin-record plugin-record-single">
          <span className="plugin-record-disc" />
        </span>
        {/* A little lower than centre: room for the label above, even when the window comes forward. */}
        <div className="absolute inset-x-[10%] bottom-[13%] top-[17%] flex items-center justify-center">
          <Image
            src={plugin.image}
            width={plugin.imageSize.width}
            height={plugin.imageSize.height}
            alt={`The ${plugin.name} plug-in`}
            sizes="(min-width: 1400px) 350px, (min-width: 1024px) 26vw, (min-width: 640px) 38vw, 80vw"
            loading={eager ? "eager" : "lazy"}
            className="h-auto max-h-full w-auto max-w-full rounded-[10px] shadow-[0_28px_50px_-20px_color-mix(in_oklab,var(--plugin)_25%,rgb(0_0_0/0.8)),0_0_0_1px_rgb(0_0_0/0.25)] transition-transform duration-700 ease-out group-hover:-translate-y-1.5 group-hover:scale-[1.05]"
          />
        </div>
        {badge ? (
          <span className={LABEL}>{badge}</span>
        ) : (
          // During a sale, a card without a label of its own says how much is taken off.
          <SaleLabel price={price} listPrice={listPrice} className={LABEL} />
        )}
      </div>

      <div className="flex flex-1 flex-col px-6 pb-6 pt-5">
        <p className="font-mono text-[10.5px] uppercase tracking-[0.22em] text-ink-400">{plugin.category}</p>
        <h2 className="mt-2 font-display text-[1.75rem] font-extrabold leading-none tracking-[-0.03em] text-ink-50">{plugin.name}</h2>
        <p className="mt-2 text-[15px] leading-snug text-ink-300">{plugin.tagline}</p>
        <div className="mt-auto flex items-end justify-between gap-4 pt-6">
          <div className="min-w-0">
            {price ? (
              <p className="flex flex-wrap items-baseline gap-x-2">
                <Price eur={price.eur} pln={price.pln} usd={price.usd} className="text-base font-semibold text-ink-50" />
                {listPrice && (
                  // the regular price, during a sale
                  <s className="text-sm text-ink-400">
                    <span className="sr-only">instead of </span>
                    <Price eur={listPrice.eur} pln={listPrice.pln} usd={listPrice.usd} />
                  </s>
                )}
              </p>
            ) : (
              <p className="text-base font-semibold text-ink-50">Free for members</p>
            )}
            <p className="mt-0.5 truncate text-xs text-ink-400">{plugin.formats}</p>
          </div>
          <span
            aria-hidden
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-white/[0.12] text-ink-100 transition duration-300 group-hover:border-transparent group-hover:bg-[var(--plugin)] group-hover:text-[#fff]"
          >
            <ArrowUpRight className="h-[18px] w-[18px] transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
          </span>
        </div>
      </div>
    </Link>
  );
}
