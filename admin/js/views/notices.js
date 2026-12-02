import { $, esc, fmtDate, toast, withBusy } from "/shared/dom.js";
import { api, hooks } from "../state.js";

const noticeItem = (n) => `<div class="item ${n.important ? "urgent" : ""}">
  <div class="meta"><span>${n.important ? "Urgent · " : ""}${esc(n.authorName)}</span><span>${esc(fmtDate(n.createdAt))}</span></div>
  <strong>${esc(n.title)}</strong><p>${esc(n.content)}</p>
  <button type="button" class="btn danger sm" data-action="notice-delete" data-id="${esc(n._id)}">Delete</button></div>`;

export async function render(box) {
  const notices = await api("/notices");
  box.innerHTML = `
    <h2>Notices</h2><p class="sub">Shown to every student in the Notice panel. Urgent notices are highlighted red.</p>
    <div class="card"><h3>New notice</h3>
      <label for="nTitle">Title</label><input id="nTitle" maxlength="120" placeholder="e.g. Bus G2 delayed today" />
      <label for="nBody">Details</label><textarea id="nBody" rows="4" maxlength="2000" placeholder="What do students need to know?"></textarea>
      <div class="row between" style="margin-top:14px"><label class="chk"><input type="checkbox" id="nUrgent" /> Mark as urgent</label>
      <button type="button" class="btn primary" data-action="notice-post">Publish</button></div></div>
    ${notices.length ? notices.map(noticeItem).join("") : `<div class="empty">No notices yet</div>`}`;
}

export const actions = {
  "notice-post": (el) =>
    withBusy(el, async () => {
      const title = $("#nTitle").value.trim();
      const content = $("#nBody").value.trim();
      if (!title || !content) return toast("Add a title and details first.", "err");
      try {
        await api("/notices", { method: "POST", body: { title, content, important: $("#nUrgent").checked } });
        toast("Notice published.", "ok");
        hooks.reload();
      } catch (err) {
        toast(err.message, "err");
      }
    }),

  "notice-delete": (el) =>
    withBusy(el, async () => {
      if (!confirm("Delete this notice for everyone?")) return;
      try {
        await api("/notices/" + encodeURIComponent(el.dataset.id), { method: "DELETE" });
        hooks.reload();
      } catch (err) {
        toast(err.message, "err");
      }
    }),
};
