/** "Sign-in security" card on My account: two-step sign-in and signed-in devices. */
import { $, esc, fmtDate, withBusy } from "/shared/dom.js";
import { api } from "../state.js";

export const cardHtml = () => `<div class="card" id="secCard"><h3>Sign-in security</h3><div id="secBody"><p class="hint">Loading…</p></div></div>`;

const note = (text, ok = false) => {
  const el = $("#secMsg");
  if (el) {
    el.textContent = text;
    el.className = "msg" + (ok ? " ok" : "");
  }
};

function showCodes(codes) {
  $("#secBody").insertAdjacentHTML(
    "afterbegin",
    `<div class="card inner"><p class="hint"><strong>Save these recovery codes now.</strong> Each works once; they are not shown again.</p><ol class="recovery">${codes.map((c) => `<li>${esc(c)}</li>`).join("")}</ol></div>`
  );
}

export async function load() {
  const body = $("#secBody");
  if (!body) return;
  const [st, devices] = await Promise.all([api("/auth/2fa"), api("/auth/sessions")]);
  body.innerHTML = `
    <h4>Two-step sign-in</h4>
    <p class="hint">${st.enabled ? `On. ${st.recoveryLeft} recovery code(s) left.` : st.required ? "Required for your role: you will be asked to set it up at your next sign-in." : "Off. Turn it on to protect your account even if the committee password leaks."}</p>
    ${
      st.enabled
        ? `<div class="two"><div><label for="secCode">Current app code</label><input id="secCode" inputmode="numeric" maxlength="6" autocomplete="one-time-code" /></div>
           ${st.required ? "" : `<div><label for="secPw">Your password</label><input id="secPw" type="password" maxlength="128" autocomplete="current-password" /></div>`}</div>
           <div class="row"><button type="button" class="btn quiet" data-action="sec-recovery">New recovery codes</button>${st.required ? "" : `<button type="button" class="btn danger" data-action="sec-disable">Turn off</button>`}</div>`
        : `<button type="button" class="btn primary" data-action="sec-setup">Turn on</button><div id="secSetup" hidden>
           <p class="hint">Add an account in your authenticator app with this key, then type the code it shows.</p><p class="setupkey" id="secKey"></p>
           <label for="secEnable">6-digit code</label><input id="secEnable" inputmode="numeric" maxlength="6" autocomplete="one-time-code" /><button type="button" class="btn primary" data-action="sec-enable">Confirm</button></div>`
    }
    <p id="secMsg" class="msg" role="status"></p>
    <h4>Signed-in devices</h4>
    <ul class="devices">${devices.map((d) => `<li><span>${esc(d.device.slice(0, 70) || "Unknown device")}${d.current ? ' <span class="pill">this device</span>' : ""}<br /><span class="hint">Last active ${esc(fmtDate(d.lastSeenAt))}</span></span>${d.current ? "" : `<button type="button" class="btn quiet sm" data-action="sec-revoke" data-id="${esc(d.id)}">Sign out</button>`}</li>`).join("")}</ul>
    ${devices.length > 1 ? `<button type="button" class="btn quiet" data-action="sec-revoke-others">Sign out all other devices</button>` : ""}`;
}

const guard = (el, fn) =>
  withBusy(el, async () => {
    try {
      await fn();
    } catch (err) {
      note(err.message);
    }
  });

export const actions = {
  "sec-setup": (el) =>
    guard(el, async () => {
      const { secret } = await api("/auth/2fa/setup", { method: "POST" });
      el.hidden = true;
      $("#secKey").textContent = secret;
      $("#secSetup").hidden = false;
    }),
  "sec-enable": (el) =>
    guard(el, async () => {
      const { recoveryCodes } = await api("/auth/2fa/enable", { method: "POST", body: { code: $("#secEnable").value.trim() } });
      await load();
      showCodes(recoveryCodes);
      note("Two-step sign-in is on.", true);
    }),
  "sec-disable": (el) =>
    guard(el, async () => {
      await api("/auth/2fa/disable", { method: "POST", body: { code: $("#secCode").value.trim(), password: $("#secPw").value } });
      await load();
      note("Two-step sign-in is off.", true);
    }),
  "sec-recovery": (el) =>
    guard(el, async () => {
      const { recoveryCodes } = await api("/auth/2fa/recovery-codes", { method: "POST", body: { code: $("#secCode").value.trim() } });
      await load();
      showCodes(recoveryCodes);
    }),
  "sec-revoke": (el) =>
    guard(el, async () => {
      await api("/auth/sessions/" + encodeURIComponent(el.dataset.id), { method: "DELETE" });
      await load();
    }),
  "sec-revoke-others": (el) =>
    guard(el, async () => {
      await api("/auth/sessions", { method: "DELETE" });
      await load();
    }),
};
