import { NextResponse, type NextRequest } from "next/server";
import { getViewer } from "@/lib/auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isPluginSlug, PLUGINS } from "@/lib/plugins";
import type { PluginListing } from "@/lib/plugin-catalog";
import { buildPluginLicencePdf } from "@/lib/license-pdf";

/**
 * The licence of a plug-in as a PDF, for the signed-in member it is licensed to:
 * a free plug-in to every member, one that costs money to whoever bought it.
 * Linked from My profile → Plug-ins.
 */
export async function GET(request: NextRequest, ctx: RouteContext<"/api/plugins/[plugin]/licence">) {
  const { plugin } = await ctx.params;
  if (!isPluginSlug(plugin)) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const back = (notice: string) => NextResponse.redirect(new URL(`/account/plugins?notice=${notice}`, request.url), 303);
  const viewer = await getViewer();
  if (!viewer?.profile) return NextResponse.redirect(new URL(`/login?next=${encodeURIComponent("/account/plugins")}`, request.url));
  const listing: PluginListing = PLUGINS[plugin];

  try {
    const admin = createSupabaseAdminClient();
    let purchase: { number: number; paidAt: string; amount: number; currency: "eur" | "pln" | "usd" } | null = null;
    let since = new Date().toISOString();

    if (listing.price) {
      const { data, error } = await admin
        .from("plugin_purchases")
        .select("purchase_number, status, amount, currency, paid_at, created_at")
        .eq("buyer_id", viewer.id)
        .eq("plugin", plugin)
        .in("status", ["paid", "refunded"])
        .order("created_at", { ascending: false });
      if (error) throw new Error(error.message);
      const paid = data?.find((row) => row.status === "paid");
      if (!paid) return back(data?.length ? "refunded" : "not-yours");
      since = paid.paid_at ?? paid.created_at;
      purchase = { number: paid.purchase_number, paidAt: since, amount: paid.amount, currency: paid.currency };
    } else {
      // A free plug-in is licensed from the member's first download of it (or today).
      const { data } = await admin
        .from("plugin_downloads")
        .select("created_at")
        .eq("user_id", viewer.id)
        .eq("plugin", plugin)
        .order("created_at", { ascending: true })
        .limit(1);
      if (data?.[0]) since = data[0].created_at;
    }

    const profile = viewer.profile;
    const pdf = await buildPluginLicencePdf({
      pluginName: listing.name,
      formats: listing.formats,
      offline: listing.offline ?? false,
      holderName: profile.display_name || profile.username,
      holderEmail: viewer.email ?? "",
      purchase,
      since,
    });

    const filename = `${listing.name} licence${purchase ? ` #${purchase.number}` : ""}`.replace(/[\\/:*?"<>|]+/g, "");
    return new NextResponse(Buffer.from(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="${filename.replace(/[^\x20-\x7e]/g, "_")}.pdf"; filename*=UTF-8''${encodeURIComponent(filename)}.pdf`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (err) {
    console.error("[plugins] couldn't make the licence PDF:", err instanceof Error ? err.message : err);
    return back("failed");
  }
}
