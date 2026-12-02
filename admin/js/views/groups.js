/** Community groups editor: the Messenger links students see under "Groups". */
import { $, esc, toast, withBusy } from "/shared/dom.js";
import { api } from "../state.js";
import { createEditor, bind, saveBar, swap } from "../editor.js";

const editor = createEditor({
  scope: "gr",
  load: () => api("/groups"),
  save: async (draft) => (await api("/groups", { method: "PUT", body: { groups: draft.groups } })).groups,
  normalize: (doc) => ({ ...doc, groups: Array.isArray(doc.groups) ? doc.groups : [] }),
  bindRoot: (s) => s.draft,
});

function draw(box = $("#view-groups")) {
  const { groups } = editor.draft;
  box.innerHTML = `
    <h2>Groups</h2>
    <p class="sub">Messenger groups students can join from the Groups panel. Messenger can't report how many people are in a group, so type the member count yourself (optional; students see it with the date you last changed it). Paste the group invite link from Messenger
      (<em>Group settings → Invite link</em>); it looks like <code>https://m.me/j/…</code>.</p>
    <div class="card"><h3>Groups (${groups.length})</h3>
      ${
        groups.length
          ? groups
              .map(
                (g, i) => `<div class="stop">
          <div class="ed-row" style="margin:0">
            <input class="grow" ${bind("gr", `groups.${i}.name`)} value="${esc(g.name)}" maxlength="60" placeholder="Group name, e.g. Tongi Bus Group" aria-label="Group name" />
            <button type="button" class="btn quiet sm" data-action="gr-move" data-dir="-1" data-i="${i}" aria-label="Move up" ${i === 0 ? "disabled" : ""}>↑</button>
            <button type="button" class="btn quiet sm" data-action="gr-move" data-dir="1" data-i="${i}" aria-label="Move down" ${i === groups.length - 1 ? "disabled" : ""}>↓</button>
            <button type="button" class="btn danger sm" data-action="gr-del" data-i="${i}" aria-label="Remove group">✕</button></div>
          <input ${bind("gr", `groups.${i}.description`)} value="${esc(g.description)}" maxlength="160" placeholder="Short description (optional)" aria-label="Description" />
          <input type="number" min="0" max="10000000" step="1" inputmode="numeric" ${bind("gr", `groups.${i}.members`)} value="${esc(g.members ?? "")}" placeholder="Members (optional, you type it, e.g. 320)" aria-label="Member count" />
          <input ${bind("gr", `groups.${i}.url`)} value="${esc(g.url)}" maxlength="600" placeholder="https://m.me/j/…" aria-label="Messenger link" />
        </div>`
              )
              .join("")
          : `<div class="empty">No groups yet</div>`
      }
      <button type="button" class="btn line" data-action="gr-add">+ Add group</button>
      ${editor.draft.updatedBy ? `<p class="hint">Last updated by ${esc(editor.draft.updatedBy)}</p>` : ""}</div>
    ${saveBar("gr", "gr-save", editor.store.get().dirty)}`;
}

export async function render(box) {
  await editor.open();
  draw(box);
}

const change = (fn) => {
  fn();
  editor.touch();
  draw();
};

export const actions = {
  "gr-add": () => change(() => editor.draft.groups.push({ name: "", description: "", url: "", members: "" })),
  "gr-del": (el) => change(() => editor.draft.groups.splice(Number(el.dataset.i), 1)),
  "gr-move": (el) => change(() => swap(editor.draft.groups, Number(el.dataset.i), Number(el.dataset.i) + Number(el.dataset.dir))),

  "gr-save": (el) =>
    withBusy(el, async () => {
      try {
        await editor.commit();
        draw();
        toast("Groups saved. Students can see them now.", "ok");
      } catch (err) {
        toast(err.message, "err"); // e.g. "Tongi Group: use a Messenger or Facebook group link"
      }
    }),
};

export { editor };
