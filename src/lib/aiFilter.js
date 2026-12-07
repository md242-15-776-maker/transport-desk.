/**
 * Output filter for the AI helper (S14). The model reads committee-written text and student questions, so it can be tricked.
 * Whatever it says is checked here before a student sees it:
 *   - it must not repeat the system prompt,
 *   - it may only contain web addresses that appear in the official facts (or on this site),
 *   - it may only contain phone numbers that appear in the official facts,
 *   - markup is removed (the page shows plain text anyway).
 * Returns { ok, text }. When not ok, callers show SAFE_REPLY instead.
 */
const SAFE_REPLY = "Sorry, I can't answer that one. Please ask the transport committee directly.";

const squash = (s) => String(s).toLowerCase().replace(/\s+/g, " ");

/** True when the answer contains any 40-character stretch of the prompt (a leak, even a paraphrased-in-part one). */
function leaksPrompt(answer, prompt) {
  const a = squash(answer);
  const p = squash(prompt);
  for (let i = 0; i + 40 <= p.length; i += 8) if (a.includes(p.slice(i, i + 40))) return true;
  return false;
}

const URL_RE = /\b(?:https?:\/\/|www\.)[^\s<>"')\]]+|\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|net|org|io|bd|edu|xyz|ru|cn|link|app|ly|me|co|info|site|top|click)\b(?:\/[^\s<>"')\]]*)?/gi;
const hostOf = (u) => u.replace(/^https?:\/\//i, "").replace(/^www\./i, "").split(/[/?#:]/)[0].toLowerCase();

function filterAnswer(answer, { facts = "", prompt = "", allowedHosts = [] } = {}) {
  let text = String(answer).replace(/<[^>]*>/g, "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "");
  if (!text.trim()) return { ok: false, text: SAFE_REPLY };
  if (prompt && leaksPrompt(text, prompt)) return { ok: false, text: SAFE_REPLY };

  const factsLower = facts.toLowerCase();
  const hosts = new Set(allowedHosts.map((h) => String(h).toLowerCase()).filter(Boolean));
  for (const url of text.match(URL_RE) || []) {
    const host = hostOf(url);
    if (!host || (!hosts.has(host) && !factsLower.includes(host))) return { ok: false, text: SAFE_REPLY };
  }

  const factDigits = facts.replace(/[^\d+]/g, " ");
  for (const m of text.match(/\+?\d[\d\s().-]{6,}\d/g) || []) {
    const digits = m.replace(/\D/g, "");
    if (digits.length < 8) continue; // times, fees and counts are short; phone numbers are not
    if (!factDigits.replace(/\s/g, "").includes(digits) && !facts.replace(/\D/g, "").includes(digits)) return { ok: false, text: SAFE_REPLY };
  }
  return { ok: true, text: text.trim() };
}

/** Knowledge is committee-typed text: remove control characters and anything that tries to look like our own delimiters. */
const cleanKnowledgeText = (s, max) =>
  String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, " ").replace(/<<<|>>>/g, " ").replace(/\s+/g, " ").trim().slice(0, max);

module.exports = { filterAnswer, cleanKnowledgeText, leaksPrompt, SAFE_REPLY };
