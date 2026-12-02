/** Help-chat questions: students leave ID + name + question, the committee answers here. */
import { esc, fmtDate, toast, withBusy } from "/shared/dom.js";
import { createStore } from "/shared/store.js";
import { api, hooks } from "../state.js";

const ui = createStore({ filter: "open" }); // "open" | "done" | "all"
const FILTERS = [["open", "Waiting"], ["done", "Answered"], ["all", "All"]];

const visible = (list, filter) => list.filter((q) => (filter === "open" ? !q.answer : filter === "done" ? !!q.answer : true));

const item = (q) => `<div class="item ${q.answer ? "done" : ""}">
  <div class="meta"><span>${esc(q.name)} &middot; ${esc(q.studentId)}</span><span>${esc(fmtDate(q.createdAt))}</span></div>
  <p><b>${esc(q.question)}</b></p>
  <label class="sr-only" for="qa-${esc(q._id)}">Your answer</label>
  <textarea id="qa-${esc(q._id)}" rows="3" maxlength="1000" placeholder="Write the answer the student will see…">${esc(q.answer)}</textarea>
  <div class="row">
    <button type="button" class="btn sm" data-action="question-answer" data-id="${esc(q._id)}">${q.answer ? "Update answer" : "Send answer"}</button>
    <button type="button" class="btn danger sm" data-action="question-delete" data-id="${esc(q._id)}">Delete</button>
    ${q.answer ? `<span class="sub" style="margin:0 0 0 auto">Answered by ${esc(q.answeredBy)}</span>` : ""}</div></div>`;

export async function render(box) {
  const all = await api("/questions");
  hooks.setQuestionBadge(all.filter((q) => !q.answer).length);
  const list = visible(all, ui.get().filter);
  box.innerHTML = `
    <h2>Student questions</h2><p class="sub">Questions the chat helper couldn't answer. The chat no longer collects questions (the AI helper answers instead), so this list only holds older questions.</p>
    <div class="tabs">${FILTERS.map(([key, label]) => `<button type="button" class="tab ${ui.get().filter === key ? "on" : ""}" data-action="question-filter" data-filter="${key}">${label}</button>`).join("")}</div>
    ${list.length ? list.map(item).join("") : `<div class="empty">Nothing here</div>`}`;
}

const run = (el, job) =>
  withBusy(el, async () => {
    try {
      await job();
      hooks.reload();
    } catch (err) {
      toast(err.message, "err");
    }
  });

export const actions = {
  "question-filter": (el) => {
    ui.set({ filter: el.dataset.filter });
    hooks.reload();
  },
  "question-answer": (el) => {
    const box = document.getElementById("qa-" + el.dataset.id);
    return run(el, () => api(`/questions/${encodeURIComponent(el.dataset.id)}/answer`, { method: "PATCH", body: { answer: box ? box.value : "" } }));
  },
  "question-delete": (el) => confirm("Delete this question?") && run(el, () => api("/questions/" + encodeURIComponent(el.dataset.id), { method: "DELETE" })),
};
