import type { Metadata } from "next";
import { Suspense } from "react";
import { CircleAlert } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { formatDateTime } from "@/lib/format";
import { PLUGIN_LIST, discountPercent, type PluginListItem } from "@/lib/plugin-catalog";
import { catalogPricing, readPluginPriceRows, saleIsOn, type PluginPriceRow } from "@/lib/plugin-prices";
import { PluginPriceForm, type PluginPriceFormProps } from "@/components/admin/plugin-prices";
import { PageSkeleton } from "@/components/account/page-skeleton";

export const metadata: Metadata = { title: "Plug-in prices", robots: { index: false } };

const prices = (eur: number | null, pln: number | null, usd: number | null) => (eur !== null && pln !== null && usd !== null ? { eur, pln, usd } : null);

/** What the form starts with and what shoppers see now. */
function formOf(plugin: PluginListItem, row: PluginPriceRow | undefined): Pick<PluginPriceFormProps, "start" | "status" | "updatedAt"> {
  const fallback = catalogPricing(plugin.slug);
  const badge = (row ? row.badge : fallback.badge) ?? "";
  const updatedAt = row ? formatDateTime(row.updated_at) : null;
  if (!fallback.price) {
    return { start: { price: null, sale: null, saleOn: false, saleEndsAt: null, badge }, status: { label: "Free", tone: "default" }, updatedAt };
  }

  const saved = row ? prices(row.price_eur, row.price_pln, row.price_usd) : null;
  // Nothing saved yet: the catalog's prices, its regular price being the one crossed out.
  const regular = saved ?? fallback.listPrice ?? fallback.price;
  const sale = saved ? (row ? prices(row.sale_eur, row.sale_pln, row.sale_usd) : null) : fallback.listPrice ? fallback.price : null;
  const on = !!sale && (saved ? saleIsOn(row!) : true);
  const ended = !!sale && !on;
  const off = on && sale ? discountPercent(sale.usd, regular.usd) : 0;

  return {
    start: { price: regular, sale, saleOn: on, saleEndsAt: on ? (row?.sale_ends_at ?? null) : null, badge },
    status: on
      ? { label: `On sale, ${off}% off`, tone: "success", until: row?.sale_ends_at ?? null }
      : ended
        ? { label: "Sale ended", tone: "warning" }
        : { label: "Regular price", tone: "default" },
    updatedAt,
  };
}

async function Prices() {
  await requireAdmin("/admin/plugins");
  let rows: PluginPriceRow[] | null = [];
  let failed = false;
  try {
    rows = await readPluginPriceRows();
  } catch (err) {
    console.error("[admin] couldn't read the plug-in prices:", err instanceof Error ? err.message : err);
    failed = true;
  }
  const missing = rows === null;
  const bySlug = new Map((rows ?? []).map((row) => [row.plugin, row]));

  return (
    <div className="grid gap-6">
      <div>
        <h2 className="font-display text-2xl font-bold tracking-tight">Plug-in prices</h2>
        <p className="mt-1 max-w-2xl text-sm text-ink-400">
          What each plug-in costs in euros, złoty and dollars, its sales and the label on its card. A change shows in the shop as soon as
          it is saved; whoever is paying at that moment pays the price they were shown on the payment page.
        </p>
      </div>

      {(missing || failed) && (
        <p className="flex items-start gap-2 rounded-2xl border border-warning/30 bg-warning/10 p-4 text-sm text-ink-100" role="status">
          <CircleAlert className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden />
          <span>
            {missing
              ? "Prices can't be changed here yet: the site's database update 23 is missing. Run supabase/migrations/20261207000023_plugin_prices.sql in the Supabase SQL Editor, then reload this page. Until then the shop uses the prices written in the site's code."
              : "The prices couldn't be read just now. Reload the page in a moment."}
          </span>
        </p>
      )}

      {PLUGIN_LIST.map((plugin) => (
        <PluginPriceForm
          key={plugin.slug}
          plugin={{
            slug: plugin.slug,
            name: plugin.name,
            category: plugin.category,
            image: plugin.image,
            width: plugin.imageSize.width,
            height: plugin.imageSize.height,
            sold: plugin.price !== null,
          }}
          {...formOf(plugin, bySlug.get(plugin.slug))}
          disabled={missing || failed}
        />
      ))}
    </div>
  );
}

export default function AdminPluginsPage() {
  return (
    <Suspense fallback={<PageSkeleton rows={3} />}>
      <Prices />
    </Suspense>
  );
}
