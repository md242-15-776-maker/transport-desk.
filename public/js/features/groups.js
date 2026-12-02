/** Community groups: Messenger links students can join (read only; the committee manages the list). */
import { $, esc, fmtDate, safeHref, toast } from "/shared/dom.js";
import { api } from "../state.js";
import { onOpen } from "../modal.js";

const empty = `<div class="empty"><i class="ti ti-users-group"></i><p>No groups yet</p><span>The committee will add Messenger groups here soon.</span></div>`;

const memberLine = (g) =>
  Number.isInteger(g.members) ? `<span class="group-members"><i class="ti ti-users" aria-hidden="true"></i> ${esc(g.members.toLocaleString())} members${g.membersAsOf ? ` &middot; as of ${esc(fmtDate(g.membersAsOf, false))}` : ""}</span>` : "";

const groupCard = (g) => {
  const href = safeHref(g.url);
  return `<div class="group-card">
    <span class="group-icon" aria-hidden="true">${esc(g.name.trim().charAt(0).toUpperCase())}</span>
    <div class="group-text"><strong>${esc(g.name)}</strong>${g.description ? `<span>${esc(g.description)}</span>` : ""}${memberLine(g)}</div>
    ${href ? `<a class="btn btn-primary group-join" href="${esc(href)}" target="_blank" rel="noopener noreferrer">Join</a>` : ""}
  </div>`;
};

async function load() {
  const box = $("#groupsList");
  box.innerHTML = `<div class="skeleton"></div><div class="skeleton"></div>`;
  try {
    const { groups } = await api("/groups");
    box.innerHTML = groups.length ? groups.map(groupCard).join("") : empty;
  } catch (err) {
    box.innerHTML = empty;
    toast("Could not load the groups: " + err.message, "err");
  }
}

export function initGroups() {
  onOpen("groupsModal", load);
}
