/** Small page furniture: theme toggle, bus-time ticker. */
import { $, $$ } from "/shared/dom.js";
import { GOING_LABELS, COMING_LABELS } from "../buses.js";

export function initTheme() {
  const toggle = $("#themeToggle");
  if (!toggle) return;
  toggle.checked = document.documentElement.getAttribute("data-theme") === "dark";
  toggle.addEventListener("change", () => {
    const theme = toggle.checked ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", theme);
    try {
      localStorage.setItem("transport_theme", theme);
    } catch {
      /* storage blocked: theme just won't persist */
    }
  });
}

export function initTicker() {
  const items = [...GOING_LABELS.map((t) => `Going ${t}`), ...COMING_LABELS.map((t) => `Coming ${t}`)];
  const track = $("#tickerTrack");
  [...items, ...items].forEach((text) => {
    const span = document.createElement("span");
    span.textContent = text;
    track.appendChild(span);
  });
}
