"use client";

import { useEffect, useState, useTransition } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { Badge, Card } from "@/components/ui/misc";
import { Switch } from "@/components/ui/controls";
import { updatePluginPrice } from "@/actions/admin";
import { CURRENCIES, type Currency } from "@/lib/constants";
import { discountPercent, type PluginPrices, type PluginSlug } from "@/lib/plugin-catalog";
import { formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";

type Amounts = Record<Currency, string>;

export interface PluginPriceFormProps {
  plugin: { slug: PluginSlug; name: string; category: string; image: string; width: number; height: number; sold: boolean };
  /** What the form starts with: what is saved, or the catalog's price before anything is. */
  start: { price: PluginPrices | null; sale: PluginPrices | null; saleOn: boolean; saleEndsAt: string | null; badge: string };
  /** What shoppers see now, in a few words, e.g. "On sale, 75% off", and when the sale ends. */
  status: { label: string; tone: "success" | "accent" | "default" | "warning"; until?: string | null };
  updatedAt: string | null;
  /** No saving before the database update is in. */
  disabled: boolean;
}

const dayFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long" });

const MIN_LABEL: Record<Currency, string> = { eur: "€0.50", pln: "2 zł", usd: "$0.50" };

/** 8700 → "87", 2250 → "22.50". */
const toMajor = (minor: number | null | undefined) => (minor == null ? "" : minor % 100 ? (minor / 100).toFixed(2) : String(minor / 100));

/** "87", "87.5", "87,50" → 8750. NaN for anything else. */
function toMinor(text: string) {
  const clean = text.replace(/\s/g, "").replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(clean)) return Number.NaN;
  return Math.round(Number(clean) * 100);
}

const amountsOf = (prices: PluginPrices | null): Amounts => ({ eur: toMajor(prices?.eur), pln: toMajor(prices?.pln), usd: toMajor(prices?.usd) });

/** The amounts in cents / grosze, or the first currency that isn't a number. */
function parse(amounts: Amounts): { prices: PluginPrices } | { bad: Currency } {
  const out = {} as PluginPrices;
  for (const { code } of CURRENCIES) {
    const value = toMinor(amounts[code]);
    if (Number.isNaN(value)) return { bad: code };
    out[code] = value;
  }
  return { prices: out };
}

/** The date in a date field (yyyy-mm-dd) of a moment, on this computer's calendar. */
function localDay(iso: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function AmountInputs({
  id,
  name,
  values,
  onChange,
  disabled,
  below,
}: {
  id: string;
  name: string;
  values: Amounts;
  onChange: (values: Amounts) => void;
  disabled?: boolean;
  below?: (code: Currency) => React.ReactNode;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      {CURRENCIES.map(({ code, label }) => (
        <div key={code}>
          <label className="relative block">
            <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 font-mono text-xs text-ink-400">{label}</span>
            <Input
              id={`${id}-${code}`}
              inputMode="decimal"
              autoComplete="off"
              value={values[code]}
              disabled={disabled}
              onChange={(e) => onChange({ ...values, [code]: e.target.value })}
              aria-invalid={values[code] !== "" && Number.isNaN(toMinor(values[code]))}
              aria-label={`${name} in ${label}`}
              className="pl-14 tabular-nums"
            />
          </label>
          {below?.(code)}
        </div>
      ))}
    </div>
  );
}

/**
 * One plug-in in Admin → Plug-ins: its regular price in each currency, a sale
 * (with the share taken off worked out as you type, and an optional last day),
 * and the label on its card. A free plug-in only has the label.
 */
export function PluginPriceForm({ plugin, start, status, updatedAt, disabled }: PluginPriceFormProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [regular, setRegular] = useState<Amounts>(() => amountsOf(start.price));
  const [saleOn, setSaleOn] = useState(start.saleOn);
  const [sale, setSale] = useState<Amounts>(() => amountsOf(start.sale));
  const [endsOn, setEndsOn] = useState(() => (start.saleOn ? localDay(start.saleEndsAt) : ""));
  const [badge, setBadge] = useState(start.badge);
  const [percent, setPercent] = useState("");
  // Today on this computer's calendar: known once the page runs in the browser.
  const [today, setToday] = useState<string>();
  useEffect(() => setToday(localDay(new Date().toISOString())), []);

  const id = `plugin-${plugin.slug}`;
  const regularParsed = parse(regular);
  const saleParsed = parse(sale);
  const regularPrices = "prices" in regularParsed ? regularParsed.prices : null;
  const salePrices = saleOn && "prices" in saleParsed ? saleParsed.prices : null;

  // Fills the sale prices with the regular ones less a share (to the cent, so the share shown is the one asked for).
  const fillFromPercent = () => {
    const share = Number(percent.replace(",", "."));
    if (!regularPrices) return void toast.error("Enter the regular price first.");
    if (!(share > 0 && share < 100)) return void toast.error("Enter how much to take off, between 1 and 99%.");
    const next = {} as Amounts;
    for (const { code } of CURRENCIES) next[code] = toMajor(Math.round(regularPrices[code] * (1 - share / 100)));
    setSale(next);
  };

  const save = () => {
    let price: PluginPrices | null = null;
    let salePrice: PluginPrices | null = null;
    if (plugin.sold) {
      if ("bad" in regularParsed) return void toast.error(`The regular ${regularParsed.bad.toUpperCase()} price isn't a number, e.g. 99 or 99.50.`);
      price = regularParsed.prices;
      if (saleOn) {
        if ("bad" in saleParsed) return void toast.error(`The ${saleParsed.bad.toUpperCase()} sale price isn't a number, e.g. 49 or 49.50.`);
        salePrice = saleParsed.prices;
      }
    }
    // The last day of the sale, until midnight on this computer's calendar.
    const saleEndsAt = plugin.sold && saleOn && endsOn ? new Date(`${endsOn}T23:59:59`).toISOString() : null;
    startTransition(async () => {
      const res = await updatePluginPrice({ plugin: plugin.slug, price, sale: salePrice, saleEndsAt, badge });
      if (!res.ok) return void toast.error(res.error);
      toast.success(`${plugin.name} saved`, { description: "The shop shows it now." });
      router.refresh();
    });
  };

  // What shoppers will see once this is saved.
  const saleTooHigh = !!(regularPrices && salePrices && CURRENCIES.some(({ code }) => salePrices[code] >= regularPrices[code]));
  const preview =
    plugin.sold && regularPrices && !saleTooHigh
      ? CURRENCIES.map(({ code }) =>
          salePrices
            ? `${formatPrice(salePrices[code], code)} instead of ${formatPrice(regularPrices[code], code)}`
            : formatPrice(regularPrices[code], code),
        ).join(" · ")
      : null;

  return (
    <Card className="p-6" data-testid="plugin-price-form">
      <div className="flex flex-wrap items-center gap-4">
        <div className="grid h-14 w-20 shrink-0 place-items-center overflow-hidden rounded-xl bg-ink-950/60">
          <Image src={plugin.image} width={plugin.width} height={plugin.height} alt="" sizes="80px" className="h-auto max-h-full w-auto max-w-full" />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-lg font-bold">{plugin.name}</h2>
          <p className="text-sm text-ink-400">
            {plugin.category} · {plugin.sold ? "Sold" : "Free for members"}
          </p>
        </div>
        <Badge tone={status.tone}>
          {status.label}
          {status.until && (
            // on this computer's calendar, like the date field below
            <span suppressHydrationWarning> until {dayFmt.format(new Date(status.until))}</span>
          )}
        </Badge>
      </div>

      {plugin.sold ? (
        <div className="mt-6 grid gap-6 border-t border-white/[0.06] pt-6">
          <Field label="Regular price" hint={`The lowest card payment is ${MIN_LABEL.eur}, ${MIN_LABEL.pln} or ${MIN_LABEL.usd}.`}>
            <AmountInputs id={`${id}-regular`} name="Regular price" values={regular} onChange={setRegular} disabled={disabled} />
          </Field>

          <div className="rounded-2xl border border-white/[0.07] p-4 sm:p-5">
            <label className="flex cursor-pointer items-center justify-between gap-4">
              <span>
                <span className="block text-sm font-semibold">On sale</span>
                <span className="block text-xs text-ink-400">The shop shows the sale price, with the regular price crossed out.</span>
              </span>
              <Switch checked={saleOn} onChange={setSaleOn} label={`${plugin.name} on sale`} disabled={disabled} />
            </label>

            {saleOn && (
              <div className="mt-5 grid gap-5">
                <div className="flex flex-wrap items-end gap-3">
                  <Field label="Take off" htmlFor={`${id}-percent`} className="w-32">
                    <label className="relative block">
                      <Input
                        id={`${id}-percent`}
                        inputMode="decimal"
                        value={percent}
                        disabled={disabled}
                        onChange={(e) => setPercent(e.target.value)}
                        placeholder="50"
                        className="pr-10 tabular-nums"
                      />
                      <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-sm text-ink-400">%</span>
                    </label>
                  </Field>
                  <Button variant="secondary" size="sm" className="h-11" onClick={fillFromPercent} disabled={disabled}>
                    Fill in the sale prices
                  </Button>
                </div>

                <Field label="Sale price">
                  <AmountInputs
                    id={`${id}-sale`}
                    name="Sale price"
                    values={sale}
                    onChange={setSale}
                    disabled={disabled}
                    below={(code) => {
                      const off = regularPrices && salePrices ? discountPercent(salePrices[code], regularPrices[code]) : 0;
                      const higher = regularPrices && salePrices && salePrices[code] >= regularPrices[code];
                      return (
                        <p className={cn("mt-1.5 text-xs tabular-nums", higher ? "text-danger" : "text-ink-400")}>
                          {higher ? "Not lower than the regular price" : off ? `${off}% off` : "\u00a0"}
                        </p>
                      );
                    }}
                  />
                </Field>

                <Field
                  label="Last day of the sale"
                  htmlFor={`${id}-ends`}
                  optional
                  hint="The sale ends by itself at midnight that day. Leave it empty to keep the sale on until you turn it off here."
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <Input
                      id={`${id}-ends`}
                      type="date"
                      value={endsOn}
                      min={today}
                      disabled={disabled}
                      onChange={(e) => setEndsOn(e.target.value)}
                      className="w-auto [color-scheme:dark]"
                      suppressHydrationWarning
                    />
                    {endsOn && (
                      <Button variant="ghost" size="sm" onClick={() => setEndsOn("")} disabled={disabled}>
                        No last day
                      </Button>
                    )}
                  </div>
                </Field>
              </div>
            )}
          </div>
        </div>
      ) : (
        <p className="mt-6 border-t border-white/[0.06] pt-6 text-sm leading-relaxed text-ink-300">
          {plugin.name} is free for every member. A free plug-in can&apos;t be given a price here: the plug-in itself is built
          free or paid, so that takes a new build of it.
        </p>
      )}

      <Field
        label="Label on its card"
        htmlFor={`${id}-badge`}
        optional
        className="mt-6 max-w-sm"
        hint={plugin.sold ? "For example New. During a sale, a card without a label shows how much is taken off." : "For example New."}
      >
        <Input id={`${id}-badge`} value={badge} maxLength={24} disabled={disabled} onChange={(e) => setBadge(e.target.value)} placeholder="None" />
      </Field>

      {preview && (
        <p className="mt-6 text-sm text-ink-300">
          <span className="text-ink-400">Shoppers see: </span>
          <span className="tabular-nums text-ink-100">{preview}</span>
        </p>
      )}

      <div className="mt-6 flex flex-wrap items-center gap-4">
        <Button onClick={save} loading={pending} disabled={disabled}>
          Save {plugin.name}
        </Button>
        {updatedAt && <p className="text-xs text-ink-400">Last changed {updatedAt}</p>}
      </div>
    </Card>
  );
}
