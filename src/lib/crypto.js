/** Passwords (scrypt) and signed session tokens (HMAC-SHA256). No native dependencies. */
const crypto = require("crypto");
const { promisify } = require("util");
const config = require("../config");

const scrypt = promisify(crypto.scrypt);

/* ---------- session secret ---------- */
let secret = null;
function getSecret() {
  if (secret) return secret;
  const fromEnv = config.sessionSecret;
  if (fromEnv && fromEnv.length >= 32) {
    secret = fromEnv;
  } else {
    secret = crypto.randomBytes(48).toString("hex");
    console.warn("[security] SESSION_SECRET is missing or shorter than 32 chars. Using a random one: sessions reset on every restart.");
  }
  return secret;
}

/* ---------- passwords ---------- */
const COMMON_PASSWORDS = new Set([
  "password", "12345678", "123456789", "1234567890", "qwertyuiop", "11111111",
  "iloveyou", "admin123", "password1", "abc12345", "daffodil", "transport",
]);

/** Returns an error message, or null when the password is acceptable. */
function passwordProblem(pw) {
  if (typeof pw !== "string") return "Password is required.";
  if (COMMON_PASSWORDS.has(pw.toLowerCase()) || /^(.)\1+$/.test(pw)) return "That password is too easy to guess. Pick another.";
  if (pw.length < 8) return "Password must be at least 8 characters.";
  if (pw.length > 128) return "Password is too long.";
  return null;
}

// Async scrypt: a flood of login attempts must never block the event loop.
async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = await scrypt(password, salt, 64);
  return "scrypt$" + salt.toString("hex") + "$" + hash.toString("hex");
}

async function verifyPassword(password, stored) {
  if (typeof password !== "string" || typeof stored !== "string") return false;
  const [scheme, saltHex, hashHex] = stored.split("$");
  if (scheme !== "scrypt" || !saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, "hex");
  const actual = await scrypt(password, Buffer.from(saltHex, "hex"), expected.length);
  return crypto.timingSafeEqual(actual, expected);
}

// Burns the same CPU time when an account does not exist, so timing never reveals which IDs are staff.
let dummy = null;
const dummyHash = async () => dummy || (dummy = await hashPassword(crypto.randomBytes(8).toString("hex")));

/* ---------- tokens ---------- */
/** payload: { sid, tv, jti, k: "s"|"a", exp } */
function signToken(payload) {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = crypto.createHmac("sha256", getSecret()).update(body).digest("base64url");
  return `${body}.${sig}`;
}

/** Returns the payload, or null for anything forged, malformed or expired. */
function verifyToken(token) {
  if (typeof token !== "string" || token.length > 600) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expected = crypto.createHmac("sha256", getSecret()).update(body).digest();
  let given;
  try {
    given = Buffer.from(sig, "base64url");
  } catch {
    return null;
  }
  if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    if (typeof payload.sid !== "string" || typeof payload.exp !== "number" || payload.exp < Date.now()) return null;
    return payload;
  } catch {
    return null;
  }
}

const sha256 = (s) => crypto.createHash("sha256").update(s).digest("hex");

module.exports = { sha256, getSecret, hashPassword, verifyPassword, dummyHash, passwordProblem, signToken, verifyToken };
