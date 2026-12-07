import { esc, fmtDate, toast, withBusy } from "/shared/dom.js";
import { createStore } from "/shared/store.js";
import { api, hooks } from "../state.js";

const ui = createStore({ filter: "open" }); // "open" | "done" | "all"
const FILTERS = [["open", "Open"], ["done", "Resolved"], ["all", "All"]];
const STATUSES = ["Open", "Seen", "Resolved"];
let lastList = [];

const statusOf = (c) => c.status || (c.resolved ? "Resolved" : "Open");
const visible = (complaints, filter) => complaints.filter((c) => (filter === "open" ? statusOf(c) !== "Resolved" : filter === "done" ? statusOf(c) === "Resolved" : true));

const complaintItem = (c) => `<div class="item ${statusOf(c) === "Resolved" ? "done" : ""}">
  <div class="meta"><span>${esc(c.category)} <span class="chip-status ${esc(statusOf(c))}">${esc(statusOf(c))}</span></span><span>${esc(fmtDate(c.createdAt))}</span></div>
  <p>${esc(c.message)}</p>
  ${c.reply ? `<p class="saved-reply">Reply shown to the sender: ${esc(c.reply)}</p>` : ""}
  <div class="reply-box">
    <label class="sr-only" for="reply-${esc(c._id)}">Reply to the sender</label>
    <textarea id="reply-${esc(c._id)}" rows="2" maxlength="1000" placeholder="Reply the sender can read with their tracking code (optional)">${esc(c.reply || "")}</textarea>
    <div class="row">
      <select aria-label="Status" id="status-${esc(c._id)}">${STATUSES.map((s) => `<option ${s === statusOf(c) ? "selected" : ""}>${s}</option>`).join("")}</select>
      <button type="button" class="btn primary sm" data-action="complaint-reply" data-id="${esc(c._id)}">Save reply</button>
      <button type="button" class="btn danger sm ml-auto" data-action="complaint-delete" data-id="${esc(c._id)}">Delete</button>
    </div>
  </div></div>`;

/** A spreadsheet cell that starts with = + - @ is read as a formula: prefix it so it stays plain text. */
const csvCell = (v) => {
  let t = String(v ?? "").replace(/\r?\n/g, " ");
  if (/^[=+\-@\t\r]/.test(t)) t = "'" + t;
  return '"' + t.replace(/"/g, '""') + '"';
};

export async function render(box) {
  const all = await api("/complaints");
  lastList = all;
  hooks.setComplaintBadge(all.filter((c) => statusOf(c) !== "Resolved").length);
  const list = visible(all, ui.get().filter);
  box.innerHTML = `
    <div class="row between"><div><h2>Complaints</h2><p class="sub">Sent anonymously by students. Nothing identifies the sender. Your reply is shown to whoever holds the tracking code.</p></div>
      <button type="button" class="btn quiet sm" data-action="complaint-csv">Download CSV</button></div>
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
  "complaint-reply": (el) => {
    const id = el.dataset.id;
    return run(el, () =>
      api(`/complaints/${encodeURIComponent(id)}/reply`, {
        method: "PATCH",
        body: { reply: document.getElementById("reply-" + id).value, status: document.getElementById("status-" + id).value },
      }).then(() => toast("Saved.", "ok"))
    );
  },
  "complaint-csv": () => {
    const rows = [["Date", "Category", "Status", "Message", "Reply"], ...lastList.map((c) => [c.createdAt, c.category, statusOf(c), c.message, c.reply || ""])];
    const blob = new Blob(["\ufeff" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "complaints.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  },
  "complaint-delete": (el) => confirm("Delete this complaint?") && run(el, () => api("/complaints/" + encodeURIComponent(el.dataset.id), { method: "DELETE" })),
};
