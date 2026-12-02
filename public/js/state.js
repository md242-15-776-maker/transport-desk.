/** App-wide state for the student site: who is signed in, and the API client bound to that session. */
import { createSessionStore } from "/shared/store.js";
import { createApi } from "/shared/api.js";
import { toast } from "/shared/dom.js";

localStorage.removeItem("transport_user"); // legacy key from the old client-trusted login: never read

export const session = createSessionStore("transport_session");

export const api = createApi({
  getToken: () => session.token(),
  onUnauthorized: () => {
    session.signOut();
    toast("Your session ended. Please log in again.", "err");
  },
});

export const ID_PATTERN = /^[A-Za-z0-9_-]{2,24}$/;
