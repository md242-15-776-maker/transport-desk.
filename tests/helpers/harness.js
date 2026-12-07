// Shared setup for attack-test files: env, throw-away database, app, and a tiny HTTP client with an optional cookie jar.
process.env.SESSION_SECRET = "test-secret-test-secret-test-secret-123456";
process.env.SUPERADMIN_PASSWORD = "Sup3r-Secret-Pass";
process.env.NODE_ENV = "test";
process.env.COMMITTEE_PASSWORD = "committee-shared-pass-2026";
process.env.LOGIN_FAIL_LIMIT = "400";
process.env.API_LIMIT_PER_MIN = "5000";
process.env.SCAN_PER_HOUR = "500";

const mongoose = require("mongoose");
const { startTestDb } = require("./db");

const SUPER = { studentId: "096", password: "Sup3r-Secret-Pass" };
const COMMITTEE_PW = "committee-shared-pass-2026";

async function start({ mode = "full" } = {}) {
  const db = await startTestDb();
  await mongoose.connect(db.uri);
  const { createApp } = require("../../server");
  const auth = require("../../src/services/auth.service");
  await auth.ensureSuperadmin();
  await auth.ensureCommitteePassword();
  let server;
  for (let i = 0; i < 20; i++) {
    server = createApp({ mode }).listen(0);
    if (!/^(1719|2049|3659|4045|5060|5061|6000|6566|6665|6666|6667|6668|6669|6679|6697|10080)$/.test(String(server.address().port)) && server.address().port !== 6000) break;
    server.close(); // fetch() refuses a few "bad" ports
  }
  const base = `http://127.0.0.1:${server.address().port}`;

  /** HTTP client. `jar` keeps cookies like a browser. `site` is the X-TD-App header. */
  function client({ jar = true, site = "student", csrf = true, bearer = null } = {}) {
    const cookies = new Map();
    const call = async (path, { method = "GET", body, headers = {}, raw, origin = base } = {}) => {
      const h = { ...headers };
      if (csrf) Object.assign(h, { Origin: origin, "X-TD-Request": "1" });
      h["X-TD-App"] = site;
      if (body !== undefined && raw === undefined) h["Content-Type"] = "application/json";
      if (jar && cookies.size) h.Cookie = [...cookies].map(([k, v]) => `${k}=${v}`).join("; ");
      if (bearer) h.Authorization = "Bearer " + bearer;
      const res = await fetch(base + path, { method, headers: h, body: raw !== undefined ? raw : body !== undefined ? JSON.stringify(body) : undefined });
      const setCookies = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
      for (const sc of setCookies) {
        const [pair] = sc.split(";");
        const i = pair.indexOf("=");
        const k = pair.slice(0, i);
        const v = pair.slice(i + 1);
        if (/Max-Age=0/i.test(sc) || v === "") cookies.delete(k);
        else cookies.set(k, v);
      }
      const text = await res.text();
      let json = null;
      try {
        json = JSON.parse(text);
      } catch {
        /* html */
      }
      return { status: res.status, json, text, headers: res.headers, setCookies };
    };
    call.cookies = cookies;
    return call;
  }

  async function stop() {
    server.close();
    await mongoose.disconnect();
    await db.stop();
  }
  return { base, client, stop, SUPER, COMMITTEE_PW };
}

module.exports = { start, SUPER, COMMITTEE_PW };
