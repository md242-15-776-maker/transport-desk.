/** "Submit routine" page: weekly bus choices for one student. */
import { $, toast, withBusy } from "/shared/dom.js";
import { api, ID_PATTERN } from "../state.js";
import { DAYS, GOING_BUSES, COMING_BUSES } from "../buses.js";
import { prepareImage } from "/shared/imageprep.js";

const options = (buses) => buses.map(([value, label]) => `<option value="${value}">${label}</option>`).join("");

function buildDayRows() {
  const wrap = $("#dayRows");
  DAYS.forEach((day) => {
    const row = document.createElement("div");
    row.className = "day-row";
    row.innerHTML = `
      <label class="u-day" for="going-${day}">${day}</label>
      <div><select id="going-${day}" aria-label="${day} going bus">${options(GOING_BUSES)}</select></div>
      <div><select id="coming-${day}" aria-label="${day} coming bus">${options(COMING_BUSES)}</select></div>
      <label class="skip-label"><input type="checkbox" id="skip-${day}" /> No class</label>`;
    wrap.appendChild(row);
    const skip = $(`#skip-${day}`, row);
    skip.addEventListener("change", () => {
      $(`#going-${day}`, row).disabled = skip.checked;
      $(`#coming-${day}`, row).disabled = skip.checked;
    });
  });
}

/** Read the form into the shape the API expects. */
const readRoutine = () =>
  Object.fromEntries(DAYS.map((day) => [day, $(`#skip-${day}`).checked ? null : { first: $(`#going-${day}`).value, last: $(`#coming-${day}`).value }]));

/** Reads a class-routine picture on the server (AI) and fills the week with the suggested buses. Nothing is saved until "Save routine". */
async function scanPicture(file) {
  const status = $("#scanStatus");
  const say = (text, kind = "") => {
    status.textContent = text;
    status.className = "form-status" + (kind ? " " + kind : "");
  };
  try {
    say("Reading your picture...");
    $("#scanBtn").disabled = true;
    const blob = await prepareImage(file, { maxBytes: 2.6 * 1024 * 1024, maxSide: 2400, forceJpeg: true });
    const { routine, found, read } = await api("/routine/scan", { method: "POST", body: blob });
    DAYS.forEach((day) => {
      const d = routine[day];
      const box = $(`#skip-${day}`);
      box.checked = !d;
      if (d) {
        $(`#going-${day}`).value = d.first;
        $(`#coming-${day}`).value = d.last;
      }
      box.dispatchEvent(new Event("change"));
    });
    const seen = DAYS.filter((d) => read && read[d]).map((d) => `${d.slice(0, 3)} ${read[d].start}-${read[d].end}`).join(", ");
    say(`Found ${found} day${found === 1 ? "" : "s"}. Please check each bus below, then press Save routine.${seen ? " The picture says: " + seen + "." : ""}`, "ok");
  } catch (err) {
    say(err.message, "err");
  } finally {
    $("#scanBtn").disabled = false;
    $("#scanFile").value = "";
  }
}

export const actions = {
  "scan-pick": () => $("#scanFile").click(),
  "copy-first-day"() {
    const [skip, going, coming] = [$("#skip-Saturday").checked, $("#going-Saturday").value, $("#coming-Saturday").value];
    DAYS.slice(1).forEach((day) => {
      const box = $(`#skip-${day}`);
      box.checked = skip;
      $(`#going-${day}`).value = going;
      $(`#coming-${day}`).value = coming;
      box.dispatchEvent(new Event("change"));
    });
    toast("Saturday's choices copied to every day.", "ok");
  },
};

async function submit(button) {
  const status = $("#status");
  const studentId = $("#studentId").value.trim();
  const name = $("#name").value.trim();
  if (!ID_PATTERN.test(studentId) || !name) {
    status.textContent = "Please enter a valid Student ID (letters, numbers, dashes) and your name.";
    status.className = "err";
    return;
  }
  status.textContent = "Saving preferences...";
  status.className = "";
  try {
    await withBusy(button, () =>
      api("/routine", { method: "POST", body: { studentId, name, semesterSystem: $("#semesterSystem").value, station: $("#station").value, routine: readRoutine() } })
    );
    status.textContent = "Saved! Your preferred bus choices have been recorded.";
    status.className = "ok";
    toast("Routine saved.", "ok");
  } catch (err) {
    status.textContent = err.message;
    status.className = "err";
  }
}

export function initRoutine() {
  buildDayRows();
  $("#submitBtn").addEventListener("click", (e) => submit(e.currentTarget));
  $("#scanFile").addEventListener("change", (e) => e.target.files[0] && scanPicture(e.target.files[0]));
}

/** Pre-fill the form from the signed-in profile (called when the session changes). */
export function prefillFrom(user) {
  if (!user) return;
  if (!$("#studentId").value) $("#studentId").value = user.studentId;
  if (!$("#name").value) $("#name").value = user.name;
}
