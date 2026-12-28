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
 * Prepares a moving cover the studio just uploaded (a GIF, usually several MB): saves its first
 * frame as "cover-<stamp>-still.webp", which the site shows until the beat plays, and turns the
 * rest into "cover-<stamp>-m.webp", about a quarter of the size and at most 800 px, in place of
 * the original. The site knows moving covers by these names (lib/storage). Storage permissions are
 * the visitor's own (their folder, or any folder for admins). Answers { path } with the cover to
 * use: the moving WebP, or the original when it can't be converted.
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
  const save = async (name: string, data: Buffer) => {
    const { error } = await covers.upload(name, data, { contentType: "image/webp", cacheControl: "31536000", upsert: true });
    if (error) throw new Error(`${name}: ${error.message}`);
  };

  const input = Buffer.from(await file.arrayBuffer());
  const base = path.replace(/\.(gif|webp)$/, "");
  const fit = { width: MAX_SIDE, height: MAX_SIDE, fit: "inside", withoutEnlargement: true } as const;
  let still = false;
  try {
    // On its own, so that a GIF too big to convert still gets one.
    await save(`${base}-still.webp`, await sharp(input).resize(fit).webp({ quality: 82 }).toBuffer());
    still = true;
  } catch (err) {
    console.warn("No still for a moving cover:", err instanceof Error ? err.message : err);
  }

  try {
    const whole = { animated: true, limitInputPixels: MAX_PIXELS };
    const { pages = 1 } = await sharp(input, whole).metadata();
    // It doesn't move after all: the first frame is the whole picture.
    const moving = pages > 1;
    if (!moving && !still) return NextResponse.json({ path });
    const slim = moving ? `${base}-m.webp` : `${base}-still.webp`;
    if (moving) {
      const output = await sharp(input, whole).resize(fit).webp({ quality: 75, effort: 4 }).toBuffer();
      // Already a small WebP: it only gets the name.
      await save(slim, path.endsWith(".webp") && output.length >= input.length ? input : output);
    }
    await covers.remove([path]);
    return NextResponse.json({ path: slim, moving });
  } catch (err) {
    // Too big, or not a picture sharp can read: the original stays the cover.
    console.warn("Moving cover not converted:", err instanceof Error ? err.message : err);
    // A GIF is known to move by its ending; a WebP needs the name.
    if (path.endsWith(".webp")) {
      const { error } = await covers.move(path, `${base}-m.webp`);
      if (!error) return NextResponse.json({ path: `${base}-m.webp` });
    }
    return NextResponse.json({ path });
  }
}
