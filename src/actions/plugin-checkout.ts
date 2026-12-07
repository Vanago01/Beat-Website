"use server";

import { z } from "zod";
import { getViewer } from "@/lib/auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getStripe, PaymentsNotConfiguredError } from "@/lib/stripe";
import { isStripeConfigured } from "@/lib/server-env";
import { env } from "@/lib/env";
import { formatPrice } from "@/lib/format";
import { MIN_CHARGE } from "@/lib/constants";
import { isPluginSlug, listPluginFiles, PLUGINS } from "@/lib/plugins";
import { pluginHref } from "@/lib/plugin-catalog";
import { handlePaidPluginSession, isMissingPurchasesTable, ownsPlugin, pluginPrice } from "@/lib/plugin-purchases";
import type { ActionResult } from "@/lib/types";

const schema = z.object({
  plugin: z.string().max(40),
  currency: z.enum(["eur", "pln", "usd"]),
});

/** How long Stripe keeps the payment page open; a second click within it goes back to the same page. */
const PAYMENT_PAGE_SECONDS = 60 * 60;

/**
 * Starts the payment for a plug-in that costs money and returns where the
 * browser should go next: Stripe's payment page, or the plug-in's own page for
 * someone who owns it already. The price is read on the server (Admin → Plug-ins).
 */
export async function startPluginCheckout(input: z.input<typeof schema>): Promise<ActionResult<{ url: string }>> {
  const parsed = schema.safeParse(input);
  if (!parsed.success || !isPluginSlug(parsed.data.plugin)) return { ok: false, error: "Unknown plug-in" };
  const { plugin, currency } = parsed.data;
  const name = PLUGINS[plugin].name;
  const page = pluginHref(plugin);

  let price: Awaited<ReturnType<typeof pluginPrice>>;
  try {
    price = await pluginPrice(plugin, currency);
  } catch (err) {
    console.error("[plugins] could not read the price:", err instanceof Error ? err.message : err);
    return { ok: false, error: `${name} can't be bought right now. Please try again in a minute.` };
  }
  if (!price) return { ok: false, error: `${name} is free: sign in and download it.` };

  const viewer = await getViewer();
  if (!viewer) return { ok: false, error: "Please sign in to continue." };
  if (!viewer.email) return { ok: false, error: "Your account needs a verified email address to purchase." };

  if (await ownsPlugin(viewer.id, plugin)) return { ok: true, data: { url: page } };

  // Nothing is sold while there is nothing to download.
  try {
    if (!(await listPluginFiles(plugin)).length) return { ok: false, error: `${name} isn't out yet: its installers are on their way.` };
  } catch (err) {
    console.error("[plugins] could not list the installers:", err instanceof Error ? err.message : err);
    return { ok: false, error: `${name} can't be bought right now. Please try again in a minute.` };
  }

  if (price.amount < MIN_CHARGE[currency]) {
    return { ok: false, error: `The minimum card payment is ${formatPrice(MIN_CHARGE[currency], currency, { exact: true })}.` };
  }
  if (!isStripeConfigured()) return { ok: false, error: new PaymentsNotConfiguredError().message };

  const admin = createSupabaseAdminClient();
  const stripe = getStripe();

  // Clicked "Buy" before and came back without paying: the same payment page, not a second one.
  try {
    const since = new Date(Date.now() - PAYMENT_PAGE_SECONDS * 1000).toISOString();
    const { data: waiting } = await admin
      .from("plugin_purchases")
      .select("stripe_checkout_session_id")
      .eq("buyer_id", viewer.id)
      .eq("plugin", plugin)
      .eq("currency", currency)
      .eq("amount", price.amount)
      .eq("status", "pending")
      .not("stripe_checkout_session_id", "is", null)
      .gte("created_at", since)
      .order("created_at", { ascending: false })
      .limit(1);
    const sessionId = waiting?.[0]?.stripe_checkout_session_id;
    if (sessionId) {
      const open = await stripe.checkout.sessions.retrieve(sessionId);
      if (open.status === "open" && open.url) return { ok: true, data: { url: open.url } };
      if (open.status === "complete") {
        // Paid a moment ago, before Stripe's own message got here: record it now rather than charge a second time.
        if ((await handlePaidPluginSession(open)) === null) {
          return { ok: false, error: "Your payment is still being processed. The download appears here as soon as it is confirmed." };
        }
        if (await ownsPlugin(viewer.id, plugin)) return { ok: true, data: { url: page } };
      }
    }
  } catch (err) {
    console.error("[plugins] couldn't look for an open payment page", err);
  }

  const { data: purchase, error } = await admin
    .from("plugin_purchases")
    .insert({ buyer_id: viewer.id, buyer_email: viewer.email, plugin, currency, amount: price.amount, list_amount: price.listAmount })
    .select("id")
    .single();
  if (error || !purchase) {
    if (isMissingPurchasesTable(error)) return { ok: false, error: "Plug-in sales aren't set up yet: the site's database update 22 is missing." };
    return { ok: false, error: error?.message ?? "Could not start the purchase." };
  }

  const fail = async (message: string): Promise<ActionResult<{ url: string }>> => {
    await admin.from("plugin_purchases").update({ status: "canceled" }).eq("id", purchase.id).eq("status", "pending");
    return { ok: false, error: message };
  };

  try {
    const image = `${env.siteUrl}/plugins/${plugin}/share.jpg`;
    const session = await stripe.checkout.sessions.create(
      {
        mode: "payment",
        customer_email: viewer.email,
        client_reference_id: viewer.id,
        locale: currency === "pln" ? "pl" : "auto",
        expires_at: Math.floor(Date.now() / 1000) + PAYMENT_PAGE_SECONDS,
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency,
              unit_amount: price.amount,
              product_data: {
                name,
                description: `Plug-in by ${env.siteName} · ${PLUGINS[plugin].formats}`,
                images: image.startsWith("https://") ? [image] : undefined,
                metadata: { plugin },
              },
            },
          },
        ],
        metadata: { plugin_purchase_id: purchase.id, plugin },
        payment_intent_data: {
          metadata: { plugin_purchase_id: purchase.id, plugin },
          description: `${env.siteName} plug-in: ${name}`,
        },
        // A route on the site: it confirms the payment with Stripe, then shows the plug-in's page.
        success_url: `${env.siteUrl}/api/plugins/${plugin}/purchased?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${env.siteUrl}${page}?canceled=1#download`,
      },
      { idempotencyKey: `plugin-checkout-${purchase.id}` },
    );

    await admin.from("plugin_purchases").update({ stripe_checkout_session_id: session.id }).eq("id", purchase.id);
    if (!session.url) return fail("Stripe did not return a checkout URL.");
    return { ok: true, data: { url: session.url } };
  } catch (err) {
    console.error("[plugins] stripe session failed", err);
    return fail(err instanceof Error ? err.message : "Could not start the payment.");
  }
}
