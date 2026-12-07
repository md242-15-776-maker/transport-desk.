/** Bus schedule editor: regions, routes, bus times, map pins. */
import { $, esc, fmtDate, isHex, toast, withBusy } from "/shared/dom.js";
import { api } from "../state.js";
import { createEditor, bind, saveBar } from "../editor.js";

const blankRegion = (name) => ({
  regionKey: name.toLowerCase().replace(/[^a-z0-9]/g, "") || "region",
  regionName: name,
  communityTitle: `${name} Transport Community`,
  semesterTitle: "Transport Schedule for Fall 2026",
  noticeNote: "",
  satThuRoutes: [],
  fridayRoutes: [],
});

const editor = createEditor({
  scope: "sch",
  load: () => api("/schedule"),
  save: async (draft) => (await api("/schedule", { method: "PUT", body: { regions: draft.regions } })).schedule,
  normalize: (doc) => (doc.regions && doc.regions.length ? doc : { regions: [blankRegion("Tongi")] }),
  bindRoot: (s) => s.draft.regions[s.index],
});

let versions = [];
const region = () => editor.draft.regions[editor.index];
const section = (el) => region()[el.dataset.key];

function routesEditor(routes, key) {
  const cards = (routes || [])
    .map((r, ri) => {
      const base = `${key}.${ri}`;
      const stops = (r.stops || [])
        .map(
          (s, si) => `<div class="stop"><div class="ed-row m-0">
            <input class="w-120" ${bind("sch", `${base}.stops.${si}.time`)} value="${esc(s.time)}" maxlength="20" placeholder="07:00 AM" aria-label="Time" />
            <input class="grow" ${bind("sch", `${base}.stops.${si}.note`)} value="${esc(s.note)}" maxlength="120" placeholder="Note (optional)" aria-label="Note" />
            <button type="button" class="btn danger sm" data-action="sch-del-stop" data-key="${key}" data-r="${ri}" data-s="${si}" aria-label="Remove stop">✕</button></div>
            <input ${bind("sch", `${base}.stops.${si}.mapUrl`)} value="${esc(s.mapUrl)}" maxlength="600" placeholder="Google Maps pin link (optional)" aria-label="Map link" /></div>`
        )
        .join("");
      return `<div class="ed-card">
        <div class="ed-row"><input class="grow" ${bind("sch", `${base}.routeTitle`)} value="${esc(r.routeTitle)}" maxlength="120" placeholder="Route title, e.g. College Gate <> DSC" aria-label="Route title" />
          <input type="color" ${bind("sch", `${base}.themeColor`)} value="${isHex(r.themeColor) ? r.themeColor : "#2563eb"}" aria-label="Colour" />
          <button type="button" class="btn danger sm" data-action="sch-del-route" data-key="${key}" data-r="${ri}">Delete route</button></div>
        ${stops}
        <button type="button" class="btn quiet sm" data-action="sch-add-stop" data-key="${key}" data-r="${ri}">+ Add bus time</button></div>`;
    })
    .join("");
  return cards + `<button type="button" class="btn line" data-action="sch-add-route" data-key="${key}">+ Add route</button>`;
}

function draw(box = $("#view-schedule")) {
  const regions = editor.draft.regions;
  const r = region();
  box.innerHTML = `
    <h2>Bus schedule</h2><p class="sub">One tab per region. Students see the saved version in the Schedule panel.</p>
    <div class="tabs">${regions.map((x, i) => `<button type="button" class="tab ${i === editor.index ? "on" : ""}" data-action="sch-tab" data-i="${i}">${esc(x.regionName)}</button>`).join("")}</div>
    <div class="card"><h3>Add or remove a region</h3><div class="row">
      <input class="grow" id="newRegion" maxlength="40" placeholder="New region name, e.g. Uttara" aria-label="New region" />
      <button type="button" class="btn line" data-action="sch-add-region">+ Add region</button>
      ${regions.length > 1 ? `<button type="button" class="btn danger sm" data-action="sch-del-region">Delete “${esc(r.regionName)}”</button>` : ""}</div></div>
    <div class="card"><h3>Headings</h3>
      <label>Community title</label><input ${bind("sch", "communityTitle")} value="${esc(r.communityTitle)}" maxlength="120" />
      <label>Semester title</label><input ${bind("sch", "semesterTitle")} value="${esc(r.semesterTitle)}" maxlength="120" placeholder="Transport Schedule for Fall 2026" />
      <label>Note shown under the schedule (NB)</label><textarea rows="3" ${bind("sch", "noticeNote")} maxlength="600">${esc(r.noticeNote)}</textarea></div>
    <div class="card"><h3>Saturday – Thursday</h3>${routesEditor(r.satThuRoutes, "satThuRoutes")}</div>
    <div class="card"><h3>Friday</h3>${routesEditor(r.fridayRoutes, "fridayRoutes")}</div>
    <div class="card"><h3>Version history</h3><p class="hint">Every save is kept (the latest 20). Restore one to roll back a mistake; students see it straight away.</p>
      ${versions.length ? `<ul class="devices">${versions.map((v, i) => `<li><span>${esc(fmtDate(v.at))} <span class="hint">by ${esc(v.savedBy || "unknown")} · ${esc(v.regions)} region(s), ${esc(v.routes)} route(s)${v.note ? " · " + esc(v.note) : ""}</span></span>${i === 0 ? '<span class="pill">current</span>' : `<button type="button" class="btn quiet sm" data-action="sch-restore" data-id="${esc(v.id)}">Restore</button>`}</li>`).join("")}</ul>` : `<p class="hint">No saved versions yet.</p>`}</div>
    ${saveBar("sch", "sch-save", editor.store.get().dirty)}`;
}

export async function render(box) {
  await editor.open();
  versions = await api("/schedule/versions").catch(() => []);
  editor.setIndex(Math.min(editor.index, editor.draft.regions.length - 1));
  draw(box);
}

/** Structural change helper: mutate the draft, mark dirty, redraw. */
const change = (fn) => {
  fn();
  editor.touch();
  draw();
};

export const actions = {
  "sch-tab": (el) => {
    editor.setIndex(Number(el.dataset.i));
    draw();
  },
  "sch-add-region": () => {
    const name = $("#newRegion").value.trim();
    if (!name) return toast("Type a region name first.", "err");
    change(() => {
      editor.draft.regions.push(blankRegion(name));
      editor.setIndex(editor.draft.regions.length - 1);
    });
  },
  "sch-del-region": () =>
    confirm("Delete this whole region?") &&
    change(() => {
      editor.draft.regions.splice(editor.index, 1);
      editor.setIndex(Math.max(0, editor.index - 1));
    }),
  "sch-add-route": (el) => change(() => section(el).push({ routeTitle: "New route", themeColor: "#2563eb", stops: [{ time: "07:30 AM", note: "", mapUrl: "" }] })),
  "sch-del-route": (el) => confirm("Remove this route?") && change(() => section(el).splice(Number(el.dataset.r), 1)),
  "sch-add-stop": (el) => change(() => section(el)[Number(el.dataset.r)].stops.push({ time: "08:00 AM", note: "", mapUrl: "" })),
  "sch-del-stop": (el) => change(() => section(el)[Number(el.dataset.r)].stops.splice(Number(el.dataset.s), 1)),

  "sch-restore": (el) =>
    confirm("Restore this version? Unsaved edits on this page will be lost.") &&
    withBusy(el, async () => {
      try {
        await api("/schedule/versions/" + encodeURIComponent(el.dataset.id) + "/restore", { method: "POST" });
        toast("Earlier version restored.", "ok");
        await editor.open();
        versions = await api("/schedule/versions").catch(() => []);
        editor.setIndex(0);
        draw();
      } catch (err) {
        toast(err.message, "err");
      }
    }),

  "sch-save": (el) =>
    withBusy(el, async () => {
      try {
        await editor.commit();
        editor.setIndex(Math.min(editor.index, editor.draft.regions.length - 1));
        versions = await api("/schedule/versions").catch(() => versions);
        draw();
        toast("Schedule saved. Students can see it now.", "ok");
      } catch (err) {
        toast(err.message, "err");
      }
    }),
};

export { editor };
