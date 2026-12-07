/** Bus schedule viewer (read only). One tab per region. */
import { $, esc, safeHref, withScheme, isHex, toast } from "/shared/dom.js";
import { createStore } from "/shared/store.js";
import { api } from "../state.js";
import { onOpen } from "../modal.js";

const FALLBACK = { regions: [{ regionName: "Tongi", satThuRoutes: [], fridayRoutes: [] }] };
const state = createStore({ doc: null, region: 0 });

const PIN = `<svg viewBox="0 0 24 24"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5z"/></svg>`;
export const pinLink = (url, label) => {
  const href = safeHref(withScheme(url));
  return href ? `<a class="pin" href="${esc(href)}" target="_blank" rel="noopener noreferrer" title="Open on map" aria-label="${esc(label)} on map">${PIN}</a>` : "";
};

const routesHtml = (routes) =>
  !routes || !routes.length
    ? `<p class="modal-sub u-tc">No routes scheduled.</p>`
    : routes
        .map((r) => {
          const stops = (r.stops || [])
            .map((s) => `<div class="stop-line"><span>${esc(s.time)}</span><span class="note">${esc(s.note)}</span>${pinLink(s.mapUrl, s.time)}</div>`)
            .join("");
          return `<div class="route-card"><div class="route-card-head" data-bg="${isHex(r.themeColor) ? r.themeColor : "#2563eb"}">${esc(r.routeTitle)}</div>${
            stops || `<p class="modal-sub u-tc u-my8">No stops added</p>`
          }</div>`;
        })
        .join("");

function render({ doc, region }) {
  if (!doc) return;
  const regions = doc.regions;
  const r = regions[region];
  // The first region (Tongi) has its own button; every other route sits behind one "Other routes" button.
  const chip = (label, i, active, action) =>
    `<span class="chip ${active ? "active" : ""}"><button type="button" class="chip-main" data-action="${action}" data-i="${i}" ${active ? 'aria-pressed="true"' : ""}>${esc(label)}</button></span>`;
  const others = regions.slice(1);
  $("#scheduleRegionTabs").innerHTML =
    chip(regions[0].regionName, 0, region === 0, "schedule-tab") + (others.length ? chip("Other routes", 1, region > 0, "schedule-other") : "");
  const otherBox = $("#scheduleOtherTabs");
  otherBox.hidden = !(others.length && region > 0);
  otherBox.innerHTML = others.map((x, k) => chip(x.regionName, k + 1, k + 1 === region, "schedule-tab")).join("");
  $("#schCommunityTitle").textContent = r.communityTitle || `${r.regionName} Transport Community`;
  $("#schSemesterTitle").textContent = r.semesterTitle || "";
  $("#schNoticeNote").textContent = r.noticeNote || "";
  $("#satThuRoutesContainer").innerHTML = routesHtml(r.satThuRoutes);
  $("#fridayRoutesContainer").innerHTML = routesHtml(r.fridayRoutes);
  // Route colours are applied through the style object (CSSOM): the CSP forbids style="" attributes in markup.
  document.querySelectorAll("#page-schedule [data-bg], #scheduleModal [data-bg]").forEach((el) => (el.style.background = el.dataset.bg));
}

async function load() {
  $("#satThuRoutesContainer").innerHTML = $("#fridayRoutesContainer").innerHTML = `<div class="skeleton"></div>`;
  let doc;
  try {
    doc = await api("/schedule");
    if (!doc.regions || !doc.regions.length) doc = FALLBACK;
  } catch {
    doc = FALLBACK;
    toast("Could not load the schedule.", "err");
  }
  state.set({ doc, region: Math.min(state.get().region, doc.regions.length - 1) });
}

export const actions = {
  "schedule-tab": (el) => state.set({ region: Number(el.dataset.i) }),
  // "Other routes": reveal the list of the other routes (the first one is shown until the student picks another)
  "schedule-other": () => state.set((s) => ({ region: s.region > 0 ? s.region : 1 })),
};

export function initSchedule() {
  state.subscribe(render);
  onOpen("scheduleModal", load);
}
