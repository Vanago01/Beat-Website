import { NextResponse, type NextRequest } from "next/server";
import { getViewer } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getStripe } from "@/lib/stripe";
import { isStripeConfigured } from "@/lib/server-env";
import { isPluginSlug } from "@/lib/plugins";
import { handlePaidPluginSession } from "@/lib/plugin-purchases";

/**
 * Where Stripe sends the buyer after paying for a plug-in. It asks Stripe whether
 * the payment went through and, if so, records the purchase (the webhook does the
 * same; whichever comes first wins, the other finds it done). Then the buyer is
 * back on the plug-in's page, which shows the download once the purchase is theirs.
 */
export async function GET(request: NextRequest, ctx: RouteContext<"/api/plugins/[plugin]/purchased">) {
  const { plugin } = await ctx.params;
  if (!isPluginSlug(plugin)) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const page = `/plugins/${plugin}?bought=1`;
  const to = (path: string) => {
    const res = NextResponse.redirect(new URL(path, request.url), 303);
    res.headers.set("Cache-Control", "private, no-store");
    return res;
  };

  const viewer = await getViewer();
  if (!viewer) {
    // Signed out meanwhile (or a two-factor code is due): the webhook records the payment anyway.
    const supabase = await createSupabaseServerClient();
    const { data } = await supabase.auth.getClaims();
    return to(`${data?.claims?.sub ? "/two-factor" : "/login"}?next=${encodeURIComponent(page)}`);
  }

  const sessionId = request.nextUrl.searchParams.get("session_id");
  if (sessionId && /^cs_[A-Za-z0-9_]{8,250}$/.test(sessionId) && isStripeConfigured()) {
    try {
      const session = await getStripe().checkout.sessions.retrieve(sessionId);
      // Only the member who started this payment, and only for this plug-in.
      if (session.client_reference_id === viewer.id && session.metadata?.plugin === plugin) await handlePaidPluginSession(session);
    } catch (err) {
      console.error("[plugins] could not confirm the payment:", err instanceof Error ? err.message : err);
    }
  }

  return to(`${page}#download`);
}
