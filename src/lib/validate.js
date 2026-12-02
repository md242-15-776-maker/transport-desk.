/** Small, strict input primitives. Everything user-supplied goes through these before it is stored. */
const mongoose = require("mongoose");

const ID_RE = /^[A-Za-z0-9_-]{2,24}$/;
const COLOR_RE = /^#[0-9a-fA-F]{6}$/;

/** Trimmed, control-character-free, length-capped string. Non-strings become the fallback. */
function str(value, max, fallback = "") {
  if (typeof value !== "string") return fallback;
  // eslint-disable-next-line no-control-regex
  return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim().slice(0, max);
}

/** A student/staff ID: a STRING of letters, digits, "-" or "_" (blocks NoSQL operator objects). */
const isId = (value) => typeof value === "string" && ID_RE.test(value.trim());

const isObjectId = (value) =>
  typeof value === "string" && mongoose.Types.ObjectId.isValid(value) && String(new mongoose.Types.ObjectId(value)) === value;

const isColor = (value) => typeof value === "string" && COLOR_RE.test(value);

/**
 * Only http(s) URLs (a bare domain gets https://). With allowRelative, a same-site "/path" is also fine.
 * Everything else (javascript:, data:, //host, ...) becomes "".
 */
function safeUrl(value, { allowRelative = false } = {}) {
  if (typeof value !== "string") return "";
  const url = value.trim().slice(0, 600);
  if (!url) return "";
  if (allowRelative && /^\/(?!\/)[\w\-./%]*$/.test(url)) return url;
  if (/^https?:\/\//i.test(url)) {
    try {
      const parsed = new URL(url);
      return ["http:", "https:"].includes(parsed.protocol) ? parsed.href : "";
    } catch {
      return "";
    }
  }
  if (/^[a-z0-9-]+(\.[a-z0-9-]+)+(\/|$|\?)/i.test(url)) {
    try {
      return new URL("https://" + url).href;
    } catch {
      return "";
    }
  }
  return "";
}

/** Messenger / Facebook group invite links only (https). Anything else is not a valid "join" link. */
const MESSENGER_HOSTS = new Set(["m.me", "messenger.com", "www.messenger.com", "facebook.com", "www.facebook.com", "m.facebook.com", "fb.me"]);
function isMessengerUrl(value) {
  try {
    const u = new URL(String(value));
    return u.protocol === "https:" && MESSENGER_HOSTS.has(u.hostname.toLowerCase());
  } catch {
    return false;
  }
}

/**
 * Optional social links on a committee profile. Accepts a link, or a short form (phone number for WhatsApp, @name for Instagram),
 * and returns a normalised https URL, "" (empty = not set) or null (not valid). Only the platform's own hosts are allowed.
 */
const SOCIAL = {
  whatsapp: { hosts: ["wa.me", "api.whatsapp.com", "chat.whatsapp.com", "whatsapp.com", "www.whatsapp.com", "web.whatsapp.com"] },
  instagram: { hosts: ["instagram.com", "www.instagram.com", "instagr.am"] },
  facebook: { hosts: ["facebook.com", "www.facebook.com", "m.facebook.com", "web.facebook.com", "fb.com", "www.fb.com", "fb.me", "m.me"] },
};
function socialLink(kind, value) {
  if (value === undefined || value === null || value === "") return "";
  if (typeof value !== "string" || !SOCIAL[kind]) return null;
  const raw = value.trim().slice(0, 300);
  if (!raw) return "";
  if (kind === "whatsapp" && /^\+?[0-9][0-9 -]{6,18}$/.test(raw)) {
    let digits = raw.replace(/[^0-9]/g, "");
    if (/^01[0-9]{9}$/.test(digits)) digits = "880" + digits.slice(1); // Bangladesh local number -> international
    return digits.length >= 8 && digits.length <= 15 ? "https://wa.me/" + digits : null;
  }
  if (kind === "instagram" && /^@?[A-Za-z0-9._]{1,30}$/.test(raw)) return "https://www.instagram.com/" + raw.replace(/^@/, "");
  try {
    const u = new URL(/^https?:\/\//i.test(raw) ? raw.replace(/^http:/i, "https:") : "https://" + raw);
    if (u.protocol !== "https:" || u.username || u.password || !SOCIAL[kind].hosts.includes(u.hostname.toLowerCase())) return null;
    return u.href;
  } catch {
    return null;
  }
}

const slug = (value, fallback) => String(value || "").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 40) || fallback;
const arrayOf = (value, max) => (Array.isArray(value) ? value.slice(0, max) : []);

module.exports = { str, isId, isObjectId, isColor, safeUrl, isMessengerUrl, socialLink, slug, arrayOf };
