/** Rules & Guidelines (read only). The committee edits them on the committee site. */
import { $, esc, fmtDate, toast } from "/shared/dom.js";
import { api } from "../state.js";
import { onOpen } from "../modal.js";

const FALLBACK = { title: "Rules & Guidelines", subtitle: "", rulesList: [] };

function render(doc) {
  $("#rulesModalTitle").textContent = doc.title || FALLBACK.title;
  $("#rulesSubtitle").textContent = doc.subtitle || "";
  $("#rulesBody").innerHTML = doc.rulesList.length
    ? `<ol class="rules-list">${doc.rulesList.map((r) => `<li><span>${esc(r)}</span></li>`).join("")}</ol>`
    : `<div class="empty"><i class="ti ti-shield-off"></i><p>No rules published yet</p></div>`;
  $("#rulesUpdated").textContent = doc.updatedAt ? `Last updated${doc.updatedBy ? " by " + doc.updatedBy : ""} · ${fmtDate(doc.updatedAt, false)}` : "";
}

async function load() {
  $("#rulesBody").innerHTML = `<div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div>`;
  try {
    render(await api("/rules"));
  } catch (err) {
    render(FALLBACK);
    toast("Could not load the rules: " + err.message, "err");
  }
}

export function initRules() {
  onOpen("rulesModal", load);
}
