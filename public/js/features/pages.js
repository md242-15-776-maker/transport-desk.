/** Top navigation between Home / Submit routine / Dashboard. Announces changes so features can react. */
import { $$ } from "/shared/dom.js";
import { onBack, pushEntry, route } from "../nav-history.js";

let current = "home";

const PAGES = ["routine", "dashboard"];
const pageUrl = (name) => (name === "home" ? location.pathname + location.search : "#" + name);

export function showPage(name, { fromBack = false, replace = false } = {}) {
  const page = document.getElementById("page-" + name);
  if (!page) return;
  // The URL keeps the page (#routine), so a refresh stays here and Back returns to the previous page.
  if (!fromBack && (name !== current || replace)) pushEntry("page", name, pageUrl(name), replace);
  current = name;
  route.page = name;
  $$(".page").forEach((p) => p.classList.remove("active"));
  page.classList.add("active");
  $$(".preview-switch > button[data-page]").forEach((b) => b.classList.toggle("active", b.dataset.page === name));
  window.scrollTo({ top: 0 });
  document.dispatchEvent(new CustomEvent("page:change", { detail: name }));
}

export function initPages() {
  // Back/Forward between pages (windows are handled first by modal.js). Entries for windows are ignored here.
  onBack((state) => {
    if (state && state.kind === "modal") return true;
    const fromHash = location.hash.replace("#", "").split("/")[0];
    showPage(state && state.kind === "page" ? state.name : PAGES.includes(fromHash) ? fromHash : "home", { fromBack: true });
    return true;
  });
  $$(".preview-switch > button[data-page]").forEach((b) => b.addEventListener("click", () => showPage(b.dataset.page)));
  $$("[data-goto]").forEach((el) => {
    el.addEventListener("click", () => showPage(el.dataset.goto));
    el.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        showPage(el.dataset.goto);
      }
    });
  });
}
