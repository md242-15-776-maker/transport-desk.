/**
 * Student site entry point. Wires the feature modules together; contains no feature logic itself.
 *
 *   state.js     session store + API client        modal.js     modal windows
 *   buses.js     timetable constants               features/*   one file per feature
 *
 * Security: no inline scripts or handlers anywhere (CSP script-src 'self'). Clicks use data-action.
 */
import "/shared/trusted.js"; // must be first: installs the Trusted Types policy
import { delegateClicks } from "/shared/dom.js";
import { initModals, modalActions, openModal } from "./modal.js";
import { initPages, showPage } from "./features/pages.js";
import { initTheme, initTicker } from "./features/chrome.js";
import { initRoutine, actions as routineActions } from "./features/routine.js";
import { initDashboard } from "./features/dashboard.js";
import { initProfile, actions as profileActions } from "./features/profile.js";
import { initNotices } from "./features/notices.js";
import { initSchedule, actions as scheduleActions } from "./features/schedule.js";
import { initRoutes, actions as routeActions } from "./features/routes.js";
import { initRules } from "./features/rules.js";
import { initComplaints, actions as complaintActions } from "./features/complaints.js";
import { initCommittee } from "./features/committee.js";
import { initGroups } from "./features/groups.js";
import { initChat } from "./features/chat.js";
import { initQuickBar } from "./features/quickbar.js";
import { initI18n } from "./i18n.js";

delegateClicks({
  ...modalActions,
  ...routineActions,
  ...profileActions,
  ...scheduleActions,
  ...routeActions,
  ...complaintActions,
});

initQuickBar(); // first: phones keep the bottom bar on every page
initModals();
initPages();
initTheme();
initTicker();
initRoutine();
initDashboard();
initNotices();
initSchedule();
initRoutes();
initRules();
initComplaints();
initCommittee();
initGroups();
initProfile();
initChat();
initI18n(); // last: translates what the modules above have already drawn, then watches for anything they add later

// Deep links and refresh: /#rules, /#routine, /#routine/rules ... (the address always says where you are)
const [first, second] = location.hash.replace("#", "").split("/");
const pageName = ["routine", "dashboard"].includes(first) ? first : "";
const modalName = /^[a-z]+$/.test((pageName ? second : first) || "") ? (pageName ? second : first) : "";
const modalEl = modalName ? document.getElementById(modalName + "Modal") : null;
const isModal = !!modalEl && modalEl.classList.contains("modal");
const reloaded = isModal && history.state && history.state.kind === "modal" && history.state.name === modalEl.id; // refresh: our entry is already there
if (pageName) showPage(pageName, reloaded ? { fromBack: true } : { replace: true });
else if (isModal && !reloaded) history.replaceState(null, "", location.pathname + location.search); // a fresh link: the window gets its own entry below
if (isModal) openModal(modalEl.id, { restore: reloaded });

// Offline timetable: a service worker keeps the last good copy of the read-only pages (only on https or localhost).
if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
  window.addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => {}));
}
