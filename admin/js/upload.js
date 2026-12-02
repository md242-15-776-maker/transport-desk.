/** Upload an image file from the device. Returns the address to store (the server checks the file again). */
import { session } from "./state.js";

const MAX_IMAGE_BYTES = 3 * 1024 * 1024;
const TYPES = ["image/png", "image/jpeg", "image/gif", "image/webp"];

export async function uploadImage(file) {
  if (!file) throw new Error("Choose an image first.");
  if (!TYPES.includes(file.type)) throw new Error("Only PNG, JPG, GIF or WebP images can be uploaded.");
  if (file.size > MAX_IMAGE_BYTES) throw new Error("That image is too big. Please use one under 3 MB.");
  const res = await fetch("/api/v1/media", { method: "POST", headers: { "Content-Type": file.type, Authorization: "Bearer " + session.token() }, body: file });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Upload failed. Please try again.");
  return data.url;
}
