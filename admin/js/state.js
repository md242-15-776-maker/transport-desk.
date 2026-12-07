/** App-wide state for the committee site: the signed-in session and the API client bound to it. */
import { createSessionStore } from "/shared/store.js";
import { createApi } from "/shared/api.js";

localStorage.removeItem("tdadmin_session"); // older versions kept a sign-in token here (S1)
export const session = createSessionStore("tdadmin_user");

/** Filled in by main.js so views can navigate without importing it (avoids circular imports). */
export const hooks = {
  onSessionEnded: () => {}, // the server says our session is no longer valid
  go: () => {}, // go(viewName, { force })
  reload: () => {}, // re-render the current view
  setComplaintBadge: () => {}, // set the unread count in the menu
};

export const api = createApi({
  app: "admin",
  hadSession: () => session.isSignedIn(),
  onUnauthorized: () => {
    session.signOut();
    hooks.onSessionEnded("Your session ended. Please sign in again.");
  },
});

/** Admins and the Superadmin manage the committee team; executives do not. */
export const canManageTeam = () => ["superadmin", "admin"].includes(session.role());
