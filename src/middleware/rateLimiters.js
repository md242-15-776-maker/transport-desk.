const rateLimit = require("express-rate-limit");
const config = require("../config");

let storeCount = 0;
const make = (options) =>
  rateLimit({
    standardHeaders: "draft-7",
    legacyHeaders: false,
    ...options,
    ...(config.rateStore === "mongo" ? { store: new (require("../lib/mongoRateStore").MongoRateStore)("rl" + storeCount++) } : {}),
    message: { error: options.message },
  });

/** Whole API, per IP. */
const apiLimiter = (mode) =>
  make({ windowMs: 60 * 1000, limit: mode === "admin" ? config.limits.apiPerMinuteAdmin : config.limits.apiPerMinutePublic, message: "Too many requests. Please slow down." });

/** Counts FAILED logins only (status >= 400), so shared campus Wi-Fi never blocks normal students. */
const loginLimiter = make({
  windowMs: 15 * 60 * 1000,
  limit: () => config.limits.loginFailures,
  skipSuccessfulRequests: true,
  message: "Too many attempts. Please wait a few minutes and try again.",
});

const routineLimiter = make({ windowMs: 10 * 60 * 1000, limit: () => config.limits.routinePer10Min, message: "Too many submissions. Please wait a few minutes." });

const complaintLimiter = make({ windowMs: 60 * 60 * 1000, limit: () => config.limits.complaintsPerHour, message: "You have sent several complaints recently. Please try again later." });

const trackLimiter = make({ windowMs: 10 * 60 * 1000, limit: () => config.limits.trackPer10Min, message: "Too many lookups. Please wait a few minutes." });

const questionLimiter = make({ windowMs: 60 * 60 * 1000, limit: () => config.limits.questionsPerHour, message: "You have asked several questions recently. Please try again later." });

const aiLimiter = make({ windowMs: 60 * 60 * 1000, limit: () => config.limits.aiPerHour, message: "You have asked the AI helper many times. Please try again in a while." });
const scanLimiter = make({ windowMs: 60 * 60 * 1000, limit: () => config.limits.scanPerHour, message: "You have scanned several pictures. Please try again in a while, or pick your buses by hand." });

module.exports = { scanLimiter, apiLimiter, loginLimiter, routineLimiter, complaintLimiter, trackLimiter, questionLimiter, aiLimiter };
