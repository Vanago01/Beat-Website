/**
 * The plug-ins on the site, in the order /plugins lists them. To add one: an
 * entry here, its page at /plugins/<slug>, and its installers in the plug-in
 * bucket under <slug>/ (see README, "Plug-in downloads").
 */
export interface PluginPrices {
  eur: number;
  pln: number;
  usd: number;
}

export interface PluginListing {
  name: string;
  /** What kind of plug-in it is, e.g. "Delay" or "Reverb". */
  category: string;
  /** Formats and systems, e.g. "VST3 · AU · Windows & Mac". */
  formats: string;
  /**
   * Price in cents / grosze in each currency; null for a free plug-in. A plug-in
   * with a price is bought once (card payment) and only then downloaded.
   *
   * Whether a plug-in is free or sold is decided here (the plug-ins are built
   * knowing it). The amounts are only where the prices start: once the site's
   * database update 23 is in, admins set them in Admin → Plug-ins
   * (src/lib/plugin-prices.ts), sales included.
   */
  price: PluginPrices | null;
  /**
   * The regular price while the price above is a sale price: shown crossed out
   * next to it, with how much is taken off. Leave out when there is no sale.
   */
  listPrice?: PluginPrices;
  /**
   * The picture on its card: a screenshot cropped to the plug-in's window
   * (nothing around it), shown whole on the card. Any shape works.
   */
  image: string;
  /** The picture's size in pixels. */
  imageSize: { width: number; height: number };
  /** A few words under its name, e.g. "Creative delay that bends time". */
  tagline: string;
  /** Its own colour (from its design), for the shapes behind it on the card. */
  color: string;
  /**
   * A small label on its card, e.g. "New" (also set in Admin → Plug-ins). During
   * a sale, a card without a label says how much is taken off.
   */
  badge?: string;
}

export const PLUGIN_CATALOG = {
  nebula: {
    name: "NEBULA",
    category: "Vocal mixing",
    formats: "VST3 · AU · Windows & Mac",
    price: null,
    image: "/plugins/nebula/card.webp",
    imageSize: { width: 1920, height: 1179 },
    tagline: "A vocal chain built for your song",
    color: "#5aa9ff",
    badge: "New",
  },
  voicesynth: {
    name: "VoiceSynth",
    category: "Voice to instrument",
    formats: "VST3 · AU · Windows & Mac",
    // $25 instead of $99 (the same in database update 23, where admins change it). The
    // euro and złoty prices are close to the same amounts at the site's own rates
    // (€1 = $1.15 = 4.25 zł), in whole euros and złoty picked so the discount rounds to
    // 75% in every currency.
    price: { eur: 2200, pln: 9500, usd: 2500 },
    listPrice: { eur: 8700, pln: 37500, usd: 9900 },
    image: "/plugins/voicesynth/main.webp",
    imageSize: { width: 1600, height: 1025 },
    tagline: "Sing it. Hear a synthesizer.",
    color: "#2fd3c7",
  },
  voxshimmer: {
    name: "VOXSHIMMER",
    category: "Vocal reverb",
    formats: "VST3 · AU · Windows & Mac",
    price: null,
    image: "/plugins/voxshimmer/card.webp",
    imageSize: { width: 1523, height: 975 },
    tagline: "Ethereal shimmer for vocals",
    color: "#9b6bff",
    badge: "New",
  },
  dlay: {
    name: "DLAY",
    category: "Delay",
    formats: "VST3 · AU · Windows & Mac",
    price: null,
    image: "/plugins/dlay/time.webp",
    imageSize: { width: 1920, height: 1080 },
    tagline: "Creative delay that bends time",
    color: "#ee5ea9",
  },
} as const satisfies Record<string, PluginListing>;

export type PluginSlug = keyof typeof PLUGIN_CATALOG;

export type PluginListItem = PluginListing & { slug: PluginSlug };

export const PLUGIN_LIST: PluginListItem[] = (Object.keys(PLUGIN_CATALOG) as PluginSlug[]).map((slug) => ({ slug, ...PLUGIN_CATALOG[slug] }));

export const pluginHref = (slug: PluginSlug) => `/plugins/${slug}`;

/** How much is taken off the price before the discount, in whole percent (0 without a discount). */
export function discountPercent(price: number | null | undefined, listPrice: number | null | undefined) {
  if (!price || !listPrice || listPrice <= price) return 0;
  return Math.round((1 - price / listPrice) * 100);
}
