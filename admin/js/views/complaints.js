import { esc, fmtDate, toast, withBusy } from "/shared/dom.js";
import { createStore } from "/shared/store.js";
import { api, hooks } from "../state.js";

const ui = createStore({ filter: "open" }); // "open" | "done" | "all"
const FILTERS = [["open", "Open"], ["done", "Resolved"], ["all", "All"]];

const visible = (complaints, filter) => complaints.filter((c) => (filter === "open" ? !c.resolved : filter === "done" ? c.resolved : true));

const complaintItem = (c) => `<div class="item ${c.resolved ? "done" : ""}">
  <div class="meta"><span>${esc(c.category)}</span><span>${esc(fmtDate(c.createdAt))}</span></div>
  <p>${esc(c.message)}</p>
  <div class="row">
    <button type="button" class="btn quiet sm" data-action="complaint-resolve" data-id="${esc(c._id)}" data-value="${c.resolved ? "0" : "1"}">${c.resolved ? "Reopen" : "Mark resolved"}</button>
    <button type="button" class="btn danger sm" data-action="complaint-delete" data-id="${esc(c._id)}">Delete</button></div></div>`;

export async function render(box) {
  const all = await api("/complaints");
  hooks.setComplaintBadge(all.filter((c) => !c.resolved).length);
  const list = visible(all, ui.get().filter);
  box.innerHTML = `
    <h2>Complaints</h2><p class="sub">Sent anonymously by students. Nothing identifies the sender.</p>
    <div class="tabs">${FILTERS.map(([key, label]) => `<button type="button" class="tab ${ui.get().filter === key ? "on" : ""}" data-action="complaint-filter" data-filter="${key}">${label}</button>`).join("")}</div>
    ${list.length ? list.map(complaintItem).join("") : `<div class="empty">Nothing here</div>`}`;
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
  "complaint-filter": (el) => {
    ui.set({ filter: el.dataset.filter });
    hooks.reload();
  },
  "complaint-resolve": (el) => run(el, () => api(`/complaints/${encodeURIComponent(el.dataset.id)}/resolve`, { method: "PATCH", body: { resolved: el.dataset.value === "1" } })),
  "complaint-delete": (el) => confirm("Delete this complaint?") && run(el, () => api("/complaints/" + encodeURIComponent(el.dataset.id), { method: "DELETE" })),
};
