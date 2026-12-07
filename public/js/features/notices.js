/** Notice board (read only) with an unread-count badge on the Notice button. */
import { $, esc, fmtDate } from "/shared/dom.js";
import { api } from "../state.js";
import { onOpen } from "../modal.js";

const SEEN_KEY = "notice_seen_at"; // createdAt of the newest notice this student has opened
const empty = `<div class="empty"><i class="ti ti-bell-off"></i><p>No notice</p></div>`;

const seenAt = () => localStorage.getItem(SEEN_KEY) || "";
const newest = (list) => list.reduce((max, n) => (n.createdAt > max ? n.createdAt : max), "");
const isUnread = (n) => n.createdAt > seenAt();

const noticeCard = (n, unread) => `<div class="notice-card ${n.important ? "urgent" : ""} ${unread ? "is-new" : ""}">
  <div class="notice-top"><strong class="notice-title">${n.important ? "&#9888; " : ""}${esc(n.title)}</strong>${n.pinned ? '<span class="new-chip">Pinned</span>' : ""}${unread ? '<span class="new-chip">New</span>' : ""}<span class="notice-when">${esc(fmtDate(n.createdAt))}</span></div>
  <p class="notice-text">${esc(n.content)}</p>
  <div class="notice-foot"><span>By ${esc(n.authorName)}</span></div></div>`;

function showBadge(count) {
  const badge = $("#noticeBadgeDot");
  badge.classList.toggle("on", count > 0);
  badge.textContent = count > 9 ? "9+" : String(count || "");
  badge.setAttribute("aria-label", count ? `${count} unread notice${count > 1 ? "s" : ""}` : "");
}

async function load() {
  const box = $("#noticeListContainer");
  box.innerHTML = `<div class="skeleton"></div><div class="skeleton"></div>`;
  try {
    const notices = await api("/notices");
    if (!notices.length) return void (box.innerHTML = empty);
    box.innerHTML = notices.map((n) => noticeCard(n, isUnread(n))).join(""); // drawn with the unread marks first...
    localStorage.setItem(SEEN_KEY, newest(notices)); // pinned notices come first, so the newest one is not always the first // ...then everything counts as read
    showBadge(0);
  } catch {
    box.innerHTML = empty;
  }
}

async function checkForNew() {
  try {
    showBadge((await api("/notices")).filter(isUnread).length);
  } catch {
    /* the badge is best-effort */
  }
}

export function initNotices() {
  onOpen("noticeModal", load);
  checkForNew();
}
