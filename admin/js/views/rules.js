/** Rules & Guidelines editor. */
import { $, $$, esc, fmtDate, toast, withBusy } from "/shared/dom.js";
import { api } from "../state.js";
import { createEditor, bind, saveBar, swap } from "../editor.js";

const editor = createEditor({
  scope: "rl",
  load: () => api("/rules"),
  save: async (draft) => {
    const rulesList = draft.rulesList.map((r) => String(r).trim()).filter(Boolean);
    if (!rulesList.length) throw new Error("Keep at least one rule.");
    return (await api("/rules", { method: "PUT", body: { title: draft.title, subtitle: draft.subtitle, rulesList } })).rules;
  },
  normalize: (doc) => ({ ...doc, rulesList: Array.isArray(doc.rulesList) ? doc.rulesList : [] }),
  bindRoot: (s) => s.draft,
});

function draw(box = $("#view-rules")) {
  const d = editor.draft;
  box.innerHTML = `
    <h2>Rules &amp; guidelines</h2><p class="sub">Shown to students in the Rules panel. Use ↑ ↓ to reorder.</p>
    <div class="card"><h3>Heading</h3>
      <label>Title</label><input ${bind("rl", "title")} value="${esc(d.title)}" maxlength="80" />
      <label>Subtitle</label><input ${bind("rl", "subtitle")} value="${esc(d.subtitle)}" maxlength="200" /></div>
    <div class="card"><h3>Rules (${d.rulesList.length})</h3>
      ${d.rulesList
        .map(
          (text, i) => `<div class="rule"><span class="n">${i + 1}</span>
        <textarea ${bind("rl", `rulesList.${i}`)} maxlength="400" rows="2" aria-label="Rule ${i + 1}">${esc(text)}</textarea>
        <div class="row"><button type="button" class="btn quiet sm" data-action="rl-move" data-dir="-1" data-i="${i}" aria-label="Move up" ${i === 0 ? "disabled" : ""}>↑</button>
        <button type="button" class="btn quiet sm" data-action="rl-move" data-dir="1" data-i="${i}" aria-label="Move down" ${i === d.rulesList.length - 1 ? "disabled" : ""}>↓</button>
        <button type="button" class="btn danger sm" data-action="rl-del" data-i="${i}" aria-label="Remove rule">✕</button></div></div>`
        )
        .join("")}
      <button type="button" class="btn line" data-action="rl-add">+ Add rule</button>
      ${d.updatedAt ? `<p class="hint">Last updated${d.updatedBy ? " by " + esc(d.updatedBy) : ""} · ${esc(fmtDate(d.updatedAt))}</p>` : ""}</div>
    ${saveBar("rl", "rl-save", editor.store.get().dirty)}`;
}

export async function render(box) {
  await editor.open();
  draw(box);
}

const change = (fn) => {
  fn();
  editor.touch();
  draw();
};

export const actions = {
  "rl-add": () => {
    change(() => editor.draft.rulesList.push(""));
    const boxes = $$("#view-rules textarea");
    if (boxes.length) boxes[boxes.length - 1].focus();
  },
  "rl-del": (el) => change(() => editor.draft.rulesList.splice(Number(el.dataset.i), 1)),
  "rl-move": (el) => change(() => swap(editor.draft.rulesList, Number(el.dataset.i), Number(el.dataset.i) + Number(el.dataset.dir))),

  "rl-save": (el) =>
    withBusy(el, async () => {
      try {
        await editor.commit();
        draw();
        toast("Rules saved. Students can see them now.", "ok");
      } catch (err) {
        toast(err.message, "err");
      }
    }),
};

export { editor };
