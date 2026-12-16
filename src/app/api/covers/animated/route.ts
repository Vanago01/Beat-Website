import { NextResponse, type NextRequest } from "next/server";
import sharp from "sharp";
import { createSupabaseServerClient } from "@/lib/supabase/server";

// Big GIFs take a few seconds to convert.
export const maxDuration = 60;

/** <owner>/<beat>/cover-<stamp>.gif or <owner>/packs/<pack>/cover-<stamp>.gif (or an animated .webp). */
const COVER_PATH = /^[0-9a-f-]{36}\/(?:packs\/)?[0-9a-f-]{36}\/cover-[a-z0-9]+\.(gif|webp)$/;
/** Longest side of a moving cover: GIFs are rarely sharper, and every frame costs. */
const MAX_SIDE = 800;
/** Width × height × frames that will be converted; bigger GIFs stay as they are. */
const MAX_PIXELS = 150_000_000;

/**
 * Turns a moving cover the studio just uploaded (a GIF, usually several MB) into a moving WebP
 * that is about a quarter of the size, at most 800 px, and removes the GIF. Storage permissions
 * are the visitor's own (their folder, or any folder for admins). Answers { path } with the cover
 * to use: the new WebP, or the original when it can't be made smaller.
 */
export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => null)) as { path?: unknown } | null;
  const path = typeof body?.path === "string" ? body.path : "";
  if (!COVER_PATH.test(path)) return NextResponse.json({ error: "Not a cover file" }, { status: 400 });

  const supabase = await createSupabaseServerClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) return NextResponse.json({ error: "Sign in again" }, { status: 401 });

  const covers = supabase.storage.from("covers");
  const { data: file, error } = await covers.download(path);
  if (error || !file) return NextResponse.json({ path });

  try {
    const input = Buffer.from(await file.arrayBuffer());
    const meta = await sharp(input, { animated: true, limitInputPixels: MAX_PIXELS }).metadata();
    const frames = meta.pages ?? 1;
    const still = frames <= 1;
    const output = await sharp(input, { animated: true, limitInputPixels: MAX_PIXELS })
      .resize(still ? 1200 : MAX_SIDE, still ? 1200 : MAX_SIDE, { fit: "inside", withoutEnlargement: true })
      .webp({ quality: still ? 82 : 75, effort: 4 })
      .toBuffer();
    // Already a small WebP: keep it.
    if (path.endsWith(".webp") && output.length >= input.length) return NextResponse.json({ path });

    const slim = path.replace(/\.(gif|webp)$/, "-m.webp");
    const { error: upError } = await covers.upload(slim, output, { contentType: "image/webp", cacheControl: "31536000", upsert: true });
    if (upError) return NextResponse.json({ path });
    await covers.remove([path]);
    return NextResponse.json({ path: slim, moving: !still, before: input.length, after: output.length });
  } catch (err) {
    // Too big, or not a picture sharp can read: the original stays the cover.
    console.warn("Moving cover not converted:", err instanceof Error ? err.message : err);
    return NextResponse.json({ path });
  }
}
