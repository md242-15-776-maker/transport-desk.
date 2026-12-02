/** Committee team: appoint, edit profiles, reset a password, remove. Admins and the Superadmin only (the server enforces it too). */
import { $, esc, toast, withBusy } from "/shared/dom.js";
import { api, session, hooks, canManageTeam } from "../state.js";
import { profileCard, actions as profileActions } from "./profile.js";

const isSuperadmin = () => session.role() === "superadmin";
let editing = null; // studentId whose profile is open in the editor

const meId = () => session.user().studentId;
/** Mirrors the server rules (the server enforces them): the Superadmin is permanent; Admins are removed by the Superadmin
 *  (or leave on their own, from My account); Admins can remove Executives. */
const canTouch = (u) => u.role !== "superadmin" && u.studentId !== meId() && (isSuperadmin() || u.role === "executive");
// Admins edit Executives' profiles; other Admins' details are theirs (an Admin can still re-appoint an Admin with a title from the form above).
const canEditProfile = (u) => isSuperadmin() || (u.studentId !== meId() && u.role === "executive");

const memberRow = (u) => `<tr><td>${esc(u.studentId)}</td><td>${esc(u.name)}</td><td>${esc(u.designation || "")}</td><td><span class="pill">${esc(u.role)}</span></td>
  <td style="text-align:right">${
    canEditProfile(u) ? `<button type="button" class="btn quiet sm" data-action="team-profile" data-id="${esc(u.studentId)}">Profile</button> ` : ""
  }${
    canTouch(u)
      ? `<button type="button" class="btn danger sm" data-action="team-remove" data-id="${esc(u.studentId)}">Remove</button>`
      : `<span class="hint">${u.role === "superadmin" ? "Permanent" : u.studentId === meId() ? "You (see My account)" : ""}</span>`
  }</td></tr>`;

/** Executives can look at the team but change nothing: names, titles and roles only (no IDs, no buttons, no forms). */
async function renderReadOnly(box) {
  const members = await api("/auth/team");
  box.innerHTML = `
    <h2>Committee team</h2><p class="sub">Who is on the committee. Only Admins and the Superadmin can appoint, edit or remove people.</p>
    <div class="card"><h3>Current team</h3><div style="overflow-x:auto"><table class="tbl"><thead><tr><th>Name</th><th>Title</th><th>Role</th></tr></thead>
      <tbody>${members.map((m) => `<tr><td>${esc(m.name)}</td><td>${esc(m.title)}</td><td><span class="pill">${esc(m.role)}</span></td></tr>`).join("")}</tbody></table></div></div>`;
}

export async function render(box) {
  if (!canManageTeam()) return renderReadOnly(box);
  // The Superadmin owns the site but is not a committee member, so nobody sees them in this list (they manage everything from here and My account).
  // Same order as the public list: President, G.S, Advisor, then the Admin panel (Admins and "Admin Panel" titles), then the other members.
  const LEADERS = { president: 0, gs: 1, generalsecretary: 1, advisor: 2 };
  const rank = (u) => {
    const key = String(u.designation || "").toLowerCase().replace(/[^a-z]/g, "");
    if (key in LEADERS) return LEADERS[key];
    return u.role === "admin" || key === "adminpanel" ? 3 : 4;
  };
  const members = (await api("/auth/users")).filter((u) => u.role !== "superadmin").sort((a, b) => rank(a) - rank(b));
  const editingMember = members.find((m) => m.studentId === editing && canEditProfile(m));
  box.innerHTML = `
    <h2>Committee team</h2><p class="sub">Appoint executives and admins. Executives sign in with their own ID and the one committee password (change it under My account). Admins have a password of their own.</p>
    ${editingMember ? profileCard(editingMember, { canTitle: isSuperadmin() || editingMember.role === "executive", heading: "Profile: " + editingMember.name, closable: true }) : ""}
    <div class="card"><h3>Appoint someone</h3>
      <div class="two"><div><label for="tId">Student ID</label><input id="tId" maxlength="24" placeholder="242-15-776" /></div>
      <div><label for="tName">Full name</label><input id="tName" maxlength="60" placeholder="Name shown on the Committee list" /></div></div>
      <div class="two"><div><label for="tRole">Role</label><select id="tRole"><option value="executive">Executive</option><option value="admin">Admin</option></select></div>
      <div><label for="tPw">Admin's own password</label><input id="tPw" type="text" autocomplete="off" maxlength="128" placeholder="Admins only, at least 8 characters" /></div></div>
      <div class="two"><div><label for="tTitle">Committee title <span class="hint">(optional)</span></label><input id="tTitle" maxlength="40" autocomplete="off" placeholder="e.g. President, Advisor, G.S, Admin Panel" /></div><div></div></div>
      <p class="hint">Executives sign in with their Student ID and the one committee password (nothing to set here). Admins get a password of their own. Tell people their password privately.</p>
      <button type="button" class="btn primary" style="margin-top:12px" data-action="team-appoint">Appoint</button></div>
    <div class="card"><h3>Current team</h3><div style="overflow-x:auto"><table class="tbl"><thead><tr><th>ID</th><th>Name</th><th>Title</th><th>Role</th><th><span class="sr-only">Actions</span></th></tr></thead>
      <tbody>${members.length ? members.map(memberRow).join("") : `<tr><td colspan="5" class="hint" style="padding:18px 8px">No one else is on the committee yet. Use "Appoint someone" above.</td></tr>`}</tbody></table></div></div>`;
}

const run = (el, job, successMessage) =>
  withBusy(el, async () => {
    try {
      const result = await job();
      if (result === false) return; // user cancelled
      toast(successMessage || (result && result.message) || "Done.", "ok");
      hooks.reload();
    } catch (err) {
      toast(err.message, "err");
    }
  });

export const actions = {
  ...profileActions,
  "team-profile": (el) => {
    editing = el.dataset.id;
    hooks.reload();
  },
  "team-profile-close": () => {
    editing = null;
    hooks.reload();
  },

  "team-appoint": (el) =>
    run(el, async () => {
      const id = $("#tId").value.trim();
      const title = $("#tTitle").value.trim();
      const result = await api("/auth/assign-role", { method: "POST", body: { targetStudentId: id, targetName: $("#tName").value.trim(), targetRole: $("#tRole").value, initialPassword: $("#tPw").value } });
      if (title) await api("/auth/profile", { method: "PATCH", body: { targetStudentId: id, designation: title } }); // the server checks again who may title whom
      return result;
    }),

  "team-remove": (el) =>
    run(el, async () => {
      if (!confirm(`Remove ${el.dataset.id} from the committee?`)) return false;
      return api("/auth/remove-user", { method: "DELETE", body: { targetStudentId: el.dataset.id } });
    }),
};
