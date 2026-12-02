/**
 * Draft editor: the one reusable piece behind Schedule, Routes and Rules.
 *
 * The page works on a DRAFT copy of the saved document. Typing writes into the draft (via data-bind
 * attributes), the bottom bar shows "Unsaved changes", Save sends the draft, Discard throws it away.
 *
 *   const editor = createEditor({ scope: "rl", load: () => api("/rules"), save: (draft) => api("/rules", {...}), bindRoot: (s) => s.draft });
 *   await editor.open();      // fetch + make a draft
 *   editor.touch();           // mark dirty after a structural change (add / remove / reorder)
 *   await editor.commit();    // save, then refresh doc + draft
 */
import { $, esc } from "/shared/dom.js";
import { createStore } from "/shared/store.js";

const editors = new Map(); // scope -> editor
const BLOCKED_KEYS = new Set(["__proto__", "constructor", "prototype"]);

/** Set obj.a.0.b = value from the path "a.0.b". Refuses prototype-polluting keys. */
export function setPath(obj, path, value) {
  const keys = path.split(".");
  if (keys.some((k) => BLOCKED_KEYS.has(k))) return;
  let node = obj;
  for (let i = 0; i < keys.length - 1; i++) {
    if (node == null || typeof node !== "object") return;
    node = node[keys[i]];
  }
  if (node && typeof node === "object") node[keys[keys.length - 1]] = value;
}

export function createEditor({ scope, load, save, normalize = (doc) => doc, bindRoot }) {
  const store = createStore({ doc: null, draft: null, index: 0, dirty: false });
  const copy = (doc) => structuredClone(doc);

  const editor = {
    scope,
    store,
    get draft() {
      return store.get().draft;
    },
    get index() {
      return store.get().index;
    },
    /** The object that bound inputs write into (e.g. the active region of the draft). */
    root: () => bindRoot(store.get()),
    setIndex: (index) => store.set({ index }),

    async open() {
      const doc = normalize(await load());
      store.set({ doc, draft: copy(doc), dirty: false });
    },
    touch: () => store.set({ dirty: true }),
    discard: () => store.set({ draft: copy(store.get().doc), dirty: false }),
    async commit() {
      const doc = normalize(await save(store.get().draft));
      store.set({ doc, draft: copy(doc), dirty: false });
    },
  };

  // The bottom bar follows the store.
  store.subscribe(({ dirty }) => {
    const bar = $(`.savebar[data-scope="${scope}"]`);
    if (!bar) return;
    bar.classList.toggle("dirty", dirty);
    $(".state", bar).textContent = dirty ? "Unsaved changes" : "All changes saved";
  });

  editors.set(scope, editor);
  return editor;
}

export const anyDirty = () => [...editors.values()].some((e) => e.store.get().dirty);
export const clearAllDirty = () => editors.forEach((e) => e.store.get().dirty && e.store.set({ dirty: false }));

/** One input listener for every bound field on the page. Call once at start-up. */
export function initEditorBindings() {
  document.addEventListener("input", (event) => {
    const field = event.target;
    const editor = field.dataset && field.dataset.bind ? editors.get(field.dataset.scope) : null;
    if (!editor) return;
    const root = editor.root();
    if (!root) return;
    setPath(root, field.dataset.bind, field.type === "checkbox" ? field.checked : field.value);
    if (!editor.store.get().dirty) editor.touch();
  });
  window.addEventListener("beforeunload", (event) => {
    if (anyDirty()) {
      event.preventDefault();
      event.returnValue = "";
    }
  });
}

/** Attributes that connect an <input> to a path inside the draft. */
export const bind = (scope, path) => `data-scope="${scope}" data-bind="${esc(path)}"`;

/** The sticky bottom bar. `saveAction` / discard are data-action names handled by the view. */
export const saveBar = (scope, saveAction, dirty) =>
  `<div class="savebar ${dirty ? "dirty" : ""}" data-scope="${scope}"><span class="state">${dirty ? "Unsaved changes" : "All changes saved"}</span>
    <div class="row"><button type="button" class="btn quiet" data-action="discard" data-scope="${scope}">Discard changes</button>
    <button type="button" class="btn primary" data-action="${saveAction}">Save changes</button></div></div>`;

export const swap = (array, i, j) => {
  if (j >= 0 && j < array.length) [array[i], array[j]] = [array[j], array[i]];
};
