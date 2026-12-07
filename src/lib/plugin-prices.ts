import "server-only";

import { cacheLife, cacheTag } from "next/cache";
import { createSupabasePublicClient } from "./supabase/public";
import { PLUGIN_CATALOG, type PluginListing, type PluginPrices, type PluginSlug } from "./plugin-catalog";
import type { Database } from "./database.types";

// What the plug-ins cost (database update 23): set by admins in Admin → Plug-ins.
// A plug-in without a row there, or a database without the update, keeps the
// price written in the catalog (plugin-catalog.ts). Whether a plug-in is free or
// sold is decided by the catalog alone: the plug-ins are built knowing it.

export type PluginPriceRow = Database["public"]["Tables"]["plugin_prices"]["Row"];

export interface PluginPricing {
  /** What it costs now, in each currency (the sale price during a sale). Null: free. */
  price: PluginPrices | null;
  /** During a sale: the regular price, shown crossed out. */
  listPrice: PluginPrices | null;
  /** When the sale ends by itself, if it does. */
  saleEndsAt: string | null;
  /** The label on its card, if any. */
  badge: string | null;
}

export type PluginPricingMap = Record<PluginSlug, PluginPricing>;

/** Tag of the cached prices: saving them in Admin → Plug-ins refreshes every page that shows them. */
export const PLUGIN_PRICES_TAG = "plugin-prices";

const SLUGS = Object.keys(PLUGIN_CATALOG) as PluginSlug[];

/** In a database without update 23 the table isn't there yet. */
export function isMissingPricesTable(error: { code?: string; message?: string } | null | undefined) {
  if (!error) return false;
  return error.code === "42P01" || error.code === "PGRST205" || /plugin_prices.*(schema cache|does not exist)/i.test(error.message ?? "");
}

const prices = (eur: number | null, pln: number | null, usd: number | null): PluginPrices | null =>
  eur !== null && pln !== null && usd !== null ? { eur, pln, usd } : null;

/** A sale that is on at this moment (not ended by its end time). */
export function saleIsOn(row: Pick<PluginPriceRow, "sale_eur" | "sale_ends_at">, now = Date.now()) {
  return row.sale_eur !== null && (!row.sale_ends_at || Date.parse(row.sale_ends_at) > now);
}

/** The price written in the catalog: what a plug-in costs until an admin sets one. */
export function catalogPricing(plugin: PluginSlug): PluginPricing {
  const listing: PluginListing = PLUGIN_CATALOG[plugin];
  return { price: listing.price, listPrice: listing.listPrice ?? null, saleEndsAt: null, badge: listing.badge ?? null };
}

/** What a plug-in costs, from its row in the database (if it has one) at a moment. */
export function pricingFrom(plugin: PluginSlug, row: PluginPriceRow | undefined, now = Date.now()): PluginPricing {
  const fallback = catalogPricing(plugin);
  if (!row) return fallback;
  // A free plug-in stays free; only its label comes from the database.
  if (!fallback.price) return { ...fallback, badge: row.badge };
  const regular = prices(row.price_eur, row.price_pln, row.price_usd);
  if (!regular) return { ...fallback, badge: row.badge };
  const sale = prices(row.sale_eur, row.sale_pln, row.sale_usd);
  if (sale && saleIsOn(row, now)) return { price: sale, listPrice: regular, saleEndsAt: row.sale_ends_at, badge: row.badge };
  return { price: regular, listPrice: null, saleEndsAt: null, badge: row.badge };
}

/** The rows as they are in the database. Null: the table isn't there yet (update 23). Throws on any other error. */
export async function readPluginPriceRows(): Promise<PluginPriceRow[] | null> {
  const { data, error } = await createSupabasePublicClient().from("plugin_prices").select("*");
  if (error) {
    if (isMissingPricesTable(error)) return null;
    throw new Error(error.message);
  }
  return data ?? [];
}

function mapFrom(rows: PluginPriceRow[] | null, now = Date.now()): PluginPricingMap {
  const bySlug = new Map((rows ?? []).map((row) => [row.plugin, row]));
  return Object.fromEntries(SLUGS.map((slug) => [slug, pricingFrom(slug, bySlug.get(slug), now)])) as PluginPricingMap;
}

/**
 * The prices right now, straight from the database: what the checkout charges.
 * Throws when the database can't be read (nothing is sold at a guessed price).
 */
export async function loadPluginPricing(): Promise<PluginPricingMap> {
  return mapFrom(await readPluginPriceRows());
}

/**
 * The prices the pages show. Cached: refreshed at once when an admin saves them,
 * and within a minute or so when a sale ends by itself.
 */
export async function getPluginPricing(): Promise<PluginPricingMap> {
  "use cache";
  cacheLife("minutes");
  cacheTag(PLUGIN_PRICES_TAG);

  try {
    return mapFrom(await readPluginPriceRows());
  } catch (err) {
    console.error("[plugins] couldn't read the prices:", err instanceof Error ? err.message : err);
    return mapFrom(null);
  }
}
