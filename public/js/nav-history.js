/**
 * Browser history for in-page navigation, so the phone/browser Back button closes a modal or returns to the
 * previous page instead of leaving the site. modal.js and features/pages.js push an entry when they open
 * something and register a handler here that undoes it on Back.
 */
const handlers = [];

/** Register a Back handler. It receives the history state and returns true if it used up this Back press. */
export const onBack = (fn) => handlers.push(fn);

/** Add a history entry (or replace the current one). `url` is optional, e.g. "#routine" so a refresh stays on that page. */
export const pushEntry = (kind, name, url, replace = false) => history[replace ? "replaceState" : "pushState"]({ kind, name }, "", url);
export const goBack = () => history.back();

/** Which page is showing (kept by features/pages.js). */
export const route = { page: "home" };
/** URL for an open window, e.g. "#rules" or "#routine/rules": a refresh reopens it on the same page. */
export const modalHash = (id) => "#" + (route.page === "home" ? "" : route.page + "/") + id.replace(/Modal$/, "");

window.addEventListener("popstate", (event) => {
  for (const handle of handlers) if (handle(event.state)) return;
});
