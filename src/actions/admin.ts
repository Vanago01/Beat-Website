"use server";

import { updateTag } from "next/cache";
import { z } from "zod";
import { getViewer } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getStripe, PaymentsNotConfiguredError } from "@/lib/stripe";
import { isStripeConfigured } from "@/lib/server-env";
import { applyRefund } from "@/lib/orders";
import { applyPluginRefund } from "@/lib/plugin-purchases";
import { payoutPendingEarnings } from "@/lib/payouts";
import { emailLayout, escapeHtml, sendEmail } from "@/lib/email";
import { env } from "@/lib/env";
import { formatPrice } from "@/lib/format";
import { CURRENCIES, MIN_CHARGE } from "@/lib/constants";
import { PLUGIN_CATALOG, type PluginSlug } from "@/lib/plugin-catalog";
import { isMissingPricesTable, PLUGIN_PRICES_TAG } from "@/lib/plugin-prices";
import type { ActionResult } from "@/lib/types";

/**
 * Server-side admin gate. Some admin actions use the service role, so this must
 * match the database rule exactly: admin role AND a two-factor sign-in.
 */
async function assertAdmin() {
  const viewer = await getViewer();
  if (!viewer?.profile || viewer.profile.role !== "admin") throw new Error("Administrator access required.");
  if (viewer.aal !== "aal2") throw new Error("Sign in with two-factor authentication to use admin tools.");
  return viewer;
}

async function guard<T>(fn: () => Promise<ActionResult<T>>): Promise<ActionResult<T>> {
  try {
    await assertAdmin();
    return await fn();
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Something went wrong." } as ActionResult<T>;
  }
}

const uuid = z.uuid();

async function invalidateBeat(slug: string, producerId: string) {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.from("profiles").select("username").eq("id", producerId).maybeSingle();
  updateTag("beats");
  updateTag("producers");
  updateTag(`beat:${slug}`);
  if (data?.username) updateTag(`producer:${data.username}`);
}

async function notifyProducer(producerId: string, subject: string, heading: string, body: string, slug?: string) {
  try {
    const { data } = await createSupabaseAdminClient().auth.admin.getUserById(producerId);
    const email = data.user?.email;
    if (!email) return;
    await sendEmail({
      to: email,
      subject,
      text: `${heading}\n\n${body.replace(/<[^>]+>/g, "")}`,
      html: emailLayout({
        preheader: heading,
        heading,
        body: `<p style="margin:0">${body}</p>`,
        cta: slug ? { label: "Open in studio", href: `${env.siteUrl}/dashboard/beats` } : undefined,
      }),
    });
  } catch (err) {
    console.error("[admin] notify failed", err);
  }
}

export async function moderateBeat(id: string, action: "approve" | "reject" | "unpublish", reason?: string): Promise<ActionResult> {
  return guard(async () => {
    if (!uuid.safeParse(id).success) return { ok: false, error: "Invalid beat" };
    const supabase = await createSupabaseServerClient();
    const patch =
      action === "approve"
        ? { status: "published" as const }
        : action === "unpublish"
          ? { status: "draft" as const }
          : { status: "rejected" as const, rejection_reason: (reason ?? "").trim().slice(0, 1000) || "Did not meet our quality guidelines." };
    const { data, error } = await supabase.from("beats").update(patch).eq("id", id).select("slug, title, producer_id").maybeSingle();
    if (error) return { ok: false, error: error.message };
    if (!data) return { ok: false, error: "Beat not found" };
    await invalidateBeat(data.slug, data.producer_id);
    if (action === "approve") {
      await notifyProducer(data.producer_id, `“${data.title}” is live`, "Your beat was approved 🎉", `<strong>${escapeHtml(data.title)}</strong> is now live in the marketplace.`, data.slug);
    } else if (action === "reject") {
      await notifyProducer(data.producer_id, `“${data.title}” needs changes`, "Your beat wasn't approved yet", `Reason: ${escapeHtml(patch.rejection_reason ?? "")}<br><br>You can edit the beat and resubmit it from your studio.`, data.slug);
    }
    return { ok: true };
  });
}

export async function toggleBeatFlag(id: string, flag: "is_featured" | "admin_locked", value: boolean): Promise<ActionResult> {
  return guard(async () => {
    if (!uuid.safeParse(id).success) return { ok: false, error: "Invalid beat" };
    const supabase = await createSupabaseServerClient();
    const patch = flag === "is_featured" ? { is_featured: value } : { admin_locked: value };
    const { data, error } = await supabase.from("beats").update(patch).eq("id", id).select("slug, producer_id, status").maybeSingle();
    if (error) return { ok: false, error: error.message };
    if (!data) return { ok: false, error: "Beat not found" };
    await invalidateBeat(data.slug, data.producer_id);
    return { ok: true };
  });
}

export async function setUserRole(userId: string, role: "buyer" | "seller" | "admin"): Promise<ActionResult> {
  return guard(async () => {
    if (!uuid.safeParse(userId).success || !["buyer", "seller", "admin"].includes(role)) return { ok: false, error: "Invalid request" };
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.from("profiles").update({ role }).eq("id", userId).select("username").maybeSingle();
    if (error) return { ok: false, error: error.message };
    if (!data) return { ok: false, error: "User not found" };
    updateTag("producers");
    updateTag(`producer:${data.username}`);
    return { ok: true };
  });
}

export async function toggleUserFlag(userId: string, flag: "is_verified" | "is_featured", value: boolean): Promise<ActionResult> {
  return guard(async () => {
    if (!uuid.safeParse(userId).success) return { ok: false, error: "Invalid user" };
    const supabase = await createSupabaseServerClient();
    const patch = flag === "is_verified" ? { is_verified: value } : { is_featured: value };
    const { data, error } = await supabase.from("profiles").update(patch).eq("id", userId).select("username").maybeSingle();
    if (error) return { ok: false, error: error.message };
    if (!data) return { ok: false, error: "User not found" };
    updateTag("producers");
    updateTag("beats");
    updateTag(`producer:${data.username}`);
    return { ok: true };
  });
}

const settingsSchema = z.object({
  platform_fee_percent: z.number().min(0).max(100),
  /** The website fee buyers pay on top (database update 16). */
  buyer_fee_percent: z.number().min(0).max(50).optional(),
  require_beat_approval: z.boolean(),
  seller_signups_open: z.boolean(),
  eur_to_pln: z.number().min(0.1).max(100),
  eur_to_usd: z.number().min(0.1).max(100),
});

export async function updatePlatformSettings(input: z.input<typeof settingsSchema>): Promise<ActionResult> {
  return guard(async () => {
    const parsed = settingsSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid settings" };
    const supabase = await createSupabaseServerClient();
    const { error, count } = await supabase.from("platform_settings").update(parsed.data, { count: "exact" }).eq("id", true);
    if (error) return { ok: false, error: error.message };
    if (!count) return { ok: false, error: "Settings could not be updated." };
    updateTag("settings");
    return { ok: true };
  });
}

const genreSchema = z.object({
  slug: z.string().trim().toLowerCase().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Slug: lowercase letters, numbers and dashes"),
  name: z.string().trim().min(1).max(40),
  sort_order: z.number().int().min(0).max(1000),
});

export async function upsertGenre(input: z.input<typeof genreSchema>): Promise<ActionResult> {
  return guard(async () => {
    const parsed = genreSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid genre" };
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.from("genres").upsert(parsed.data, { onConflict: "slug" });
    if (error) return { ok: false, error: error.message };
    updateTag("genres");
    updateTag("beats");
    return { ok: true };
  });
}

export async function deleteGenre(slug: string): Promise<ActionResult> {
  return guard(async () => {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.from("genres").delete().eq("slug", slug);
    if (error) return { ok: false, error: /foreign key/i.test(error.message) ? "This genre is used by beats — reassign them first." : error.message };
    updateTag("genres");
    return { ok: true };
  });
}

/** Issues a full Stripe refund; access is revoked when Stripe confirms (and immediately here). */
export async function refundOrder(orderId: string): Promise<ActionResult> {
  return guard(async () => {
    if (!uuid.safeParse(orderId).success) return { ok: false, error: "Invalid order" };
    const admin = createSupabaseAdminClient();
    const { data: order } = await admin.from("orders").select("id, status, total, refunded_amount, stripe_payment_intent_id").eq("id", orderId).maybeSingle();
    if (!order) return { ok: false, error: "Order not found" };
    if (order.status !== "paid" && order.status !== "partially_refunded") return { ok: false, error: "Only paid orders can be refunded." };

    if (order.total > 0) {
      if (!order.stripe_payment_intent_id) return { ok: false, error: "This order has no Stripe payment to refund." };
      if (!isStripeConfigured()) return { ok: false, error: new PaymentsNotConfiguredError().message };
      const remaining = order.total - order.refunded_amount;
      if (remaining > 0) {
        await getStripe().refunds.create(
          { payment_intent: order.stripe_payment_intent_id, amount: remaining, reason: "requested_by_customer", metadata: { order_id: order.id, initiated_by: "admin" } },
          { idempotencyKey: `admin-refund-${order.id}-${order.refunded_amount}` },
        );
      }
      await applyRefund(order.stripe_payment_intent_id, order.total);
    } else {
      // Free order: just revoke access.
      const { error } = await admin.rpc("apply_order_refund", { p_order_id: order.id, p_refunded_amount: 0 });
      if (error) return { ok: false, error: error.message };
    }
    updateTag("beats");
    return { ok: true };
  });
}

/** Refunds a plug-in purchase in full through Stripe; the plug-in is then no longer the buyer's. */
export async function refundPluginPurchase(purchaseId: string): Promise<ActionResult> {
  return guard(async () => {
    if (!uuid.safeParse(purchaseId).success) return { ok: false, error: "Invalid purchase" };
    const admin = createSupabaseAdminClient();
    const { data: purchase } = await admin
      .from("plugin_purchases")
      .select("id, status, amount, refunded_amount, stripe_payment_intent_id")
      .eq("id", purchaseId)
      .maybeSingle();
    if (!purchase) return { ok: false, error: "Purchase not found" };
    if (purchase.status !== "paid") return { ok: false, error: "Only paid purchases can be refunded." };

    if (purchase.amount > 0) {
      if (!purchase.stripe_payment_intent_id) return { ok: false, error: "This purchase has no Stripe payment to refund." };
      if (!isStripeConfigured()) return { ok: false, error: new PaymentsNotConfiguredError().message };
      const remaining = purchase.amount - purchase.refunded_amount;
      if (remaining > 0) {
        await getStripe().refunds.create(
          {
            payment_intent: purchase.stripe_payment_intent_id,
            amount: remaining,
            reason: "requested_by_customer",
            metadata: { plugin_purchase_id: purchase.id, initiated_by: "admin" },
          },
          { idempotencyKey: `admin-plugin-refund-${purchase.id}-${purchase.refunded_amount}` },
        );
      }
      await applyPluginRefund(purchase.stripe_payment_intent_id, purchase.amount);
    } else {
      // Given without a payment: just take it back.
      const { error } = await admin
        .from("plugin_purchases")
        .update({ status: "refunded", refunded_at: new Date().toISOString() })
        .eq("id", purchase.id)
        .eq("status", "paid");
      if (error) return { ok: false, error: error.message };
    }
    return { ok: true };
  });
}

export async function payoutSeller(sellerId: string): Promise<ActionResult<{ message: string }>> {
  return guard<{ message: string }>(async () => {
    if (!uuid.safeParse(sellerId).success) return { ok: false, error: "Invalid seller" };
    if (!isStripeConfigured()) return { ok: false, error: new PaymentsNotConfiguredError().message };
    const res = await payoutPendingEarnings(sellerId);
    if (res.errors.length && !res.paid.length) return { ok: false, error: res.errors[0] };
    const paid = res.paid.map((p) => `${(p.amount / 100).toFixed(2)} ${p.currency.toUpperCase()}`).join(" + ");
    return { ok: true, data: { message: paid ? `Transferred ${paid}` : "Nothing to pay out." } };
  });
}

/** Approves (with its beats waiting for review), rejects or unpublishes a beat pack. */
export async function moderatePack(id: string, action: "approve" | "reject" | "unpublish", reason?: string): Promise<ActionResult> {
  return guard(async () => {
    if (!uuid.safeParse(id).success) return { ok: false, error: "Invalid pack" };
    const supabase = await createSupabaseServerClient();
    if (action === "approve") {
      // The pack's beats that were submitted with it go live together with it.
      const { data: items } = await supabase.from("beat_pack_items").select("beat_id").eq("pack_id", id);
      const beatIds = (items ?? []).map((i) => i.beat_id);
      if (beatIds.length) {
        const { error } = await supabase.from("beats").update({ status: "published" }).in("id", beatIds).eq("status", "pending");
        if (error) return { ok: false, error: error.message };
      }
    }
    const patch =
      action === "approve"
        ? { status: "published" as const }
        : action === "unpublish"
          ? { status: "draft" as const }
          : { status: "rejected" as const, rejection_reason: (reason ?? "").trim().slice(0, 1000) || "Did not meet our quality guidelines." };
    const { data, error } = await supabase.from("beat_packs").update(patch).eq("id", id).select("slug, title, producer_id").maybeSingle();
    if (error) return { ok: false, error: error.message };
    if (!data) return { ok: false, error: "Pack not found" };
    updateTag("packs");
    updateTag(`pack:${data.slug}`);
    await invalidateBeat(data.slug, data.producer_id);
    if (action === "approve") {
      await notifyProducer(data.producer_id, `“${data.title}” is live`, "Your beat pack was approved 🎉", `<strong>${escapeHtml(data.title)}</strong> and its beats are now live in the marketplace.`);
    } else if (action === "reject") {
      await notifyProducer(data.producer_id, `“${data.title}” needs changes`, "Your beat pack wasn't approved yet", `Reason: ${escapeHtml(patch.rejection_reason ?? "")}<br><br>You can edit the pack and resubmit it from your studio.`);
    }
    return { ok: true };
  });
}

// ── Plug-in prices (Admin → Plug-ins, database update 23) ──────────────────

const amount = z.number().int().nonnegative().max(100_000_000);
const amounts = z.object({ eur: amount, pln: amount, usd: amount });

const pluginPriceSchema = z.object({
  plugin: z.string().max(40),
  /** The regular price, in cents / grosze. Only for a plug-in that is sold. */
  price: amounts.nullable(),
  /** The sale price; null: no sale. */
  sale: amounts.nullable(),
  /** When the sale ends by itself (ISO time); null: when an admin ends it. */
  saleEndsAt: z.string().max(40).nullable(),
  /** The label on its card; empty: none. */
  badge: z.string().trim().max(24, "The label can be 24 characters at most"),
});

/**
 * Sets a plug-in's price, its sale and the label on its card. Whether it is free
 * or sold stays as the catalog says: the plug-ins are built knowing it.
 */
export async function updatePluginPrice(input: z.input<typeof pluginPriceSchema>): Promise<ActionResult> {
  return guard(async () => {
    const parsed = pluginPriceSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the prices" };
    const { plugin, price, sale, saleEndsAt, badge } = parsed.data;
    if (!Object.hasOwn(PLUGIN_CATALOG, plugin)) return { ok: false, error: "Unknown plug-in" };
    const sold = PLUGIN_CATALOG[plugin as PluginSlug].price !== null;

    let endsAt: string | null = null;
    if (sold) {
      if (!price) return { ok: false, error: "Enter the price in every currency." };
      for (const { code, label } of CURRENCIES) {
        if (price[code] < MIN_CHARGE[code]) {
          return { ok: false, error: `The ${label} price must be at least ${formatPrice(MIN_CHARGE[code], code, { exact: true })}.` };
        }
        if (sale && sale[code] < MIN_CHARGE[code]) {
          return { ok: false, error: `The ${label} sale price must be at least ${formatPrice(MIN_CHARGE[code], code, { exact: true })}.` };
        }
        if (sale && sale[code] >= price[code]) return { ok: false, error: `The ${label} sale price must be lower than the regular price.` };
      }
      if (sale && saleEndsAt) {
        const time = Date.parse(saleEndsAt);
        if (Number.isNaN(time)) return { ok: false, error: "The sale's end date isn't a date." };
        if (time <= Date.now()) return { ok: false, error: "The sale's end date has passed: pick a later one, or turn the sale off." };
        endsAt = new Date(time).toISOString();
      }
    }

    const viewer = await getViewer();
    const { error } = await createSupabaseAdminClient()
      .from("plugin_prices")
      .upsert(
        {
          plugin,
          price_eur: sold ? price!.eur : null,
          price_pln: sold ? price!.pln : null,
          price_usd: sold ? price!.usd : null,
          sale_eur: sold && sale ? sale.eur : null,
          sale_pln: sold && sale ? sale.pln : null,
          sale_usd: sold && sale ? sale.usd : null,
          sale_ends_at: endsAt,
          badge: badge || null,
          updated_at: new Date().toISOString(),
          updated_by: viewer?.id ?? null,
        },
        { onConflict: "plugin" },
      );
    if (error) {
      if (isMissingPricesTable(error)) {
        return { ok: false, error: "Prices can't be changed yet: the site's database update 23 is missing (see README)." };
      }
      return { ok: false, error: error.message };
    }
    updateTag(PLUGIN_PRICES_TAG);
    return { ok: true };
  });
}
