/** Live bus demand board. Counts only: the server never sends names or IDs. */
import { $, $$, esc, toast } from "/shared/dom.js";
import { createStore } from "/shared/store.js";
import { api } from "../state.js";
import { DAYS } from "../buses.js";

const state = createStore({ day: DAYS[0], filter: "both", data: null, loading: false });
let refreshTimer = null;
let requestId = 0;

function renderTable(tableId, rows, prefix) {
  $(`#${tableId} tbody`).innerHTML = rows
    .map((row, i) => {
      const count = Number(row.count) || 0;
      return `<tr>
        <td data-label="Route"><span class="route-badge">${prefix}${i + 1}</span></td>
        <td data-label="Departs" class="board-time">${esc(row.display)}</td>
        <td data-label="CLG" style="text-align:center;font-weight:600;">${Number(row.Clg) || 0}</td>
        <td data-label="SR" style="text-align:center;font-weight:600;">${Number(row.SR) || 0}</td>
        <td data-label="KP" style="text-align:center;font-weight:600;">${Number(row.KP) || 0}</td>
        <td data-label="Total" class="${count === 0 ? "board-count zero" : "board-count"}">${count}</td>
      </tr>`;
    })
    .join("");
}

/** The view is a pure function of the store. */
function render({ data, loading, day }) {
  $$("#dayTabs .tab").forEach((tab) => {
    tab.classList.toggle("active", tab.textContent === day);
    tab.setAttribute("aria-selected", String(tab.textContent === day));
  });
  if (!data) {
    if (loading) $$("#goingTable tbody, #comingTable tbody").forEach((tb) => (tb.innerHTML = `<tr><td colspan="6"><div class="skeleton"></div></td></tr>`));
    return;
  }
  renderTable("goingTable", data.going || [], "G");
  renderTable("comingTable", data.coming || [], "C");
  const unmatched = Number(data.unmatchedCount) || 0;
  const box = $("#unmatchedBox");
  box.style.display = unmatched > 0 ? "block" : "none";
  box.textContent = `${unmatched} student schedule requirement(s) fall outside all scheduled bus hours.`;
  $("#boardUpdated").textContent = "Updated " + new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

async function load() {
  const id = ++requestId;
  const { day, filter } = state.get();
  state.set({ loading: true });
  try {
    const data = await api(`/demand?day=${encodeURIComponent(day)}&filter=${encodeURIComponent(filter)}`);
    if (id === requestId) state.set({ data, loading: false }); // ignore answers that a newer request replaced
  } catch (err) {
    if (id === requestId) {
      state.set({ loading: false });
      toast("Could not load the live board: " + err.message, "err");
    }
  }
}

export function initDashboard() {
  const tabs = $("#dayTabs");
  DAYS.forEach((day) => {
    const tab = document.createElement("button");
    tab.type = "button";
    tab.className = "tab";
    tab.setAttribute("role", "tab");
    tab.style.cssText = "margin:0;text-transform:none;";
    tab.textContent = day;
    tab.addEventListener("click", () => {
      state.set({ day });
      load();
    });
    tabs.appendChild(tab);
  });
  $("#filterSelect").addEventListener("change", (e) => {
    state.set({ filter: e.target.value });
    load();
  });
  state.subscribe(render);
  render(state.get());

  // Auto-refresh only while the dashboard page is visible.
  document.addEventListener("page:change", (e) => {
    clearInterval(refreshTimer);
    if (e.detail !== "dashboard") return;
    load();
    refreshTimer = setInterval(() => !document.hidden && load(), 60000);
  });
}
