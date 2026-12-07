/**
 * Committee site entry point: sign-in screen, navigation, and wiring of the view modules.
 * Each view exports render(box) and an `actions` map (data-action handlers).
 *
 * Security: no inline scripts or handlers (CSP script-src 'self'); the server re-checks your role on every request.
 */
import "/shared/trusted.js"; // must be first: installs the Trusted Types policy
import { $, $$, delegateClicks, withBusy } from "/shared/dom.js";
import { api, session, hooks } from "./state.js";
import "./pwfield.js"; // "hold to show" eyes on every password box
import { initEditorBindings, anyDirty, clearAllDirty } from "./editor.js";
import * as overview from "./views/overview.js";
import * as notices from "./views/notices.js";
import * as schedule from "./views/schedule.js";
import * as routes from "./views/routes.js";
import * as rules from "./views/rules.js";
import * as knowledge from "./views/knowledge.js";
import * as groups from "./views/groups.js";
import * as complaints from "./views/complaints.js";
import * as questions from "./views/questions.js";
import * as team from "./views/team.js";
import * as account from "./views/account.js";
import * as activity from "./views/activity.js";
import { startTwoFactor, initTwoFactor } from "./twofa.js";

const views = { overview, notices, schedule, routes, rules, knowledge, groups, complaints, questions, activity, team, account };
let current = null;

/* ----------------------------------------------------------------- navigation */
async function go(name, { force = false } = {}) {
  if (!views[name]) name = "overview";
  if (!force && name !== current && anyDirty() && !confirm("You have unsaved changes. Leave without saving?")) {
    if (current && location.hash !== "#" + current) history.replaceState(null, "", "#" + current); // Back was refused: keep the address honest
    return;
  }
  if (name !== current) clearAllDirty();

  // Moving to a new view adds a history entry (Back returns to the previous view); sign-in and reloads just set the address.
  if (location.hash !== "#" + name) history[force || current === null ? "replaceState" : "pushState"](null, "", "#" + name);
  current = name;
  $$(".view").forEach((v) => (v.hidden = v.id !== "view-" + name));
  $$("#side button").forEach((b) => b.classList.toggle("on", b.dataset.view === name));
  $("#side").classList.remove("open");

  const box = $("#view-" + name);
  box.innerHTML = `<p class="sub">Loading…</p>`;
  try {
    await views[name].render(box);
  } catch (err) {
    box.innerHTML = `<p class="msg"></p>`;
    $(".msg", box).textContent = err.message; // textContent: never HTML
  }
  window.scrollTo({ top: 0 });
}

hooks.go = go;
hooks.reload = () => go(current, { force: true });
hooks.setQuestionBadge = (count) => {
  const badge = $("#questionCount");
  badge.hidden = !count;
  badge.textContent = count;
};
hooks.setComplaintBadge = (count) => {
  const badge = $("#complaintCount");
  badge.hidden = !count;
  badge.textContent = count;
};

initTwoFactor();

/* ----------------------------------------------------------------- sign in / out */
function showLogin(message = "", ok = false) {
  $("#app").hidden = true;
  $("#login").hidden = false;
  $("#tfForm").hidden = true;
  $("#loginForm").hidden = false;
  const msg = $("#loginMsg");
  msg.textContent = message;
  msg.className = "msg" + (ok ? " ok" : "");
  $("#loginPw").value = "";
}
hooks.onSessionEnded = (message) => showLogin(message);

function showApp() {
  $("#login").hidden = true;
  $("#app").hidden = false;
  $("#whoName").textContent = session.user().name;
  $("#whoRole").textContent = session.user().role;
  go(location.hash.replace("#", "") || "overview", { force: true });
  api("/complaints")
    .then((list) => hooks.setComplaintBadge(list.filter((c) => !c.resolved).length))
    .catch(() => {});
  api("/questions")
    .then((list) => hooks.setQuestionBadge(list.filter((q) => !q.answer).length))
    .catch(() => {});
}

$("#loginForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const studentId = $("#loginId").value.trim();
  const password = $("#loginPw").value;
  if (!studentId || !password) return showLogin("Enter your ID and password.");
  try {
    const data = await withBusy($("#loginBtn"), () => api("/auth/login", { method: "POST", body: { studentId, password, console: true } }));
    if (data.twoFactor) return startTwoFactor(data, { onDone: (user) => { session.signIn(user); showApp(); }, onCancel: () => showLogin() });
    session.signIn(data.user);
    showApp();
  } catch (err) {
    showLogin(err.message);
  }
});

/* ----------------------------------------------------------------- shared actions */
delegateClicks({
  ...overview.actions,
  ...notices.actions,
  ...schedule.actions,
  ...routes.actions,
  ...rules.actions,
  ...knowledge.actions,
  ...groups.actions,
  ...complaints.actions,
  ...questions.actions,
  ...activity.actions,
  ...team.actions,
  ...account.actions,

  "toggle-nav": () => $("#side").classList.toggle("open"),
  discard: (el) => {
    if (!confirm("Throw away your unsaved changes?")) return;
    clearAllDirty();
    hooks.reload();
  },
  signout: async () => {
    if (!confirm("Sign out of the committee console?")) return;
    try {
      await api("/auth/logout", { method: "POST" }); // ends the session on the server too
    } catch {
      /* already invalid */
    }
    session.signOut();
    showLogin("You are signed out.", true);
  },
});

$$("#side button").forEach((b) => b.addEventListener("click", () => go(b.dataset.view)));
window.addEventListener("hashchange", () => {
  const want = location.hash.replace("#", "");
  if (session.isSignedIn() && views[want] && want !== current) go(want);
});

/* ----------------------------------------------------------------- keyboard: Alt+1..9 jumps to the Nth item in the side menu */
document.addEventListener("keydown", (e) => {
  if (!e.altKey || e.ctrlKey || e.metaKey || !/^[1-9]$/.test(e.key) || !session.isSignedIn() || $("#app").hidden) return;
  const target = $$("#side button")[Number(e.key) - 1];
  if (target && !target.hidden) {
    e.preventDefault();
    go(target.dataset.view);
  }
});

/* ----------------------------------------------------------------- theme */
const themeToggle = $("#themeToggle");
themeToggle.checked = document.documentElement.getAttribute("data-theme") === "dark";
themeToggle.addEventListener("change", () => {
  const theme = themeToggle.checked ? "dark" : "light";
  document.documentElement.setAttribute("data-theme", theme);
  try {
    localStorage.setItem("tdadmin_theme", theme);
  } catch {
    /* storage blocked */
  }
});

/* ----------------------------------------------------------------- accessibility */
/** Editor fields are drawn from templates; give any field without a label an accessible name from its placeholder or its row. */
function labelFields(root) {
  root.querySelectorAll("input:not([type=hidden]):not([aria-label]):not([aria-labelledby]), textarea:not([aria-label]), select:not([aria-label])").forEach((el) => {
    if (el.id && root.querySelector('label[for="' + el.id + '"]')) return;
    if (el.closest("label")) return;
    const name = el.getAttribute("placeholder") || el.getAttribute("title") || (el.dataset.bind || "").replace(/[._]/g, " ").trim();
    if (name) el.setAttribute("aria-label", name);
  });
}
new MutationObserver(() => labelFields($("#content"))).observe($("#content"), { childList: true, subtree: true });

/* ----------------------------------------------------------------- boot */
initEditorBindings();
(async function boot() {
  if (!session.isSignedIn()) return showLogin();
  try {
    const { user } = await api("/auth/me");
    session.signIn(user); // the role may have changed on the server
    showApp();
  } catch {
    if (session.isSignedIn()) showLogin("Could not reach the server. Try again."); // a 401 already showed the sign-in screen
  }
})();
