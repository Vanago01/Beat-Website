"use server";

import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { env } from "@/lib/env";
import { serverEnv } from "@/lib/server-env";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

/**
 * Signing in with a username (database update 26). Supabase signs in with an
 * email, so the server looks up the account's email, which never leaves the
 * server, and signs in for the visitor. The session goes back to the browser,
 * which keeps it the same way as after signing in with the email.
 *
 * Wrong passwords are counted here, because these sign-ins reach Supabase from
 * the server rather than from the visitor's own connection: 10 in 15 minutes
 * from one connection, or for one account, and username sign-in waits. Signing
 * in with the email still works meanwhile.
 */

const WINDOW_MINUTES = 15;
const MAX_FAILURES = 10;
const USERNAME = /^[a-z0-9_]{3,24}$/;

type Reason = "credentials" | "unconfirmed" | "blocked" | "limited" | "unavailable";
export type UsernameSignIn =
  | { ok: true; session: { access_token: string; refresh_token: string } }
  | { ok: false; reason: Reason; error: string };

const MESSAGES: Record<Reason, string> = {
  credentials: "That username and password don't match an account.",
  unconfirmed: "Please confirm your email address first — check your inbox. To get a new link, sign in with your email instead.",
  blocked: "This account can't sign in.",
  limited: `Too many attempts. Wait ${WINDOW_MINUTES} minutes, or sign in with your email instead.`,
  unavailable: "Signing in with a username isn't working right now. Sign in with your email instead.",
};

const fail = (reason: Reason): UsernameSignIn => ({ ok: false, reason, error: MESSAGES[reason] });

/** The visitor's connection, as a hash: the address itself isn't stored. */
async function connectionKey() {
  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip")?.trim() || "unknown";
  return `ip:${createHash("sha256").update(ip).digest("hex")}`;
}

/** Failed username sign-ins under this key lately. 0 if they can't be counted (no one is locked out over a hiccup). */
async function recentFailures(admin: SupabaseClient<Database>, key: string) {
  const since = new Date(Date.now() - WINDOW_MINUTES * 60_000).toISOString();
  const { count, error } = await admin.from("sign_in_attempts").select("id", { count: "exact", head: true }).eq("key", key).gte("created_at", since);
  return error ? 0 : (count ?? 0);
}

async function recordFailure(admin: SupabaseClient<Database>, keys: string[]) {
  await admin.from("sign_in_attempts").insert(keys.map((key) => ({ key })));
  // Nothing older than a day is needed.
  await admin.from("sign_in_attempts").delete().lt("created_at", new Date(Date.now() - 86_400_000).toISOString());
}

export async function signInWithUsername(input: { username: string; password: string }): Promise<UsernameSignIn> {
  const username = String(input?.username ?? "").trim().replace(/^@/, "").toLowerCase();
  const password = typeof input?.password === "string" ? input.password : "";
  if (!USERNAME.test(username) || !password || password.length > 200) return fail("credentials");
  if (!env.supabaseUrl || !env.supabaseKey || !serverEnv.supabaseSecretKey) return fail("unavailable");

  const admin = createSupabaseAdminClient();
  const connection = await connectionKey();
  if ((await recentFailures(admin, connection)) >= MAX_FAILURES) return fail("limited");

  const { data: profile, error: lookupError } = await admin.from("profiles").select("id").eq("username", username).maybeSingle();
  if (lookupError) return fail("unavailable");
  if (!profile) {
    await recordFailure(admin, [connection]);
    return fail("credentials");
  }
  const account = `user:${profile.id}`;
  if ((await recentFailures(admin, account)) >= MAX_FAILURES) return fail("limited");

  const { data: found, error: userError } = await admin.auth.admin.getUserById(profile.id);
  if (userError) return fail("unavailable");
  const email = found.user?.email;
  if (!email) return fail("credentials");

  // A client of its own for this one sign-in: the session goes to the browser, nothing is kept here.
  const auth = createClient<Database>(env.supabaseUrl, env.supabaseKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  }).auth;
  const { data, error } = await auth.signInWithPassword({ email, password });
  if (error || !data.session) {
    if (error?.code === "email_not_confirmed" || /email not confirmed/i.test(error?.message ?? "")) return fail("unconfirmed");
    if (error?.code === "user_banned") return fail("blocked");
    if (error?.code === "over_request_rate_limit" || error?.status === 429) return fail("limited");
    if (error?.code === "invalid_credentials" || error?.status === 400) {
      await recordFailure(admin, [connection, account]);
      return fail("credentials");
    }
    return fail("unavailable");
  }
  return { ok: true, session: { access_token: data.session.access_token, refresh_token: data.session.refresh_token } };
}
