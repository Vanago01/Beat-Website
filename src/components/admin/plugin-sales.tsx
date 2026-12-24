import Link from "next/link";
import { ShoppingBag } from "lucide-react";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { PluginRefundButton } from "@/components/admin/admin-actions";
import { Badge, EmptyState } from "@/components/ui/misc";
import { buttonVariants } from "@/components/ui/button";
import { formatPrice } from "@/lib/format";
import { PLUGIN_CATALOG, type PluginSlug } from "@/lib/plugin-catalog";
import { LocalTime } from "@/components/ui/local-time";

const PAGE = 50;

const pluginName = (slug: string) => (Object.hasOwn(PLUGIN_CATALOG, slug) ? PLUGIN_CATALOG[slug as PluginSlug].name : slug.toUpperCase());
const plural = (n: number, one: string, many: string) => `${n.toLocaleString("en")} ${n === 1 ? one : many}`;

const STATUS: Record<string, { label: string; tone: "success" | "warning" | "danger" | "default" }> = {
  paid: { label: "paid", tone: "success" },
  pending: { label: "awaiting payment", tone: "warning" },
  refunded: { label: "refunded", tone: "danger" },
  failed: { label: "failed", tone: "default" },
};

/**
 * Admin → Orders → Plug-in sales: every purchase of a plug-in that costs money,
 * newest first, with a refund button. Payment pages nobody finished aren't listed.
 */
export async function PluginSalesList({ page }: { page: number }) {
  const supabase = await createSupabaseServerClient();
  const [{ data, count, error }, { data: stats }] = await Promise.all([
    supabase
      .from("plugin_purchases")
      .select(
        "id, purchase_number, plugin, status, currency, amount, list_amount, refunded_amount, buyer_email, created_at, paid_at, member:profiles!plugin_purchases_buyer_id_fkey(username, display_name, producer_name)",
        { count: "exact" },
      )
      .neq("status", "canceled")
      .order("created_at", { ascending: false })
      .range(page * PAGE, page * PAGE + PAGE - 1),
    supabase.rpc("plugin_sales_stats"),
  ]);

  if (error) {
    // A database without update 22 has no such table yet.
    const missing = /plugin_purchases|schema cache|does not exist/i.test(error.message);
    return (
      <EmptyState
        icon={<ShoppingBag className="h-6 w-6" />}
        title={missing ? "Not set up yet" : "Couldn't load the plug-in sales"}
        description={missing ? "Selling plug-ins needs the site's database update 22." : error.message}
      />
    );
  }

  const total = count ?? 0;
  return (
    <>
      {!!stats?.length && (
        <div className="mb-5 flex flex-wrap gap-3">
          {stats.map((s) => (
            <div key={`${s.plugin}-${s.currency}`} className="glass rounded-2xl px-4 py-3 text-sm">
              <span className="font-semibold">{pluginName(s.plugin)}</span>
              <span className="text-ink-300">
                {" "}
                · {plural(Number(s.sales), "sale", "sales")} · {formatPrice(Number(s.revenue), s.currency, { exact: true })}
              </span>
            </div>
          ))}
        </div>
      )}
      {!data?.length ? (
        <EmptyState
          icon={<ShoppingBag className="h-6 w-6" />}
          title="No plug-in sales yet"
          description="When someone buys a plug-in, it shows up here with who it was, what they paid and when."
        />
      ) : (
        <div className="glass overflow-x-auto rounded-3xl">
          <table className="w-full min-w-[820px] text-sm">
            <thead>
              <tr className="border-b border-white/[0.06] text-left font-mono text-[10px] uppercase tracking-[0.18em] text-ink-400">
                <th className="px-5 py-3 font-medium">Purchase</th>
                <th className="px-3 py-3 font-medium">Buyer</th>
                <th className="px-3 py-3 font-medium">Plug-in</th>
                <th className="px-3 py-3 font-medium">Status</th>
                <th className="px-3 py-3 text-right font-medium">Total</th>
                <th className="px-5 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {data.map((p) => {
                const member = p.member as unknown as { username: string; display_name: string | null; producer_name: string | null } | null;
                const name = member ? member.producer_name || member.display_name || member.username : null;
                const status = STATUS[p.status] ?? { label: p.status, tone: "default" as const };
                const price = p.amount === 0 ? "Free" : formatPrice(p.amount, p.currency, { exact: true });
                return (
                  <tr key={p.id} className="align-top">
                    <td className="px-5 py-3">
                      <p className="font-mono text-xs">#{p.purchase_number}</p>
                      <p className="text-xs text-ink-400"><LocalTime value={p.paid_at ?? p.created_at} show="datetime" /></p>
                    </td>
                    <td className="px-3 py-3">
                      {member ? (
                        <Link href={`/producers/${member.username}`} className="font-medium hover:underline">
                          {name} <span className="font-normal text-ink-400">@{member.username}</span>
                        </Link>
                      ) : (
                        <p className="font-medium">—</p>
                      )}
                      <p className="text-xs text-ink-400">{p.buyer_email}</p>
                    </td>
                    <td className="px-3 py-3">
                      <p className="text-xs">
                        <span className="text-ink-100">{pluginName(p.plugin)}</span>
                        {p.list_amount !== null && p.list_amount > p.amount && (
                          <span className="text-ink-400"> · instead of {formatPrice(p.list_amount, p.currency, { exact: true })}</span>
                        )}
                      </p>
                    </td>
                    <td className="px-3 py-3">
                      <Badge tone={status.tone}>{status.label}</Badge>
                      {p.refunded_amount > 0 && (
                        <p className="mt-1 text-[11px] text-ink-400">Refunded {formatPrice(p.refunded_amount, p.currency, { exact: true })}</p>
                      )}
                    </td>
                    <td className="px-3 py-3 text-right font-semibold tabular-nums">{price}</td>
                    <td className="px-5 py-3 text-right">
                      {p.status === "paid" && <PluginRefundButton purchaseId={p.id} label={`${pluginName(p.plugin)} · purchase #${p.purchase_number} · ${price}`} />}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {total > PAGE && (
        <div className="mt-8 flex items-center justify-center gap-3 text-sm">
          {page > 0 && (
            <Link href={`/admin/orders?status=plugin-sales&page=${page - 1}`} className={buttonVariants({ variant: "secondary", size: "sm" })}>
              ← Previous
            </Link>
          )}
          <span className="text-ink-400">
            Page {page + 1} of {Math.ceil(total / PAGE)}
          </span>
          {(page + 1) * PAGE < total && (
            <Link href={`/admin/orders?status=plugin-sales&page=${page + 1}`} className={buttonVariants({ variant: "secondary", size: "sm" })}>
              Next →
            </Link>
          )}
        </div>
      )}
    </>
  );
}
