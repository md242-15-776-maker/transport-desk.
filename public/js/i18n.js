/**
 * Language switch (English / Bangla) for the student site.
 *
 * How it works: the page is written in English. In Bangla mode every piece of text the page shows (and every
 * placeholder, aria-label, title and alt) is looked up in the dictionary (i18n-bn.js) and swapped. A MutationObserver
 * does the same for text added later (schedule, rules, chat, messages), so no feature needs to know about languages.
 * Text with no translation (for example what the committee wrote) is left alone.
 *
 * Security: only text nodes and the four plain attributes are changed, always with plain strings, never HTML.
 */
import { translate } from "./i18n-bn.js";

const KEY = "transport_lang";
const ATTRS = ["placeholder", "aria-label", "title", "alt"];
const SKIP = "[data-no-i18n], script, style, noscript, textarea, [contenteditable]";

let lang = "en";
try {
  if (localStorage.getItem(KEY) === "bn") lang = "bn";
} catch {
  /* storage blocked: English */
}

const textSeen = new WeakMap(); // text node -> { src, out }
const attrSeen = new WeakMap(); // element -> { attribute: { src, out } }
let observer = null;

export const getLang = () => lang;

const SKIP_ATTR = "[data-no-i18n], script, style, noscript"; // a textarea's placeholder is translated; what a person typed in it never is
const skipped = (node, forAttr = false) => {
  const el = node.nodeType === 1 ? node : node.parentElement;
  return !el || !!el.closest(forAttr ? SKIP_ATTR : SKIP);
};

function doText(node) {
  if (skipped(node)) return;
  const rec = textSeen.get(node);
  const now = node.nodeValue;
  if (lang === "bn") {
    if (rec && now === rec.out) return;
    const out = translate(now);
    if (out === null) return textSeen.delete(node);
    textSeen.set(node, { src: now, out });
    node.nodeValue = out;
  } else if (rec && now === rec.out) {
    node.nodeValue = rec.src;
    textSeen.delete(node);
  }
}

function doAttr(el, name) {
  if (el.nodeType !== 1 || skipped(el, true)) return;
  const seen = attrSeen.get(el) || {};
  const rec = seen[name];
  const now = el.getAttribute(name);
  if (now === null) return;
  if (lang === "bn") {
    if (rec && now === rec.out) return;
    const out = translate(now);
    if (out === null) {
      delete seen[name];
      return;
    }
    seen[name] = { src: now, out };
    attrSeen.set(el, seen);
    el.setAttribute(name, out);
  } else if (rec && now === rec.out) {
    el.setAttribute(name, rec.src);
    delete seen[name];
  }
}

function walk(root) {
  if (root.nodeType === 3) return doText(root);
  if (root.nodeType !== 1 || skipped(root, true)) return;
  const tree = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let n;
  while ((n = tree.nextNode())) doText(n); // doText skips textareas and the like
  const els = [root, ...root.querySelectorAll(ATTRS.map((a) => `[${a}]`).join(","))];
  for (const el of els) for (const a of ATTRS) if (el.hasAttribute && el.hasAttribute(a)) doAttr(el, a);
}

function onMutations(records) {
  observer.disconnect(); // our own changes must not trigger us again
  for (const r of records) {
    if (r.type === "characterData") doText(r.target);
    else if (r.type === "attributes") doAttr(r.target, r.attributeName);
    else r.addedNodes.forEach(walk);
  }
  observe();
}

function observe() {
  observer.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
}

function apply() {
  observer.disconnect();
  walk(document.body);
  observe();
}

export function setLang(next) {
  lang = next === "bn" ? "bn" : "en";
  try {
    localStorage.setItem(KEY, lang);
  } catch {
    /* ignore */
  }
  document.documentElement.lang = lang === "bn" ? "bn" : "en";
  document.documentElement.classList.toggle("lang-bn", lang === "bn");
  const btn = document.getElementById("langToggle");
  if (btn) {
    btn.textContent = lang === "bn" ? "English" : "বাংলা";
    btn.setAttribute("aria-label", lang === "bn" ? "Switch to English" : "বাংলায় দেখুন");
    btn.setAttribute("aria-pressed", String(lang === "bn"));
  }
  apply();
}

export function initI18n() {
  observer = new MutationObserver(onMutations);
  const btn = document.getElementById("langToggle");
  if (btn) btn.addEventListener("click", () => setLang(lang === "bn" ? "en" : "bn"));
  setLang(lang);
}
