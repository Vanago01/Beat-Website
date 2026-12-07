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
   */
  price: PluginPrices | null;
  /**
   * What it cost before the discount, in each currency: shown crossed out next
   * to the price, with how much is taken off. Leave out when there is no discount.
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
  /** A small label on its card, e.g. "New". */
  badge?: string;
  /** Where its source code is, for open-source plug-ins. */
  sourceUrl?: string;
}

export const PLUGIN_CATALOG = {
  voicesynth: {
    name: "VoiceSynth",
    category: "Voice to instrument",
    formats: "VST3 · AU · Windows & Mac",
    // $25 instead of $100. The euro and złoty prices are the same amounts at the
    // site's own rates (€1 = $1.15 = 4.25 zł), rounded to whole euros and złoty;
    // each crossed-out price is four times the price, so it is 75% off in every currency.
    price: { eur: 2200, pln: 9500, usd: 2500 },
    listPrice: { eur: 8800, pln: 38000, usd: 10000 },
    image: "/plugins/voicesynth/main.webp",
    imageSize: { width: 1600, height: 1025 },
    tagline: "Sing it. Hear a synthesizer.",
    color: "#2fd3c7",
    badge: "75% off",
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
    sourceUrl: "https://github.com/Vanago01/VOXSHIMMER-VST",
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
    sourceUrl: "https://github.com/Vanago01/DLAY-VST",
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
