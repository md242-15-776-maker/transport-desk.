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

  /** Owner alerts (S15). All optional; with none set, alerts only go to the log. */
  alerts: {
    get telegramToken() {
      return env.ALERT_TELEGRAM_TOKEN || "";
    },
    get telegramChat() {
      return env.ALERT_TELEGRAM_CHAT || "";
    },
    get webhookUrl() {
      return /^https:///.test(env.ALERT_WEBHOOK_URL || "") ? env.ALERT_WEBHOOK_URL : "";
    },
  },

  /** Where rate-limit counters live: "memory" (default, fine for one copy of each server) or "mongo" (several copies). */
  get rateStore() {
    return env.RATE_STORE === "mongo" ? "mongo" : "memory";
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
    trackPer10Min: 60, // tracking-code lookups per IP (the code has 50 bits; this stops guessing)
    questionsPerHour: 40,
    get scanPerHour() {
      return num(env.SCAN_PER_HOUR, 12); // class-routine pictures read by the AI per IP per hour (each costs more than a chat answer)
    },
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
    studentTtlMs: 30 * 24 * 60 * 60 * 1000, // a student stays signed in on their phone for 30 days
    staffAbsoluteMs: 10 * 60 * 60 * 1000, // committee sessions end after 10 hours...
    staffIdleMs: 30 * 60 * 1000, // ...or after 30 minutes without a request
    maxFailedLogins: 5,
    lockMs: 15 * 60 * 1000,
    /** Authorization: Bearer is accepted only in tests (or when explicitly enabled). Browsers use httpOnly cookies. */
    get allowBearer() {
      return env.NODE_ENV === "test" || env.ALLOW_BEARER_AUTH === "1";
    },
    /** Admins and the Superadmin must use two-step sign-in (on by default in production). */
    get require2fa() {
      return env.REQUIRE_2FA ? env.REQUIRE_2FA === "1" : env.NODE_ENV === "production";
    },
    /** Key that encrypts 2FA secrets at rest. Falls back to a key derived from SESSION_SECRET. */
    get totpKey() {
      return env.TOTP_ENC_KEY || "";
    },
  },
};

module.exports = config;
