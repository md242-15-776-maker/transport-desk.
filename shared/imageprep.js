/**
 * Gets any picture ready to send: the browser opens it (PNG, JPG, WebP, GIF, AVIF, BMP, ICO, SVG, HEIC where the browser can),
 * shrinks it and re-saves it as JPEG or WebP. Photos from a phone are often 5-12 MB and many formats are not accepted by the
 * server, so this makes "any picture" work. It also drops camera/GPS data (a canvas never keeps it).
 * The server still checks the real bytes again; nothing here is trusted.
 */
const PASS_TYPES = ["image/png", "image/jpeg", "image/gif", "image/webp"];

const toBlob = (canvas, type, quality) => new Promise((resolve) => canvas.toBlob(resolve, type, quality));

/**
 * @param {File} file
 * @param {{maxBytes:number, maxSide?:number, forceJpeg?:boolean}} opts  forceJpeg: always re-encode to JPEG (for reading text)
 * @returns {Promise<Blob>} a PNG/JPEG/WebP/GIF blob no bigger than maxBytes
 */
export async function prepareImage(file, { maxBytes, maxSide = 2000, forceJpeg = false } = {}) {
  if (!file) throw new Error("Choose a picture first.");
  const looksLikeImage = /^image\//.test(file.type) || /\.(png|jpe?g|jfif|gif|webp|avif|bmp|ico|svg|heic|heif|tiff?)$/i.test(file.name || "");
  if (!forceJpeg && PASS_TYPES.includes(file.type) && file.size <= maxBytes && file.size > 0) return file; // already fine: keep it untouched

  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error(looksLikeImage ? "This browser cannot open that picture type. Save or export it as JPG or PNG and try again." : "That file is not a picture.");
  }
  try {
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext("2d");
    if (forceJpeg) {
      ctx.fillStyle = "#fff"; // JPEG has no transparency
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const types = forceJpeg ? ["image/jpeg"] : ["image/webp", "image/jpeg"];
    for (const quality of [0.9, 0.8, 0.7, 0.55, 0.4]) {
      for (const type of types) {
        const blob = await toBlob(canvas, type, quality);
        if (blob && blob.type === type && blob.size <= maxBytes) return blob;
      }
    }
    throw new Error("That picture is too big even after shrinking. Please use a smaller one.");
  } finally {
    bitmap.close && bitmap.close();
  }
}
