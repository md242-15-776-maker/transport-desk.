/**
 * Alerts to the owner's phone (S15): Telegram bot and/or a generic webhook (Discord/Slack/ntfy style), set by environment variables.
 * Each kind of alert is sent at most once every 10 minutes, so an attack cannot flood the owner, and nothing is ever thrown into a request.
 */
const config = require("../config");
const { log } = require("./logger");

const THROTTLE_MS = 10 * 60 * 1000;
const lastSent = new Map();
const counters = new Map();
const recent = []; // last alerts, for tests and the admin security view

/** Replaceable in tests. */
const transport = {
  async send(text) {
    const jobs = [];
    const { telegramToken, telegramChat, webhookUrl } = config.alerts;
    if (telegramToken && telegramChat) {
      jobs.push(fetch(`https://api.telegram.org/bot${telegramToken}/sendMessage`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ chat_id: telegramChat, text }), signal: AbortSignal.timeout(5000) }));
    }
    if (webhookUrl) {
      jobs.push(fetch(webhookUrl, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text, content: text }), signal: AbortSignal.timeout(5000) }));
    }
    await Promise.allSettled(jobs);
  },
};

/** Sends (at most once per throttle window per key). Returns true when it was sent. */
function notify(key, message, now = Date.now()) {
  if (now - (lastSent.get(key) || 0) < THROTTLE_MS) return false;
  lastSent.set(key, now);
  const text = `Transport Desk alert: ${message}`.slice(0, 500);
  recent.unshift({ at: new Date(now).toISOString(), key, text });
  recent.length = Math.min(recent.length, 50);
  log("warn", "alert", { key });
  transport.send(text).catch(() => {});
  return true;
}

/** Counts events in a sliding window; fires notify() when the count reaches the threshold. */
function count(key, { threshold, windowMs, message }, now = Date.now()) {
  const times = (counters.get(key) || []).filter((t) => now - t < windowMs);
  times.push(now);
  counters.set(key, times);
  return times.length >= threshold ? notify(key, `${message} (${times.length} in ${Math.round(windowMs / 60000)} min)`, now) : false;
}

const reset = () => {
  lastSent.clear();
  counters.clear();
  recent.length = 0;
};

module.exports = { notify, count, recent, transport, reset, THROTTLE_MS };
