/** Route maps and stoppages (read only). */
import { $, esc, safeHref, withScheme, toast } from "/shared/dom.js";
import { createStore } from "/shared/store.js";
import { api } from "../state.js";
import { onOpen } from "../modal.js";
import { pinLink } from "./schedule.js";

const state = createStore({ doc: null, route: 0 });

/** Turn a share link (Google Drive, Dropbox, ImgBB) into a direct image link. */
function directImageUrl(url) {
  const clean = String(url || "").trim();
  if (clean.includes("drive.google.com")) {
    const m = clean.match(/\/d\/([a-zA-Z0-9_-]+)/) || clean.match(/[?&]id=([a-zA-Z0-9_-]+)/);
    if (m) return `https://drive.google.com/uc?export=view&id=${m[1]}`;
  }
  if (clean.includes("dropbox.com")) return clean.replace("www.dropbox.com", "dl.dropboxusercontent.com").replace("?dl=0", "");
  if (clean.includes("ibb.co/") && !clean.includes("i.ibb.co/")) return `https://i.ibb.co/${clean.split("ibb.co/")[1].split("/")[0].split("?")[0]}/image.png`;
  return clean;
}

function renderImage(route) {
  const box = $("#routeImageContainer");
  if (!route.imageUrl || !String(route.imageUrl).trim()) {
    box.hidden = true;
    box.innerHTML = "";
    return;
  }
  const img = directImageUrl(route.imageUrl);
  const target = withScheme(route.mapLink) || (img.startsWith("/") ? img : withScheme(img));
  box.hidden = false;
  box.innerHTML = `<a class="route-img-link" href="${esc(safeHref(target) || "#")}" target="_blank" rel="noopener noreferrer" title="Open interactive map">
      <img src="${esc(safeHref(img))}" alt="Route map preview" referrerpolicy="no-referrer" loading="lazy" />
      <div class="img-fallback" hidden>&#9888; Image preview unavailable.</div>
      <span class="route-img-badge">Open map &#8599;</span></a>
    ${route.imageCaption ? `<div class="route-img-cap">${esc(route.imageCaption)}</div>` : ""}`;
  $("img", box).addEventListener("error", (e) => {
    e.target.hidden = true;
    $(".img-fallback", box).hidden = false;
  });
}

function render({ doc, route }) {
  if (!doc) return;
  // The first route (Tongi) has its own button; every other route sits behind one "Other routes" button.
  const chip = (label, i, active, action) =>
    `<span class="chip ${active ? "active" : ""}"><button type="button" class="chip-main" data-action="${action}" data-i="${i}" ${active ? 'aria-pressed="true"' : ""}>${esc(label)}</button></span>`;
  const others = doc.routes.slice(1);
  $("#routeTabsContainer").innerHTML = doc.routes.length
    ? chip(doc.routes[0].routeName, 0, route === 0, "route-tab") + (others.length ? chip("Other routes", 1, route > 0, "route-other") : "")
    : "";
  const otherBox = $("#routeOtherTabs");
  otherBox.hidden = !(others.length && route > 0);
  otherBox.innerHTML = others.map((r, k) => chip(r.routeName, k + 1, k + 1 === route, "route-tab")).join("");
  const active = doc.routes[route];
  if (!active) {
    $("#routeModalTitle").textContent = "Bus Route Details";
    $("#routeImageContainer").hidden = true;
    $("#routeStoppagesContainer").innerHTML = `<p class="modal-sub" style="text-align:center;">No routes yet.</p>`;
    return;
  }
  $("#routeModalTitle").textContent = active.routeName || "Bus Route Details";
  renderImage(active);
  const stops = active.stops || [];
  $("#routeStoppagesContainer").innerHTML = stops.length
    ? `<div class="stops-box">${stops
        .map(
          (s, i) => `<div class="route-stop-line"><div class="lft"><span class="stop-num">#${i + 1}</span><span>${esc(s.stopName)}</span>${s.landmark ? `<span class="lm">(${esc(s.landmark)})</span>` : ""}</div>${pinLink(s.mapUrl, s.stopName)}</div>`
        )
        .join("")}</div>`
    : `<p class="modal-sub" style="text-align:center;">No stoppages listed for this route.</p>`;
}

async function load() {
  $("#routeStoppagesContainer").innerHTML = `<div class="skeleton"></div>`;
  let doc;
  try {
    doc = await api("/routemaps");
    if (!Array.isArray(doc.routes)) doc = { routes: [] };
  } catch {
    doc = { routes: [] };
    toast("Could not load the routes.", "err");
  }
  state.set({ doc, route: Math.max(0, Math.min(state.get().route, doc.routes.length - 1)) });
}

export const actions = {
  "route-tab": (el) => state.set({ route: Number(el.dataset.i) }),
  // "Other routes": reveal the list of the other routes (the first one is shown until the student picks another)
  "route-other": () => state.set((s) => ({ route: s.route > 0 ? s.route : 1 })),
};

export function initRoutes() {
  state.subscribe(render);
  onOpen("routesModal", load);
}
