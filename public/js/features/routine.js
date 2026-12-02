/** "Submit routine" page: weekly bus choices for one student. */
import { $, toast, withBusy } from "/shared/dom.js";
import { api, ID_PATTERN } from "../state.js";
import { DAYS, GOING_BUSES, COMING_BUSES } from "../buses.js";

const options = (buses) => buses.map(([value, label]) => `<option value="${value}">${label}</option>`).join("");

function buildDayRows() {
  const wrap = $("#dayRows");
  DAYS.forEach((day) => {
    const row = document.createElement("div");
    row.className = "day-row";
    row.innerHTML = `
      <label style="font-weight:600;min-width:90px;" for="going-${day}">${day}</label>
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

export const actions = {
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
}

/** Pre-fill the form from the signed-in profile (called when the session changes). */
export function prefillFrom(user) {
  if (!user) return;
  if (!$("#studentId").value) $("#studentId").value = user.studentId;
  if (!$("#name").value) $("#name").value = user.name;
}
