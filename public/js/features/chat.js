/**
 * Help chat (bottom-right corner). No sign-in, no forms.
 *  1. Every message, greetings included, goes to the AI helper (POST /ask).
 *  2. If the AI is off or busy, the built-in topic answers are used, or the student is pointed to the Committee panel.
 *
 * Security: every message is added with textContent (never innerHTML). Network call: POST /ask (the question text only).
 */
import { $ } from "/shared/dom.js";
import { api } from "../state.js";
import { openModal } from "../modal.js";
import { showPage } from "./pages.js";
import { getLang } from "../i18n.js";

/** What the bot knows. `words` are matched against the student's message; `go` adds shortcut buttons. */
const TOPICS = [
  {
    words: ["reach", "come", "go to", "way", "local", "rickshaw", "station", "kamarpara", "ashulia", "collegate", "how to get", "daffodil", "diu", "fare", "bhara"],
    text: "College Gate → Station Road (rickshaw 20 Tk, bus 10 Tk) → Ashulia by minibus (20 Tk) → DIU by rickshaw (50 Tk). The university bus is cheaper: see the Schedule.",
  },
  { words: ["friday", "fri", "weekend", "holiday", "sunday", "saturday", "which day"], text: "Yes, buses run on Friday too. Please check the Schedule to be sure of the times.", go: [{ label: "Open schedule", modal: "scheduleModal" }] },
  { words: ["schedule", "time", "timing", "when", "first bus", "last bus", "depart", "leave"], text: "All bus times, by region, are in the Schedule panel.", go: [{ label: "Open schedule", modal: "scheduleModal" }] },
  {
    words: ["edit", "change", "update", "wrong", "mistake", "resubmit", "submit again"],
    text: "Yes. Submit the routine form again with your Student ID and your earlier submission is replaced automatically.",
    go: [{ label: "Submit routine", page: "routine" }],
  },
  { words: ["routine", "submit", "class"], text: "Open Submit routine, enter your ID and class times, and the live demand board updates.", go: [{ label: "Submit routine", page: "routine" }] },
  { words: ["demand", "dashboard", "board", "crowd", "how many", "seat"], text: "The Dashboard shows how many students plan to ride each bus, per day.", go: [{ label: "Open dashboard", page: "dashboard" }] },
  { words: ["route", "map", "stoppage", "stop", "pickup"], text: "Routes and stoppage maps are in the Routes panel.", go: [{ label: "Open routes", modal: "routesModal" }] },
  { words: ["rule", "guideline", "allowed", "policy", "behaviour", "behavior"], text: "The Rules panel lists the bus rules and guidelines.", go: [{ label: "Open rules", modal: "rulesModal" }] },
  { words: ["group", "messenger", "join", "whatsapp", "facebook"], text: "Join the community Messenger groups from the Groups panel.", go: [{ label: "Open groups", modal: "groupsModal" }] },
  { words: ["notice", "news", "announcement"], text: "Latest announcements are in the Notice panel.", go: [{ label: "Open notices", modal: "noticeModal" }] },
  { words: ["committee", "member", "contact", "who runs", "admin", "executive"], text: "You can see the committee members in the Committee panel.", go: [{ label: "Committee members", modal: "committeeModal" }] },
  {
    words: ["complain", "report", "problem", "issue", "driver", "late", "dirty", "broken"],
    text: "You can report a problem anonymously from the Complain panel.",
    go: [{ label: "Open complaint box", modal: "complainModal" }],
  },
  { words: ["password", "login", "log in", "sign in", "account", "register"], text: "Students don't need a password. Just use your Student ID and name (Profile). Only committee members sign in with a password." },
  { words: ["hello", "hi ", "hey", "salam", "assalam", "help"], text: "Hi! Ask me about bus times, routes, fees or rules, or tap a quick question below." },
  { words: ["thank", "thanks"], text: "You're welcome! 🚌" },
];

const QUICK = ["How do I reach DIU?", "Do buses run on Friday?", "Edit my routine"];
const COMMITTEE_BUTTON = { label: "Committee members", modal: "committeeModal" };

const el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
};

function findTopic(message) {
  const text = " " + message.toLowerCase() + " ";
  let best = null;
  let score = 0;
  for (const topic of TOPICS) {
    const hits = topic.words.filter((w) => text.includes(w)).length;
    if (hits > score) {
      best = topic;
      score = hits;
    }
  }
  return best;
}

export function initChat() {
  const root = $("#chat");
  if (!root) return;
  const launcher = $("#chatLauncher");
  const panel = $("#chatPanel");
  const log = $("#chatLog");
  const form = $("#chatForm");
  const input = $("#chatInput");

  const scroll = () => (log.scrollTop = log.scrollHeight);

  function add(who, text, buttons = []) {
    const row = el("div", "chat-msg " + who);
    row.appendChild(el("div", "chat-bubble", text));
    if (buttons.length) {
      const wrap = el("div", "chat-actions");
      for (const b of buttons) {
        const btn = el("button", "chat-chip", b.label);
        btn.type = "button";
        btn.addEventListener("click", b.onClick);
        wrap.appendChild(btn);
      }
      row.appendChild(wrap);
    }
    log.appendChild(row);
    scroll();
    return row;
  }

  const setOpen = (open) => {
    panel.hidden = !open;
    launcher.setAttribute("aria-expanded", String(open));
    launcher.classList.toggle("open", open);
    if (open) {
      if (!log.children.length) greet();
      input.focus();
    }
  };
  const closeChat = () => setOpen(false);

  const goButtons = (list = []) =>
    list.map((g) => ({
      label: g.label,
      onClick: () => {
        closeChat();
        if (g.modal) openModal(g.modal);
        else if (g.page) showPage(g.page);
      },
    }));

  /** Built-in answer, or a pointer to the Committee panel. Never a form. */
  function fallback() {
    add("bot", "Sorry, I can't answer that right now. You can contact the committee directly.", goButtons([COMMITTEE_BUTTON]));
  }

  /** AI helper first (when the server has it turned on); any failure falls back to the built-in answers. */
  async function askAi(message) {
    const thinking = add("bot", "Thinking…");
    try {
      const { answer } = await api("/ask", { method: "POST", body: { question: message, lang: getLang() } });
      thinking.remove();
      add("bot", answer + "\n\n(AI answer. It can be wrong: check the Schedule or contact the committee if it matters.)");
    } catch {
      thinking.remove();
      const topic = findTopic(message);
      if (topic) add("bot", topic.text, goButtons(topic.go));
      else fallback();
    }
  }

  function ask(message) {
    add("me", message);
    askAi(message); // everything goes to the AI, greetings included; the built-in answers are only the backup
  }

  function greet() {
    add(
      "bot",
      "Hi! I'm the Transport Desk helper. Ask me anything about the buses, fees, rules or getting to DIU.",
      QUICK.map((q) => ({ label: q, onClick: () => ask(q) }))
    );
  }

  launcher.addEventListener("click", () => setOpen(panel.hidden));
  $("#chatClose").addEventListener("click", closeChat);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !panel.hidden) {
      closeChat();
      launcher.focus();
    }
  });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const message = input.value.trim().slice(0, 500);
    if (!message) return;
    input.value = "";
    ask(message);
  });
}
