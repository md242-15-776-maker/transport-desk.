/** Student profile: ID + name, no password. (Committee members sign in on the committee site.) */
import { $, setStatus, toast, withBusy } from "/shared/dom.js";
import { api, session, ID_PATTERN } from "../state.js";
import { onOpen } from "../modal.js";
import { prefillFrom } from "./routine.js";

const idInput = () => $("#profIdInput");
const nameInput = () => $("#profNameInput");

/** The profile UI is a pure function of the session store. */
function render({ user }) {
  $("#profileNavLabel").textContent = user ? user.name.split(" ")[0].toUpperCase().slice(0, 12) : "PROFILE";
  $("#logoutBtn").hidden = !user;
  $("#profSubmitBtn").textContent = user ? "Update profile" : "Save Profile";
  idInput().readOnly = !!user;
  if (user) {
    idInput().value = user.studentId;
    nameInput().value = user.name;
  }
  prefillFrom(user);
}

async function save(event) {
  event.preventDefault();
  const status = $("#profStatus");
  const studentId = idInput().value.trim();
  if (!ID_PATTERN.test(studentId)) return setStatus(status, "Enter a valid Student ID.", "err");
  setStatus(status, "Saving...");
  try {
    const data = await withBusy($("#profSubmitBtn"), () => api("/auth/login", { method: "POST", body: { studentId, name: nameInput().value.trim() } }));
    session.signIn(data.token, data.user);
    setStatus(status, data.message, "ok");
    toast(`Welcome, ${data.user.name.split(" ")[0]}!`, "ok");
  } catch (err) {
    // Staff IDs get a 403 from the student site with a pointer to the committee site.
    const where = err.data && err.data.adminUrl ? " " + err.data.adminUrl : "";
    setStatus(status, err.message + where, "err");
  }
}

export const actions = {
  logout() {
    if (!confirm("Log out of Transport Desk?")) return;
    api("/auth/logout", { method: "POST" }).catch(() => {}); // end the session on the server too
    session.signOut();
    idInput().value = nameInput().value = "";
    setStatus($("#profStatus"), "");
    toast("Logged out.");
  },
};

export async function initProfile() {
  $("#profileForm").addEventListener("submit", save);
  session.subscribe(render);
  render(session.get());
  onOpen("profileModal", () => render(session.get()));

  // Confirm a saved session is still valid (the server may have ended it).
  if (session.isSignedIn()) {
    try {
      const { user } = await api("/auth/me");
      session.signIn(session.token(), user);
    } catch {
      /* a 401 already signed the user out */
    }
  }
}
