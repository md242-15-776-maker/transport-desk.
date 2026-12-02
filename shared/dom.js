/** DOM helpers shared by the student site and the committee site. */

export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

const ESCAPES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

/** Escape text for safe use inside innerHTML (text AND attribute values). Use on EVERY dynamic value. */
export const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => ESCAPES[c]);

/** Returns the URL only if it is http(s) or a same-site "/path"; otherwise "". */
export const safeHref = (url) => {
  const s = String(url ?? "").trim();
  return /^https?:\/\//i.test(s) || /^\/(?!\/)/.test(s) ? s : "";
};

/** Adds https:// to a bare domain ("maps.google.com/x"); returns "" for anything else. */
export const withScheme = (url) => {
  const s = String(url ?? "").trim();
  if (!s) return "";
  if (/^https?:\/\//i.test(s)) return s;
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+/i.test(s) ? "https://" + s : "";
};

export const isHex = (value) => /^#[0-9a-fA-F]{6}$/.test(value);

export const fmtDate = (d, withTime = true) =>
  new Date(d).toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", ...(withTime ? { hour: "numeric", minute: "2-digit" } : {}) });

/** Small non-blocking message in the corner. type: "" | "ok" | "err" */
export function toast(message, type = "") {
  const box = $("#toasts");
  if (!box) return;
  const el = document.createElement("div");
  el.className = "toast " + type;
  el.textContent = message; // textContent: never HTML
  box.appendChild(el);
  setTimeout(() => el.remove(), 4800);
}

/** Show a status line under a form. kind: "" | "ok" | "err" */
export function setStatus(el, message, kind = "") {
  el.textContent = message || "";
  el.className = "form-status" + (kind ? " " + kind : "");
}

/** Disable a button while an async job runs. Always re-enables, even if the job throws. */
export async function withBusy(button, job) {
  if (button) button.disabled = true;
  try {
    return await job();
  } finally {
    if (button) button.disabled = false;
  }
}

/**
 * One click listener for the whole page. Elements declare data-action="name";
 * the handler map says what to do. No inline onclick anywhere (the CSP forbids it).
 */
export function delegateClicks(handlers) {
  document.addEventListener("click", (event) => {
    const el = event.target.closest("[data-action]");
    const handler = el && handlers[el.dataset.action];
    if (handler) handler(el, event);
  });
}
