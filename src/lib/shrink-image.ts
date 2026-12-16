"use client";

/**
 * Makes a picture small enough to show on the site as it is, before it's uploaded: at most `max`
 * pixels on its longest side, saved as WebP (or JPEG where the browser can't make WebP). The site
 * doesn't resize pictures when it shows them, so a 3 MB phone photo would otherwise be sent to
 * every visitor at full size.
 *
 * Gives back the original file when the browser can't read it, or when it's already small and the
 * smaller copy wouldn't help. It keeps only the first frame of a moving picture: covers go through
 * prepareCover, which leaves moving GIFs and WebPs alone.
 */
export async function shrinkImage(file: File, { max = 1200, quality = 0.82 }: { max?: number; quality?: number } = {}): Promise<File> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    return file;
  }
  try {
    const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bitmap, 0, 0, width, height);

    let blob = await toBlob(canvas, "image/webp", quality);
    // Older Safari can't make WebP and hands back a PNG instead: use JPEG on a dark background.
    if (!blob || blob.type !== "image/webp") {
      ctx.globalCompositeOperation = "destination-over";
      ctx.fillStyle = "#0d0d11";
      ctx.fillRect(0, 0, width, height);
      blob = await toBlob(canvas, "image/jpeg", 0.85);
    }
    if (!blob) return file;
    // Already small, in a format every browser shows, and the copy is no smaller: keep the original.
    const webReady = /\.(jpe?g|webp)$/i.test(file.name) && /^image\/(jpeg|webp)$/.test(file.type);
    if (scale === 1 && webReady && blob.size >= file.size) return file;

    const ext = blob.type === "image/webp" ? "webp" : "jpg";
    const base = file.name.replace(/\.[^.]+$/, "") || "image";
    return new File([blob], `${base}.${ext}`, { type: blob.type, lastModified: Date.now() });
  } finally {
    bitmap.close();
  }
}

function toBlob(canvas: HTMLCanvasElement, type: string, quality: number) {
  return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));
}

/** Longest side of a beat or pack cover: still sharp where it shows biggest (the beat page on a phone with a 3× screen). */
export const COVER_MAX = 1200;

/**
 * Whether a picture moves: a GIF or WebP with more than one frame. Reads the file's own bytes,
 * because names can be wrong (a GIF saved as .png).
 */
export async function movingKind(file: File): Promise<"gif" | "webp" | null> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const text = (from: number, to: number) => String.fromCharCode(...bytes.subarray(from, to));
  if (text(0, 4) === "GIF8") {
    // One Graphic Control Extension (21 F9 04) per frame; a still GIF has at most one.
    let frames = 0;
    for (let i = 0; i < bytes.length - 2 && frames < 2; i++) {
      if (bytes[i] === 0x21 && bytes[i + 1] === 0xf9 && bytes[i + 2] === 0x04) frames++;
    }
    return frames > 1 ? "gif" : null;
  }
  // An extended WebP ("VP8X") says in its flags whether it's animated.
  if (text(0, 4) === "RIFF" && text(8, 12) === "WEBP" && text(12, 16) === "VP8X") return bytes[20] & 0x02 ? "webp" : null;
  return null;
}

/**
 * Gets a cover ready to upload. A moving GIF or WebP goes up as it is (shrinking it here would
 * keep only its first frame) and is made smaller on the server afterwards (slimMovingCover);
 * any other picture is shrunk here.
 */
export async function prepareCover(file: File): Promise<{ file: File; moving: boolean }> {
  const kind = await movingKind(file).catch(() => null);
  if (!kind) return { file: await shrinkImage(file, { max: COVER_MAX }), moving: false };
  const base = file.name.replace(/\.[^.]+$/, "") || "cover";
  return { file: new File([file], `${base}.${kind}`, { type: `image/${kind}`, lastModified: file.lastModified }), moving: true };
}

/**
 * Has the site turn a moving cover that was just uploaded into a much smaller moving WebP (and
 * remove the original). Gives back the path to use: the new one, or the original if that couldn't
 * be done (it still works, it's just bigger).
 */
export async function slimMovingCover(path: string): Promise<string> {
  try {
    const res = await fetch("/api/covers/animated", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ path }),
    });
    const data = (await res.json()) as { path?: string };
    return res.ok && typeof data.path === "string" ? data.path : path;
  } catch {
    return path;
  }
}
