/**
 * Central configuration: the ONLY place that reads process.env.
 * Everything is a getter so values are read when used (tests and deploys can change env freely).
 * See .env.example for every variable.
 */
require("dotenv").config();

const env = process.env;
const num = (value, fallback) => Number(value) || fallback;
const list = (value) => (value || "").split(",").map((s) => s.trim()).filter(Boolean);

const config = {
  get nodeEnv() {
    return env.NODE_ENV || "development";
  },
  get isProd() {
    return env.NODE_ENV === "production";
  },

  /** "public" (student site), "admin" (committee site) or "full" (local development only). */
  get appMode() {
    return env.APP_MODE || (this.isProd ? "public" : "full");
  },

  get port() {
    return num(env.PORT, 5000);
  },
  get adminPort() {
    return num(env.ADMIN_PORT, 5001);
  },
  get mongoUri() {
    return env.MONGO_URI || "mongodb://127.0.0.1:27017/transport-desk";
  },

  get sessionSecret() {
    return env.SESSION_SECRET || "";
  },
  /** First committee password (Admins + Executives). Only used when none is stored yet; after that it is changed from the console. */
  get committeePassword() {
    return env.COMMITTEE_PASSWORD || "";
  },

  get superadminPassword() {
    return env.SUPERADMIN_PASSWORD || "";
  },
  /** Name shown for the owner account (ID 096). Applied on creation, and over the untouched default "Superadmin" only. */
  get superadminName() {
    return (env.SUPERADMIN_NAME || "").trim().slice(0, 60);
  },

  /**
   * AI helper in the student chat. AI_PROVIDER = gemini (free tier, default) | groq (free tier) | deepseek (paid, cheap).
   * AI_API_KEY is the provider's key. Empty key = AI off and the chat keeps its built-in answers + committee inbox.
   */
  get aiProvider() {
    return (env.AI_PROVIDER || "gemini").trim().toLowerCase();
  },
  get aiApiKey() {
    return (env.AI_API_KEY || "").trim();
  },
  get aiModel() {
    return (env.AI_MODEL || "").trim(); // empty = the provider's default model
  },
  /** Hard ceiling on AI answers per day for the whole site (protects your wallet). */
  get aiDailyLimit() {
    return num(env.AI_DAILY_LIMIT, 3000);
  },

  get publicHost() {
    return env.PUBLIC_HOST || "";
  },
  get adminUrl() {
    return env.ADMIN_URL || null;
  },
  get allowedOrigins() {
    return list(env.ALLOWED_ORIGINS);
  },
  get adminAllowedIps() {
    return list(env.ADMIN_ALLOWED_IPS);
  },

  /** Rate limits are per IP and the whole campus shares a few IPs, so they stay generous. */
  limits: {
    get loginFailures() {
      return num(env.LOGIN_FAIL_LIMIT, 40); // failed logins per 15 min (successes never count)
    },
    routinePer10Min: 300,
    complaintsPerHour: 20,
    questionsPerHour: 40,
    aiPerHour: 60, // AI answers per IP per hour
    aiPerDayPerIp: 150, // and per IP per day, so a few addresses cannot use up the whole site's daily allowance
    get apiPerMinutePublic() {
      return num(env.API_LIMIT_PER_MIN, 600);
    },
    get apiPerMinuteAdmin() {
      return num(env.API_LIMIT_PER_MIN, 300);
    },
  },

  auth: {
    tokenTtlMs: 10 * 60 * 60 * 1000, // a signed-in device is remembered for 10 hours (the token lives in the browser's storage)
    maxFailedLogins: 5,
    lockMs: 15 * 60 * 1000,
  },
};

module.exports = config;
