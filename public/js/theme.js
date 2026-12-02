// Runs before first paint: apply the saved theme (no flash of the wrong theme).
(function () {
  try {
    var t = localStorage.getItem("transport_theme");
    if (t === "dark" || t === "light") document.documentElement.setAttribute("data-theme", t);
  } catch (e) { /* storage blocked: default theme */ }
})();
