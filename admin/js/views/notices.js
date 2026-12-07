import { $, esc, fmtDate, toast, withBusy } from "/shared/dom.js";
import { api, hooks } from "../state.js";

/** Where a notice stands right now, for the committee. */
function stateOf(n) {
  const now = Date.now();
  if (n.publishAt && Date.parse(n.publishAt) > now) return ["Scheduled", `goes live ${fmtDate(n.publishAt)}`];
  if (n.expiresAt && Date.parse(n.expiresAt) <= now) return ["Expired", `ended ${fmtDate(n.expiresAt)}`];
  return ["Live", n.expiresAt ? `until ${fmtDate(n.expiresAt)}` : ""];
}

const noticeItem = (n) => {
  const [state, note] = stateOf(n);
  return `<div class="item ${n.important ? "urgent" : ""} ${state === "Expired" ? "done" : ""}">
  <div class="meta"><span>${n.pinned ? "Pinned · " : ""}${n.important ? "Urgent · " : ""}${esc(n.authorName)} · <span class="chip-status ${state === "Live" ? "Resolved" : state === "Scheduled" ? "Seen" : ""}">${state}</span> ${esc(note)}</span><span>${esc(fmtDate(n.createdAt))}</span></div>
  <strong>${esc(n.title)}</strong><p>${esc(n.content)}</p>
  <div class="row"><button type="button" class="btn quiet sm" data-action="notice-pin" data-id="${esc(n._id)}" data-value="${n.pinned ? "0" : "1"}">${n.pinned ? "Unpin" : "Pin to top"}</button>
  <button type="button" class="btn danger sm" data-action="notice-delete" data-id="${esc(n._id)}">Delete</button></div></div>`;
};

const iso = (v) => (v ? new Date(v).toISOString() : "");

export async function render(box) {
  const notices = await api("/notices/all");
  box.innerHTML = `
    <h2>Notices</h2><p class="sub">Shown to every student on the Notices page. Urgent notices are highlighted red; pinned ones stay on top.</p>
    <div class="card"><h3>New notice</h3>
      <label for="nTitle">Title</label><input id="nTitle" maxlength="120" placeholder="e.g. Bus G2 delayed today" />
      <label for="nBody">Details</label><textarea id="nBody" rows="4" maxlength="2000" placeholder="What do students need to know?"></textarea>
      <div class="two"><div><label for="nPublish">Show from (optional)</label><input id="nPublish" type="datetime-local" /></div>
      <div><label for="nExpire">Hide after (optional)</label><input id="nExpire" type="datetime-local" /></div></div>
      <div class="row between mt-l"><span class="row"><label class="chk"><input type="checkbox" id="nUrgent" /> Mark as urgent</label>
      <label class="chk"><input type="checkbox" id="nPinned" /> Pin to top</label></span>
      <button type="button" class="btn primary" data-action="notice-post">Publish</button></div></div>
    ${notices.length ? notices.map(noticeItem).join("") : `<div class="empty">No notices yet</div>`}`;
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
  "notice-post": (el) =>
    withBusy(el, async () => {
      const title = $("#nTitle").value.trim();
      const content = $("#nBody").value.trim();
      if (!title || !content) return toast("Add a title and details first.", "err");
      try {
        await api("/notices", { method: "POST", body: { title, content, important: $("#nUrgent").checked, pinned: $("#nPinned").checked, publishAt: iso($("#nPublish").value), expiresAt: iso($("#nExpire").value) } });
        toast("Notice saved.", "ok");
        hooks.reload();
      } catch (err) {
        toast(err.message, "err");
      }
    }),
  "notice-pin": (el) => run(el, () => api(`/notices/${encodeURIComponent(el.dataset.id)}/pin`, { method: "PATCH", body: { pinned: el.dataset.value === "1" } })),
  "notice-delete": (el) => confirm("Delete this notice for everyone?") && run(el, () => api("/notices/" + encodeURIComponent(el.dataset.id), { method: "DELETE" })),
};
