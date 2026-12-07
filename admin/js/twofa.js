/** Two-step sign-in screens (committee site): enter the app code, or set the app up the first time. */
import { $ } from "/shared/dom.js";
import { api } from "./state.js";

let state = null; // { challenge, mode: "code" | "enroll", recovery: bool, onDone, onCancel }

const setMsg = (text, ok = false) => {
  const el = $("#tfMsg");
  el.textContent = text || "";
  el.className = "msg" + (ok ? " ok" : "");
};

function paint() {
  const enroll = state.mode === "enroll";
  $("#tfTitle").textContent = enroll ? "Set up two-step sign-in" : "Two-step sign-in";
  $("#tfEnroll").hidden = !enroll;
  $("#tfLabel").textContent = state.recovery ? "Recovery code" : "6-digit code from your app";
  $("#tfCode").value = "";
  $("#tfCode").placeholder = state.recovery ? "xxxxx-xxxxx" : "123456";
  $("#tfCode").setAttribute("inputmode", state.recovery ? "text" : "numeric");
  $("#tfAlt").hidden = enroll;
  $("#tfAlt").textContent = state.recovery ? "Use the app code instead" : "Use a recovery code instead";
  $("#tfBtn").textContent = enroll ? "Turn on and sign in" : "Sign in";
  setMsg("");
  $("#tfCode").focus();
}

/** Called by main.js when the password step answered { twoFactor: "code" | "enroll", challenge }. */
export async function startTwoFactor(data, { onDone, onCancel }) {
  state = { challenge: data.challenge, mode: data.twoFactor, recovery: false, onDone, onCancel };
  $("#loginForm").hidden = true;
  $("#tfForm").hidden = false;
  $("#tfCodes").hidden = true;
  $("#tfMain").hidden = false;
  paint();
  if (state.mode === "enroll") {
    try {
      const { secret } = await api("/auth/2fa/enroll", { method: "POST", body: { challenge: state.challenge } });
      $("#tfSecret").textContent = secret;
    } catch (err) {
      setMsg(err.message);
    }
  }
}

function showRecoveryCodes(codes, user) {
  $("#tfMain").hidden = true;
  const list = $("#tfCodeList");
  list.textContent = "";
  for (const c of codes) {
    const li = document.createElement("li");
    li.textContent = c; // textContent: never HTML
    list.appendChild(li);
  }
  $("#tfCodes").hidden = false;
  $("#tfDone").onclick = () => {
    $("#tfCodes").hidden = true;
    state.onDone(user);
  };
}

export function initTwoFactor() {
  $("#tfForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!state) return;
    const value = $("#tfCode").value.trim();
    if (!value) return setMsg("Enter the code.");
    $("#tfBtn").disabled = true;
    try {
      if (state.mode === "enroll") {
        const data = await api("/auth/2fa/confirm", { method: "POST", body: { challenge: state.challenge, code: value } });
        showRecoveryCodes(data.recoveryCodes, data.user);
      } else {
        const data = await api("/auth/2fa/verify", { method: "POST", body: { challenge: state.challenge, ...(state.recovery ? { recovery: value } : { code: value }) } });
        state.onDone(data.user);
      }
    } catch (err) {
      setMsg(err.message);
    } finally {
      $("#tfBtn").disabled = false;
    }
  });
  $("#tfAlt").addEventListener("click", () => {
    state.recovery = !state.recovery;
    paint();
  });
  $("#tfBack").addEventListener("click", () => {
    const cancel = state && state.onCancel;
    state = null;
    $("#tfForm").hidden = true;
    $("#loginForm").hidden = false;
    if (cancel) cancel();
  });
}
