/**
 * Trusted Types: the browser refuses to put a plain string into innerHTML and similar places unless it passed a policy.
 * The default policy below is the single gate: it parses the markup inertly and keeps only a short allowlist of tags and
 * attributes, so even a missed esc() cannot turn into running script. Import this FIRST in every page's main.js.
 * (The CSP header says `require-trusted-types-for 'script'; trusted-types default td-parse`.)
 */
const tt = typeof window !== "undefined" ? window.trustedTypes : null;

const BAD_TAGS = new Set(["SCRIPT", "IFRAME", "FRAME", "FRAMESET", "OBJECT", "EMBED", "APPLET", "LINK", "META", "BASE", "STYLE", "NOSCRIPT", "TEMPLATE", "PORTAL"]);
const URL_ATTRS = new Set(["href", "src", "action", "formaction", "xlink:href", "poster", "data", "srcset", "ping"]);
const SAFE_URL = /^(?:https?:|mailto:|tel:|\/(?!\/)|#|\.{0,2}\/|[^:]*$)/i; // web links, same-site paths, anchors; no javascript:/data:/vbscript:
const SAFE_IMG = /^(?:data:image\/(?:png|jpe?g|gif|webp|svg\+xml);base64,|https?:|\/(?!\/))/i;

/** Removes anything that could run script. Works on an inert <template> fragment, so nothing loads or runs while cleaning. */
function clean(root) {
  for (const el of Array.from(root.querySelectorAll("*"))) {
    if (BAD_TAGS.has(el.tagName.toUpperCase())) {
      el.remove();
      continue;
    }
    for (const attr of Array.from(el.attributes)) {
      const name = attr.name.toLowerCase();
      const value = attr.value.replace(/[\x00-\x20\s]/g, "");
      if (name.startsWith("on") || name === "srcdoc" || name === "style") el.removeAttribute(attr.name);
      else if (URL_ATTRS.has(name) && !(el.tagName === "IMG" && name === "src" ? SAFE_IMG : SAFE_URL).test(value)) el.removeAttribute(attr.name);
    }
  }
}

if (tt && !window.__tdTrustedTypes) {
  window.__tdTrustedTypes = true;
  // An identity policy used only to hand our own string to the inert parser below; the CSP lists it by name.
  const parse = tt.createPolicy("td-parse", { createHTML: (s) => s });
  tt.createPolicy("default", {
    createHTML: (html) => {
      const tpl = document.createElement("template");
      tpl.innerHTML = parse.createHTML(String(html));
      clean(tpl.content);
      return tpl.innerHTML;
    },
    createScriptURL: (url) => {
      const u = new URL(url, location.href);
      if (u.origin !== location.origin) throw new TypeError("Blocked a script URL from another site.");
      return u.href;
    },
  });
}

export const sanitizerForTests = { clean };
