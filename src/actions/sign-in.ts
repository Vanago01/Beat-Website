"use server";

import { headers } from "next/headers";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { env } from "@/lib/env";
import { serverEnv } from "@/lib/server-env";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { accountKey, connectionKey, findAccountByUsername, normaliseUsername, recordFailure, USERNAME_WINDOW_MINUTES } from "@/lib/username-sign-in";

/**
 * Signing in with a username (database update 26). Supabase signs in with an
 * email, so the server looks up the account's email, which never leaves the
 * server, and signs in for the visitor. The session goes back to the browser,
 * which keeps it the same way as after signing in with the email.
 *
 * Wrong passwords are counted here, because these sign-ins reach Supabase from
 * the server rather than from the visitor's own connection: 10 in 15 minutes
 * from one connection, or for one account, and username sign-in waits. Signing
 * in with the email still works meanwhile. (src/lib/username-sign-in.ts)
 */

type Reason = "credentials" | "unconfirmed" | "blocked" | "limited" | "unavailable";
export type UsernameSignIn =
  | { ok: true; session: { access_token: string; refresh_token: string } }
  | { ok: false; reason: Reason; error: string };

const MESSAGES: Record<Reason, string> = {
  credentials: "That username and password don't match an account.",
  unconfirmed: "Please confirm your email address first — check your inbox. To get a new link, sign in with your email instead.",
  blocked: "This account can't sign in.",
  limited: `Too many attempts. Wait ${USERNAME_WINDOW_MINUTES} minutes, or sign in with your email instead.`,
  unavailable: "Signing in with a username isn't working right now. Sign in with your email instead.",
};

const fail = (reason: Reason): UsernameSignIn => ({ ok: false, reason, error: MESSAGES[reason] });

export async function signInWithUsername(input: { username: string; password: string }): Promise<UsernameSignIn> {
  const username = normaliseUsername(String(input?.username ?? ""));
  const password = typeof input?.password === "string" ? input.password : "";
  if (!username || !password || password.length > 200) return fail("credentials");
  if (!env.supabaseUrl || !env.supabaseKey || !serverEnv.supabaseSecretKey) return fail("unavailable");

  const admin = createSupabaseAdminClient();
  const connection = connectionKey(await headers());
  const account = await findAccountByUsername(admin, username, connection);
  if (!account.found) return fail(account.reason === "no_account" ? "credentials" : account.reason);

  // A client of its own for this one sign-in: the session goes to the browser, nothing is kept here.
  const auth = createClient<Database>(env.supabaseUrl, env.supabaseKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  }).auth;
  const { data, error } = await auth.signInWithPassword({ email: account.email, password });
  if (error || !data.session) {
    if (error?.code === "email_not_confirmed" || /email not confirmed/i.test(error?.message ?? "")) return fail("unconfirmed");
    if (error?.code === "user_banned") return fail("blocked");
    if (error?.code === "over_request_rate_limit" || error?.status === 429) return fail("limited");
    if (error?.code === "invalid_credentials" || error?.status === 400) {
      await recordFailure(admin, [connection, accountKey(account.userId)]);
      return fail("credentials");
    }
    return fail("unavailable");
  }
  return { ok: true, session: { access_token: data.session.access_token, refresh_token: data.session.refresh_token } };
}
