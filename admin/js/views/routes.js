/** Route maps editor: map picture, stoppages, pin links. */
import { $, esc, safeHref, toast, withBusy } from "/shared/dom.js";
import { api } from "../state.js";
import { uploadImage } from "../upload.js";
import { createEditor, bind, saveBar, swap } from "../editor.js";

const blankRoute = (name) => ({
  routeKey: name.toLowerCase().replace(/[^a-z0-9]/g, "") || "route",
  routeName: name,
  imageUrl: "",
  mapLink: "",
  imageCaption: "",
  stops: [{ stopName: "Starting stop", landmark: "", mapUrl: "" }],
});

const editor = createEditor({
  scope: "rt",
  load: () => api("/routemaps"),
  save: async (draft) => (await api("/routemaps", { method: "PUT", body: { routes: draft.routes } })).routeMap,
  normalize: (doc) => (doc.routes && doc.routes.length ? doc : { routes: [blankRoute("New route")] }),
  bindRoot: (s) => s.draft.routes[s.index],
});

const route = () => editor.draft.routes[editor.index];

function draw(box = $("#view-routes")) {
  const routes = editor.draft.routes;
  const r = route();
  const image = safeHref(r.imageUrl);
  const stops = (r.stops || [])
    .map(
      (s, i) => `<div class="stop"><div class="ed-row" style="margin:0">
        <input class="grow" ${bind("rt", `stops.${i}.stopName`)} value="${esc(s.stopName)}" maxlength="80" placeholder="Stop name" aria-label="Stop name" />
        <input class="grow" ${bind("rt", `stops.${i}.landmark`)} value="${esc(s.landmark)}" maxlength="120" placeholder="Landmark (optional)" aria-label="Landmark" />
        <button type="button" class="btn quiet sm" data-action="rt-move" data-dir="-1" data-s="${i}" aria-label="Move up" ${i === 0 ? "disabled" : ""}>↑</button>
        <button type="button" class="btn quiet sm" data-action="rt-move" data-dir="1" data-s="${i}" aria-label="Move down" ${i === r.stops.length - 1 ? "disabled" : ""}>↓</button>
        <button type="button" class="btn danger sm" data-action="rt-del-stop" data-s="${i}" aria-label="Remove stop">✕</button></div>
        <input ${bind("rt", `stops.${i}.mapUrl`)} value="${esc(s.mapUrl)}" maxlength="600" placeholder="Google Maps pin link (optional)" aria-label="Map link" /></div>`
    )
    .join("");

  box.innerHTML = `
    <h2>Routes &amp; maps</h2><p class="sub">The map picture, stoppages and pin links students see in the Routes panel.</p>
    <div class="tabs">${routes.map((x, i) => `<button type="button" class="tab ${i === editor.index ? "on" : ""}" data-action="rt-tab" data-i="${i}">${esc(x.routeName)}</button>`).join("")}</div>
    <div class="card"><h3>Add or remove a route</h3><div class="row">
      <input class="grow" id="newRoute" maxlength="60" placeholder="New route name, e.g. Gazipur" aria-label="New route" />
      <button type="button" class="btn line" data-action="rt-add-route">+ Add route</button>
      ${routes.length > 1 ? `<button type="button" class="btn danger sm" data-action="rt-del-route">Delete “${esc(r.routeName)}”</button>` : ""}</div></div>
    <div class="card"><h3>Route details</h3>
      <label>Route name</label><input ${bind("rt", "routeName")} value="${esc(r.routeName)}" maxlength="60" />
      <div class="two"><div><label for="rtImageUrl">Map image</label>
        <input id="rtImageUrl" ${bind("rt", "imageUrl")} value="${esc(r.imageUrl)}" maxlength="600" placeholder="Paste an image link (https://…)" />
        <div class="row" style="margin-top:8px"><label class="btn line sm" style="margin:0;cursor:pointer" for="rtImageFile">Upload from device</label>
          <input id="rtImageFile" type="file" accept="image/png,image/jpeg,image/gif,image/webp" data-upload="rt-image" hidden />
          ${r.imageUrl ? `<button type="button" class="btn quiet sm" data-action="rt-clear-image">Remove image</button>` : ""}</div>
        <p class="hint">Upload a PNG, JPG, GIF or WebP (up to 3 MB) <strong>or</strong> paste a link. Either one works.</p></div>
      <div><label>Click opens (Google Maps route link)</label><input ${bind("rt", "mapLink")} value="${esc(r.mapLink)}" maxlength="600" placeholder="https://maps.google.com/…" /></div></div>
      <label>Caption</label><input ${bind("rt", "imageCaption")} value="${esc(r.imageCaption)}" maxlength="200" />
      ${image ? `<img class="thumb" src="${esc(image)}" alt="Map preview" referrerpolicy="no-referrer" />` : `<p class="hint">Upload an image or paste a link to see a preview here.</p>`}</div>
    <div class="card"><h3>Stoppages &amp; landmarks</h3>${stops}
      <button type="button" class="btn line" data-action="rt-add-stop">+ Add stoppage</button></div>
    ${saveBar("rt", "rt-save", editor.store.get().dirty)}`;

  const thumb = $(".thumb", box);
  if (thumb) thumb.addEventListener("error", () => (thumb.outerHTML = `<p class="msg">Image could not be loaded. Check the link.</p>`));
}

export async function render(box) {
  await editor.open();
  editor.setIndex(Math.min(editor.index, editor.draft.routes.length - 1));
  draw(box);
}

const change = (fn) => {
  fn();
  editor.touch();
  draw();
};

// A file picked in the "Upload from device" box: send it, then put the new address in the draft.
document.addEventListener("change", async (event) => {
  const input = event.target;
  if (!input.matches || !input.matches('[data-upload="rt-image"]')) return;
  const file = input.files && input.files[0];
  input.value = ""; // allow choosing the same file again
  if (!file) return;
  try {
    toast("Uploading…");
    const url = await uploadImage(file);
    route().imageUrl = url;
    editor.touch();
    draw();
    toast("Image uploaded. Remember to save changes.", "ok");
  } catch (err) {
    toast(err.message, "err");
  }
});

export const actions = {
  "rt-clear-image": () => change(() => (route().imageUrl = "")),

  "rt-tab": (el) => {
    editor.setIndex(Number(el.dataset.i));
    draw();
  },
  "rt-add-route": () => {
    const name = $("#newRoute").value.trim();
    if (!name) return toast("Type a route name first.", "err");
    change(() => {
      editor.draft.routes.push(blankRoute(name));
      editor.setIndex(editor.draft.routes.length - 1);
    });
  },
  "rt-del-route": () =>
    confirm("Delete this whole route?") &&
    change(() => {
      editor.draft.routes.splice(editor.index, 1);
      editor.setIndex(Math.max(0, editor.index - 1));
    }),
  "rt-add-stop": () => change(() => (route().stops = route().stops || []).push({ stopName: "New stop", landmark: "", mapUrl: "" })),
  "rt-del-stop": (el) => change(() => route().stops.splice(Number(el.dataset.s), 1)),
  "rt-move": (el) => change(() => swap(route().stops, Number(el.dataset.s), Number(el.dataset.s) + Number(el.dataset.dir))),

  "rt-save": (el) =>
    withBusy(el, async () => {
      try {
        await editor.commit();
        editor.setIndex(Math.min(editor.index, editor.draft.routes.length - 1));
        draw();
        toast("Routes saved. Students can see them now.", "ok");
      } catch (err) {
        toast(err.message, "err");
      }
    }),
};

export { editor };
