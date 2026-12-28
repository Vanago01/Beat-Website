import "server-only";

import type Stripe from "stripe";
import { createSupabaseAdminClient } from "./supabase/admin";
import { getStripe } from "./stripe";
import { emailLayout, escapeHtml, sendEmail } from "./email";
import { env } from "./env";
import { formatPrice } from "./format";
import { PLUGIN_CATALOG, pluginHref, pluginSystems, type PluginListing, type PluginSlug } from "./plugin-catalog";
import { loadPluginPricing } from "./plugin-prices";
import type { Currency } from "./constants";
import type { Viewer } from "./auth";

// Plug-ins that cost money (database update 22). A purchase is one row in
// `plugin_purchases`: made "pending" when the buyer goes to Stripe, "paid" when
// Stripe says the money arrived. Only the server writes these rows.

function isPluginSlug(value: string): value is PluginSlug {
  return Object.hasOwn(PLUGIN_CATALOG, value);
}

/** In a database without update 22 the table isn't there yet. */
export function isMissingPurchasesTable(error: { code?: string; message?: string } | null | undefined) {
  if (!error) return false;
  return error.code === "42P01" || error.code === "PGRST205" || /plugin_purchases.*(schema cache|does not exist)/i.test(error.message ?? "");
}

/**
 * What a plug-in costs in a currency right now: from the site's prices (Admin →
 * Plug-ins), never from the browser. Null: it is free. Throws when the prices
 * can't be read.
 */
export async function pluginPrice(plugin: PluginSlug, currency: Currency): Promise<{ amount: number; listAmount: number | null } | null> {
  const { price, listPrice } = (await loadPluginPricing())[plugin];
  if (!price) return null;
  const amount = price[currency];
  const list = listPrice?.[currency] ?? null;
  return { amount, listAmount: list !== null && list > amount ? list : null };
}

/** Whether this member has paid for the plug-in (and wasn't refunded). */
export async function ownsPlugin(userId: string, plugin: PluginSlug): Promise<boolean> {
  const { data, error } = await createSupabaseAdminClient()
    .from("plugin_purchases")
    .select("id")
    .eq("buyer_id", userId)
    .eq("plugin", plugin)
    .eq("status", "paid")
    .limit(1);
  if (error) {
    // No table, no purchases. Anything else is a real problem: say so, and hand nothing out.
    if (!isMissingPurchasesTable(error)) console.error("[plugins] couldn't check the purchase:", error.message);
    return false;
  }
  return !!data?.length;
}

/**
 * Who may download a plug-in: every member when it is free; when it costs money,
 * those who bought it - and the site's administrators (with a two-factor
 * sign-in, as for every admin power), so the page can be tried without paying.
 */
export async function canDownloadPlugin(viewer: Viewer, plugin: PluginSlug): Promise<boolean> {
  const listing: PluginListing = PLUGIN_CATALOG[plugin];
  if (!listing.price) return true;
  if (viewer.profile?.role === "admin" && viewer.aal === "aal2") return true;
  return ownsPlugin(viewer.id, plugin);
}

/** A purchase can still become "paid" from these: also when its row was closed before the money arrived. */
const OPEN = ["pending", "failed", "canceled"];

/**
 * Records that a purchase was paid - once. Of several callers (Stripe's webhook,
 * the buyer coming back from the payment page) only one gets the row and sends
 * the confirmation. Someone who already owns the plug-in gets this payment back.
 */
export async function fulfillPluginPurchase(
  purchaseId: string,
  payment: { paymentIntentId: string | null; sessionId: string },
): Promise<"paid" | "already" | "refunded" | "missing"> {
  const admin = createSupabaseAdminClient();
  const { data: purchase, error: readError } = await admin.from("plugin_purchases").select("*").eq("id", purchaseId).maybeSingle();
  if (readError) throw new Error(`plug-in purchase ${purchaseId}: ${readError.message}`);
  if (!purchase) return "missing";
  if (!OPEN.includes(purchase.status)) return "already";

  const now = new Date().toISOString();
  const stripeIds = { stripe_payment_intent_id: payment.paymentIntentId, stripe_checkout_session_id: payment.sessionId };

  const { data: paid, error } = await admin
    .from("plugin_purchases")
    .update({ status: "paid", paid_at: now, ...stripeIds })
    .eq("id", purchaseId)
    .in("status", OPEN)
    .select("id")
    .maybeSingle();

  // The database lets a member own a plug-in once. Someone who paid a second time
  // (e.g. in two windows) gets that payment back.
  if (error?.code === "23505" && purchase.buyer_id && isPluginSlug(purchase.plugin) && (await ownsPlugin(purchase.buyer_id, purchase.plugin))) {
    if (purchase.amount > 0 && payment.paymentIntentId) {
      await getStripe().refunds.create(
        { payment_intent: payment.paymentIntentId, reason: "duplicate", metadata: { plugin_purchase_id: purchaseId, reason: "already_owned" } },
        { idempotencyKey: `plugin-duplicate-${purchaseId}` },
      );
    }
    const { error: closeError } = await admin
      .from("plugin_purchases")
      .update({ status: "refunded", refunded_amount: purchase.amount, refunded_at: now, ...stripeIds })
      .eq("id", purchaseId)
      .in("status", OPEN);
    if (closeError) throw new Error(`plug-in purchase ${purchaseId}: ${closeError.message}`);
    console.warn(`[plugins] purchase ${purchaseId} was a second payment for ${purchase.plugin}: refunded`);
    return "refunded";
  }
  if (error) throw new Error(`plug-in purchase ${purchaseId}: ${error.message}`);
  if (!paid) return "already"; // another caller was first

  await sendPluginPurchaseEmail(purchaseId).catch((err) => console.error(`[plugins] confirmation for purchase ${purchaseId} failed`, err));
  return "paid";
}

/** The purchase behind a paid Checkout Session, fulfilled. Null: not a plug-in payment, or not paid (yet). */
export async function handlePaidPluginSession(session: Stripe.Checkout.Session) {
  const purchaseId = session.metadata?.plugin_purchase_id;
  if (!purchaseId) return null;
  if (session.payment_status !== "paid" && session.payment_status !== "no_payment_required") return null;
  const paymentIntentId = typeof session.payment_intent === "string" ? session.payment_intent : (session.payment_intent?.id ?? null);
  return fulfillPluginPurchase(purchaseId, { paymentIntentId, sessionId: session.id });
}

/** A payment that failed, or a payment page nobody finished: the purchase is closed (if it is still waiting). */
export async function closePluginPurchase(purchaseId: string, status: "failed" | "canceled") {
  const { error } = await createSupabaseAdminClient().from("plugin_purchases").update({ status }).eq("id", purchaseId).eq("status", "pending");
  if (error) throw new Error(`plug-in purchase ${purchaseId}: ${error.message}`);
}

/**
 * Applies a refund reported by Stripe to the plug-in purchase paid with that
 * payment. Refunded in full, the plug-in is no longer the buyer's; a partial
 * refund is only written down. Null: the payment wasn't for a plug-in.
 */
export async function applyPluginRefund(paymentIntentId: string, amountRefunded: number) {
  const admin = createSupabaseAdminClient();
  const { data: purchase, error } = await admin
    .from("plugin_purchases")
    .select("id, amount, status")
    .eq("stripe_payment_intent_id", paymentIntentId)
    .maybeSingle();
  if (error) {
    if (isMissingPurchasesTable(error)) return null;
    throw new Error(error.message);
  }
  if (!purchase) return null;

  const refunded = Math.max(0, Math.min(amountRefunded, purchase.amount));
  const full = refunded >= purchase.amount;
  const { error: updateError } = await admin
    .from("plugin_purchases")
    .update(full ? { refunded_amount: refunded, status: "refunded", refunded_at: new Date().toISOString() } : { refunded_amount: refunded })
    .eq("id", purchase.id)
    .in("status", ["paid", "refunded"]);
  if (updateError) throw new Error(updateError.message);
  return { id: purchase.id, full };
}

/** Tells the buyer the plug-in is theirs and where to download it. Sent once. */
export async function sendPluginPurchaseEmail(purchaseId: string) {
  const admin = createSupabaseAdminClient();
  const { data: purchase } = await admin
    .from("plugin_purchases")
    .update({ confirmation_sent_at: new Date().toISOString() })
    .eq("id", purchaseId)
    .is("confirmation_sent_at", null)
    .select("*")
    .maybeSingle();
  if (!purchase) return; // already sent

  const name = isPluginSlug(purchase.plugin) ? PLUGIN_CATALOG[purchase.plugin].name : purchase.plugin;
  const page = `${env.siteUrl}${isPluginSlug(purchase.plugin) ? pluginHref(purchase.plugin) : "/plugins"}#download`;
  const price = formatPrice(purchase.amount, purchase.currency, { exact: true });
  const systems = (word: "and" | "or") => (isPluginSlug(purchase.plugin) ? pluginSystems(purchase.plugin, word) : "your computer");

  await sendEmail({
    to: purchase.buyer_email,
    subject: `${name} is yours - ${env.siteName} purchase #${purchase.purchase_number}`,
    text: `Thank you for buying ${name} (${price}, purchase #${purchase.purchase_number}). Download it for ${systems("or")} at ${page} - sign in with this email address. You can download it there again whenever you need it. Your licence and the newest version are always in your account: ${env.siteUrl}/account/plugins`,
    html: emailLayout({
      preheader: `${name} is ready to download.`,
      heading: `${name} is yours`,
      body: `<p style="margin:0 0 16px">Thank you - your payment was successful. ${escapeHtml(name)} is ready to download for ${systems("and")}, and you can download it again from its page whenever you need it.</p>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
        <tr><td style="padding:10px 0;border-bottom:1px solid #1d1d25;"><strong style="color:#f6f6f9">${escapeHtml(name)}</strong><br><span style="font-size:13px;color:#8c8c9c">Plug-in · purchase #${purchase.purchase_number}</span></td><td align="right" style="padding:10px 0;border-bottom:1px solid #1d1d25;color:#f6f6f9;white-space:nowrap">${price}</td></tr>
        <tr><td style="padding:14px 0 0;color:#f6f6f9;font-weight:600">Total</td><td align="right" style="padding:14px 0 0;color:#f6f6f9;font-weight:600">${price}</td></tr></table>
        <p style="margin:16px 0 0">Sign in with this email address to download it. The page also shows how to install it. Your licence (as a PDF) and updates are always in your account, under <a href="${env.siteUrl}/account/plugins" style="color:#f6f6f9">Plug-ins</a>.</p>`,
      cta: { label: `Download ${name}`, href: page },
    }),
  });
}
