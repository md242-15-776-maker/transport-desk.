/**
 * Tiny state store (no framework needed).
 *
 *   const counter = createStore({ n: 0 });
 *   counter.subscribe((state) => render(state));   // called on every change
 *   counter.set({ n: 1 });                         // merge a patch
 *   counter.set((s) => ({ n: s.n + 1 }));          // or compute from the current state
 *
 * Rule of thumb: state lives in a store, the DOM is a pure function of that state.
 */
export function createStore(initial) {
  let state = initial;
  const listeners = new Set();
  return {
    get: () => state,
    set(patch) {
      const next = typeof patch === "function" ? patch(state) : patch;
      state = { ...state, ...next };
      listeners.forEach((listener) => listener(state));
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

/** A store that survives page reloads (localStorage). `valid` rejects corrupted or tampered saved data. */
export function createPersistedStore(key, initial, valid = () => true) {
  let start = initial;
  try {
    const saved = JSON.parse(localStorage.getItem(key) || "null");
    if (saved && valid(saved)) start = saved;
  } catch {
    /* corrupted: start fresh */
  }
  const store = createStore(start);
  store.subscribe((state) => {
    try {
      localStorage.setItem(key, JSON.stringify(state));
    } catch {
      /* storage full or blocked */
    }
  });
  return store;
}

/** Sign-in state: { user } or null. Only non-secret display info lives in the browser; the session itself is an httpOnly cookie (S1). */
export function createSessionStore(key) {
  const store = createPersistedStore(key, { user: null }, (s) => s.user && typeof s.user.role === "string");
  return {
    ...store,
    isSignedIn: () => !!store.get().user,
    user: () => store.get().user,
    role: () => (store.get().user && store.get().user.role) || "",
    signIn: (user) => store.set({ user }),
    signOut: () => store.set({ user: null }),
  };
}
