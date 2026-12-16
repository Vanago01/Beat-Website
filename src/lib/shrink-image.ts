"use client";

/**
 * Makes a picture small enough to show on the site as it is, before it's uploaded: at most `max`
 * pixels on its longest side, saved as WebP (or JPEG where the browser can't make WebP). The site
 * doesn't resize pictures when it shows them, so a 3 MB phone photo would otherwise be sent to
 * every visitor at full size.
 *
 * Gives back the original file when the browser can't read it, or when it's already small and the
 * smaller copy wouldn't help. A GIF saved with a .png name (which slips past the type check) comes
 * back as a still picture of its first frame.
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
