/** App-wide state for the committee site: the signed-in session and the API client bound to it. */
import { createSessionStore } from "/shared/store.js";
import { createApi } from "/shared/api.js";

export const session = createSessionStore("tdadmin_session");

/** Filled in by main.js so views can navigate without importing it (avoids circular imports). */
export const hooks = {
  onSessionEnded: () => {}, // the server says our session is no longer valid
  go: () => {}, // go(viewName, { force })
  reload: () => {}, // re-render the current view
  setComplaintBadge: () => {}, // set the unread count in the menu
};

export const api = createApi({
  getToken: () => session.token(),
  onUnauthorized: () => {
    session.signOut();
    hooks.onSessionEnded("Your session ended. Please sign in again.");
  },
});

/** Admins and the Superadmin manage the committee team; executives do not. */
export const canManageTeam = () => ["superadmin", "admin"].includes(session.role());
