import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { env } from "@/lib/env";
import { serverEnv } from "@/lib/server-env";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isPluginSlug, PLUGINS } from "@/lib/plugins";
import type { PluginSlug } from "@/lib/plugin-catalog";
import { ownsPlugin } from "@/lib/plugin-purchases";
import { signLicence } from "@/lib/plugin-licence";
import { accountKey, connectionKey, findAccountByUsername, normaliseUsername, recordFailure, USERNAME_WINDOW_MINUTES } from "@/lib/username-sign-in";

/**
 * Signing in from a plug-in, once per computer. The plug-in sends the email or username
 * and the password of a VBEATS account (and the 6-digit code when the account has
 * two-factor sign-in), and the computer's ID. If the account may use the plug-in - any account for
 * a free plug-in, a paid purchase for one that costs money - the answer is a licence for
 * that computer, which the plug-in checks and keeps (src/lib/plugin-licence.ts).
 * Otherwise it says why, in words the plug-in shows as they are.
 *
 *   POST /api/plugins/voicesynth/activate
 *   { "login": "email or username", "password": "...", "code": "123456", "machine": "<hex>", "computer": "Studio Mac" }
 *
 * (Copies before VoiceSynth 1.7, DLAY 1.3 and VOXSHIMMER 1.2 send "email" in place of
 * "login", always with an email in it.) A username is looked up as on the website's
 * sign-in page, with the same limit on wrong passwords (src/lib/username-sign-in.ts).
 *
 *   { "ok": true, "licence": "<payload>.<signature>", "email": "...", "name": "..." }
 *   { "ok": false, "reason": "not_purchased", "message": "...", "url": "https://.../plugins/voicesynth" }
 *
 * Reasons: invalid_request, no_account, wrong_password, wrong_credentials (the account
 * couldn't be looked up), email_not_confirmed, account_blocked, two_factor_required,
 * wrong_code, not_purchased, too_many_attempts, unavailable.
 *
 * The password is only passed on to Supabase to sign in, and the session that makes is
 * ended straight away. Nothing about the computer is stored.
 */

type Failure = { reason: string; message: string; url?: string };

const page = (path: string) => `${env.siteUrl}${path}`;

function answer(body: ({ ok: true } & Record<string, unknown>) | ({ ok: false } & Failure), status = 200) {
  const res = NextResponse.json(body, { status });
  res.headers.set("Cache-Control", "private, no-store");
  return res;
}

const fail = (failure: Failure, status = 200) => answer({ ok: false, ...failure }, status);

const unavailable = (): Failure => ({
  reason: "unavailable",
  message: "VBEATS couldn't check your account just now. Try again in a minute.",
});

const text = (value: unknown, max: number) => (typeof value === "string" && value.length <= max ? value : null);

/**
 * Whether there is an account with this email: true, false, or null when that couldn't
 * be found out. Asks Supabase's user admin with its search, and only says "no" when the
 * list it got back really was searched (every entry mentions the email).
 */
async function accountExists(email: string): Promise<boolean | null> {
  const key = serverEnv.supabaseSecretKey;
  if (!key || !env.supabaseUrl) return null;
  try {
    const url = new URL("/auth/v1/admin/users", env.supabaseUrl);
    url.searchParams.set("filter", email);
    url.searchParams.set("page", "1");
    url.searchParams.set("per_page", "50");
    const res = await fetch(url, { headers: { apikey: key, Authorization: `Bearer ${key}` }, cache: "no-store" });
    if (!res.ok) return null;
    const body = (await res.json()) as { users?: { email?: string | null }[] };
    const emails = (body.users ?? []).map((u) => (u.email ?? "").toLowerCase());
    const wanted = email.toLowerCase();
    if (emails.includes(wanted)) return true;
    if (emails.every((e) => e.includes(wanted))) return false;
    return null;
  } catch {
    return null;
  }
}

export async function POST(request: NextRequest, ctx: RouteContext<"/api/plugins/[plugin]/activate">) {
  const { plugin } = await ctx.params;
  if (!isPluginSlug(plugin)) return answer({ ok: false, reason: "invalid_request", message: "Unknown plug-in." }, 404);
  const slug: PluginSlug = plugin;
  const pluginName = PLUGINS[slug].name;

  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await request.json();
    body = parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : {};
  } catch {
    body = {};
  }

  const fromLoginField = typeof body.login === "string";
  const login = (text(body.login, 320) ?? text(body.email, 320) ?? "").trim();
  const password = text(body.password, 200) ?? "";
  const code = (text(body.code, 20) ?? "").replace(/\s/g, "");
  const machine = text(body.machine, 128)?.toLowerCase() ?? "";

  if (!/^[0-9a-f]{32,128}$/.test(machine)) {
    return fail({ reason: "invalid_request", message: "This copy of the plug-in sent an incomplete request. Update it from VBEATS." }, 400);
  }
  if (!login || !password) {
    return fail({ reason: "invalid_request", message: "Enter the email or username and the password of your VBEATS account." }, 400);
  }
  if (code && !/^\d{6}$/.test(code)) {
    return fail({ reason: "wrong_code", message: "Enter the 6-digit code from your authenticator app." });
  }
  if (!env.supabaseUrl || !env.supabaseKey || !serverEnv.supabaseSecretKey) return fail(unavailable(), 503);

  // With a username, the account's email is looked up first (it isn't shown unless the
  // password is right). Each wrong password is counted, as on the website.
  let email = login;
  let username: string | null = null;
  let connection = "";
  let usernameAccount = "";
  // An email as the website's sign-in page tells them apart ("@name" is a username).
  // Older copies only ever send emails, in the "email" field.
  const isEmail = /^[^@\s]+@[^@\s]+$/.test(login) || (!fromLoginField && login.includes("@"));
  if (!isEmail) {
    username = normaliseUsername(login);
    const shown = login.replace(/^@/, "");
    if (!username) {
      return fail({
        reason: "no_account",
        message: `There's no VBEATS account with the username ${shown}. Check the spelling, sign in with your email, or create a free account on VBEATS.`,
        url: page("/register"),
      });
    }
    connection = connectionKey(request.headers);
    const account = await findAccountByUsername(createSupabaseAdminClient(), username, connection).catch(
      () => ({ found: false, reason: "unavailable" }) as const,
    );
    if (!account.found) {
      if (account.reason === "limited") {
        return fail({
          reason: "too_many_attempts",
          message: `Too many tries. Wait ${USERNAME_WINDOW_MINUTES} minutes, or sign in with your email instead.`,
        });
      }
      if (account.reason === "no_account") {
        return fail({
          reason: "no_account",
          message: `There's no VBEATS account with the username ${username}. Check the spelling, sign in with your email, or create a free account on VBEATS.`,
          url: page("/register"),
        });
      }
      return fail(unavailable(), 503);
    }
    email = account.email;
    usernameAccount = accountKey(account.userId);
  }

  // A client of its own for this one sign-in: nothing is kept, and it's signed out below.
  const auth = createClient<Database>(env.supabaseUrl, env.supabaseKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  }).auth;

  try {
    const { data: signedIn, error: signInError } = await auth.signInWithPassword({ email, password });

    if (signInError || !signedIn.user) {
      const errorCode = signInError?.code;
      if (errorCode === "email_not_confirmed" || /email not confirmed/i.test(signInError?.message ?? "")) {
        return fail({
          reason: "email_not_confirmed",
          message: username
            ? "Confirm your email first: open the link we sent you when you signed up, then sign in here again."
            : `Confirm your email first: open the link we sent to ${email}, then sign in here again.`,
        });
      }
      if (errorCode === "user_banned") {
        return fail({ reason: "account_blocked", message: "This account can't sign in. Contact VBEATS for help." });
      }
      if (errorCode === "over_request_rate_limit" || signInError?.status === 429) {
        return fail({ reason: "too_many_attempts", message: "Too many tries. Wait a few minutes, then try again." });
      }
      if (errorCode === "invalid_credentials" || signInError?.status === 400) {
        if (username) {
          // The account exists (it was just looked up): the password is wrong.
          await recordFailure(createSupabaseAdminClient(), [connection, usernameAccount]).catch(() => {});
          return fail({
            reason: "wrong_password",
            message: "Wrong password for this account. Try again, or reset it on VBEATS.",
            url: page("/forgot-password"),
          });
        }
        const exists = await accountExists(email);
        if (exists === false) {
          return fail({
            reason: "no_account",
            message: `There's no VBEATS account with ${email}. Check the spelling, or create a free account on VBEATS.`,
            url: page("/register"),
          });
        }
        if (exists === true) {
          return fail({
            reason: "wrong_password",
            message: "Wrong password for this account. Try again, or reset it on VBEATS.",
            url: page("/forgot-password"),
          });
        }
        return fail({ reason: "wrong_credentials", message: "Wrong email or password.", url: page("/forgot-password") });
      }
      console.error("[plugins] sign-in from a plug-in failed:", signInError?.message);
      return fail(unavailable(), 503);
    }

    const user = signedIn.user;

    // Two-factor sign-in turned on: the password alone isn't enough, as on the website.
    let twoFactor = false;
    const { data: level } = await auth.mfa.getAuthenticatorAssuranceLevel();
    if (level?.nextLevel === "aal2" && level.currentLevel !== "aal2") {
      if (!code) {
        return fail({ reason: "two_factor_required", message: "Enter the 6-digit code from your authenticator app." });
      }
      const { data: factors } = await auth.mfa.listFactors();
      const totp = factors?.totp?.[0];
      if (!totp) return fail(unavailable(), 503);
      const { error: codeError } = await auth.mfa.challengeAndVerify({ factorId: totp.id, code });
      if (codeError) {
        return fail({
          reason: "wrong_code",
          message: "That code didn't work. Codes change every 30 seconds: check that your phone's time is right and try the newest one.",
        });
      }
      twoFactor = true;
    }

    const { data: profile } = await createSupabaseAdminClient()
      .from("profiles")
      .select("producer_name, display_name, username, role")
      .eq("id", user.id)
      .maybeSingle();

    // Free plug-ins: any account. One that costs money: a paid purchase (or an admin
    // signed in with two-factor, as for the download).
    const owned =
      !PLUGINS[slug].price || (profile?.role === "admin" && twoFactor) || (await ownsPlugin(user.id, slug));

    if (!owned) {
      return fail({
        reason: "not_purchased",
        message: `${pluginName} isn't purchased on this account (${username ?? user.email ?? email}). Buy it on VBEATS, then sign in here again.`,
        url: page(`/plugins/${slug}`),
      });
    }

    const accountEmail = user.email ?? email;
    const name = profile?.producer_name || profile?.display_name || profile?.username || accountEmail;
    const licence = signLicence({ plugin: slug, machine, userId: user.id, email: accountEmail, name });
    console.info(`[plugins] ${slug} signed in on a computer (account ${user.id})`);
    return answer({ ok: true, licence, email: accountEmail, name });
  } catch (err) {
    console.error("[plugins] sign-in from a plug-in failed:", err instanceof Error ? err.message : err);
    return fail(unavailable(), 503);
  } finally {
    // The session this sign-in made isn't needed any more.
    await auth.signOut({ scope: "local" }).catch(() => {});
  }
}
