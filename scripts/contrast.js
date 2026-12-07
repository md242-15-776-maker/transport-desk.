// WCAG contrast check for the design tokens (shared/tokens.css). Fails when a text pair is under 4.5:1 (or a UI pair under 3:1).
//   npm run contrast
const fs = require("fs");
const path = require("path");
const css = fs.readFileSync(path.join(__dirname, "..", "shared", "tokens.css"), "utf8");

function block(selector) {
  const i = css.indexOf(selector + " {");
  if (i < 0) throw new Error("tokens.css has no " + selector);
  const body = css.slice(i, css.indexOf("}", i));
  return Object.fromEntries([...body.matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6})/g)].map((m) => [m[1], m[2]]));
}
const themes = { light: block(":root"), dark: { ...block(":root"), ...block('[data-theme="dark"]') } };

const lum = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

// [foreground, background, minimum, what it is used for]
const PAIRS = [
  ["ink", "paper", 4.5, "body text"], ["ink", "paper-2", 4.5, "text on panels"], ["ink", "card", 4.5, "text on cards"],
  ["ink-2", "paper", 4.5, "secondary text"], ["ink-2", "paper-2", 4.5, "secondary text on panels"], ["ink-2", "card", 4.5, "secondary text on cards"],
  ["on-green", "green", 4.5, "button / header band text"], ["link", "paper", 4.5, "links"], ["link", "card", 4.5, "links on cards"], ["link", "paper-2", 4.5, "links on panels"],
  ["brass-ink", "paper", 4.5, "small brass text"], ["brass-ink", "card", 4.5, "small brass text on cards"],
  ["oxblood", "paper", 4.5, "alert text"], ["oxblood", "card", 4.5, "alert text on cards"], ["on-danger", "oxblood", 4.5, "text on danger buttons"],
  ["ok", "paper", 4.5, "success text"], ["ok", "card", 4.5, "success text on cards"],
  ["brass", "paper", 3, "focus ring, active underline (UI)"], ["rule", "paper", 1.4, "hairlines (decorative)"],
];
let bad = 0;
for (const [name, t] of Object.entries(themes)) {
  for (const [fg, bg, min, use] of PAIRS) {
    const r = ratio(t[fg], t[bg]);
    const ok = r >= min;
    if (!ok) bad++;
    if (!ok || process.argv.includes("-v")) console.log(`${ok ? "PASS" : "FAIL"} ${name.padEnd(5)} ${fg} on ${bg}: ${r.toFixed(2)} (needs ${min})  ${use}`);
  }
}
console.log(bad ? `\n${bad} contrast pair(s) FAILED.` : "Contrast OK: every token pair passes WCAG AA in light and dark.");
process.exit(bad ? 1 : 0);
