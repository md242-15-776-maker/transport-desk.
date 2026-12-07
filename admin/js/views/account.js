import { $, esc, withBusy } from "/shared/dom.js";
import { api, session, hooks } from "../state.js";
import { profileCard, actions as profileActions } from "./profile.js";
import { passwordInput } from "../pwfield.js";
import * as security from "./security.js";

/** `keepOut`: the committee password is a different password from the person's own sign-in one, so browsers must not fill or save it as their login. */
const passwordFields = (prefix, currentLabel, keepOut = false) => `
  <div class="two"><div><label for="${prefix}Old">${currentLabel}</label>${passwordInput(prefix + "Old", { autocomplete: "current-password", keepOut })}</div>
  <div><label for="${prefix}New">New password</label>${passwordInput(prefix + "New", { autocomplete: "new-password", placeholder: "At least 8 characters", keepOut })}</div></div>`;

export async function render(box) {
  const u = session.user();
  const me = (await api("/auth/users")).find((m) => m.studentId === u.studentId) || { studentId: u.studentId, name: u.name, designation: "", whatsapp: "", instagram: "", facebook: "" };
  const isSuper = u.role === "superadmin";
  const isAdmin = u.role === "admin";
  const canChangeCommittee = isSuper || isAdmin; // the server enforces this too
  box.innerHTML = `
    <h2>My account</h2><p class="sub">Signed in as <strong>${esc(u.name)}</strong> (${esc(u.studentId)}) · <span class="pill">${esc(u.role)}</span></p>
    ${profileCard(me, { canTitle: isSuper, heading: "My committee profile" })}
    ${
      canChangeCommittee
        ? `<div class="card"><h3>Committee password (Executives)</h3>
      <p class="hint">Executives sign in with their own ID and this one password. Changing it signs every Executive out, so tell them the new one privately. Admins are not affected: they have a password of their own.</p>
      ${passwordFields("cp", `Your sign-in password (${isSuper ? "096" : "your own"})`, true)}
      <button type="button" class="btn primary mt-l" data-action="account-committee-password">Change committee password</button>
      <p id="cpMsg" class="msg" role="status"></p></div>
    <form class="card" id="spForm" method="post" action="#" autocomplete="on"><h3>My password</h3>
      <p class="hint">Only you use this one (ID ${esc(u.studentId)}). After it is updated your browser will offer to save the new password.</p>
      <input class="sr-only" type="text" name="username" autocomplete="username" value="${esc(u.studentId)}" readonly tabindex="-1" aria-hidden="true" />
      ${passwordFields("sp", "Current password")}
      <button type="submit" class="btn quiet mt-l" id="spBtn">Update my password</button>
      <p id="spMsg" class="msg" role="status"></p></form>`
        : `<div class="card"><h3>Password</h3><p class="hint">Executives share one committee password. Only an Admin or the Superadmin can change it. If it stops working, ask an Admin.</p><p id="cpMsg" class="msg" role="status"></p></div>`
    }
    ${
      isSuper
        ? ""
        : `<div class="card"><h3>Leave the committee</h3><p class="hint">You become a normal student again and lose access to this site. An Admin or the Superadmin can appoint you again later.</p>
      <button type="button" class="btn danger mt-s" data-action="account-leave">Leave the committee</button></div>`
    }
    ${security.cardHtml()}
    <div class="card"><h3>Sign out</h3><p class="hint">Signing out also ends this session on the server, on every device.</p>
      <button type="button" class="btn danger mt-s" data-action="signout">Sign out everywhere</button></div>`;

  security.load().catch(() => {});

  // A real form submit (handled here, no page reload) is what makes browsers offer to save / update the password.
  const form = $("#spForm", box);
  if (form)
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      changePassword($("#spBtn", box), { path: "/auth/change-password", prefix: "sp", msgId: "spMsg", success: "Your password was updated.", remember: true });
    });
}

/** Shared by both password forms: send, keep the new session token, show the result. */
function changePassword(el, { path, prefix, msgId, success, remember = false }) {
  return withBusy(el, async () => {
    const msg = $("#" + msgId);
    try {
      const newPassword = $(`#${prefix}New`).value;
      const data = await api(path, { method: "POST", body: { currentPassword: $(`#${prefix}Old`).value, newPassword } });
      session.signIn(session.user()); // the server replaced the session cookie; keep working
      // Ask the browser to save the NEW personal password (only for the person's own sign-in password, never the shared committee one).
      if (remember && window.PasswordCredential && navigator.credentials)
        navigator.credentials.store(new window.PasswordCredential({ id: session.user().studentId, password: newPassword, name: session.user().name })).catch(() => {});
      $(`#${prefix}Old`).value = $(`#${prefix}New`).value = "";
      msg.className = "msg ok";
      msg.textContent = success;
    } catch (err) {
      msg.className = "msg";
      msg.textContent = err.message;
    }
  });
}

export const actions = {
  ...profileActions,
  ...security.actions,

  "account-leave": (el) =>
    confirm("Leave the committee? You will lose access to this site.") &&
    withBusy(el, async () => {
      try {
        await api("/auth/remove-user", { method: "DELETE", body: { targetStudentId: session.user().studentId } });
        session.signOut();
        hooks.onSessionEnded("You left the committee.");
      } catch (err) {
        $("#cpMsg").textContent = err.message;
      }
    }),

  "account-committee-password": (el) => changePassword(el, { path: "/auth/committee-password", prefix: "cp", msgId: "cpMsg", success: "Committee password changed. Every Executive was signed out." }),
};
