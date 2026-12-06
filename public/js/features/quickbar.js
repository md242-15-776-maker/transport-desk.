/**
 * The quick-access bar (Notice, Schedule, Routes, Rules, Groups, Complain).
 * On a desktop it is the left column of the Home hero. On a phone it is a floating bar at the bottom, and it must stay on
 * EVERY page (Submit routine, Dashboard too), so on narrow screens it moves out of the Home page to the top level of the
 * document, and goes back when the window gets wide again.
 */
import { $ } from "/shared/dom.js";

export function initQuickBar() {
  const bar = $(".hero-sidebar-menu");
  const hero = bar && bar.parentElement;
  if (!bar || !hero || !window.matchMedia) return;
  const narrow = window.matchMedia("(max-width: 1180px)");
  const place = () => {
    if (narrow.matches) {
      if (bar.parentElement !== document.body) document.body.appendChild(bar);
    } else if (bar.parentElement !== hero) {
      hero.insertBefore(bar, hero.querySelector(".hero-content"));
    }
  };
  narrow.addEventListener("change", place);
  place();
}
