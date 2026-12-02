/** AI knowledge editor: question + answer pairs the chat's AI helper learns from. */
import { $, $$, esc, fmtDate, toast, withBusy } from "/shared/dom.js";
import { api } from "../state.js";
import { createEditor, bind, saveBar } from "../editor.js";

const editor = createEditor({
  scope: "kb",
  load: () => api("/knowledge"),
  save: async (draft) => {
    const items = draft.items.map((i) => ({ question: String(i.question || "").trim(), answer: String(i.answer || "").trim() })).filter((i) => i.question && i.answer);
    return (await api("/knowledge", { method: "PUT", body: { items } })).knowledge;
  },
  normalize: (doc) => ({ ...doc, items: Array.isArray(doc.items) ? doc.items.map((i) => ({ question: i.question || "", answer: i.answer || "" })) : [] }),
  bindRoot: (s) => s.draft,
});

function draw(box = $("#view-knowledge")) {
  const d = editor.draft;
  box.innerHTML = `
    <h2>AI knowledge</h2>
    <p class="sub">The chat helper learns from this. Write a question and its official answer. Students can ask in any words (English, Bangla, Banglish): the AI matches the meaning and answers in its own words. If you do not know an answer, leave it out, or write &ldquo;Please contact the committee&rdquo;.</p>
    <div class="card"><h3>Questions &amp; answers (${d.items.length})</h3>
      ${d.items
        .map(
          (item, i) => `<div class="rule"><span class="n">${i + 1}</span>
        <div style="flex:1;min-width:0">
          <label>Question</label>
          <textarea ${bind("kb", `items.${i}.question`)} maxlength="200" rows="2" aria-label="Question ${i + 1}">${esc(item.question)}</textarea>
          <label>Answer</label>
          <textarea ${bind("kb", `items.${i}.answer`)} maxlength="1200" rows="4" aria-label="Answer ${i + 1}">${esc(item.answer)}</textarea>
        </div>
        <div class="row"><button type="button" class="btn danger sm" data-action="kb-del" data-i="${i}" aria-label="Remove entry ${i + 1}">✕</button></div></div>`
        )
        .join("")}
      <button type="button" class="btn line" data-action="kb-add">+ Add question &amp; answer</button>
      <p class="hint">Rows missing a question or an answer are not saved. Changes reach the AI within seconds of saving. ${d.updatedAt ? `Last updated${d.updatedBy ? " by " + esc(d.updatedBy) : ""} · ${esc(fmtDate(d.updatedAt))}` : ""}</p></div>
    ${saveBar("kb", "kb-save", editor.store.get().dirty)}`;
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
  "kb-add": () => {
    change(() => editor.draft.items.push({ question: "", answer: "" }));
    const boxes = $$("#view-knowledge textarea");
    if (boxes.length > 1) boxes[boxes.length - 2].focus();
  },
  "kb-del": (el) => change(() => editor.draft.items.splice(Number(el.dataset.i), 1)),
  "kb-save": (el) =>
    withBusy(el, async () => {
      try {
        await editor.commit();
        draw();
        toast("Saved. The AI helper knows this now.", "ok");
      } catch (err) {
        toast(err.message, "err");
      }
    }),
};

export { editor };
