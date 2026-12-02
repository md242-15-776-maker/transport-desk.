/**
 * Password box with a "hold to show" eye. The password is visible only while the eye is pressed (mouse, touch, or Space/Enter
 * on the keyboard) and hides again on release. Works for boxes drawn later too (one set of listeners on the document).
 *   passwordInput("myId", { autocomplete: "new-password", placeholder: "..." })  -> HTML for a box + eye
 */
import { esc } from "/shared/dom.js";

const EYE = `<svg class="eye eye-on" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>
<svg class="eye eye-off" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.9 17.9A10.1 10.1 0 0 1 12 19C5.6 19 2 12 2 12a18 18 0 0 1 4.1-5.1M9.9 5.2A9.7 9.7 0 0 1 12 5c6.4 0 10 7 10 7a18 18 0 0 1-2.2 3.2M1 1l22 22"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>`;

/**
 * `keepOut: true` is for passwords that are NOT the sign-in password of the person typing (the shared committee password):
 * the browser must neither fill a saved password into the box nor offer to save what is typed here as their login.
 * (autocomplete off + read-only until the box is clicked + a name that is not "password" keeps browsers' managers out.)
 */
// Chrome/Edge show saved passwords on ANY type=password box, whatever autocomplete says. Where the browser can mask text itself,
// a keep-out box is an ordinary text box drawn as dots, which password managers leave alone. Elsewhere it falls back to a password box.
const CAN_MASK = typeof CSS !== "undefined" && CSS.supports && CSS.supports("-webkit-text-security", "disc");

export const passwordInput = (id, { autocomplete = "current-password", placeholder = "", keepOut = false } = {}) =>
  `<div class="pw"><input id="${esc(id)}" ${keepOut ? `type="${CAN_MASK ? "text" : "password"}"${CAN_MASK ? ' class="masked" data-masked' : ""} name="${esc(id)}-private" autocomplete="off" autocapitalize="off" spellcheck="false" readonly data-keep-out data-lpignore="true" data-1p-ignore data-bwignore` : `type="password" autocomplete="${esc(autocomplete)}"`} maxlength="128"${placeholder ? ` placeholder="${esc(placeholder)}"` : ""} />
    <button type="button" class="pw-btn" data-hold-pw="${esc(id)}" aria-label="Hold to show password" title="Hold to show password">${EYE}</button></div>`;

// "keep out" boxes start read-only so a browser cannot auto-fill them on page load; clicking or tabbing into one makes it editable.
document.addEventListener("focusin", (event) => event.target.matches && event.target.matches("input[data-keep-out][readonly]") && event.target.removeAttribute("readonly"));

let active = null; // the eye button currently held

function show(button, on) {
  const input = document.getElementById(button.dataset.holdPw);
  if (!input) return;
  if (input.dataset.masked !== undefined) input.classList.toggle("masked", !on);
  else input.type = on ? "text" : "password";
  button.classList.toggle("on", on);
  active = on ? button : null;
}
const eyeOf = (event) => event.target.closest && event.target.closest("[data-hold-pw]");
const release = () => active && show(active, false);

document.addEventListener("pointerdown", (event) => {
  const button = eyeOf(event);
  if (!button) return;
  event.preventDefault(); // keep focus (and the caret) in the password box
  show(button, true);
});
document.addEventListener("pointerup", release);
document.addEventListener("pointercancel", release);
document.addEventListener("pointerout", (event) => active && !active.contains(event.relatedTarget) && eyeOf(event) === active && release());
window.addEventListener("blur", release);
document.addEventListener("keydown", (event) => {
  const button = eyeOf(event);
  if (button && (event.key === " " || event.key === "Enter")) {
    event.preventDefault();
    show(button, true);
  }
});
document.addEventListener("keyup", release);
document.addEventListener("contextmenu", (event) => eyeOf(event) && event.preventDefault()); // long-press on phones
