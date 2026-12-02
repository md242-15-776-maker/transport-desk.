/** Anonymous complaint box (submit only). */
import { $, setStatus, toast, withBusy } from "/shared/dom.js";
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
    toast("Complaint sent anonymously.", "ok");
  } catch (err) {
    setStatus(status, err.message, "err");
  }
}

export function initComplaints() {
  $("#complainMessage").addEventListener("input", (e) => ($("#complainCount").textContent = e.target.value.length));
  $("#complainForm").addEventListener("submit", submit);
}
