/* Transport Desk service worker: the timetable still opens with no signal.
 * Pages and static files: network first, last good copy when offline.
 * Only these read-only endpoints are kept for offline use; nothing personal, no POST, no sign-in, never the staff API. */
const CACHE = "td-v2"; // bumped with the classic design so old copies are dropped
const SHELL = ["/", "/css/base.css", "/css/components.css", "/css/polish.css", "/css/utility.css", "/shared/fonts.css", "/js/main.js"];
const OFFLINE_API = /^\/api(\/v1)?\/(schedule|routemaps|rules|notices|groups)\/?$/;

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api") && !OFFLINE_API.test(url.pathname)) return; // everything else goes straight to the network
  if (url.pathname.startsWith("/admin")) return; // the committee site is never cached
  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req).then((hit) => hit || (req.mode === "navigate" ? caches.match("/") : Response.error())))
  );
});
