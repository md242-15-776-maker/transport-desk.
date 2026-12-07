/** App-wide state for the student site: who is signed in, and the API client bound to that session. */
import { createSessionStore } from "/shared/store.js";
import { createApi } from "/shared/api.js";
import { toast } from "/shared/dom.js";

// Older versions kept the sign-in token in localStorage. Remove it so nothing secret is left in the browser (S1).
localStorage.removeItem("transport_user");
localStorage.removeItem("transport_session");

export const session = createSessionStore("td_user");

export const api = createApi({
  app: "student",
  hadSession: () => session.isSignedIn(),
  onUnauthorized: () => {
    session.signOut();
    toast("Your session ended. Please log in again.", "err");
  },
});

export const ID_PATTERN = /^[A-Za-z0-9_-]{2,24}$/;
