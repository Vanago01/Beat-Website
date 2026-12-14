import "server-only";

import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";

/**
 * Shared by the two places that sign in with a username: the website's sign-in
 * page (src/actions/sign-in.ts) and signing in from a plug-in
 * (src/app/api/plugins/[plugin]/activate). Supabase signs in with an email, so
 * the server looks up the email behind the username (it never leaves the
 * server) and counts wrong passwords itself (database update 26): 10 in 15
 * minutes from one connection, or for one account, and username sign-in waits.
 * Both places count in the same table, so trying passwords in one doesn't
 * reset the count of the other.
 */

export const USERNAME_WINDOW_MINUTES = 15;
const MAX_FAILURES = 10;
const USERNAME = /^[a-z0-9_]{3,24}$/;

/** A username as typed ("@Name", " name ") the way profiles keep it, or null if it can't be one. */
export function normaliseUsername(typed: string) {
  const username = typed.trim().replace(/^@/, "").toLowerCase();
  return USERNAME.test(username) ? username : null;
}

/** A visitor's connection, as a hash: the address itself isn't stored. */
export function connectionKey(headers: Headers) {
  const ip = headers.get("x-forwarded-for")?.split(",")[0]?.trim() || headers.get("x-real-ip")?.trim() || "unknown";
  return `ip:${createHash("sha256").update(ip).digest("hex")}`;
}

export const accountKey = (userId: string) => `user:${userId}`;

/** Whether this key has had too many failed username sign-ins lately. Never true when they can't be counted (no one is locked out over a hiccup). */
export async function tooManyFailures(admin: SupabaseClient<Database>, key: string) {
  const since = new Date(Date.now() - USERNAME_WINDOW_MINUTES * 60_000).toISOString();
  const { count, error } = await admin.from("sign_in_attempts").select("id", { count: "exact", head: true }).eq("key", key).gte("created_at", since);
  return !error && (count ?? 0) >= MAX_FAILURES;
}

export async function recordFailure(admin: SupabaseClient<Database>, keys: string[]) {
  await admin.from("sign_in_attempts").insert(keys.map((key) => ({ key })));
  // Nothing older than a day is needed.
  await admin.from("sign_in_attempts").delete().lt("created_at", new Date(Date.now() - 86_400_000).toISOString());
}

export type UsernameLookup =
  | { found: true; userId: string; email: string }
  | { found: false; reason: "no_account" | "limited" | "unavailable" };

/**
 * The account behind a username, after checking the limit. An unknown username
 * counts as a failure for the connection. The caller signs in with the email,
 * and on a wrong password calls recordFailure with both keys.
 */
export async function findAccountByUsername(admin: SupabaseClient<Database>, username: string, connection: string): Promise<UsernameLookup> {
  if (await tooManyFailures(admin, connection)) return { found: false, reason: "limited" };

  const { data: profile, error: lookupError } = await admin.from("profiles").select("id").eq("username", username).maybeSingle();
  if (lookupError) return { found: false, reason: "unavailable" };
  if (!profile) {
    await recordFailure(admin, [connection]);
    return { found: false, reason: "no_account" };
  }
  if (await tooManyFailures(admin, accountKey(profile.id))) return { found: false, reason: "limited" };

  const { data: found, error: userError } = await admin.auth.admin.getUserById(profile.id);
  if (userError) return { found: false, reason: "unavailable" };
  const email = found.user?.email;
  // (an account without an email can't sign in with a password)
  if (!email) return { found: false, reason: "no_account" };
  return { found: true, userId: profile.id, email };
}
