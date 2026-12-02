/**
 * Public committee list, in three parts:
 *   leaders (Advisor, President, G.S)  -> big hexagons
 *   Admin panel                        -> smaller hexagons
 *   Executive members                  -> a simple list
 * Each person shows name, title and their optional WhatsApp / Instagram / Facebook links.
 */
import { $, esc, safeHref } from "/shared/dom.js";
import { api } from "../state.js";
import { onOpen } from "../modal.js";

const SOCIALS = [
  ["whatsapp", "ti-brand-whatsapp", "WhatsApp"],
  ["instagram", "ti-brand-instagram", "Instagram"],
  ["facebook", "ti-brand-facebook", "Facebook"],
];

const socialLinks = (m) => {
  const links = SOCIALS.filter(([key]) => safeHref(m[key]))
    .map(([key, icon, label]) => `<a href="${esc(safeHref(m[key]))}" target="_blank" rel="noopener noreferrer" aria-label="${esc(m.name)} on ${label}" title="${label}"><i class="ti ${icon}"></i></a>`)
    .join("");
  return links ? `<div class="hex-social">${links}</div>` : "";
};

const initial = (m) => esc((m.name || "?").trim().charAt(0).toUpperCase());
// Only our own uploaded pictures are ever shown (an address of the form /api/v1/media/<24 hex>).
const photo = (m) => (typeof m.photo === "string" && /^\/api\/v1\/media\/[0-9a-f]{24}$/.test(m.photo) ? `<img src="${esc(m.photo)}" alt="" loading="lazy" />` : "");

const hexCard = (m, size) =>
  `<div class="hex-card ${size}">
    <div class="hex"><div class="hex-in">${photo(m) || `<span>${initial(m)}</span>`}</div></div>
    <strong class="hex-name">${esc(m.name)}</strong>
    <em class="hex-title">${esc(m.title)}</em>
    ${socialLinks(m)}
  </div>`;

const listRow = (m) =>
  `<li class="exec-row"><span class="avatar">${photo(m) || initial(m)}</span>
    <span class="exec-text"><strong>${esc(m.name)}</strong><em>${esc(m.title)}</em></span>
    ${socialLinks(m)}</li>`;

function draw(members) {
  const by = (group) => members.filter((m) => m.group === group);
  const leaders = by("leader");
  const admins = by("admin");
  const execs = by("executive");
  return [
    leaders.length ? `<div class="hex-grid leaders">${leaders.map((m) => hexCard(m, "big")).join("")}</div>` : "",
    admins.length ? `<h3 class="committee-section">Admin panel</h3><div class="hex-grid">${admins.map((m) => hexCard(m, "mid")).join("")}</div>` : "",
    execs.length ? `<h3 class="committee-section">Executive members</h3><ul class="exec-list">${execs.map(listRow).join("")}</ul>` : "",
  ].join("");
}

async function load() {
  const box = $("#committeeList");
  box.innerHTML = `<div class="skeleton"></div><div class="skeleton"></div>`;
  try {
    const members = await api("/auth/committee");
    box.innerHTML = members.length ? draw(members) : `<div class="empty"><i class="ti ti-users"></i><p>No members listed</p></div>`;
  } catch {
    box.innerHTML = `<div class="empty"><i class="ti ti-users"></i><p>Could not load members</p></div>`;
  }
}

export function initCommittee() {
  onOpen("committeeModal", load);
}
