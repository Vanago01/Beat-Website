"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { unstable_isUnrecognizedActionError, useSearchParams } from "next/navigation";
import { CircleAlert, CircleCheck, Clock, LockKeyhole, ShoppingBag } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/components/providers/auth-provider";
import { Button, buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/misc";
import { Price } from "@/components/beats/price";
import { PluginDownload } from "@/components/plugins/plugin-download";
import { SaleEnds } from "@/components/plugins/sale-label";
import { startPluginCheckout } from "@/actions/plugin-checkout";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { useCurrency } from "@/stores/currency";
import { discountPercent, pluginPlatforms, type PluginPrices, type PluginSlug } from "@/lib/plugin-catalog";
import { formatFileSize, PLATFORM_LABEL, type PluginDownloadInfo, type PluginPlatform } from "@/lib/plugin-files";

type Files = Partial<Record<PluginPlatform, PluginDownloadInfo>>;

/** Back from paying, the site may hear from Stripe a moment later: look this often, this many times. */
const LOOK_AGAIN_MS = 3000;
const LOOK_AGAIN_TIMES = 20;

function fileLine(file: PluginDownloadInfo | undefined) {
  if (!file) return "Coming soon";
  return [`Version ${file.version}`, formatFileSize(file.size)].filter(Boolean).join(" · ");
}

/** The price, the price before the discount crossed out beside it, how much is taken off and until when. */
export function PluginPriceTag({ price, listPrice, saleEndsAt }: { price: PluginPrices; listPrice?: PluginPrices | null; saleEndsAt?: string | null }) {
  const currency = useCurrency((s) => s.currency);
  const off = discountPercent(price[currency], listPrice?.[currency]);
  return (
    <div>
      <div className="flex flex-wrap items-end gap-x-3 gap-y-2" data-testid="plugin-price">
        <Price eur={price.eur} pln={price.pln} usd={price.usd} className="font-display text-5xl font-extrabold leading-none tracking-[-0.04em] text-ink-50" />
        {listPrice && off > 0 && (
          <>
            <s className="pb-0.5 text-xl text-ink-400">
              <span className="sr-only">instead of </span>
              <Price eur={listPrice.eur} pln={listPrice.pln} usd={listPrice.usd} />
            </s>
            <span className="mb-1 rounded-full bg-accent/15 px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.12em] text-accent-300">{off}% off</span>
          </>
        )}
      </div>
      {listPrice && off > 0 && saleEndsAt && <SaleEnds at={saleEndsAt} className="mt-2 block text-sm text-ink-300" />}
    </div>
  );
}

/**
 * The buy box of a plug-in that costs money. A visitor is asked to sign in; a
 * member sees the price and a button that leads to the card payment; whoever
 * bought it gets the downloads. This only decides what to show: the server
 * reads the price again when the payment starts, and checks the purchase again
 * before it hands out a file.
 */
export function PluginPurchase({
  plugin,
  name,
  price,
  listPrice,
  saleEndsAt,
  files,
}: {
  plugin: PluginSlug;
  name: string;
  price: PluginPrices;
  listPrice?: PluginPrices | null;
  saleEndsAt?: string | null;
  files: Files;
}) {
  const { user, loading, isAdmin, sessionVersion } = useAuth();
  const params = useSearchParams();
  // set by the address Stripe sends the buyer back to
  const bought = params.get("bought") === "1";
  const canceled = params.get("canceled") === "1";
  // set by the download address for someone who hasn't bought it
  const mustBuy = params.get("download") === "buy";
  const currency = useCurrency((s) => s.currency);
  const userId = user?.id ?? null;
  // null: not known yet
  const [owned, setOwned] = useState<boolean | null>(null);
  const [gaveUp, setGaveUp] = useState(false);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (!userId) {
      setOwned(null);
      return;
    }
    let active = true;
    let looks = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const look = async () => {
      // Members can read their own purchases, nobody else's (database update 22).
      const { data, error } = await getSupabaseBrowserClient()
        .from("plugin_purchases")
        .select("id")
        .eq("buyer_id", userId)
        .eq("plugin", plugin)
        .eq("status", "paid")
        .limit(1);
      if (!active) return;
      const has = !error && !!data?.length;
      setOwned(has);
      if (has || !bought) return;
      looks += 1;
      if (looks < LOOK_AGAIN_TIMES) timer = setTimeout(look, LOOK_AGAIN_MS);
      else setGaveUp(true);
    };
    look();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [userId, plugin, bought, sessionVersion]);

  if (loading || (userId && owned === null)) {
    return (
      <div className="grid gap-3" aria-busy>
        <Skeleton className="h-12 w-40 rounded-2xl" />
        <Skeleton className="mt-3 h-14 rounded-full" />
      </div>
    );
  }

  if (userId && (owned || isAdmin)) {
    return (
      <div>
        {bought && owned && (
          <p className="mb-5 flex items-start gap-2 rounded-2xl border border-success/30 bg-success/10 p-4 text-sm text-ink-100" data-testid="plugin-bought">
            <CircleCheck className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden />
            <span>Thank you - {name} is yours. A confirmation is on its way to your email address.</span>
          </p>
        )}
        <PluginDownload
          plugin={plugin}
          files={files}
          note={owned ? `${name} is yours. Use it in any music, commercial or not.` : "You run this site: you can download it without buying it."}
        />
      </div>
    );
  }

  const page = `/plugins/${plugin}`;
  const next = encodeURIComponent(page);
  // Back from paying, and the site hasn't heard from Stripe yet.
  const confirming = !!userId && bought && !gaveUp;
  // Nothing is sold while there is nothing to download (the server refuses it too).
  const systems = pluginPlatforms(plugin);
  const ready = systems.filter((platform) => files[platform]);
  const onTheirWay = systems.filter((platform) => !files[platform]);
  const names = (platforms: PluginPlatform[]) => platforms.map((platform) => PLATFORM_LABEL[platform]).join(" and ");

  const buy = () =>
    startTransition(async () => {
      let res: Awaited<ReturnType<typeof startPluginCheckout>>;
      try {
        res = await startPluginCheckout({ plugin, currency });
      } catch (err) {
        if (unstable_isUnrecognizedActionError(err)) {
          // The page was opened before the site was updated: the new version has the button.
          toast("The site was just updated", { description: "Loading the new version of this page: then click Buy again." });
          window.setTimeout(() => window.location.reload(), 1500);
          return;
        }
        toast.error("Checkout failed", { description: "The site couldn't be reached. Check your connection and try again." });
        return;
      }
      if (!res.ok) {
        toast.error("Checkout failed", { description: res.error });
        return;
      }
      window.location.assign(res.data.url);
    });

  return (
    <div>
      {confirming ? (
        <p className="mb-5 flex items-start gap-2 rounded-2xl border border-accent/30 bg-accent/10 p-4 text-sm text-ink-100" aria-live="polite">
          <Clock className="mt-0.5 h-4 w-4 shrink-0 animate-pulse" aria-hidden />
          <span>Confirming your payment. This usually takes a few seconds: the download appears here on its own.</span>
        </p>
      ) : bought && userId ? (
        <p className="mb-5 flex items-start gap-2 rounded-2xl border border-warning/30 bg-warning/10 p-4 text-sm text-ink-100" role="status">
          <CircleAlert className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden />
          <span>Your payment hasn&apos;t been confirmed yet. If you completed it, reload this page in a minute and the download will be here.</span>
        </p>
      ) : canceled ? (
        <p className="mb-5 flex items-start gap-2 rounded-2xl border border-white/10 bg-white/[0.04] p-4 text-sm text-ink-200" role="status">
          <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span>The payment was not completed. Nothing was charged.</span>
        </p>
      ) : mustBuy ? (
        <p className="mb-5 flex items-start gap-2 rounded-2xl border border-white/10 bg-white/[0.04] p-4 text-sm text-ink-200" role="status">
          <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span>{name} is downloaded after buying it.</span>
        </p>
      ) : null}

      <PluginPriceTag price={price} listPrice={listPrice} saleEndsAt={saleEndsAt} />

      {!ready.length ? (
        <p className="mt-6 rounded-2xl border border-white/10 bg-white/[0.04] p-4 text-center text-sm text-ink-200" data-testid="plugin-soon">
          Coming soon. The installers are on their way: check back in a little while.
        </p>
      ) : (
        <>
          {!confirming &&
            (userId ? (
              <Button variant="accent" size="xl" className="mt-6 w-full" loading={pending} onClick={buy} data-testid="plugin-buy">
                {!pending && <ShoppingBag className="h-[18px] w-[18px]" aria-hidden />}
                Buy {name}
              </Button>
            ) : (
              <Link href={`/login?next=${next}`} className={buttonVariants({ variant: "accent", size: "xl", className: "mt-6 w-full" })} data-testid="plugin-buy">
                <LockKeyhole className="h-[18px] w-[18px]" aria-hidden />
                Sign in to buy
              </Link>
            ))}

          {onTheirWay.length > 0 && (
            <p className="mt-3 text-center text-sm text-warning" role="note" data-testid="plugin-partly">
              For {names(ready)} for now. The {names(onTheirWay)} installer is on its way.
            </p>
          )}

          <p className="mt-4 text-center text-sm text-ink-300">
            {userId ? (
              "One payment by card. After that you download it here, as often as you need."
            ) : (
              <>
                Bought it already? Sign in and the download is here. No account yet?{" "}
                <Link href={`/register?next=${next}`} className="text-white underline-offset-4 hover:underline">
                  Create one - it&apos;s free
                </Link>
              </>
            )}
          </p>
        </>
      )}

      <dl className="mt-6 grid gap-2 border-t border-white/[0.07] pt-5 text-sm">
        {systems.map((platform) => (
          <div key={platform} className="flex items-baseline justify-between gap-4">
            <dt className="text-ink-200">{PLATFORM_LABEL[platform]}</dt>
            <dd className="font-mono text-xs text-ink-400">{fileLine(files[platform])}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
