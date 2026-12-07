import { esc } from "/shared/dom.js";
import { api, session, hooks } from "../state.js";

/** Level 0-5 from the count, so colour is a class (no inline styles under our CSP). */
const level = (n, max) => (n ? Math.max(1, Math.ceil((n / max) * 5)) : 0);

const heatHtml = (h) => `<div class="card"><h3>Morning bus demand</h3>
  <p class="hint">How many students plan to take each bus, by day. Darker means more.</p>
  <div class="scroll-x"><table class="heat"><thead><tr><th></th>${h.slots.map((s) => `<th>${esc(s.display)}</th>`).join("")}</tr></thead><tbody>
  ${h.rows.map((r) => `<tr><th>${esc(r.day.slice(0, 3))}</th>${r.counts.map((n) => `<td class="lv${level(n, h.max)}" title="${esc(n)}">${n || ""}</td>`).join("")}</tr>`).join("")}
  </tbody></table></div></div>`;

export async function render(box) {
  const [s, heat] = await Promise.all([api("/admin/stats"), api("/admin/heatmap").catch(() => null)]);
  hooks.setComplaintBadge(s.openComplaints);
  hooks.setQuestionBadge(s.openQuestions);
  box.innerHTML = `
    <h2>Welcome, ${esc(session.user().name.split(" ")[0])}</h2>
    <p class="sub">Everything you publish here appears on the student site straight away.</p>
    <div class="stats">
      <div class="stat"><b>${s.students}</b><span>Routines submitted</span></div>
      <div class="stat"><b>${s.tri} / ${s.bi}</b><span>Tri / Bi students</span></div>
      <div class="stat ${s.openComplaints ? "warn" : ""}"><b>${s.openComplaints}</b><span>Open complaints</span></div>
      <div class="stat ${s.openQuestions ? "warn" : ""}"><b>${s.openQuestions}</b><span>Questions waiting</span></div>
      <div class="stat"><b>${s.notices}</b><span>Notices</span></div>
      <div class="stat"><b>${s.regions}</b><span>Schedule regions</span></div>
      <div class="stat"><b>${s.routes}</b><span>Routes</span></div>
      <div class="stat"><b>${s.rules}</b><span>Rules</span></div>
      <div class="stat"><b>${s.staff}</b><span>Committee members</span></div>
    </div>
    ${heat ? heatHtml(heat) : ""}
    <div class="card"><h3>Quick actions</h3><div class="quick">
      <button class="btn quiet" data-action="goto" data-view="notices">Post a notice</button>
      <button class="btn quiet" data-action="goto" data-view="schedule">Edit bus schedule</button>
      <button class="btn quiet" data-action="goto" data-view="routes">Edit routes &amp; maps</button>
      <button class="btn quiet" data-action="goto" data-view="rules">Edit rules</button>
      <button class="btn quiet" data-action="goto" data-view="groups">Manage groups</button>
      <button class="btn quiet" data-action="goto" data-view="complaints">Read complaints</button>
      <button class="btn quiet" data-action="goto" data-view="questions">Answer questions</button>
    </div></div>`;
}

export const actions = {
  goto: (el) => hooks.go(el.dataset.view),
};
