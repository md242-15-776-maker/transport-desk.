/** Committee profile editor (name, title, optional WhatsApp / Instagram / Facebook). Shared by "My account" and "Committee team". */
import { $, esc, toast, withBusy } from "/shared/dom.js";
import { api, hooks, session } from "../state.js";
import { uploadImage } from "../upload.js";

const photoMarkup = (m) => (m.photo ? `<img src="${esc(m.photo)}" alt="" />` : `<b>${esc((m.name || "?").trim().charAt(0).toUpperCase())}</b>`);

/** The picture is uploaded as soon as it is chosen; it is attached to the profile when "Save profile" is pressed. */
document.addEventListener("change", async (event) => {
  const file = event.target;
  if (!file || file.id !== "pfPhotoFile") return;
  const chosen = file.files && file.files[0];
  if (!chosen) return;
  try {
    const url = await uploadImage(chosen);
    $("#pfPhoto").value = url;
    $("#pfPhotoBox").innerHTML = `<img src="${esc(url)}" alt="" />`;
    $("#pfPhotoRemove").hidden = false;
    toast("Picture uploaded. Press Save profile to keep it.", "ok");
  } catch (err) {
    toast(err.message, "err");
  }
  file.value = "";
});

/** `canTitle`: whether the signed-in person may change this member's title (the server checks again). */
/** `closable`: shows a Close button (used when editing someone else from the Team page). */
export function profileCard(m, { canTitle, heading, closable = false }) {
  return `<div class="card" id="profileCard"><h3>${esc(heading)}</h3>
    <p class="hint">Shown on the student site under Committee members. Social links are optional; leave a box empty to hide it.</p>
    <div class="photo-row">
      <span class="photo-preview" id="pfPhotoBox">${photoMarkup(m)}</span>
      <div>
        <label for="pfPhotoFile">Profile picture <span class="hint">(optional, PNG / JPG / WebP, under 3 MB)</span></label>
        <input type="hidden" id="pfPhoto" value="${esc(m.photo || "")}" />
        <input type="file" id="pfPhotoFile" accept="image/png,image/jpeg,image/webp,image/gif" data-photo-file />
        <button type="button" class="btn quiet" data-action="photo-remove" ${m.photo ? "" : "hidden"} id="pfPhotoRemove">Remove picture</button>
      </div>
    </div>
    <div class="two"><div><label for="pfName">Name shown</label><input id="pfName" name="pf-name" autocomplete="off" maxlength="60" value="${esc(m.name)}" /></div>
    <div><label for="pfTitle">Title ${canTitle ? "" : '<span class="hint">(set by the Superadmin or an Admin)</span>'}</label>
      <input id="pfTitle" name="pf-title" autocomplete="off" maxlength="40" value="${esc(m.designation || "")}" placeholder="e.g. President, Advisor, G.S" ${canTitle ? "" : "disabled"} /></div></div>
    <div class="two"><div><label for="pfWa">WhatsApp</label><input id="pfWa" name="pf-wa" autocomplete="off" maxlength="300" value="${esc(m.whatsapp)}" placeholder="01XXXXXXXXX or wa.me link" inputmode="url" /></div>
    <div><label for="pfIg">Instagram</label><input id="pfIg" name="pf-ig" autocomplete="off" maxlength="300" value="${esc(m.instagram)}" placeholder="@username or profile link" /></div></div>
    <div class="two"><div><label for="pfFb">Facebook</label><input id="pfFb" name="pf-fb" autocomplete="off" maxlength="300" value="${esc(m.facebook)}" placeholder="facebook.com/your.profile" /></div><div></div></div>
    <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:14px"><button type="button" class="btn primary" data-action="profile-save" data-id="${esc(m.studentId)}" data-title="${canTitle ? "1" : "0"}">Save profile</button>${
      closable ? `<button type="button" class="btn quiet" data-action="team-profile-close">Close</button>` : ""
    }</div></div>`;
}

export const actions = {
  "photo-remove": (el) => {
    $("#pfPhoto").value = "";
    $("#pfPhotoBox").innerHTML = `<b>${esc(($("#pfName").value || "?").trim().charAt(0).toUpperCase())}</b>`;
    el.hidden = true;
    toast("Picture removed. Press Save profile to keep that.", "ok");
  },
  "profile-save": (el) =>
    withBusy(el, async () => {
      const body = { targetStudentId: el.dataset.id, name: $("#pfName").value, whatsapp: $("#pfWa").value, instagram: $("#pfIg").value, facebook: $("#pfFb").value, photo: $("#pfPhoto").value };
      if (el.dataset.title === "1") body.designation = $("#pfTitle").value;
      try {
        const data = await api("/auth/profile", { method: "PATCH", body });
        if (data.user.studentId === session.user().studentId) session.signIn(session.token(), { ...session.user(), name: data.user.name });
        toast(data.message, "ok");
        hooks.reload();
      } catch (err) {
        toast(err.message, "err");
      }
    }),
};
