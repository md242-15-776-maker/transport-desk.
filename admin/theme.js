// Apply the saved theme before first paint (no flash).
(function () {
  try {
    var t = localStorage.getItem("tdadmin_theme");
    if (t === "dark" || t === "light") document.documentElement.setAttribute("data-theme", t);
  } catch (e) {
    /* storage blocked: default theme */
  }
})();
