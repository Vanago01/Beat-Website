import { connection, NextResponse } from "next/server";
import { licencePublicKey } from "@/lib/plugin-licence";

/**
 * The public key the plug-ins check their licences with (src/lib/plugin-licence.ts).
 * It is built into the plug-ins; this is where a build, or a person, can see which key
 * the website signs with right now. Public: it can only check, not sign.
 *
 *   GET /api/plugins/licence-key
 *   { "algorithm": "Ed25519", "publicKey": "<32 bytes, base64>" }
 */
export async function GET() {
  // Read when asked, not at build time: the key comes from the server's secrets.
  await connection();
  try {
    const res = NextResponse.json({ algorithm: "Ed25519", publicKey: licencePublicKey() });
    res.headers.set("Cache-Control", "public, max-age=300, s-maxage=3600");
    return res;
  } catch (err) {
    console.error("[plugins] no licence key:", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "Not configured" }, { status: 503 });
  }
}
