/** Anonymous complaint box (submit only). */
import { $, esc, fmtDate, setStatus, toast, withBusy } from "/shared/dom.js";
import { api } from "../state.js";

const MIN_LENGTH = 10;

async function submit(event) {
  event.preventDefault();
  const status = $("#complainStatus");
  const box = $("#complainMessage");
  const message = box.value.trim();
  if (message.length < MIN_LENGTH) return setStatus(status, `Please describe the problem in at least ${MIN_LENGTH} characters.`, "err");
  setStatus(status, "Sending...");
  try {
    const data = await withBusy($("#complainForm button[type=submit]"), () =>
      api("/complaints", { method: "POST", body: { message, category: $("#complainCategory").value, website: $("#complainWebsite").value } })
    );
    box.value = "";
    $("#complainCount").textContent = "0";
    setStatus(status, data.message, "ok");
    if (data.code) {
      $("#receiptCode").textContent = data.code;
      $("#complainReceipt").hidden = false;
      $("#trackCode").value = data.code;
    }
    toast("Complaint sent anonymously.", "ok");
  } catch (err) {
    setStatus(status, err.message, "err");
  }
}

async function track(event) {
  event.preventDefault();
  const out = $("#trackResult");
  const code = $("#trackCode").value.trim();
  if (code.replace(/[^A-Za-z0-9]/g, "").length !== 10) {
    out.innerHTML = `<p class="form-status err">The code has 10 letters and numbers, like K7M2Q-9XH4T.</p>`;
    return;
  }
  try {
    const r = await withBusy($("#trackForm button[type=submit]"), () => api("/complaints/status/" + encodeURIComponent(code)));
    out.innerHTML = `<div class="track-card"><p><span class="chip-status">${esc(r.status)}</span></p>${
      r.reply ? `<p class="label">Committee reply${r.repliedAt ? " · " + esc(fmtDate(r.repliedAt, false)) : ""}</p><p>${esc(r.reply)}</p>` : `<p class="modal-sub">No reply yet. Check again later.</p>`
    }</div>`;
  } catch (err) {
    out.innerHTML = `<p class="form-status err">${esc(err.message)}</p>`;
  }
}

export const actions = {
  async "copy-code"(el) {
    try {
      await navigator.clipboard.writeText($("#receiptCode").textContent);
      toast("Code copied.", "ok");
    } catch {
      toast("Select the code and copy it by hand.", "err");
    }
    el.blur();
  },
};

export function initComplaints() {
  $("#trackForm").addEventListener("submit", track);
  $("#complainMessage").addEventListener("input", (e) => ($("#complainCount").textContent = e.target.value.length));
  $("#complainForm").addEventListener("submit", submit);
}
