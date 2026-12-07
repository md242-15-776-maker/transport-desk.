/** Activity: the audit trail (admins and the superadmin) and routines flagged for a possible takeover (everyone on the committee). */
import { esc, fmtDate, withBusy } from "/shared/dom.js";
import { api, canManageTeam, hooks, session } from "../state.js";

const PAGE = 25;
let page = 1;

const auditHtml = (a) => `
  <div class="card"><h3>Audit trail</h3>
    <p class="hint">Every change made on the committee site. Entries cannot be edited or deleted.</p>
    <div class="scroll-x"><table class="tbl"><thead><tr><th>When</th><th>Who</th><th>Action</th><th>Target</th><th>Result</th></tr></thead><tbody>
    ${a.items.map((r) => `<tr><td>${esc(fmtDate(r.at))}</td><td>${esc(r.actorId)} <span class="hint">${esc(r.actorRole)}</span></td><td>${esc(r.action)}</td><td>${esc(r.target)}</td><td>${esc(r.status)}</td></tr>`).join("") || `<tr><td colspan="5" class="hint">Nothing recorded yet.</td></tr>`}
    </tbody></table></div>
    <div class="row mt-s"><button type="button" class="btn quiet sm" data-action="audit-prev" ${a.page <= 1 ? "disabled" : ""}>Newer</button>
    <span class="hint">Page ${esc(a.page)} of ${esc(Math.max(1, Math.ceil(a.total / PAGE)))}</span>
    <button type="button" class="btn quiet sm" data-action="audit-next" ${a.page * PAGE >= a.total ? "disabled" : ""}>Older</button></div>
  </div>`;

const flagsHtml = (flags) => `
  <div class="card"><h3>Routines to review</h3>
    <p class="hint">Saved from a device that did not hold the student's key. If it looks wrong, restore the previous version.</p>
    ${flags.length
      ? `<div class="scroll-x"><table class="tbl"><thead><tr><th>ID</th><th>Name</th><th>Changed</th><th></th></tr></thead><tbody>
        ${flags.map((f) => `<tr><td>${esc(f.studentId)}</td><td>${esc(f.name)}</td><td>${esc(fmtDate(f.replacedAt))}</td>
          <td class="ta-right"><button type="button" class="btn quiet sm" data-action="flag-restore" data-id="${esc(f.studentId)}">Restore previous</button>
          <button type="button" class="btn quiet sm" data-action="flag-dismiss" data-id="${esc(f.studentId)}">Looks fine</button></td></tr>`).join("")}
        </tbody></table></div>`
      : `<p class="hint">Nothing to review.</p>`}
  </div>`;

const cspHtml = (rows) => `
  <div class="card"><h3>Blocked by browser security (CSP)</h3>
    <p class="hint">Reports from visitors' browsers. A sudden rise means a page is trying to load something it should not.</p>
    ${rows.length
      ? `<div class="scroll-x"><table class="tbl"><thead><tr><th>When</th><th>Page</th><th>Rule</th><th>Blocked</th></tr></thead><tbody>
        ${rows.slice(0, 15).map((r) => `<tr><td>${esc(fmtDate(r.at))}</td><td>${esc(r.page)}</td><td>${esc(r.directive)}</td><td>${esc(r.blocked)}</td></tr>`).join("")}</tbody></table></div>`
      : `<p class="hint">None reported.</p>`}
  </div>`;

const controlsHtml = (m) => `
  <div class="card"><h3>Site controls</h3>
    <h4>Maintenance mode</h4>
    <p class="hint">While on, students can still read everything but cannot send a routine, complaint or question. The committee site is not affected.</p>
    <p class="hint"><strong>${m.on ? "Maintenance is ON." : "Maintenance is off."}</strong></p>
    <label for="mtMsg">Message students see (optional)</label>
    <input id="mtMsg" maxlength="200" value="${esc(m.message)}" placeholder="The site is being updated. Please try again soon." />
    <div class="row mt-s"><button type="button" class="btn ${m.on ? "primary" : "danger"}" data-action="maint-toggle" data-on="${m.on ? "0" : "1"}">${m.on ? "Turn maintenance off" : "Turn maintenance on"}</button></div>
    ${session.role() === "superadmin" ? `<h4 class="mt-m">Emergency</h4><p class="hint">Signs out every other committee member on every device. Use it if you think a password has leaked. They can sign in again with their password.</p>
    <button type="button" class="btn danger" data-action="emergency-signout">Sign everyone else out</button>` : ""}
  </div>`;

export async function render(box) {
  const admin = canManageTeam();
  const [flags, audit, csp, maint] = await Promise.all([api("/admin/routine-flags"), admin ? api(`/admin/audit?page=${page}&limit=${PAGE}`) : null, admin ? api("/admin/csp-reports") : null, admin ? api("/admin/maintenance") : null]);
  box.innerHTML = `<h2>Activity</h2><p class="sub">What changed, and what needs a second look.</p>${flagsHtml(flags)}${audit ? auditHtml(audit) : ""}${csp ? cspHtml(csp) : ""}${maint ? controlsHtml(maint) : ""}`;
}

const flagAction = (path) => (el) =>
  withBusy(el, async () => {
    try {
      await api(`/admin/routine-flags/${encodeURIComponent(el.dataset.id)}/${path}`, { method: "POST" });
    } catch (err) {
      alert(err.message);
    }
    hooks.reload();
  });

export const actions = {
  "flag-restore": (el) => (confirm("Restore this student's previous routine?") ? flagAction("restore")(el) : undefined),
  "flag-dismiss": flagAction("dismiss"),
  "maint-toggle": (el) =>
    withBusy(el, async () => {
      try {
        await api("/admin/maintenance", { method: "PUT", body: { on: el.dataset.on === "1", message: document.getElementById("mtMsg").value.trim() } });
      } catch (err) {
        alert(err.message);
      }
      hooks.reload();
    }),
  "emergency-signout": (el) =>
    confirm("Sign out every other committee member on all devices?") &&
    withBusy(el, async () => {
      try {
        const r = await api("/admin/emergency-signout", { method: "POST" });
        alert(`Done. ${r.ended} session(s) ended.`);
      } catch (err) {
        alert(err.message);
      }
    }),
  "audit-prev": () => ((page = Math.max(1, page - 1)), hooks.reload()),
  "audit-next": () => (page++, hooks.reload()),
};
