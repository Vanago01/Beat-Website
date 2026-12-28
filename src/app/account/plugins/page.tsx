import type { Metadata } from "next";
import { Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import { AlertCircle, ArrowUpRight, Ban, CircleCheck, Download, FileText, PlugZap, RefreshCw } from "lucide-react";
import { requireViewer } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { Badge, EmptyState } from "@/components/ui/misc";
import { buttonVariants } from "@/components/ui/button";
import { PageSkeleton } from "@/components/account/page-skeleton";
import { formatPrice } from "@/lib/format";
import { PLUGIN_LIST, pluginHref, pluginPlatforms, type PluginListItem } from "@/lib/plugin-catalog";
import { compareVersions, PLATFORM_LABEL, PLUGIN_PLATFORMS, type PluginDownloadInfo, type PluginPlatform } from "@/lib/plugin-files";
import { getPluginDownloads } from "@/lib/plugins";
import { canDownloadPlugin, isMissingPurchasesTable } from "@/lib/plugin-purchases";
import { cn } from "@/lib/utils";
import type { Currency } from "@/lib/constants";
import { LocalTime } from "@/components/ui/local-time";

export const metadata: Metadata = { title: "Plug-ins", robots: { index: false } };

interface Purchase {
  id: string;
  purchase_number: number;
  plugin: string;
  status: string;
  currency: Currency;
  amount: number;
  paid_at: string | null;
  refunded_at: string | null;
  created_at: string;
}

interface DownloadRow {
  plugin: string;
  platform: string;
  version: string | null;
  created_at: string;
}

/** The plug-ins of the account: what it bought (also when refunded) and the free ones it downloaded. */
async function loadAccountPlugins(userId: string) {
  const supabase = await createSupabaseServerClient();
  // Members read their own purchases (database update 22; without it there are none).
  const purchasesQuery = supabase
    .from("plugin_purchases")
    .select("id, purchase_number, plugin, status, currency, amount, paid_at, refunded_at, created_at")
    .eq("buyer_id", userId)
    .in("status", ["paid", "refunded"])
    .order("created_at", { ascending: false });

  // Download records are for admins only (database update 19): read on the server, for this member alone.
  const downloadsQuery = (async (): Promise<DownloadRow[]> => {
    try {
      const { data, error } = await createSupabaseAdminClient()
        .from("plugin_downloads")
        .select("plugin, platform, version, created_at")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(500);
      if (error) throw new Error(error.message);
      return data ?? [];
    } catch (err) {
      console.error("[account] couldn't read the plug-in downloads:", err instanceof Error ? err.message : err);
      return [];
    }
  })();

  const [{ data: purchaseRows, error }, downloads] = await Promise.all([purchasesQuery, downloadsQuery]);
  if (error && !isMissingPurchasesTable(error)) throw new Error(error.message);
  return { purchases: (purchaseRows ?? []) as Purchase[], downloads };
}

/** What the member downloaded last for each system: the version, and when. */
function lastDownloads(rows: DownloadRow[]) {
  const last: Partial<Record<PluginPlatform, { version: string | null; at: string }>> = {};
  for (const row of rows) {
    const platform = row.platform as PluginPlatform;
    if (PLUGIN_PLATFORMS.includes(platform) && !last[platform]) last[platform] = { version: row.version, at: row.created_at };
  }
  return last;
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-0.5 py-2.5 sm:grid-cols-[9rem_1fr] sm:gap-4">
      <dt className="text-sm text-ink-400">{label}</dt>
      <dd className="text-sm text-ink-100">{children}</dd>
    </div>
  );
}

function PlatformLine({
  plugin,
  platform,
  mine,
  newest,
  allowed,
}: {
  plugin: PluginListItem;
  platform: PluginPlatform;
  mine: { version: string | null; at: string } | undefined;
  newest: PluginDownloadInfo | undefined;
  allowed: boolean;
}) {
  const href = `/api/plugins/${plugin.slug}/download?platform=${platform}`;
  const behind = !!(mine && newest && (!mine.version || compareVersions(newest.version, mine.version) > 0));
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 py-3" data-testid={`plugin-${platform}`}>
      <div className="min-w-0">
        <p className="text-sm font-medium text-ink-100">{PLATFORM_LABEL[platform]}</p>
        <p className="mt-0.5 text-xs text-ink-400">
          {mine ? (
            <>
              You downloaded <span className="font-mono text-ink-200">{mine.version ?? "an earlier version"}</span> on <LocalTime value={mine.at} />
            </>
          ) : (
            "Not downloaded with this account yet"
          )}
          {" · "}
          {!newest ? (
            "coming soon"
          ) : mine && !behind ? (
            <span className="inline-flex items-center gap-1 text-success">
              <CircleCheck className="h-3 w-3" aria-hidden /> up to date
            </span>
          ) : (
            <>
              newest <span className="font-mono text-ink-200">{newest.version}</span>
            </>
          )}
        </p>
      </div>
      {allowed && newest ? (
        behind ? (
          <a href={href} className={buttonVariants({ variant: "accent", size: "sm" })} data-testid="plugin-update">
            <RefreshCw className="h-3.5 w-3.5" aria-hidden /> Update to {newest.version}
          </a>
        ) : mine ? (
          <a href={href} className={buttonVariants({ variant: "ghost", size: "sm" })}>
            <Download className="h-3.5 w-3.5" aria-hidden /> Download again
          </a>
        ) : (
          <a href={href} className={buttonVariants({ variant: "secondary", size: "sm" })}>
            <Download className="h-3.5 w-3.5" aria-hidden /> Download {newest.version}
          </a>
        )
      ) : null}
    </li>
  );
}

async function PluginsList() {
  const viewer = await requireViewer("/account/plugins");
  let data: Awaited<ReturnType<typeof loadAccountPlugins>>;
  try {
    data = await loadAccountPlugins(viewer.id);
  } catch (err) {
    return <EmptyState title="Couldn't load your plug-ins" description={err instanceof Error ? err.message : "Please try again in a moment."} />;
  }

  const entries = (
    await Promise.all(
      PLUGIN_LIST.map(async (plugin) => {
        const purchases = data.purchases.filter((p) => p.plugin === plugin.slug);
        const purchase = purchases.find((p) => p.status === "paid") ?? purchases[0] ?? null;
        const downloads = data.downloads.filter((d) => d.plugin === plugin.slug);
        if (!purchase && !downloads.length) return null;
        const [newest, allowed] = await Promise.all([getPluginDownloads(plugin.slug), canDownloadPlugin(viewer, plugin.slug)]);
        return { plugin, purchase, last: lastDownloads(downloads), newest, allowed };
      }),
    )
  ).filter((entry) => entry !== null);

  if (!entries.length) {
    return (
      <EmptyState
        icon={<PlugZap className="h-6 w-6" />}
        title="No plug-ins yet"
        description="Plug-ins you buy or download with this account appear here, with their licence and their newest version."
        action={
          <Link href="/plugins" className={buttonVariants()}>
            See the plug-ins
          </Link>
        }
      />
    );
  }

  const email = viewer.email ?? "your account's email address";

  return (
    <ul className="space-y-4">
      {entries.map(({ plugin, purchase, last, newest, allowed }) => {
        const free = plugin.price === null;
        const refunded = !free && purchase?.status === "refunded";
        const bought = !free && purchase?.status === "paid";
        // The site's admins (signed in with two-factor) download and use a plug-in that costs money without buying it.
        const licensed = free || bought;
        const computers = plugin.offline
          ? "As many as you like. It works offline and never asks you to sign in."
          : "As many as you like. Sign in once on each, in the plug-in, with this account; then it works offline too.";
        const updates = allowed && pluginPlatforms(plugin.slug).some((platform) => {
          const mine = last[platform];
          const top = newest[platform];
          return !!(mine && top && (!mine.version || compareVersions(top.version, mine.version) > 0));
        });

        return (
          <li
            key={plugin.slug}
            id={plugin.slug}
            className={cn("glass scroll-mt-28 rounded-3xl p-5 md:p-6", refunded && "opacity-70")}
            data-testid="account-plugin"
          >
            <div className="flex flex-wrap items-center gap-4">
              <div className="grid h-16 w-24 shrink-0 place-items-center overflow-hidden rounded-xl bg-ink-950/60">
                <Image
                  src={plugin.image}
                  width={plugin.imageSize.width}
                  height={plugin.imageSize.height}
                  alt=""
                  sizes="96px"
                  className="h-auto max-h-full w-auto max-w-full"
                />
              </div>
              <div className="min-w-[10rem] flex-1">
                <Link href={pluginHref(plugin.slug)} className="font-display text-xl font-bold tracking-tight hover:underline">
                  {plugin.name}
                </Link>
                <p className="text-sm text-ink-300">
                  {plugin.category} · {plugin.formats}
                </p>
              </div>
              {refunded ? (
                <Badge tone="danger">
                  <Ban className="h-3 w-3" aria-hidden /> Refunded
                </Badge>
              ) : updates ? (
                <Badge tone="accent">
                  <RefreshCw className="h-3 w-3" aria-hidden /> Update available
                </Badge>
              ) : (
                <Badge tone="success">
                  <CircleCheck className="h-3 w-3" aria-hidden /> {licensed ? "Licensed" : "Owner"}
                </Badge>
              )}
            </div>

            <div className="mt-5 grid gap-6 border-t border-white/[0.06] pt-5 lg:grid-cols-2 lg:gap-10">
              <section aria-label={`${plugin.name} licence`}>
                <h3 className="text-xs font-medium text-ink-300">Licence</h3>
                <dl className="mt-1 divide-y divide-white/[0.05]">
                  {refunded && purchase ? (
                    <Row label="Status">
                      Refunded{purchase.refunded_at ? <> on <LocalTime value={purchase.refunded_at} /></> : ""}: the licence ended with the refund.
                    </Row>
                  ) : licensed ? (
                    <>
                      <Row label="Licensed to">{email}</Row>
                      <Row label="Licence">
                        {bought && purchase ? (
                          <>
                            Bought, purchase <span className="font-mono">#{purchase.purchase_number}</span>
                          </>
                        ) : (
                          "Free with your VBEATS account"
                        )}
                      </Row>
                      {bought && purchase && (
                        <Row label="Bought on">
                          <LocalTime value={purchase.paid_at ?? purchase.created_at} /> ·{" "}
                          <span className="tabular-nums">{formatPrice(purchase.amount, purchase.currency, { exact: true })}</span>
                        </Row>
                      )}
                      <Row label="Computers">{computers}</Row>
                      <Row label="Your music">Yours to release and sell, commercial or not. No credit or royalties owed.</Row>
                    </>
                  ) : (
                    <>
                      <Row label="Owner">You run this site, so {plugin.name} is yours to download and use without buying it.</Row>
                      <Row label="Computers">{computers}</Row>
                    </>
                  )}
                </dl>
                {licensed && (
                  <a
                    href={`/api/plugins/${plugin.slug}/licence`}
                    target="_blank"
                    rel="noopener"
                    className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "mt-3")}
                    data-testid="plugin-licence-pdf"
                  >
                    <FileText className="h-3.5 w-3.5" aria-hidden /> Licence PDF
                  </a>
                )}
              </section>

              <section aria-label={`${plugin.name} versions`}>
                <h3 className="text-xs font-medium text-ink-300">Versions</h3>
                {refunded ? (
                  <p className="mt-3 text-sm text-ink-300">
                    Refunded plug-ins can&apos;t be downloaded.{" "}
                    <Link href={`${pluginHref(plugin.slug)}#download`} className="text-white underline-offset-4 hover:underline">
                      Buy it again
                    </Link>
                  </p>
                ) : (
                  <>
                    <ul className="mt-1 divide-y divide-white/[0.05]">
                      {pluginPlatforms(plugin.slug).map((platform) => (
                        <PlatformLine key={platform} plugin={plugin} platform={platform} mine={last[platform]} newest={newest[platform]} allowed={allowed} />
                      ))}
                    </ul>
                    <p className="mt-3 text-xs leading-relaxed text-ink-400">
                      {plugin.offline
                        ? "Install an update over the version you have: your settings stay. The plug-in works offline, so look here for new versions."
                        : "Install an update over the version you have: your settings and your sign-in stay. The plug-in also tells you when a new version is out."}
                    </p>
                  </>
                )}
                <Link href={pluginHref(plugin.slug)} className="mt-3 inline-flex items-center gap-1 text-sm text-accent-300 hover:text-white">
                  {plugin.name}&apos;s page <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
                </Link>
              </section>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/** Why a licence link brought the visitor back here. */
const NOTICES: Record<string, string> = {
  refunded: "That plug-in was refunded, so its licence isn't available any more.",
  "not-yours": "That plug-in isn't licensed to this account. If you bought it with another account, sign out and sign in with that one.",
  failed: "The licence couldn't be prepared. Please try again in a moment.",
};

async function Content({ searchParams }: { searchParams: PageProps<"/account/plugins">["searchParams"] }) {
  const sp = await searchParams;
  const notice = typeof sp.notice === "string" ? NOTICES[sp.notice] : undefined;
  return (
    <>
      {notice && (
        <p role="alert" className="mb-5 flex items-start gap-2.5 rounded-2xl border border-warning/30 bg-warning/10 px-4 py-3 text-sm text-ink-100">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden /> {notice}
        </p>
      )}
      <PluginsList />
    </>
  );
}

export default function AccountPluginsPage({ searchParams }: PageProps<"/account/plugins">) {
  return (
    <>
      <div className="mb-6">
        <h2 className="font-display text-2xl font-bold">Plug-ins</h2>
        <p className="mt-1 text-sm text-ink-300">Your plug-ins, their licence and their newest version. Download an update here when one is out.</p>
      </div>
      <Suspense fallback={<PageSkeleton rows={2} />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </>
  );
}
