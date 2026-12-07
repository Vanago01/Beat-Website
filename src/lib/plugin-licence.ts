import "server-only";

import { createPrivateKey, createPublicKey, hkdfSync, sign, type KeyObject } from "node:crypto";
import { serverEnv } from "./server-env";
import type { PluginSlug } from "./plugin-catalog";

/**
 * Plug-in licences: what a plug-in gets from the website when its buyer signs in from
 * it, once per computer (POST /api/plugins/<plugin>/activate).
 *
 * A licence is a few lines of JSON - which plug-in, for which computer, for whom - signed
 * with the website's Ed25519 key. The plug-ins carry the matching public key, so they
 * check a licence by themselves, offline, every time they load: a licence that was
 * changed, made for another plug-in or copied from another computer doesn't unlock them.
 * It doesn't expire.
 *
 * The key is derived from the server's Supabase secret key, so there is nothing more
 * to keep. If that secret is ever replaced, the key changes with it: licences already
 * given out keep working, but the plug-ins need a new build with the new public key
 * (GET /api/plugins/licence-key) before they can sign in anew. To keep the key
 * through such a change, set PLUGIN_LICENCE_SEED (32 bytes, base64) to the old seed.
 */

const SALT = "vbeats";
const INFO = "plugin-licence-ed25519-v1";
// The PKCS#8 wrapping of a raw Ed25519 private key (RFC 8410), followed by the 32 bytes.
const PKCS8_ED25519_PREFIX = Buffer.from("302e020100300506032b657004220420", "hex");

let keys: { privateKey: KeyObject; publicKey: Buffer } | undefined;

function seed(): Buffer {
  const pinned = process.env.PLUGIN_LICENCE_SEED?.trim();
  if (pinned) {
    const bytes = Buffer.from(pinned, "base64");
    if (bytes.length !== 32) throw new Error("PLUGIN_LICENCE_SEED must be 32 bytes, base64.");
    return bytes;
  }
  if (!serverEnv.supabaseSecretKey) throw new Error("SUPABASE_SECRET_KEY is not configured on the server.");
  return Buffer.from(hkdfSync("sha256", serverEnv.supabaseSecretKey, SALT, INFO, 32));
}

function licenceKeys() {
  if (!keys) {
    const privateKey = createPrivateKey({ key: Buffer.concat([PKCS8_ED25519_PREFIX, seed()]), format: "der", type: "pkcs8" });
    // The SPKI form ends with the 32 bytes of the raw public key.
    const spki = createPublicKey(privateKey).export({ format: "der", type: "spki" });
    keys = { privateKey, publicKey: Buffer.from(spki.subarray(spki.length - 32)) };
  }
  return keys;
}

/** The public key the plug-ins are built with: 32 bytes, base64. */
export function licencePublicKey(): string {
  return licenceKeys().publicKey.toString("base64");
}

export interface LicenceContent {
  plugin: PluginSlug;
  /** The computer, as the plug-in names it: a hash of its hardware ID, never the ID itself. */
  machine: string;
  userId: string;
  email: string;
  /** How the plug-in greets its owner: the producer or display name, else the username. */
  name: string;
}

/**
 * A signed licence: "<payload>.<signature>", both base64. The payload is the JSON the
 * signature is made over, byte for byte, so the plug-in checks exactly what it reads.
 */
export function signLicence(content: LicenceContent): string {
  const payload = Buffer.from(
    JSON.stringify({
      v: 1,
      p: content.plugin,
      m: content.machine,
      u: content.userId,
      e: content.email,
      n: content.name,
      t: Date.now(),
    }),
    "utf8",
  );
  const signature = sign(null, payload, licenceKeys().privateKey);
  return `${payload.toString("base64")}.${signature.toString("base64")}`;
}
