/** Upload an image file from the device. Any picture the browser can open works: it is shrunk and re-saved as WebP/JPEG first. */
import { prepareImage } from "/shared/imageprep.js";

const MAX_IMAGE_BYTES = 3 * 1024 * 1024;

export async function uploadImage(file) {
  const blob = await prepareImage(file, { maxBytes: MAX_IMAGE_BYTES });
  const res = await fetch("/api/v1/media", { method: "POST", headers: { "Content-Type": blob.type, "X-TD-Request": "1", "X-TD-App": "admin" }, credentials: "same-origin", body: blob });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Upload failed. Please try again.");
  return data.url;
}
