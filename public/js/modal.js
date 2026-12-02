/** Accessible modal windows: Esc to close, backdrop click, focus trap, focus restore, scroll lock. */
import { $, $$ } from "/shared/dom.js";
import { onBack, pushEntry, goBack, modalHash } from "./nav-history.js";

const FOCUSABLE =
  'a[href],button:not([disabled]),input:not([disabled]):not(.hp-field),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

const openHooks = {}; // modalId -> function run each time it opens (usually: load fresh data)
const stack = [];
let lastFocus = null;
let entries = 0; // history entries pushed by open windows

// Back button (or phone back gesture): close the top window.
onBack(() => {
  if (!stack.length) return false;
  entries = Math.max(0, entries - 1);
  hideModal(document.getElementById(stack[stack.length - 1]));
  return true;
});

/** Register what should happen when a modal opens. */
export const onOpen = (id, fn) => (openHooks[id] = fn);

/** `restore`: a refresh reopening a window whose history entry is already there, so none is added. */
export function openModal(id, { restore = false } = {}) {
  const modal = document.getElementById(id);
  if (!modal || !modal.hidden) return;
  lastFocus = document.activeElement;
  modal.hidden = false;
  if (!restore) pushEntry("modal", id, modalHash(id)); // Back closes this window; a refresh reopens it
  entries++;
  document.body.classList.add("modal-open");
  stack.push(id);
  $$(`.sidebar-item[data-modal="${id}"]`).forEach((b) => b.classList.add("active"));
  if (openHooks[id]) openHooks[id]();
  const first = $(FOCUSABLE.replace("button:not([disabled])", "button:not([disabled]):not(.modal-close)"), modal) || $(".modal-close", modal);
  if (first) setTimeout(() => first.focus({ preventScroll: true }), 30);
}

/** Close from the UI (X, Esc, backdrop). Going through history keeps the Back stack in step. */
function closeModal(modal) {
  if (!modal || modal.hidden) return;
  if (entries > 0 && stack[stack.length - 1] === modal.id) return goBack();
  hideModal(modal);
}

function hideModal(modal) {
  if (!modal || modal.hidden) return;
  modal.hidden = true;
  const i = stack.lastIndexOf(modal.id);
  if (i > -1) stack.splice(i, 1);
  $$(`.sidebar-item[data-modal="${modal.id}"]`).forEach((b) => b.classList.remove("active"));
  if (!stack.length) {
    document.body.classList.remove("modal-open");
    if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
  }
}

export function initModals() {
  document.addEventListener("keydown", (e) => {
    const top = stack.length ? document.getElementById(stack[stack.length - 1]) : null;
    if (!top) return;
    if (e.key === "Escape") return closeModal(top);
    if (e.key !== "Tab") return;
    const items = $$(FOCUSABLE, top).filter((x) => x.offsetParent !== null);
    if (!items.length) return;
    const [first, last] = [items[0], items[items.length - 1]];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  });
  // click on the dark backdrop closes
  document.addEventListener("click", (e) => {
    if (e.target.classList && e.target.classList.contains("modal")) closeModal(e.target);
  });
}

/** Shared click actions for any modal trigger / close button. */
export const modalActions = {
  "open-modal": (el) => openModal(el.dataset.modal),
  "close-modal": (el) => closeModal(el.closest(".modal")),
};
