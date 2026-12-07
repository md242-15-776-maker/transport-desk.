/** TOTP (RFC 6238) with Node's crypto only: HMAC-SHA1, 30-second steps, 6 digits. Plus AES-256-GCM for storing the secret. */
const crypto = require("crypto");
const config = require("../config");
const { getSecret } = require("./crypto");

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const STEP_S = 30;
const DIGITS = 6;

function base32Encode(buf) {
  let bits = 0, value = 0, out = "";
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += ALPHABET[(value << (5 - bits)) & 31];
  return out;
}

function base32Decode(str) {
  const clean = String(str).toUpperCase().replace(/[^A-Z2-7]/g, "");
  let bits = 0, value = 0;
  const out = [];
  for (const ch of clean) {
    value = (value << 5) | ALPHABET.indexOf(ch);
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

const newSecret = () => base32Encode(crypto.randomBytes(20));

function hotp(secretBase32, counter) {
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64BE(BigInt(counter));
  const hmac = crypto.createHmac("sha1", base32Decode(secretBase32)).update(buf).digest();
  const off = hmac[hmac.length - 1] & 15;
  const bin = ((hmac[off] & 0x7f) << 24) | (hmac[off + 1] << 16) | (hmac[off + 2] << 8) | hmac[off + 3];
  return String(bin % 10 ** DIGITS).padStart(DIGITS, "0");
}

const stepNow = (now = Date.now()) => Math.floor(now / 1000 / STEP_S);
const code = (secret, now = Date.now()) => hotp(secret, stepNow(now));

/** Returns the matching time step (±1 for clock drift), or null. The caller must refuse steps <= the last one used (replay). */
function matchStep(secret, input, now = Date.now()) {
  if (typeof input !== "string" || !/^\d{6}$/.test(input.trim())) return null;
  const want = Buffer.from(input.trim());
  const cur = stepNow(now);
  let found = null;
  for (const step of [cur - 1, cur, cur + 1]) {
    const have = Buffer.from(hotp(secret, step));
    if (crypto.timingSafeEqual(have, want)) found = step; // no early exit: constant work
  }
  return found;
}

const otpauthUri = (secret, account, issuer = "Transport Desk") =>
  `otpauth://totp/${encodeURIComponent(issuer)}:${encodeURIComponent(account)}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=${DIGITS}&period=${STEP_S}`;

/* ---- secret at rest: AES-256-GCM, key from TOTP_ENC_KEY (or derived from SESSION_SECRET) ---- */
const key = () => crypto.createHash("sha256").update(config.auth.totpKey ? "td-totp|" + config.auth.totpKey : "td-totp-derived|" + getSecret()).digest();

function seal(plain) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", key(), iv);
  const enc = Buffer.concat([c.update(String(plain), "utf8"), c.final()]);
  return [iv, c.getAuthTag(), enc].map((b) => b.toString("base64url")).join(".");
}

function open(sealed) {
  try {
    const [iv, tag, enc] = String(sealed).split(".").map((p) => Buffer.from(p, "base64url"));
    const d = crypto.createDecipheriv("aes-256-gcm", key(), iv);
    d.setAuthTag(tag);
    return Buffer.concat([d.update(enc), d.final()]).toString("utf8");
  } catch {
    return null;
  }
}

module.exports = { newSecret, code, matchStep, otpauthUri, seal, open, base32Encode, base32Decode, hotp, stepNow };
