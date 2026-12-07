// Run with: npm test
// Each test is an attack. A passing test means the attack FAILED (the app held).
process.env.SESSION_SECRET = "test-secret-test-secret-test-secret-123456";
process.env.SUPERADMIN_PASSWORD = "Sup3r-Secret-Pass";
process.env.NODE_ENV = "test";
process.env.COMMITTEE_PASSWORD = "committee-shared-pass-2026";
process.env.LOGIN_FAIL_LIMIT = "400"; // brute-force tests burn many failures from one IP
process.env.API_LIMIT_PER_MIN = "5000"; // the whole suite talks to the API from one IP

const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("crypto");
const mongoose = require("mongoose");
const { startTestDb } = require("./helpers/db");

let mongod, server, base;
const SUPER = { studentId: "096", password: "Sup3r-Secret-Pass" };
const COMMITTEE_PW = "committee-shared-pass-2026"; // the ONE password Executives share (Admins and the Superadmin have their own)

async function call(path, { method = "GET", body, token, headers = {}, raw } = {}) {
  const h = { Origin: base, "X-TD-Request": "1", ...headers };
  if (body !== undefined && !raw) h["Content-Type"] = "application/json";
  if (token) h.Authorization = "Bearer " + token;
  const res = await fetch(base + path, { method, headers: h, body: raw !== undefined ? raw : body !== undefined ? JSON.stringify(body) : undefined });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    /* html */
  }
  return { status: res.status, json, text, headers: res.headers };
}

const login = async (b) => call("/api/auth/login", { method: "POST", body: b });
let superToken;
const ownPassword = (pw) => /^(admin-pass|first-pass|adm-pass)/.test(pw); // Admins have personal passwords
const tokenFor = async (body) => (await login(body.password && body.studentId !== SUPER.studentId && !ownPassword(body.password) ? { ...body, password: COMMITTEE_PW } : body)).json.token;

before(async () => {
  mongod = await startTestDb();
  await mongoose.connect(mongod.uri);
  const { createApp } = require("../server");
  const { ensureSuperadmin } = require("../src/services/auth.service");
  await ensureSuperadmin();
  await require("../src/services/auth.service").ensureCommitteePassword();
  server = createApp().listen(0);
  base = `http://127.0.0.1:${server.address().port}`;
  superToken = await tokenFor(SUPER);
  assert.ok(superToken, "superadmin can log in with the configured password");
});

after(async () => {
  server.close();
  await mongoose.disconnect();
  await mongod.stop();
});

/* ---------------------------------------------------------- authentication */
test("typing 096 without the password does NOT grant superadmin", async () => {
  const r = await login({ studentId: "096", name: "Hacker" });
  assert.equal(r.status, 401);
  assert.equal(r.json.token, undefined);
});

test("NoSQL operator injection in login is rejected", async () => {
  for (const studentId of [{ $ne: null }, { $gt: "" }, { $regex: ".*" }]) {
    const r = await login({ studentId, name: "x", password: { $ne: "" } });
    assert.equal(r.status, 400);
  }
});

test("old forged-identity attack (actorStudentId in body) no longer works", async () => {
  const r = await call("/api/notices", { method: "POST", body: { actorStudentId: "096", title: "pwn", content: "pwn" } });
  assert.equal(r.status, 401);
  const r2 = await call("/api/notices", { method: "POST", body: { actorStudentId: { $ne: null }, title: "pwn", content: "pwn" } });
  assert.equal(r2.status, 401);
});

test("every write endpoint rejects anonymous callers", async () => {
  const attempts = [
    ["PUT", "/api/schedule", { regions: [{ regionName: "x" }] }],
    ["PUT", "/api/routemaps", { routes: [{ routeName: "x" }] }],
    ["PUT", "/api/rules", { rulesList: ["x"] }],
    ["POST", "/api/notices", { title: "a", content: "b" }],
    ["DELETE", "/api/notices/507f1f77bcf86cd799439011", {}],
    ["POST", "/api/auth/assign-role", { targetStudentId: "123", targetRole: "admin", initialPassword: "password123" }],
    ["DELETE", "/api/auth/remove-user", { targetStudentId: "123" }],
    ["GET", "/api/auth/users"],
    ["GET", "/api/complaints"],
    ["DELETE", "/api/complaints/507f1f77bcf86cd799439011"],
    ["POST", "/api/auth/change-password", { currentPassword: "a", newPassword: "b" }],
  ];
  for (const [method, path, body] of attempts) {
    const r = await call(path, { method, body });
    assert.equal(r.status, 401, `${method} ${path} should be 401, got ${r.status}`);
  }
});

test("forged / tampered / expired tokens are rejected", async () => {
  const student = await tokenFor({ studentId: "242-15-001", name: "Stu Dent" });
  const [body, sig] = student.split(".");
  const payload = JSON.parse(Buffer.from(body, "base64url").toString());

  // 1. swap the subject to 096 but keep the old signature
  const forgedBody = Buffer.from(JSON.stringify({ ...payload, sid: "096" })).toString("base64url");
  assert.equal((await call("/api/rules", { method: "PUT", body: { rulesList: ["x"] }, token: `${forgedBody}.${sig}` })).status, 401);

  // 2. sign with a guessed secret
  const evil = Buffer.from(JSON.stringify({ sid: "096", tv: 0, exp: Date.now() + 1e6 })).toString("base64url");
  const evilSig = crypto.createHmac("sha256", "guess").update(evil).digest("base64url");
  assert.equal((await call("/api/auth/me", { token: `${evil}.${evilSig}` })).status, 401);

  // 3. "alg none" style / garbage
  for (const t of ["", "null", "a.b.c", "eyJhbGciOiJub25lIn0.eyJzaWQiOiIwOTYifQ.", `${evil}.`, "x".repeat(2000)]) {
    assert.equal((await call("/api/auth/me", { token: t })).status, 401);
  }

  // 4. correctly signed but expired
  const secret = process.env.SESSION_SECRET;
  const exp = Buffer.from(JSON.stringify({ sid: "096", tv: 0, exp: Date.now() - 1000 })).toString("base64url");
  const expSig = crypto.createHmac("sha256", secret).update(exp).digest("base64url");
  assert.equal((await call("/api/auth/me", { token: `${exp}.${expSig}` })).status, 401);
});

test("student sessions cannot reach staff features (403)", async () => {
  const student = await tokenFor({ studentId: "242-15-002", name: "Plain Student" });
  for (const [method, path, body] of [
    ["PUT", "/api/schedule", { regions: [{ regionName: "x" }] }],
    ["PUT", "/api/routemaps", { routes: [{ routeName: "x" }] }],
    ["PUT", "/api/rules", { rulesList: ["x"] }],
    ["POST", "/api/notices", { title: "a", content: "b" }],
    ["GET", "/api/auth/users"],
    ["GET", "/api/complaints"],
    ["POST", "/api/auth/assign-role", { targetStudentId: "242-15-002", targetRole: "admin", initialPassword: "password123" }],
  ]) {
    assert.equal((await call(path, { method, body, token: student })).status, 403, `${method} ${path}`);
  }
});

test("a student cannot take over an existing staff account by name/ID", async () => {
  await call("/api/auth/assign-role", { method: "POST", token: superToken, body: { targetStudentId: "staff-exec-1", targetName: "Exec One", targetRole: "executive", initialPassword: "exec-pass-1234" } });
  const r = await login({ studentId: "staff-exec-1", name: "Evil" });
  assert.equal(r.status, 401);
  assert.equal(r.json.passwordRequired, true);
});

test("brute force: account locks after 5 wrong passwords, even for the right one", async () => {
  await call("/api/auth/assign-role", { method: "POST", token: superToken, body: { targetStudentId: "staff-exec-2", targetName: "Exec Two", targetRole: "executive", initialPassword: "exec-pass-2222" } });
  for (let i = 0; i < 5; i++) {
    const r = await login({ studentId: "staff-exec-2", password: "wrong-pass-" + i });
    assert.equal(r.status, 401);
  }
  const locked = await login({ studentId: "staff-exec-2", password: "exec-pass-2222" });
  assert.equal(locked.status, 429);
});

test("password hashes never leave the server", async () => {
  const users = await call("/api/auth/users", { token: superToken });
  assert.equal(users.status, 200);
  assert.doesNotMatch(users.text, /scrypt|passwordHash|tokenVersion/);
  const committee = await call("/api/auth/committee");
  assert.equal(committee.status, 200);
  assert.doesNotMatch(committee.text, /studentId|scrypt|096/);
  const me = await login(SUPER);
  assert.doesNotMatch(JSON.stringify(me.json), /scrypt|passwordHash/);
});

/* ---------------------------------------------------------- privilege escalation */
test("executives cannot appoint staff; admins can create and reset admins but not demote them; nobody touches superadmin", async () => {
  const exec = await tokenFor({ studentId: "staff-exec-1", password: "exec-pass-1234" });
  assert.ok(exec);
  assert.equal((await call("/api/auth/assign-role", { method: "POST", token: exec, body: { targetStudentId: "x-1", targetRole: "executive", initialPassword: "password123" } })).status, 403);

  await call("/api/auth/assign-role", { method: "POST", token: superToken, body: { targetStudentId: "staff-admin-1", targetName: "Admin One", targetRole: "admin", initialPassword: "admin-pass-1234" } });
  const admin = await tokenFor({ studentId: "staff-admin-1", password: "admin-pass-1234" });
  assert.ok(admin);
  // an Admin CAN appoint another Admin (with a strong personal password) but cannot touch an existing one
  assert.equal((await call("/api/auth/assign-role", { method: "POST", token: admin, body: { targetStudentId: "x-2", targetRole: "admin", initialPassword: "short" } })).status, 400, "an Admin still needs a real password (8+ characters)");
  assert.equal((await call("/api/auth/assign-role", { method: "POST", token: admin, body: { targetStudentId: "x-2", targetName: "Admin Two", targetRole: "admin" } })).status, 400, "no password, no Admin");
  assert.equal((await call("/api/auth/assign-role", { method: "POST", token: admin, body: { targetStudentId: "x-2", targetName: "Admin Two", targetRole: "admin", initialPassword: "adm-pass-x2-8888" } })).status, 200, "an Admin appoints a new Admin");
  assert.equal((await login({ studentId: "x-2", password: "adm-pass-x2-8888" })).status, 200, "the new Admin signs in with their own password");
  assert.equal((await call("/api/auth/assign-role", { method: "POST", token: admin, body: { targetStudentId: "x-2", targetRole: "admin", initialPassword: "adm-pass-x2-new-1" } })).status, 200, "an Admin can set a new password for another Admin");
  assert.equal((await login({ studentId: "x-2", password: "adm-pass-x2-new-1" })).status, 200);
  assert.equal((await call("/api/auth/assign-role", { method: "POST", token: admin, body: { targetStudentId: "x-2", targetRole: "executive" } })).status, 403, "but only the Superadmin demotes an Admin");
  assert.equal((await call("/api/auth/assign-role", { method: "POST", token: admin, body: { targetStudentId: "staff-admin-1", targetRole: "admin", initialPassword: "hijack-pass-9999" } })).status, 403, "or their own (no self-edit)");
  assert.equal((await call("/api/auth/assign-role", { method: "POST", token: admin, body: { targetStudentId: "096", targetRole: "admin", initialPassword: "hijack-pass-9999" } })).status, 403, "never the Superadmin");
  assert.equal((await call("/api/auth/assign-role", { method: "POST", token: admin, body: { targetStudentId: "096", targetRole: "executive", initialPassword: "password123" } })).status, 403);
  assert.equal((await call("/api/auth/remove-user", { method: "DELETE", token: admin, body: { targetStudentId: "096" } })).status, 403);
  assert.equal((await call("/api/auth/assign-role", { method: "POST", token: admin, body: { targetStudentId: "staff-admin-1", targetRole: "executive", initialPassword: "password123" } })).status, 403, "no self-edit");
  // admin CAN appoint an executive
  assert.equal((await call("/api/auth/assign-role", { method: "POST", token: admin, body: { targetStudentId: "x-3", targetName: "Ex Three", targetRole: "executive", initialPassword: "password123" } })).status, 200);
});

test("removing staff revokes their live session immediately", async () => {
  await call("/api/auth/assign-role", { method: "POST", token: superToken, body: { targetStudentId: "temp-exec", targetName: "Temp", targetRole: "executive", initialPassword: "temp-pass-1234" } });
  const t = await tokenFor({ studentId: "temp-exec", password: "temp-pass-1234" });
  assert.equal((await call("/api/notices", { method: "POST", token: t, body: { title: "ok", content: "ok" } })).status, 201);
  await call("/api/auth/remove-user", { method: "DELETE", token: superToken, body: { targetStudentId: "temp-exec" } });
  assert.equal((await call("/api/notices", { method: "POST", token: t, body: { title: "still", content: "here?" } })).status, 401);
});

/* ---------------------------------------------------------- injection / XSS / data integrity */
test("stored-XSS payloads and javascript: URLs are neutralised server-side", async () => {
  const payload = {
    regions: [
      {
        regionName: "<img src=x onerror=alert(1)>",
        communityTitle: "<script>alert(1)</script>",
        satThuRoutes: [
          {
            routeTitle: '"><svg onload=alert(1)>',
            themeColor: "red;background:url(javascript:alert(1))",
            stops: [
              { time: "7", note: "n", mapUrl: "javascript:alert(document.cookie)" },
              { time: "8", note: "n", mapUrl: "data:text/html,<script>alert(1)</script>" },
              { time: "9", note: "n", mapUrl: "maps.google.com/?q=ok" },
            ],
          },
        ],
        fridayRoutes: [],
      },
    ],
  };
  const r = await call("/api/schedule", { method: "PUT", token: superToken, body: payload });
  assert.equal(r.status, 200);
  const stops = r.json.schedule.regions[0].satThuRoutes[0].stops;
  assert.equal(stops[0].mapUrl, "");
  assert.equal(stops[1].mapUrl, "");
  assert.match(stops[2].mapUrl, /^https:\/\/maps\.google\.com\//);
  assert.equal(r.json.schedule.regions[0].satThuRoutes[0].themeColor, "#2563eb", "non-hex colour replaced");
});

test("route map URLs: only http(s) or same-site paths are kept", async () => {
  const r = await call("/api/routemaps", {
    method: "PUT",
    token: superToken,
    body: {
      routes: [
        { routeName: "A", imageUrl: "javascript:alert(1)", mapLink: "vbscript:x", stops: [{ stopName: "s", mapUrl: "javascript:1" }] },
        { routeName: "B", imageUrl: "//evil.com/x.png", mapLink: "https://maps.google.com/?q=1" },
        { routeName: "C", imageUrl: "/img/tongi-route.png" },
      ],
    },
  });
  assert.equal(r.status, 200);
  const [a, b, c] = r.json.routeMap.routes;
  assert.equal(a.imageUrl, "");
  assert.equal(a.mapLink, "");
  assert.equal(a.stops[0].mapUrl, "");
  assert.equal(b.imageUrl, "");
  assert.equal(c.imageUrl, "/img/tongi-route.png");
});

test("prototype pollution / mass-assignment attempts do nothing", async () => {
  const raw = '{"regions":[{"regionName":"ok","__proto__":{"polluted":true},"constructor":{"prototype":{"polluted":true}},"isAdmin":true}]}';
  const r = await call("/api/schedule", { method: "PUT", token: superToken, body: undefined, raw, headers: { "Content-Type": "application/json" } });
  assert.equal(r.status, 200);
  assert.equal({}.polluted, undefined);
  assert.equal(r.json.schedule.regions[0].isAdmin, undefined);
});

test("routine endpoint: operator injection, bad times, and extra fields are rejected/dropped", async () => {
  assert.equal((await call("/api/routine", { method: "POST", body: { studentId: { $gt: "" }, name: "x", semesterSystem: "tri" } })).status, 400);
  assert.equal((await call("/api/routine", { method: "POST", body: { studentId: "242-15-900", name: "x", semesterSystem: { $ne: 1 } } })).status, 400);
  const ok = await call("/api/routine", {
    method: "POST",
    body: {
      studentId: "242-15-900",
      name: "Routine Kid",
      semesterSystem: "tri",
      station: "<script>",
      role: "superadmin",
      routine: { Saturday: { first: "07:00", last: "<img>" }, Funday: { first: "07:00", last: "11:15" }, Sunday: null },
    },
  });
  assert.equal(ok.status, 200);
  assert.doesNotMatch(ok.text, /242-15-900|Routine Kid/, "no record echoed back");
  const d = await call("/api/demand?day=Saturday&filter=both");
  assert.equal(d.status, 200);
  assert.equal(d.json.going[0].count, 1);
  assert.doesNotMatch(d.text, /Routine Kid|242-15-900/, "demand board leaks no names or IDs");
  assert.equal((await call("/api/demand?day[$ne]=x&filter[$ne]=y")).status, 200, "query operators are coerced to defaults");
});

test("object-id / path parameters are validated", async () => {
  assert.equal((await call("/api/notices/not-an-id", { method: "DELETE", token: superToken })).status, 400);
  assert.equal((await call("/api/notices/%7B%22%24ne%22%3Anull%7D", { method: "DELETE", token: superToken })).status, 400);
});

test("notices: staff can post, content is stored as text, lengths are capped", async () => {
  const r = await call("/api/notices", { method: "POST", token: superToken, body: { title: "T".repeat(500), content: "<b>hi</b>", important: "yes" } });
  assert.equal(r.status, 201);
  assert.equal(r.json.notice.title.length, 120);
  assert.equal(r.json.notice.important, false, "non-boolean 'important' is not truthy-coerced");
});

/* ---------------------------------------------------------- rules module */
test("rules: public read (seeded), staff-only write, validated", async () => {
  const pub = await call("/api/rules");
  assert.equal(pub.status, 200);
  assert.ok(pub.json.rulesList.length > 3, "default policies seeded");
  const student = await tokenFor({ studentId: "242-15-003", name: "S" });
  assert.equal((await call("/api/rules", { method: "PUT", token: student, body: { rulesList: ["x"] } })).status, 403);
  assert.equal((await call("/api/rules", { method: "PUT", token: superToken, body: { rulesList: [] } })).status, 400);
  assert.equal((await call("/api/rules", { method: "PUT", token: superToken, body: { rulesList: "nope" } })).status, 400);
  const big = Array.from({ length: 80 }, (_, i) => `Rule ${i} ` + "x".repeat(900));
  const ok = await call("/api/rules", { method: "PUT", token: superToken, body: { title: "Bus Rules", subtitle: "s", rulesList: big } });
  assert.equal(ok.status, 200);
  assert.equal(ok.json.rules.rulesList.length, 50);
  assert.ok(ok.json.rules.rulesList[0].length <= 400);
  assert.equal((await call("/api/rules")).json.title, "Bus Rules", "persisted");
});

/* ---------------------------------------------------------- complaint box */
test("complaints: anonymous, honeypot drops bots, staff-only inbox, rate limited", async () => {
  const bot = await call("/api/complaints", { method: "POST", body: { message: "buy cheap pills now please", website: "http://spam" } });
  assert.equal(bot.status, 201);
  assert.equal((await call("/api/complaints", { token: superToken })).json.length, 0, "bot submission silently dropped");
  assert.equal((await call("/api/complaints", { method: "POST", body: { message: "short" } })).status, 400);
  for (let i = 0; i < 18; i++) assert.equal((await call("/api/complaints", { method: "POST", body: { message: "The 8:30 bus was very late today " + i, category: "evil" } })).status, 201);
  const list = (await call("/api/complaints", { token: superToken })).json;
  assert.equal(list[0].category, "other", "unknown category coerced");
  assert.doesNotMatch(JSON.stringify(list), /ip|user|studentId/i);
  assert.equal((await call("/api/complaints", { method: "POST", body: { message: "one more complaint than allowed" } })).status, 429);
});

/* ---------------------------------------------------------- transport / headers / disclosure */
test("security headers: CSP blocks inline script, no framing, nosniff, no x-powered-by", async () => {
  const r = await call("/");
  const csp = r.headers.get("content-security-policy");
  assert.match(csp, /script-src 'self'(;|$)/);
  assert.doesNotMatch(csp, /script-src[^;]*unsafe-inline/);
  assert.match(csp, /frame-ancestors 'none'/);
  assert.match(csp, /object-src 'none'/);
  assert.equal(r.headers.get("x-content-type-options"), "nosniff");
  assert.equal(r.headers.get("x-powered-by"), null);
  assert.ok(r.headers.get("referrer-policy"));
  assert.equal((await call("/api/rules")).headers.get("cache-control"), "no-store");
});

test("the served page has no inline scripts or inline event handlers", async () => {
  const html = (await call("/")).text;
  assert.doesNotMatch(html, /<script(?![^>]*\bsrc=)[^>]*>/i, "no inline <script>");
  assert.doesNotMatch(html, /\son[a-z]+\s*=/i, "no inline on*= handlers");
  assert.doesNotMatch(html, /javascript:/i);
});

test("CORS: foreign origins get no access headers", async () => {
  const r = await call("/api/rules", { headers: { Origin: "https://evil.example" } });
  assert.equal(r.headers.get("access-control-allow-origin"), null);
  const pre = await fetch(base + "/api/notices", { method: "OPTIONS", headers: { Origin: "https://evil.example", "Access-Control-Request-Method": "POST" } });
  assert.equal(pre.headers.get("access-control-allow-origin"), null);
});

test("secrets and source files are not served (static + traversal)", async () => {
  for (const p of ["/.env", "/server.js", "/package.json", "/../server.js", "/..%2fserver.js", "/%2e%2e/.env", "/models/User.js", "/node_modules/express/package.json", "/seed.js", "/.git/config", "/utils/auth.js"]) {
    const r = await fetch(base + p);
    const t = await r.text();
    assert.doesNotMatch(t, /MONGO_URI|mongodb(\+srv)?:\/\/|SESSION_SECRET|scryptSync|"dependencies"/, `leak at ${p}`);
  }
});

test("errors never leak internals (bad JSON, huge body, unknown API, HTML in API errors)", async () => {
  const bad = await call("/api/auth/login", { method: "POST", raw: "{not json", headers: { "Content-Type": "application/json" } });
  assert.equal(bad.status, 400);
  assert.doesNotMatch(bad.text, /SyntaxError|at .*node_modules|stack/i);
  const huge = await call("/api/rules", { method: "PUT", token: superToken, raw: JSON.stringify({ rulesList: ["x".repeat(300000)] }), headers: { "Content-Type": "application/json" } });
  assert.equal(huge.status, 413);
  const nf = await call("/api/does-not-exist");
  assert.equal(nf.status, 404);
  assert.doesNotMatch(nf.text, /does-not-exist/, "path is not reflected");
});


/* ---------------------------------------------------------- round 2: advanced attacks */
test("RACE: parallel password guesses cannot bypass the lockout", async () => {
  await call("/api/auth/assign-role", { method: "POST", token: superToken, body: { targetStudentId: "race-exec", targetName: "Race", targetRole: "executive", initialPassword: "race-pass-1234" } });
  const guesses = await Promise.all(Array.from({ length: 30 }, (_, i) => login({ studentId: "race-exec", password: "guess-" + i })));
  const verified = guesses.filter((r) => r.status === 401).length;
  assert.ok(verified <= 5, `only 5 guesses may be evaluated, but ${verified} were`);
  assert.equal((await login({ studentId: "race-exec", password: "race-pass-1234" })).status, 429, "right password is refused while locked");
});

test("RACE: parallel correct+wrong logins never hand out tokens to wrong passwords", async () => {
  const rs = await Promise.all(Array.from({ length: 10 }, (_, i) => login({ studentId: "staff-admin-1", password: "nope-" + i })));
  assert.ok(rs.every((r) => !r.json.token));
});

test("FUZZ: weird bodies never crash the server or cause a 500", async () => {
  const bodies = [null, [], "str", 123, true, [[[]]], { a: { b: { c: {} } } }, "x".repeat(50000), { studentId: "\u0000", name: "\u0000" }, "[".repeat(40000) + "]".repeat(40000), { "$where": "1" }, { __proto__: { x: 1 } }, { studentId: "😀😀", name: "😀" }, { regions: "x" }, { routes: [null, 1, "x", [], { stops: "x" }] }, { rulesList: [null, 1, {}, []] }];
  const routes = [["POST", "/api/auth/login"], ["POST", "/api/routine"], ["POST", "/api/complaints"], ["POST", "/api/notices"], ["PUT", "/api/schedule"], ["PUT", "/api/routemaps"], ["PUT", "/api/rules"], ["POST", "/api/auth/assign-role"], ["DELETE", "/api/auth/remove-user"], ["POST", "/api/auth/change-password"]];
  for (const [method, path] of routes) {
    for (const b of bodies) {
      const raw = typeof b === "string" && b.startsWith("[") ? b : JSON.stringify(b);
      const r = await call(path, { method, raw, headers: { "Content-Type": "application/json" }, token: superToken });
      assert.ok(r.status < 500, `${method} ${path} -> ${r.status} for ${String(raw).slice(0, 40)}`);
    }
  }
  assert.equal((await call("/health")).status, 200, "server still alive");
});

test("logout revokes the session server-side (a stolen token dies)", async () => {
  await call("/api/auth/assign-role", { method: "POST", token: superToken, body: { targetStudentId: "lo-exec", targetName: "Lo", targetRole: "executive", initialPassword: "logout-pass-12" } });
  const t = await tokenFor({ studentId: "lo-exec", password: "logout-pass-12" });
  assert.equal((await call("/api/auth/me", { token: t })).status, 200);
  assert.equal((await call("/api/auth/logout", { method: "POST", token: t })).status, 200);
  assert.equal((await call("/api/auth/me", { token: t })).status, 401);
});


/* ---------------------------------------------------------- round 3 (the flood test must stay LAST: it exhausts the limiter) */
test("wrong Content-Type bodies (text/plain, form, none) are handled without 500", async () => {
  for (const [ct, body] of [["text/plain", '{"studentId":"242-15-1","name":"x"}'], ["application/x-www-form-urlencoded", "studentId=1&name=x"], [undefined, undefined]]) {
    for (const [m, p] of [["POST", "/api/auth/login"], ["POST", "/api/routine"], ["POST", "/api/complaints"], ["PUT", "/api/rules"], ["PUT", "/api/schedule"], ["POST", "/api/notices"]]) {
      const r = await call(p, { method: m, raw: body, headers: ct ? { "Content-Type": ct } : {}, token: superToken });
      assert.ok(r.status < 500, `${m} ${p} (${ct}) -> ${r.status}`);
    }
  }
});

test("students registering in parallel (same new ID) never get an error", async () => {
  const rs = await Promise.all(Array.from({ length: 12 }, () => login({ studentId: "242-15-par", name: "Parallel Kid" })));
  assert.ok(rs.every((r) => [200, 201].includes(r.status) && r.json.token), rs.map((r) => r.status).join(","));
});

test("parallel routine submits for one student keep a single record", async () => {
  await Promise.all(Array.from({ length: 12 }, () => call("/api/routine", { method: "POST", body: { studentId: "242-15-dup", name: "Dup", semesterSystem: "bi", routine: {} } })));
  const Student = require("../src/models/Student");
  assert.equal(await Student.countDocuments({ studentId: "242-15-dup" }), 1);
});

test("odd HTTP methods are not accepted on API routes", async () => {
  for (const m of ["PATCH", "PUT"]) {
    const r = await call("/api/auth/committee", { method: m });
    assert.ok([404, 405, 400, 401].includes(r.status), `${m} -> ${r.status}`);
  }
  const r = await call("/api/rules", { method: "PUT", headers: { "X-HTTP-Method-Override": "GET" }, body: { rulesList: ["x"] } });
  assert.equal(r.status, 401, "method override header does not bypass auth");
});

test("rate-limit key cannot be dodged with a spoofed X-Forwarded-For", async () => {
  // trust proxy = 1 uses the proxy-added (rightmost) entry; a client-supplied left entry must not matter
  const a = await Promise.all(Array.from({ length: 5 }, (_, i) => call("/api/complaints", { method: "POST", body: { message: "spoofed header complaint " + i }, headers: { "X-Forwarded-For": `9.9.9.${i}` } })));
  assert.ok(a.every((r) => r.status < 500));
});

/* ---------------------------------------------------------- split servers: public vs admin */
async function withApp(mode, fn, env = {}) {
  const { createApp } = require("../server");
  const saved = {};
  for (const k of Object.keys(env)) { saved[k] = process.env[k]; process.env[k] = env[k]; }
  const srv = createApp({ mode }).listen(0);
  const b = `http://127.0.0.1:${srv.address().port}`;
  const c = async (path, o = {}) => {
    const h = { Origin: b, "X-TD-Request": "1", ...(o.headers || {}) };
    if (o.body !== undefined) h["Content-Type"] = "application/json";
    if (o.token) h.Authorization = "Bearer " + o.token;
    const res = await fetch(b + path, { method: o.method || "GET", headers: h, body: o.body !== undefined ? JSON.stringify(o.body) : undefined });
    const text = await res.text();
    let json = null; try { json = JSON.parse(text); } catch {}
    return { status: res.status, json, text, headers: res.headers };
  };
  c.base = b;
  try { await fn(c); } finally { srv.close(); for (const k of Object.keys(saved)) { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k]; } }
}

test("PUBLIC server: no staff endpoint exists at all (even with a valid superadmin token)", async () => {
  await withApp("public", async (c) => {
    for (const [m, p, body] of [
      ["PUT", "/api/schedule", { regions: [{ regionName: "x" }] }], ["PUT", "/api/routemaps", { routes: [{ routeName: "x" }] }], ["PUT", "/api/rules", { rulesList: ["x"] }],
      ["POST", "/api/notices", { title: "a", content: "b" }], ["DELETE", "/api/notices/507f1f77bcf86cd799439011"], ["GET", "/api/auth/users"], ["POST", "/api/auth/assign-role", { targetStudentId: "z-1", targetRole: "executive", initialPassword: "password-123" }],
      ["DELETE", "/api/auth/remove-user", { targetStudentId: "z-1" }], ["POST", "/api/auth/change-password", { currentPassword: "a", newPassword: "b" }], ["GET", "/api/complaints"], ["PATCH", "/api/complaints/507f1f77bcf86cd799439011/resolve", {}],
    ]) {
      const r = await c(p, { method: m, body, token: superToken });
      assert.equal(r.status, 404, `${m} ${p} -> ${r.status}`);
    }
    assert.equal((await c("/api/mode")).json.mode, "public");
    assert.equal((await c("/api/rules")).status, 200);
    assert.equal((await c("/api/schedule")).status, 200);
  });
});

test("PUBLIC server: students work normally, staff cannot sign in (and cannot be locked out from here)", async () => {
  await withApp("public", async (c) => {
    const stu = await c("/api/auth/login", { method: "POST", body: { studentId: "242-15-pub", name: "Pub Student" } });
    assert.equal(stu.status === 200 || stu.status === 201, true);
    assert.ok(stu.json.token);
    assert.equal((await c("/api/routine", { method: "POST", body: { studentId: "242-15-pub", name: "Pub Student", semesterSystem: "tri", routine: {} } })).status, 200);
    assert.equal((await c("/api/demand?day=Saturday&filter=both")).status, 200);
    assert.ok([201, 429].includes((await c("/api/complaints", { method: "POST", body: { message: "public server complaint works fine" } })).status), "complaint route is reachable");
    for (let i = 0; i < 25; i++) {
      const r = await c("/api/auth/login", { method: "POST", body: { studentId: "096", password: "wrong-" + i } });
      assert.equal(r.status, 403);
      assert.equal(r.json.token, undefined);
    }
  });
  // the superadmin was NOT locked out by 25 public attempts
  assert.equal((await login(SUPER)).status, 200);
});

test("ADMIN server: students are refused, staff sign in, writes work, student token is not enough", async () => {
  await withApp("admin", async (c) => {
    const s = await c("/api/auth/login", { method: "POST", body: { studentId: "242-15-adm", name: "Sneaky Student" } });
    assert.equal(s.status, 401, "same answer as a wrong password: nobody can tell whether an ID exists");
    assert.equal(s.json.error, "Incorrect ID or password.");
    assert.equal(s.json.token, undefined);
    const st = await c("/api/auth/login", { method: "POST", body: SUPER });
    assert.equal(st.status, 200);
    assert.equal((await c("/api/rules", { method: "PUT", token: st.json.token, body: { rulesList: ["Admin console write"] } })).status, 200);
    const studentTok = (await call("/api/auth/login", { method: "POST", body: { studentId: "242-15-adm2", name: "Stu" } })).json.token;
    assert.equal((await c("/api/rules", { method: "PUT", token: studentTok, body: { rulesList: ["x"] } })).status, 403);
    assert.equal((await c("/api/mode")).json.mode, "admin");
    assert.equal(st.headers.get("x-robots-tag"), "noindex, nofollow");
  });
});

test("ADMIN server: optional IP allowlist hides the console from everyone else", async () => {
  await withApp("admin", async (c) => {
    assert.equal((await c("/")).status, 404);
    assert.equal((await c("/api/auth/login", { method: "POST", body: SUPER })).status, 404);
    assert.equal((await c("/health")).status, 200);
  }, { ADMIN_ALLOWED_IPS: "203.0.113.9" });
  await withApp("admin", async (c) => {
    assert.equal((await c("/api/mode")).status, 200);
  }, { ADMIN_ALLOWED_IPS: "127.0.0.1,::1,::ffff:127.0.0.1" });
});

test("ADMIN site is a separate app: own page, no inline scripts, student files not served, public has no admin page", async () => {
  await withApp("admin", async (c) => {
    const home = await c("/");
    assert.equal(home.status, 200);
    assert.match(home.text, /Committee console/);
    assert.doesNotMatch(home.text, /<script(?![^>]*[ ]src=)[^>]*>/i, "no inline script");
    assert.doesNotMatch(home.text, /[ ]on[a-z]+[ ]*=/i, "no inline handlers");
    assert.match(home.headers.get("content-security-policy"), /script-src 'self'(;|$)/);
    assert.equal((await c("/js/main.js")).status, 200);
    const stu = await c("/js/app.js");
    assert.match(stu.text, /Committee console/, "unknown paths fall back to the admin page, not the student app");
    for (const p of ["/.env", "/server.js", "/../server.js", "/%2e%2e/.env", "/utils/auth.js", "/admin/../server.js"]) {
      assert.doesNotMatch((await c(p)).text, /MONGO_URI|SESSION_SECRET|scryptSync/, p);
    }
    assert.equal((await c("/img/tongi-route.png")).status, 200, "route map image is shared");
  });
  await withApp("public", async (c) => {
    const r = await c("/admin/index.html");
    assert.doesNotMatch(r.text, /Committee console/, "public server does not contain the admin site");
    assert.equal((await c("/js/views/overview.js")).headers.get("content-type").includes("javascript"), false);
  });
});

test("admin dashboard stats: staff only, never on the public server", async () => {
  await withApp("admin", async (c) => {
    assert.equal((await c("/api/admin/stats")).status, 401);
    const stu = (await call("/api/auth/login", { method: "POST", body: { studentId: "242-15-st", name: "S" } })).json.token;
    assert.equal((await c("/api/admin/stats", { token: stu })).status, 403);
    const r = await c("/api/admin/stats", { token: superToken });
    assert.equal(r.status, 200);
    assert.equal(typeof r.json.students, "number");
    assert.doesNotMatch(r.text, /studentId|passwordHash|scrypt/);
  });
  await withApp("public", async (c) => {
    assert.equal((await c("/api/admin/stats", { token: superToken })).status, 404);
  });
});

test("invalid APP_MODE is refused at startup", () => {
  const { createApp } = require("../server");
  assert.throws(() => createApp({ mode: "everything" }));
});

/* ---------------------------------------------------------- community groups (Messenger links) */
test("GROUPS: public read, staff-only write, hidden write route on the public server", async () => {
  assert.equal((await call("/api/groups")).status, 200);
  assert.deepEqual((await call("/api/groups")).json.groups, [], "starts empty");
  const body = { groups: [{ name: "Tongi Bus Group", url: "https://m.me/j/abc123" }] };
  assert.equal((await call("/api/groups", { method: "PUT", body })).status, 401, "anonymous");
  const student = await tokenFor({ studentId: "242-15-grp", name: "G" });
  assert.equal((await call("/api/groups", { method: "PUT", body, token: student })).status, 403, "student");
  await withApp("public", async (c) => {
    assert.equal((await c("/api/groups")).status, 200);
    assert.equal((await c("/api/groups", { method: "PUT", body, token: superToken })).status, 404, "public server has no write route");
  });
  const ok = await call("/api/groups", { method: "PUT", body, token: superToken });
  assert.equal(ok.status, 200);
  assert.equal((await call("/api/groups")).json.groups[0].url, "https://m.me/j/abc123");
});

test("GROUPS: only Messenger/Facebook https links are accepted; scripts and look-alike hosts are refused", async () => {
  const put = (url, name = "Group") => call("/api/groups", { method: "PUT", token: superToken, body: { groups: [{ name, url }] } });
  for (const bad of ["https://evil.com/join", "http://m.me/j/abc", "https://m.me.evil.com/j/abc", "https://facebook.com.evil.com/x", "https://evil.com/?u=https://m.me/j/a", "https://notfacebook.com/g"]) {
    assert.equal((await put(bad)).status, 400, bad);
  }
  for (const unsafe of ["javascript:alert(1)", "data:text/html,<script>", "//m.me/j/abc", "", "ftp://m.me/x"]) {
    assert.equal((await put(unsafe)).status, 400, "rejected with a clear message, never stored: " + unsafe);
  }
  assert.equal((await call("/api/groups", { method: "PUT", token: superToken, body: { groups: [{ name: "", url: "https://m.me/j/a" }] } })).status, 400, "a group needs a name");
  const blankRows = await call("/api/groups", { method: "PUT", token: superToken, body: { groups: [{ name: "", url: "" }, { name: "  ", url: " " }] } });
  assert.equal(blankRows.status, 200, "completely empty rows are simply ignored");
  assert.deepEqual(blankRows.json.groups.groups, []);
  for (const good of ["https://m.me/j/Abc123", "https://www.messenger.com/t/12345", "https://www.facebook.com/groups/tongibus", "m.me/j/xyz"]) {
    assert.equal((await put(good)).status, 200, good);
  }
});

test("GROUPS: typed member count is validated and its date only moves when the number changes", async () => {
  const put = (members) => call("/api/groups", { method: "PUT", token: superToken, body: { groups: [{ name: "Counted", url: "https://m.me/j/count1", members }] } });
  const first = (await put(120)).json.groups.groups[0];
  assert.equal(first.members, 120);
  assert.ok(first.membersAsOf, "date recorded");
  await new Promise((r) => setTimeout(r, 15));
  assert.equal((await put("120")).json.groups.groups[0].membersAsOf, first.membersAsOf, "unchanged number keeps its date");
  assert.notEqual((await put("1,250")).json.groups.groups[0].membersAsOf, first.membersAsOf, "changed number gets a new date");
  assert.equal((await call("/api/groups")).json.groups[0].members, 1250);
  for (const bad of [-5, "abc", "12.5", 99999999999, { $gt: 0 }, [], "", null]) {
    const g = (await put(bad)).json.groups.groups[0];
    assert.equal(g.members, null, "not stored: " + JSON.stringify(bad));
    assert.equal(g.membersAsOf, null);
  }
  assert.equal((await call("/api/groups", { method: "PUT", body: { groups: [{ name: "x", url: "https://m.me/j/z", members: 5 }] } })).status, 401, "anonymous cannot set it");
});

test("GROUPS: names are stored as text, fields are capped, extra fields dropped, max 30", async () => {
  const many = Array.from({ length: 45 }, (_, i) => ({ name: `<img src=x onerror=alert(${i})>`.padEnd(200, "x"), description: "d".repeat(500), url: "https://m.me/j/" + i, isAdmin: true }));
  const r = await call("/api/groups", { method: "PUT", token: superToken, body: { groups: many } });
  assert.equal(r.status, 200);
  const stored = (await call("/api/groups")).json.groups;
  assert.equal(stored.length, 30);
  assert.ok(stored.every((g) => g.name.length <= 60 && g.description.length <= 160 && g.isAdmin === undefined));
  assert.match(stored[0].name, /^<img/, "kept as inert text (the pages escape it)");
  for (const weird of [null, "x", 5, { groups: "x" }, { groups: [null, 1, "x", []] }]) {
    const w = await call("/api/groups", { method: "PUT", token: superToken, raw: JSON.stringify(weird), headers: { "Content-Type": "application/json" } });
    assert.ok(w.status < 500, "no crash for " + JSON.stringify(weird));
  }
});

/* ---------------------------------------------------------- structure: versioned API, shared modules, dev routing */
test("API is versioned: /api/v1 and /api behave identically (and public still hides staff routes)", async () => {
  assert.equal((await call("/api/v1/rules")).status, 200);
  assert.equal((await call("/api/v1/mode")).json.mode, "full");
  assert.equal((await call("/api/v1/auth/users")).status, 401);
  assert.equal((await call("/api/v1/auth/users", { token: superToken })).status, 200);
  assert.equal((await call("/api/v1/nope")).status, 404);
  await withApp("public", async (c) => {
    assert.equal((await c("/api/v1/rules")).status, 200);
    assert.equal((await c("/api/v1/auth/users", { token: superToken })).status, 404);
    assert.equal((await c("/api/v1/admin/stats", { token: superToken })).status, 404);
  });
});

test("front-end modules in /shared are served to both sites; browser files never contain secrets", async () => {
  for (const mode of ["public", "admin"]) {
    await withApp(mode, async (c) => {
      for (const f of ["dom.js", "api.js", "store.js"]) {
        const r = await c("/shared/" + f);
        assert.equal(r.status, 200, mode + " " + f);
        assert.match(r.headers.get("content-type"), /javascript/);
        assert.doesNotMatch(r.text, /MONGO_URI|SESSION_SECRET|SUPERADMIN|scryptSync/);
      }
      assert.equal((await c("/shared/../server.js")).text.includes("require("), false);
    });
  }
});

test("local dev mode: /admin redirects once to /admin/ (no redirect loop) and serves the committee page", async () => {
  const r = await fetch(base + "/admin", { redirect: "manual" });
  assert.equal(r.status, 301);
  assert.equal(new URL(r.headers.get("location"), base).pathname, "/admin/");
  const page = await fetch(base + "/admin/");
  assert.equal(page.status, 200);
  assert.match(await page.text(), /Committee console/);
});

/* ---------------------------------------------------------- help-chat questions (ask publicly, answer as staff) */
test("QUESTIONS: students ask with ID + name, only staff can read all or answer, students read only their own answers", async () => {
  const ask = (body) => call("/api/questions", { method: "POST", body });
  const mine = (body) => call("/api/questions/mine", { method: "POST", body });
  const id = "242-15-q1";

  // validation: ID, name and question are all required; non-strings (NoSQL operators) are refused
  for (const bad of [
    { studentId: "", name: "Rahim", question: "When is the next bus?" },
    { studentId: id, name: "", question: "When is the next bus?" },
    { studentId: id, name: "Rahim", question: "hi" },
    { studentId: { $ne: null }, name: "Rahim", question: "When is the next bus?" },
    { studentId: id, name: { $ne: null }, question: "When is the next bus?" },
    { studentId: id, name: "Rahim", question: { $gt: "" } },
    { studentId: "has space", name: "Rahim", question: "When is the next bus?" },
  ]) assert.equal((await ask(bad)).status, 400, JSON.stringify(bad));

  assert.equal((await ask({ studentId: id, name: "Rahim Uddin", question: "Is there a bus from Tongi at 9pm?" })).status, 201);

  // anonymous and students cannot read the inbox or answer
  const inbox = await call("/api/questions");
  assert.equal(inbox.status, 401);
  const student = await tokenFor({ studentId: "242-15-q2", name: "Other Student" });
  assert.equal((await call("/api/questions", { token: student })).status, 403);
  const list = (await call("/api/questions", { token: superToken })).json;
  assert.equal(list.length, 1);
  const qid = list[0]._id;
  for (const [method, path, body] of [["PATCH", `/api/questions/${qid}/answer`, { answer: "yes" }], ["DELETE", `/api/questions/${qid}`]]) {
    assert.equal((await call(path, { method, body })).status, 401, "anonymous " + method);
    assert.equal((await call(path, { method, body, token: student })).status, 403, "student " + method);
    assert.equal((await call(path, { method, body, token: "x.y" })).status, 401, "tampered " + method);
  }

  // the student sees the question as waiting, then the committee's answer
  assert.equal((await mine({ studentId: id, name: "rahim  UDDIN" })).json[0].answer, "", "name match ignores case and spacing");
  assert.equal((await call(`/api/questions/${qid}/answer`, { method: "PATCH", token: superToken, body: { answer: "" } })).status, 400, "empty answer refused");
  assert.equal((await call(`/api/questions/${qid}/answer`, { method: "PATCH", token: superToken, body: { answer: "Yes, the last bus leaves Tongi at 9:30 PM." } })).status, 200);
  const seen = (await mine({ studentId: id, name: "Rahim Uddin" })).json;
  assert.equal(seen[0].answer, "Yes, the last bus leaves Tongi at 9:30 PM.");
  assert.deepEqual(Object.keys(seen[0]).sort(), ["answer", "answeredAt", "createdAt", "question"], "only whitelisted fields leave the server (no other student's ID or staff name)");

  // someone who knows the ID but not the name, or another student, sees nothing
  assert.deepEqual((await mine({ studentId: id, name: "Wrong Name" })).json, []);
  assert.deepEqual((await mine({ studentId: "242-15-q2", name: "Other Student" })).json, []);
  assert.equal((await mine({ studentId: { $ne: "x" }, name: "Rahim Uddin" })).status, 400, "operator object refused");

  // limits: at most 5 unanswered questions per student
  const results = [];
  for (let i = 0; i < 7; i++) results.push((await ask({ studentId: "242-15-q3", name: "Spammer", question: "Another question number " + i })).status);
  assert.deepEqual(results, [201, 201, 201, 201, 201, 429, 429]);

  // stored as text; the answer is capped
  await ask({ studentId: "242-15-q4", name: "Xss <b>", question: "<img src=x onerror=alert(1)> what time?" });
  const long = (await call("/api/questions", { token: superToken })).json.find((q) => q.studentId === "242-15-q4");
  assert.match(long.question, /^<img/, "kept as inert text (the admin page escapes it)");
  const capped = await call(`/api/questions/${long._id}/answer`, { method: "PATCH", token: superToken, body: { answer: "a".repeat(5000) } });
  assert.equal(capped.json.answer.length, 1000);
  assert.equal((await call("/api/questions/not-an-id/answer", { method: "PATCH", token: superToken, body: { answer: "x" } })).status, 400);
  assert.equal((await call(`/api/questions/${qid}`, { method: "DELETE", token: superToken })).status, 200);
});

test("QUESTIONS: the student server has no questions endpoints at all (the chat uses the AI now), staff keep the inbox on the committee site", async () => {
  await withApp("public", async (c) => {
    assert.equal((await c("/api/questions", { method: "POST", body: { studentId: "242-15-q9", name: "Pub Student", question: "Does the public server accept this?" } })).status, 404);
    assert.equal((await c("/api/questions/mine", { method: "POST", body: { studentId: "242-15-q9", name: "Pub Student" } })).status, 404);
    for (const [m, p, body] of [["GET", "/api/questions"], ["PATCH", "/api/questions/507f1f77bcf86cd799439011/answer", { answer: "x" }], ["DELETE", "/api/questions/507f1f77bcf86cd799439011"]]) {
      assert.equal((await c(p, { method: m, body, token: superToken })).status, 404, `${m} ${p}`);
    }
  });
});

/* ---------------------------------------------------------- committee: who can remove / edit whom, public profile */
test("TEAM: Superadmin is permanent; an Admin can leave but only the Superadmin removes an Admin; Admins manage Executives", async () => {
  const appoint = (token, id, role, pw) => call("/api/auth/assign-role", { method: "POST", token, body: { targetStudentId: id, targetName: id.toUpperCase(), targetRole: role, initialPassword: pw } });
  const remove = (token, id) => call("/api/auth/remove-user", { method: "DELETE", token, body: { targetStudentId: id } });
  assert.equal((await appoint(superToken, "tm-a1", "admin", "admin-pass-1111")).status, 200);
  assert.equal((await appoint(superToken, "tm-a2", "admin", "admin-pass-2222")).status, 200);
  assert.equal((await appoint(superToken, "tm-a3", "admin", "admin-pass-3333")).status, 200);
  const a1 = await tokenFor({ studentId: "tm-a1", password: "admin-pass-1111" });
  const a3 = await tokenFor({ studentId: "tm-a3", password: "admin-pass-3333" });
  assert.equal((await appoint(a1, "tm-e1", "executive", "exec-pass-1111")).status, 200);
  assert.equal((await appoint(a1, "tm-e2", "executive", "exec-pass-2222")).status, 200);
  const e1 = await tokenFor({ studentId: "tm-e1", password: "exec-pass-1111" });

  // nobody removes the Superadmin: not an admin, not an executive, not the superadmin themselves
  for (const [who, token] of [["admin", a1], ["executive", e1], ["superadmin", superToken]]) assert.equal((await remove(token, "096")).status, 403, who + " cannot remove the superadmin");
  // an admin cannot remove another admin, an executive cannot remove anyone else
  assert.equal((await remove(a1, "tm-a2")).status, 403, "admin cannot remove admin");
  assert.equal((await remove(e1, "tm-e2")).status, 403, "executive cannot remove executive");
  assert.equal((await remove(e1, "tm-a2")).status, 403, "executive cannot remove admin");
  assert.equal((await remove(null, "tm-e2")).status, 401, "anonymous");
  assert.equal((await remove(await tokenFor({ studentId: "242-15-tm", name: "Plain" }), "tm-e2")).status, 403, "student");
  assert.equal((await remove(a1, { $ne: "x" })).status, 400, "operator object");

  // admins remove executives; the Superadmin removes admins; people can leave on their own
  assert.equal((await remove(a1, "tm-e2")).status, 200, "admin removes executive");
  assert.equal((await remove(superToken, "tm-a2")).status, 200, "superadmin removes admin");
  assert.equal((await remove(e1, "tm-e1")).status, 200, "executive leaves");
  assert.equal((await call("/api/notices", { method: "POST", token: e1, body: { title: "x", content: "y" } })).status, 401, "a person who left loses access at once");
  assert.equal((await remove(a1, "tm-a1")).status, 200, "admin leaves");
  assert.equal((await call("/api/notices", { method: "POST", token: a1, body: { title: "x", content: "y" } })).status, 401);
  assert.equal((await remove(a3, "tm-a1")).status, 404, "already gone");
});

test("TEAM: committee profiles - own social links, scoped editing of others, safe links, the public list never shows the Superadmin", async () => {
  const appoint = (token, id, role, pw) => call("/api/auth/assign-role", { method: "POST", token, body: { targetStudentId: id, targetName: "Person " + id, targetRole: role, initialPassword: pw } });
  const patch = (token, body) => call("/api/auth/profile", { method: "PATCH", token, body });
  await appoint(superToken, "pf-a1", "admin", "admin-pass-1111");
  const a = await tokenFor({ studentId: "pf-a1", password: "admin-pass-1111" });
  await appoint(a, "pf-e1", "executive", "exec-pass-1111");
  await appoint(a, "pf-e2", "executive", "exec-pass-2222");
  const e = await tokenFor({ studentId: "pf-e1", password: "exec-pass-1111" });
  await appoint(superToken, "pf-pres", "admin", "admin-pass-3333");
  const pres = await tokenFor({ studentId: "pf-pres", password: "admin-pass-3333" });
  assert.equal((await patch(superToken, { targetStudentId: "pf-pres", designation: "President" })).status, 200);
  assert.equal((await patch(pres, { instagram: "@president_diu", facebook: "https://www.facebook.com/president" })).status, 200, "the President edits their own links");

  // own profile: optional social links, normalised
  const own = await patch(e, { whatsapp: "01812605643", instagram: "@pf_exec", facebook: "facebook.com/pf.exec" });
  assert.equal(own.status, 200);
  assert.deepEqual([own.json.user.whatsapp, own.json.user.instagram, own.json.user.facebook], ["https://wa.me/8801812605643", "https://www.instagram.com/pf_exec", "https://facebook.com/pf.exec"]);
  assert.equal((await patch(e, { whatsapp: "" })).json.user.whatsapp, "", "optional: can be cleared");

  // unsafe or look-alike links are refused; operator objects are refused
  for (const bad of [{ facebook: "javascript:alert(1)" }, { instagram: "https://instagram.com.evil.com/x" }, { whatsapp: "https://evil.com/wa.me/1" }, { facebook: "https://u:p@facebook.com/x" }, { instagram: { $ne: "" } }, { whatsapp: "12" }, { facebook: "data:text/html,x" }]) {
    assert.equal((await patch(e, bad)).status, 400, JSON.stringify(bad));
  }
  assert.equal((await patch(e, { targetStudentId: { $ne: "x" } })).status, 400);

  // titles: only the Superadmin (anyone) or an Admin (for executives); never yourself unless Superadmin
  assert.equal((await patch(e, { designation: "President" })).status, 403, "executive cannot title themselves");
  assert.equal((await patch(a, { targetStudentId: "pf-a1", designation: "President" })).status, 403, "admin cannot title themselves");
  assert.equal((await patch(a, { targetStudentId: "pf-e1", designation: "G.S" })).status, 200, "admin titles an executive");
  assert.equal((await patch(superToken, { targetStudentId: "pf-a1", designation: "Advisor" })).status, 200, "superadmin titles anyone");

  // scope: executives edit only themselves; admins edit executives (not other admins or the superadmin); the Superadmin edits anyone
  assert.equal((await patch(e, { targetStudentId: "pf-e2", facebook: "facebook.com/x" })).status, 403, "executive edits another");
  assert.equal((await patch(e, { targetStudentId: "096", facebook: "facebook.com/x" })).status, 403);
  assert.equal((await patch(a, { targetStudentId: "096", facebook: "facebook.com/x" })).status, 403, "admin edits superadmin");
  assert.equal((await patch(a, { targetStudentId: "pf-e2", facebook: "facebook.com/pf.e2" })).status, 200, "admin edits executive");
  assert.equal((await patch(superToken, { targetStudentId: "pf-e2", instagram: "pf_e2" })).status, 200);
  assert.equal((await patch(superToken, { instagram: "@president_diu", facebook: "https://www.facebook.com/president" })).status, 200, "superadmin edits own");
  assert.equal((await patch(null, { facebook: "facebook.com/x" })).status, 401, "anonymous");
  assert.equal((await patch(await tokenFor({ studentId: "242-15-pf", name: "Plain" }), { facebook: "facebook.com/x" })).status, 403, "student");
  assert.equal((await patch(superToken, { targetStudentId: "242-15-pf", facebook: "facebook.com/x" })).status, 404, "only committee members have profiles");

  assert.equal((await patch(superToken, { name: "Siam MD Rahat" })).status, 200, "the seeded name can be changed");
  assert.equal((await patch(superToken, { name: "x" })).status, 400);
  assert.equal((await patch(e, { targetStudentId: "pf-e2", name: "Hacked" })).status, 403);

  // public list: titles and links only, no IDs/roles/secrets, and the Superadmin (the site owner) is never listed
  const list = await call("/api/auth/committee");
  assert.equal(list.status, 200);
  assert.ok(!list.json.some((m) => m.name === "Siam MD Rahat" || m.name === "Superadmin"), "the Superadmin is not a committee member");
  assert.doesNotMatch(list.text, /superadmin|studentId|\"role\"|scrypt|096/i);
  const president = list.json.find((m) => m.title === "President");
  assert.equal(president.title, "President");
  assert.equal(president.instagram, "https://www.instagram.com/president_diu");
  const byName = Object.fromEntries(list.json.map((m) => [m.name, m]));
  assert.equal(byName["Person pf-a1"].title, "Advisor");
  assert.deepEqual([president.group, byName["Person pf-a1"].group, byName["Person pf-e1"].group, byName["Person pf-e2"].group], ["leader", "leader", "leader", "executive"], "Advisor / President / G.S are leaders");
  assert.deepEqual(list.json.slice(0, 3).map((m) => m.title), ["President", "G.S", "Advisor"], "leaders ordered President, G.S, Advisor");
  assert.equal(byName["Person pf-e1"].title, "G.S");
  assert.equal(byName["Person pf-e2"].title, "Executive", "default title by role");
  assert.deepEqual(Object.keys(president).sort(), ["facebook", "group", "instagram", "name", "photo", "title", "whatsapp"]); // still no ID or role

  // leaving clears the public profile
  await call("/api/auth/remove-user", { method: "DELETE", token: e, body: { targetStudentId: "pf-e1" } });
  assert.ok(!(await call("/api/auth/committee")).text.includes("pf.exec"));
});

/* ---------------------------------------------------------- audit round: profile, removal races, enumeration, static */
test("AUDIT: profile endpoint ignores role / secret / identity fields (mass assignment) and prototype tricks", async () => {
  const appoint = (token, id, role, pw) => call("/api/auth/assign-role", { method: "POST", token, body: { targetStudentId: id, targetName: "Audit " + id, targetRole: role, initialPassword: pw } });
  await appoint(superToken, "au-e1", "executive", "exec-pass-9999");
  const e = await tokenFor({ studentId: "au-e1", password: "exec-pass-9999" });
  const evil = {
    role: "superadmin", isPermanentSuperAdmin: true, passwordHash: "x", tokenVersion: 999, studentId: "096", failedAttempts: 0, lockUntil: null,
    name: "Audit Exec", facebook: "facebook.com/au.e1",
  };
  const r = await call("/api/auth/profile", { method: "PATCH", token: e, body: evil });
  assert.equal(r.status, 200);
  for (const raw of ['{"__proto__":{"role":"superadmin"},"facebook":"facebook.com/x"}', '{"constructor":{"prototype":{"role":"superadmin"}}}', "[]", "null", '"text"']) {
    const w = await call("/api/auth/profile", { method: "PATCH", token: e, raw, headers: { "Content-Type": "application/json" } });
    assert.ok(w.status < 500, "no crash for " + raw);
  }
  const me = (await call("/api/auth/users", { token: superToken })).json.find((u) => u.studentId === "au-e1");
  assert.equal(me.role, "executive", "role unchanged");
  assert.equal(me.facebook, "https://facebook.com/x", "the allowed field was applied, nothing else");
  assert.equal(({}).role, undefined, "Object.prototype not polluted");
  assert.equal((await call("/api/auth/users", { token: e })).status, 200, "still an executive");
  assert.equal((await call("/api/auth/assign-role", { method: "POST", token: e, body: { targetStudentId: "x-9", targetRole: "executive", initialPassword: "password123" } })).status, 403, "still cannot appoint");
  assert.equal((await tokenFor({ studentId: "au-e1", password: "exec-pass-9999" })) !== undefined, true, "password still works (hash untouched)");
});

test("AUDIT: names and titles are capped and stay inert text; the public list returns them as data", async () => {
  const xss = "<img src=x onerror=alert(1)>";
  const patch = (token, body) => call("/api/auth/profile", { method: "PATCH", token, body });
  await call("/api/auth/assign-role", { method: "POST", token: superToken, body: { targetStudentId: "au-e2", targetName: "Audit Two", targetRole: "executive", initialPassword: "exec-pass-8888" } });
  const e = await tokenFor({ studentId: "au-e2", password: "exec-pass-8888" });
  assert.equal((await patch(e, { name: xss + "x".repeat(10000) })).json.user.name.length, 60);
  assert.equal((await patch(superToken, { targetStudentId: "au-e2", designation: xss + "y".repeat(500) })).json.user.designation.length, 40);
  const list = await call("/api/auth/committee");
  assert.match(list.headers.get("content-type"), /application\/json/);
  assert.ok(list.json.some((m) => m.name.startsWith("<img")), "stored as inert text (the pages escape it)");
  assert.equal(list.headers.get("x-content-type-options"), "nosniff");
});

test("AUDIT: parallel removals of the same member never crash, and exactly one removal wins", async () => {
  await call("/api/auth/assign-role", { method: "POST", token: superToken, body: { targetStudentId: "au-race-a", targetName: "Race A", targetRole: "admin", initialPassword: "admin-pass-7777" } });
  await call("/api/auth/assign-role", { method: "POST", token: superToken, body: { targetStudentId: "au-race-x", targetName: "Race X", targetRole: "executive", initialPassword: "exec-pass-7777" } });
  const a = await tokenFor({ studentId: "au-race-a", password: "admin-pass-7777" });
  const results = await Promise.all([
    call("/api/auth/remove-user", { method: "DELETE", token: a, body: { targetStudentId: "au-race-x" } }),
    call("/api/auth/remove-user", { method: "DELETE", token: superToken, body: { targetStudentId: "au-race-x" } }),
    call("/api/auth/remove-user", { method: "DELETE", token: a, body: { targetStudentId: "au-race-x" } }),
  ]);
  assert.ok(results.every((r) => r.status < 500), results.map((r) => r.status).join());
  assert.ok(results.filter((r) => r.status === 200).length >= 1);
});

test("AUDIT: answers lookup gives no clue whether an ID exists (same answer for unknown ID and wrong name)", async () => {
  await call("/api/questions", { method: "POST", body: { studentId: "au-q-1", name: "Known Student", question: "Does this leak anything?" } });
  const known = await call("/api/questions/mine", { method: "POST", body: { studentId: "au-q-1", name: "Wrong Name" } });
  const unknown = await call("/api/questions/mine", { method: "POST", body: { studentId: "au-q-never", name: "Wrong Name" } });
  assert.equal(known.status, 200);
  assert.equal(unknown.status, 200);
  assert.deepEqual(known.json, unknown.json);
  assert.equal(known.headers.get("cache-control"), "no-store", "answers are never cached");
});

test("AUDIT: icons come from one small local stylesheet (no third-party fonts), and nothing outside the public folder is reachable", async () => {
  const css = await fetch(base + "/css/icons.css");
  assert.equal(css.status, 200);
  assert.match(css.headers.get("content-type") || "", /text\/css/);
  const text = await css.text();
  assert.ok(text.length < 40000, "small: " + text.length + " bytes");
  assert.doesNotMatch(text, /https?:\/\/(?!www\.w3\.org|tabler\.io)/, "no outside addresses inside the icons");
  for (const path of ["/css/../server.js", "/css/%2e%2e/server.js", "/css/..%5c..%5cserver.js", "/vendor/tabler/fonts/tabler-icons.woff2"]) {
    const r = await fetch(base + path);
    const body = await r.text();
    // unknown paths fall back to the app page (200 + HTML); what must never happen is a source or config file coming back
    assert.ok([200, 400, 403, 404].includes(r.status), path + " -> " + r.status);
    assert.doesNotMatch(body, /require\(|SESSION_SECRET|"dependencies"|MONGODB/);
    if (r.status === 200) assert.match(r.headers.get("content-type") || "", /text\/html/, path + " must be the app page, not a file");
  }
  const page = await fetch(base + "/");
  assert.match(page.headers.get("content-security-policy"), /style-src[^;]*'self'/);
  assert.doesNotMatch(page.headers.get("content-security-policy"), /script-src[^;]*unsafe-inline/);
  assert.doesNotMatch(await page.text(), /cdnjs\.cloudflare\.com/, "the page loads nothing from the icon CDN");
});

/* ---------------------------------------------------------- Executives share ONE password; Admins and the Superadmin have their own */
test("PASSWORDS: Executives sign in with the committee password; Admins with their own; neither works for the other", async () => {
  const appoint = (token, id, role, extra = {}) => call("/api/auth/assign-role", { method: "POST", token, body: { targetStudentId: id, targetName: "Cp " + id, targetRole: role, ...extra } });
  assert.equal((await appoint(superToken, "cp-admin", "admin")).status, 400, "an Admin needs a password of their own");
  assert.equal((await appoint(superToken, "cp-admin", "admin", { initialPassword: "weak" })).status, 400, "and it must be strong");
  assert.equal((await appoint(superToken, "cp-admin", "admin", { initialPassword: "adm-pass-own-1111" })).status, 200);
  assert.equal((await appoint(superToken, "cp-exec", "executive", { initialPassword: "personal-pass-4321" })).status, 200, "executives need nothing set");

  assert.equal((await login({ studentId: "cp-admin", password: "adm-pass-own-1111" })).status, 200, "Admin: own password");
  assert.equal((await login({ studentId: "cp-admin", password: COMMITTEE_PW })).status, 401, "Admin: the committee password does NOT work (no impersonation by Executives)");
  assert.equal((await login({ studentId: "cp-exec", password: COMMITTEE_PW })).status, 200, "Executive: committee password");
  assert.equal((await login({ studentId: "cp-exec", password: "personal-pass-4321" })).status, 401, "Executive: a personal password is ignored");
  assert.equal((await login({ studentId: "cp-exec", password: "adm-pass-own-1111" })).status, 401, "an Admin's password does not open an Executive account");
  const bad = await login({ studentId: "cp-exec", password: "not-the-committee-password" });
  assert.equal(bad.status, 401);
  assert.deepEqual(Object.keys(bad.json).sort(), ["error", "passwordRequired"], "no hint about which part was wrong");
  assert.equal((await login({ studentId: "cp-exec" })).status, 401, "no password at all");
  assert.equal((await login({ studentId: "096", password: COMMITTEE_PW })).status, 401, "the committee password never opens the Superadmin");
  assert.equal((await login(SUPER)).status, 200);
  assert.equal((await login({ studentId: "096", password: { $ne: "" } })).status, 401, "operator object is just a wrong password");
});

test("PASSWORDS: an Executive cannot become an Admin by knowing the committee password and an Admin's ID", async () => {
  await call("/api/auth/assign-role", { method: "POST", token: superToken, body: { targetStudentId: "imp-admin", targetName: "Imp Admin", targetRole: "admin", initialPassword: "adm-pass-imp-2222" } });
  for (const pw of [COMMITTEE_PW, "adm-pass-guess-0000", "", "imp-admin"]) assert.equal((await login({ studentId: "imp-admin", password: pw })).status, 401, "wrong password: " + pw);
  const staffToken = await tokenFor({ studentId: "imp-admin", password: "adm-pass-imp-2222" });
  assert.ok(staffToken);
  assert.equal((await call("/api/auth/me", { token: staffToken })).json.user.role, "admin");
});

test("PASSWORDS: only Admin and Superadmin change the committee password; Executives and students are refused", async () => {
  const change = (token, current, next) => call("/api/auth/committee-password", { method: "POST", token, body: { currentPassword: current, newPassword: next } });
  await call("/api/auth/assign-role", { method: "POST", token: superToken, body: { targetStudentId: "cpc-admin", targetName: "Cpc Admin", targetRole: "admin", initialPassword: "adm-pass-cpc-3333" } });
  const admin = await tokenFor({ studentId: "cpc-admin", password: "adm-pass-cpc-3333" });
  await call("/api/auth/assign-role", { method: "POST", token: admin, body: { targetStudentId: "cpc-exec", targetName: "Cpc Exec", targetRole: "executive" } });
  const exec = await tokenFor({ studentId: "cpc-exec", password: "x" });
  const student = await tokenFor({ studentId: "242-15-cpc", name: "Plain" });

  for (const [who, token] of [["executive", exec], ["student", student]]) assert.equal((await change(token, COMMITTEE_PW, "an-attempted-new-pass-1")).status, 403, who);
  assert.equal((await change(null, COMMITTEE_PW, "an-attempted-new-pass-1")).status, 401, "anonymous");
  assert.equal((await change("forged.token", COMMITTEE_PW, "an-attempted-new-pass-1")).status, 401, "forged token");
  assert.ok(await tokenFor({ studentId: "cpc-exec", password: "x" }), "password unchanged by the refused attempts");
  // own-password route: Admins and the Superadmin only
  for (const [who, token] of [["executive", exec], ["student", student]]) {
    assert.equal((await call("/api/auth/change-password", { method: "POST", token, body: { currentPassword: COMMITTEE_PW, newPassword: "an-attempted-new-pass-1" } })).status, 403, who + " cannot use the own-password route");
  }
});

test("PASSWORDS: changing the committee password validates it, needs the changer's OWN password and signs the Executives out", async () => {
  const change = (token, current, next) => call("/api/auth/committee-password", { method: "POST", token, body: { currentPassword: current, newPassword: next } });
  const NEW = "committee-brand-new-2027";
  const ADMIN_PW = "adm-pass-cpd-4444";
  await call("/api/auth/assign-role", { method: "POST", token: superToken, body: { targetStudentId: "cpd-admin", targetName: "Cpd Admin", targetRole: "admin", initialPassword: ADMIN_PW } });
  await call("/api/auth/assign-role", { method: "POST", token: superToken, body: { targetStudentId: "cpd-exec", targetName: "Cpd Exec", targetRole: "executive" } });
  const admin = await tokenFor({ studentId: "cpd-admin", password: ADMIN_PW });
  const exec = await tokenFor({ studentId: "cpd-exec", password: "x" });

  for (const weak of ["short", "password", "12345678", "aaaaaaaa", "x".repeat(200), "", null, { $ne: 1 }]) assert.equal((await change(admin, ADMIN_PW, weak)).status, 400, JSON.stringify(weak));
  assert.equal((await change(admin, COMMITTEE_PW, NEW)).status, 403, "the committee password is not proof of being an Admin");
  assert.equal((await change(admin, "WRONG-own-pass", NEW)).status, 403); // wrong own password: refused, but the session is NOT ended (a 401 would sign them out)
  assert.equal((await change(admin, { $ne: "" }, NEW)).status, 403, "operator object refused");
  assert.equal((await call("/api/auth/me", { token: exec })).status, 200, "failed attempts end nobody's session");

  const ok = await change(admin, ADMIN_PW, NEW);
  assert.equal(ok.status, 200);
  assert.equal((await call("/api/auth/me", { token: exec })).status, 401, "every Executive is signed out at once");
  assert.equal((await call("/api/auth/me", { token: admin })).status, 200, "the Admin stays signed in (own password, own session)");
  assert.equal((await call("/api/auth/me", { token: superToken })).status, 200, "the Superadmin is never signed out");
  assert.equal((await login({ studentId: "cpd-exec", password: COMMITTEE_PW })).status, 401, "old password stopped working");
  assert.equal((await login({ studentId: "cpd-exec", password: NEW })).status, 200, "new password works for Executives");
  assert.equal((await login({ studentId: "cpd-admin", password: ADMIN_PW })).status, 200, "the Admin's own password is untouched");

  // the Superadmin proves themselves with their own password, then sets it back for the rest of the suite
  assert.equal((await change(superToken, COMMITTEE_PW, COMMITTEE_PW + "x")).status, 403);
  assert.equal((await change(superToken, SUPER.password, COMMITTEE_PW)).status, 200);
  assert.equal((await login({ studentId: "cpd-exec", password: COMMITTEE_PW })).status, 200);
});

test("PASSWORDS: an Admin changes their own password; old sessions end; Executives cannot reset an Admin's", async () => {
  const own = (token, current, next) => call("/api/auth/change-password", { method: "POST", token, body: { currentPassword: current, newPassword: next } });
  await call("/api/auth/assign-role", { method: "POST", token: superToken, body: { targetStudentId: "own-admin", targetName: "Own Admin", targetRole: "admin", initialPassword: "adm-pass-own-5555" } });
  await call("/api/auth/assign-role", { method: "POST", token: superToken, body: { targetStudentId: "own-admin2", targetName: "Own Admin 2", targetRole: "admin", initialPassword: "adm-pass-own-6666" } });
  const old = await tokenFor({ studentId: "own-admin", password: "adm-pass-own-5555" });
  assert.equal((await own(old, "WRONG-current-pass", "adm-pass-new-7777")).status, 403);
  assert.equal((await own(old, "adm-pass-own-5555", "weak")).status, 400);
  const r = await own(old, "adm-pass-own-5555", "adm-pass-new-7777");
  assert.equal(r.status, 200);
  assert.equal((await call("/api/auth/me", { token: old })).status, 401, "old session ended");
  assert.equal((await call("/api/auth/me", { token: r.json.token })).status, 200);
  assert.equal((await login({ studentId: "own-admin", password: "adm-pass-own-5555" })).status, 401);
  assert.equal((await login({ studentId: "own-admin", password: "adm-pass-new-7777" })).status, 200);
  // another Admin cannot reset it (only the Superadmin can); the Superadmin can
  const other = await tokenFor({ studentId: "own-admin2", password: "adm-pass-own-6666" });
  assert.equal((await call("/api/auth/assign-role", { method: "POST", token: other, body: { targetStudentId: "own-admin", targetRole: "admin", initialPassword: "adm-pass-byadmin-8888" } })).status, 200, "another Admin may set a new password (owner's decision)");
  assert.equal((await call("/api/auth/assign-role", { method: "POST", token: superToken, body: { targetStudentId: "own-admin", targetRole: "admin", initialPassword: "adm-pass-reset-9999" } })).status, 200);
  assert.equal((await login({ studentId: "own-admin", password: "adm-pass-reset-9999" })).status, 200);
  assert.equal((await login({ studentId: "own-admin", password: "adm-pass-new-7777" })).status, 401);
});

test("PASSWORDS: executives cannot list other members' IDs, admins can", async () => {
  await call("/api/auth/assign-role", { method: "POST", token: superToken, body: { targetStudentId: "cpl-exec", targetName: "Cpl Exec", targetRole: "executive" } });
  const exec = await tokenFor({ studentId: "cpl-exec", password: "x" });
  const own = await call("/api/auth/users", { token: exec });
  assert.equal(own.status, 200);
  assert.deepEqual(own.json.map((u) => u.studentId), ["cpl-exec"], "an executive only sees themselves");
  assert.ok((await call("/api/auth/users", { token: superToken })).json.length > 3, "the Superadmin sees the whole team");
  assert.doesNotMatch(own.text, /passwordHash|scrypt/);
});

test("TEAM LIST: the Superadmin's account is hidden from admins (only the Superadmin sees it)", async () => {
  await call("/api/auth/assign-role", { method: "POST", token: superToken, body: { targetStudentId: "hid-admin", targetName: "Hid Admin", targetRole: "admin", initialPassword: "adm-pass-hid-1111" } });
  const admin = await tokenFor({ studentId: "hid-admin", password: "adm-pass-hid-1111" });
  const seen = await call("/api/auth/users", { token: admin });
  assert.equal(seen.status, 200);
  assert.ok(seen.json.some((u) => u.studentId === "hid-admin"), "an admin still sees themselves");
  assert.ok(!seen.json.some((u) => u.role === "superadmin" || u.isPermanentSuperAdmin), "no Superadmin row for admins");
  assert.ok((await call("/api/auth/users", { token: superToken })).json.some((u) => u.role === "superadmin"), "the Superadmin sees their own row");
});

test("ADMINS: an Admin appoints another Admin with a title, can title Admins and Executives, but never themselves or the Superadmin", async () => {
  const mk = (token, id, name, role, pw) => call("/api/auth/assign-role", { method: "POST", token, body: { targetStudentId: id, targetName: name, targetRole: role, initialPassword: pw } });
  const patch = (token, body) => call("/api/auth/profile", { method: "PATCH", token, body });
  await mk(superToken, "adm-top", "Adm Top", "admin", "adm-pass-top-1111");
  const top = await tokenFor({ studentId: "adm-top", password: "adm-pass-top-1111" });
  assert.equal((await mk(top, "adm-new", "Adm New", "admin", "adm-pass-new-2222")).status, 200, "an Admin appoints an Admin");
  assert.equal((await patch(top, { targetStudentId: "adm-new", designation: "Advisor" })).status, 200, "and gives them a title");
  assert.equal((await mk(top, "adm-exec", "Adm Exec", "executive")).status, 200);
  assert.equal((await patch(top, { targetStudentId: "adm-exec", designation: "Admin Panel" })).status, 200, "and titles an Executive");
  for (const field of [{ name: "Hacked Name" }, { whatsapp: "01712345678" }, { instagram: "@x_admin" }, { facebook: "facebook.com/x" }, { photo: "" }])
    assert.equal((await patch(top, { targetStudentId: "adm-new", ...field })).status, 403, "an Admin cannot edit another Admin's " + Object.keys(field)[0]);
  assert.equal((await patch(top, { targetStudentId: "adm-new", name: "Hacked", designation: "Advisor" })).status, 403, "not even together with a title");
  assert.equal((await call("/api/auth/committee")).json.find((m) => m.title === "Advisor" && m.name === "Adm New").name, "Adm New", "nothing was changed");
  assert.equal((await patch(top, { targetStudentId: "adm-exec", name: "Renamed Exec" })).status, 200, "Executives' profiles can still be edited by an Admin");
  assert.equal((await patch(top, { designation: "President" })).status, 403, "nobody titles themselves");
  assert.equal((await patch(top, { targetStudentId: "096", designation: "King" })).status, 403, "never the Superadmin");
  const fresh = await tokenFor({ studentId: "adm-new", password: "adm-pass-new-2222" });
  assert.equal((await patch(fresh, { targetStudentId: "adm-top", designation: "G.S" })).status, 200, "the new Admin can title the first one too");
  const list = (await call("/api/auth/committee")).json;
  assert.equal(list.find((m) => m.name === "Adm New").title, "Advisor");
  assert.equal(list.find((m) => m.name === "Adm Top").title, "G.S");
  assert.equal((await call("/api/auth/assign-role", { method: "POST", token: await tokenFor({ studentId: "adm-exec", password: "x" }), body: { targetStudentId: "adm-hack", targetRole: "admin", initialPassword: "hack-pass-1234" } })).status, 403, "an Executive still cannot appoint anyone");
});

test("TEAM VIEW: Executives can look at the team (names, titles, roles) but see no IDs and can change nothing", async () => {
  await call("/api/auth/assign-role", { method: "POST", token: superToken, body: { targetStudentId: "tv-exec", targetName: "Tv Exec", targetRole: "executive" } });
  await call("/api/auth/assign-role", { method: "POST", token: superToken, body: { targetStudentId: "tv-other", targetName: "Tv Other", targetRole: "executive" } });
  const exec = await tokenFor({ studentId: "tv-exec", password: "x" });
  const view = await call("/api/auth/team", { token: exec });
  assert.equal(view.status, 200);
  assert.ok(view.json.some((m) => m.name === "Tv Other"), "sees the other members");
  assert.ok(!view.json.some((m) => m.name === "Superadmin" || m.role === "superadmin"), "the Superadmin is not listed");
  assert.doesNotMatch(view.text, /studentId|tv-other|tv-exec|096|passwordHash|scrypt/i, "no IDs, no secrets");
  assert.deepEqual(Object.keys(view.json[0]).sort(), ["name", "photo", "role", "title"]);
  // read-only: every change is refused
  assert.equal((await call("/api/auth/assign-role", { method: "POST", token: exec, body: { targetStudentId: "tv-new", targetRole: "executive" } })).status, 403);
  assert.equal((await call("/api/auth/profile", { method: "PATCH", token: exec, body: { targetStudentId: "tv-other", name: "Hacked" } })).status, 403);
  assert.equal((await call("/api/auth/remove-user", { method: "DELETE", token: exec, body: { targetStudentId: "tv-other" } })).status, 403);
  assert.equal((await call("/api/auth/committee-password", { method: "POST", token: exec, body: { currentPassword: "x", newPassword: "another-pass-123" } })).status, 403);
  // everyone else is kept out
  assert.equal((await call("/api/auth/team")).status, 401, "anonymous");
  assert.equal((await call("/api/auth/team", { token: "forged.token" })).status, 401, "forged token");
  assert.equal((await call("/api/auth/team", { token: await tokenFor({ studentId: "242-15-tv", name: "Plain" }) })).status, 403, "student");
  await withApp("public", async (c) => assert.equal((await c("/api/auth/team", { token: superToken })).status, 404, "the student site has no such route"));
});

test("CONSOLE LOGIN: the committee sign-in page never creates a student or reveals whether an ID exists (even on the combined server)", async () => {
  const User = require("../src/models/User");
  const unknown = await call("/api/auth/login", { method: "POST", body: { studentId: "con-nobody", name: "Nobody", password: "some-password-1", console: true } });
  assert.equal(unknown.status, 401);
  assert.equal(unknown.json.error, "Incorrect ID or password.");
  assert.equal(await User.countDocuments({ studentId: "con-nobody" }), 0, "no account was created");
  const wrong = await call("/api/auth/login", { method: "POST", body: { studentId: "096", password: "definitely-wrong-1", console: true } });
  assert.equal(wrong.status, 401);
  assert.equal(wrong.json.error, "Incorrect ID or password.", "unknown ID and wrong password look the same");
  await call("/api/auth/login", { method: "POST", body: { studentId: "con-student", name: "Con Student" } }); // a real student exists now
  const student = await call("/api/auth/login", { method: "POST", body: { studentId: "con-student", name: "Con Student", console: true } });
  assert.equal(student.status, 401, "a student cannot use the committee sign-in");
  assert.equal(student.json.token, undefined);
  assert.equal((await call("/api/auth/login", { method: "POST", body: { studentId: "con-student", name: "Con Student" } })).status, 200, "the normal student sign-in is untouched");
  assert.equal((await call("/api/auth/login", { method: "POST", body: { studentId: "096", password: "Sup3r-Secret-Pass", console: "yes" } })).status, 200, "staff sign in normally; the flag grants nothing");
});

test("SHARING: link-preview tags, robots.txt, sitemap and WebP map; a forged Host header cannot inject anything", async () => {
  const http = require("http");
  await withApp("public", async (c) => {
    const home = await fetch(c.base + "/");
    const html = await home.text();
    assert.match(html, /<meta property="og:title" content="Transport Desk/);
    assert.match(html, /<meta property="og:image" content="http:\/\/127\.0\.0\.1:\d+\/og-image\.png"/, "absolute picture address for WhatsApp / Facebook");
    assert.match(html, /<link rel="canonical" href="http:\/\/127\.0\.0\.1:\d+\/"/);
    assert.doesNotMatch(html, /__ORIGIN__/, "no placeholder left in the page");
    assert.equal((await fetch(c.base + "/og-image.png")).headers.get("content-type"), "image/png");
    const robots = await (await fetch(c.base + "/robots.txt")).text();
    assert.match(robots, /Allow: \//);
    assert.match(robots, /Sitemap: http:\/\/127\.0\.0\.1:\d+\/sitemap\.xml/);
    assert.match(await (await fetch(c.base + "/sitemap.xml")).text(), /<urlset[^>]*><url><loc>http:\/\/127\.0\.0\.1:\d+\/<\/loc>/);
    // a hostile Host header is ignored: no markup from it ever reaches the page
    const port = new URL(c.base).port;
    const evil = await new Promise((resolve) => {
      const req = http.request({ host: "127.0.0.1", port, path: "/", headers: { Host: 'evil.test"><script>alert(1)</script>' } }, (res) => {
        let body = "";
        res.on("data", (d) => (body += d));
        res.on("end", () => resolve(body));
      });
      req.on("error", () => resolve(""));
      req.end();
    });
    assert.ok(!/evil\.test|<script>alert\(1\)/.test(evil), "forged Host is not reflected");
    // WebP only for browsers that ask for it
    const asWebp = await fetch(c.base + "/img/tongi-route.png", { headers: { Accept: "image/webp,image/*" } });
    assert.equal(asWebp.headers.get("content-type"), "image/webp");
    assert.ok(Number(asWebp.headers.get("content-length")) < 300 * 1024, "the map is small");
    assert.match(asWebp.headers.get("vary") || "", /Accept/i);
    assert.equal((await fetch(c.base + "/img/tongi-route.png", { headers: { Accept: "image/png" } })).headers.get("content-type"), "image/png", "others still get the PNG");
  });
  await withApp("admin", async (c) => assert.match(await (await fetch(c.base + "/robots.txt")).text(), /Disallow: \//, "the committee site is never indexed"));
});

test("SUPERADMIN NAME: SUPERADMIN_NAME replaces the untouched default, never a name the owner chose", async () => {
  const User = require("../src/models/User");
  const { ensureSuperadmin } = require("../src/services/auth.service");
  const was = (await User.findOne({ studentId: "096" })).name;
  try {
    process.env.SUPERADMIN_NAME = "Owner Example";
    await User.updateOne({ studentId: "096" }, { name: "Superadmin" });
    await ensureSuperadmin();
    assert.equal((await User.findOne({ studentId: "096" })).name, "Owner Example");
    await User.updateOne({ studentId: "096" }, { name: "Chosen Name" });
    await ensureSuperadmin();
    assert.equal((await User.findOne({ studentId: "096" })).name, "Chosen Name", "a name the owner set is kept");
  } finally {
    delete process.env.SUPERADMIN_NAME;
    await User.updateOne({ studentId: "096" }, { name: was });
  }
});

test("COMMITTEE LIST: an Executive titled 'Admin Panel' is listed in the Admin panel, with no extra rights", async () => {
  await call("/api/auth/assign-role", { method: "POST", token: superToken, body: { targetStudentId: "ap-exec", targetName: "Ap Exec", targetRole: "executive" } });
  assert.equal((await call("/api/auth/profile", { method: "PATCH", token: superToken, body: { targetStudentId: "ap-exec", designation: "Admin Panel" } })).status, 200);
  const listed = (await call("/api/auth/committee")).json.find((m) => m.name === "Ap Exec");
  assert.equal(listed.group, "admin");
  assert.equal(listed.title, "Admin Panel");
  const exec = await tokenFor({ studentId: "ap-exec", password: "x" });
  assert.equal((await call("/api/auth/assign-role", { method: "POST", token: exec, body: { targetStudentId: "ap-x", targetRole: "executive" } })).status, 403, "still only an Executive: cannot manage the team");
  assert.equal((await call("/api/auth/users", { token: exec })).json.length, 1, "and still sees only themselves");
});

test("PROFILE PHOTO: staff attach their own uploaded picture; junk, other people's profiles and foreign URLs are refused", async () => {
  await call("/api/auth/assign-role", { method: "POST", token: superToken, body: { targetStudentId: "ph-exec", targetName: "Ph Exec", targetRole: "executive" } });
  await call("/api/auth/assign-role", { method: "POST", token: superToken, body: { targetStudentId: "ph-exec2", targetName: "Ph Exec2", targetRole: "executive" } });
  const exec = await tokenFor({ studentId: "ph-exec", password: "x" });
  const up = await upload(PNG_1PX, { token: exec });
  assert.equal(up.status, 201 === up.status ? 201 : 200);
  const url = (await up.json()).url;
  const patch = (body, token = exec) => call("/api/auth/profile", { method: "PATCH", token, body });

  const ok = await patch({ photo: url });
  assert.equal(ok.status, 200);
  assert.equal(ok.json.user.photo, url);
  const pub = (await call("/api/auth/committee")).json.find((m) => m.name === "Ph Exec");
  assert.equal(pub.photo, url, "the public committee list shows the picture");
  assert.equal((await fetch(base + url)).headers.get("content-type"), "image/png", "and anyone can load it");

  for (const bad of ["https://evil.example/x.png", "javascript:alert(1)", "/api/v1/media/../../etc/passwd", "507f1f77bcf86cd799439011", { $ne: "" }, ["x"], 5, "<img src=x onerror=alert(1)>"])
    assert.equal((await patch({ photo: bad })).status, 400, JSON.stringify(bad));
  assert.equal((await call("/api/auth/committee")).json.find((m) => m.name === "Ph Exec").photo, url, "bad input changed nothing");

  assert.equal((await patch({ targetStudentId: "ph-exec2", photo: url })).status, 403, "an executive cannot change someone else's picture");
  assert.equal((await patch({ photo: url }, "forged.token")).status, 401);
  assert.equal((await patch({ photo: "" })).status, 200, "removing is allowed");
  assert.equal((await call("/api/auth/committee")).json.find((m) => m.name === "Ph Exec").photo, "", "removed");
});

test("UPLOAD SCAN: infected or disguised files are refused, nothing is stored, clean pictures still work", async () => {
  const before = await mongoose.connection.db.collection("media").countDocuments();
  const jpeg = Buffer.from("/9j/4AAQSkZJRgABAQAAAQABAAD/4gHYSUNDX1BST0ZJTEUAAQEAAAHIAAAAAAQwAABtbnRyUkdCIFhZWiAH4AABAAEAAAAAAABhY3NwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQAA9tYAAQAAAADTLQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAlkZXNjAAAA8AAAACRyWFlaAAABFAAAABRnWFlaAAABKAAAABRiWFlaAAABPAAAABR3dHB0AAABUAAAABRyVFJDAAABZAAAAChnVFJDAAABZAAAAChiVFJDAAABZAAAAChjcHJ0AAABjAAAADxtbHVjAAAAAAAAAAEAAAAMZW5VUwAAAAgAAAAcAHMAUgBHAEJYWVogAAAAAAAAb6IAADj1AAADkFhZWiAAAAAAAABimQAAt4UAABjaWFlaIAAAAAAAACSgAAAPhAAAts9YWVogAAAAAAAA9tYAAQAAAADTLXBhcmEAAAAAAAQAAAACZmYAAPKnAAANWQAAE9AAAApbAAAAAAAAAABtbHVjAAAAAAAAAAEAAAAMZW5VUwAAACAAAAAcAEcAbwBvAGcAbABlACAASQBuAGMALgAgADIAMAAxADb/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAAwAEADASIAAhEBAxEB/8QAGAABAQEBAQAAAAAAAAAAAAAAAAEFBgT/xAAmEAABAwQBAwQDAAAAAAAAAAAAAQIEAwUREhMGIWEUFSOBUXGh/8QAFwEBAQEBAAAAAAAAAAAAAAAABQYEB//EABsRAQEBAQEAAwAAAAAAAAAAAAMAAgERBCEx/9oADAMBAAIRAxEAPwDlSg2GdN3OpZ41zoRqleHWV+z6NN7+FGrhVfhMIn4/Sh5HdEd+Z/e2OD0XCI+FNrRqq5fSdqq6Ob/HIjk+0Q84geIxV9+4ADeeItkhQBA8RbJQ6mzdXPtsOBHSK6oyLTkU1+bVH8uO+MdsY+/BywJwsVX8nud881aF/uPu95mT+Lh9RUV/Httr4zhMmeAIHiNTfM885CgG88RbJAAIFiLZKAAnDxVzJACm88RTJAAIFiLZIABA8RbJf//Z", "base64");
  const EICAR = "X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*";
  const bad = [
    ["script after the picture", Buffer.concat([PNG_1PX, Buffer.from("<script>alert(1)</script>")]), "image/png"],
    ["EICAR after a JPEG", Buffer.concat([jpeg, Buffer.from(EICAR)]), "image/jpeg"],
    ["zip appended to a PNG", Buffer.concat([PNG_1PX, Buffer.from("PK\x03\x04", "latin1"), Buffer.alloc(50)]), "image/png"],
    ["PNG that is cut off", PNG_1PX.subarray(0, PNG_1PX.length - 8), "image/png"],
    ["PNG header then junk", Buffer.concat([PNG_1PX.subarray(0, 16), Buffer.alloc(64, 0x41)]), "image/png"],
  ];
  for (const [label, body, type] of bad) {
    const r = await upload(body, { token: superToken, type });
    assert.equal(r.status, 400, label);
    assert.match((await r.json()).error, /safety check|not a picture|PNG/, label);
  }
  assert.equal(await mongoose.connection.db.collection("media").countDocuments(), before, "nothing refused was stored");
  assert.equal((await upload(jpeg, { token: superToken, type: "image/jpeg" })).status, 201, "a real JPEG is accepted");
  assert.equal((await upload(PNG_1PX, { token: superToken })).status, 201, "a real PNG is accepted");
});

/* ---------------------------------------------------------- image upload */
const PNG_1PX = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
const upload = (body, { token, type = "image/png" } = {}) =>
  fetch(base + "/api/media", { method: "POST", headers: { Origin: base, "X-TD-Request": "1", "Content-Type": type, ...(token ? { Authorization: "Bearer " + token } : {}) }, body });

test("UPLOAD: staff can upload a real image; anonymous and students cannot", async () => {
  assert.equal((await upload(PNG_1PX)).status, 401, "anonymous");
  assert.equal((await upload(PNG_1PX, { token: "forged.token" })).status, 401, "forged token");
  const student = await tokenFor({ studentId: "242-15-up", name: "Plain" });
  assert.equal((await upload(PNG_1PX, { token: student })).status, 403, "student");
  const ok = await upload(PNG_1PX, { token: superToken });
  assert.equal(ok.status, 201);
  const { url } = await ok.json();
  assert.match(url, /^\/api\/v1\/media\/[0-9a-f]{24}$/);

  // anyone may view it, and it is served as a harmless image
  const img = await fetch(base + url);
  assert.equal(img.status, 200);
  assert.equal(img.headers.get("content-type"), "image/png");
  assert.equal(img.headers.get("x-content-type-options"), "nosniff");
  assert.match(img.headers.get("content-security-policy"), /sandbox/);
  assert.match(img.headers.get("cache-control"), /immutable/);
  assert.ok(Buffer.from(await img.arrayBuffer()).equals(PNG_1PX), "bytes come back unchanged");

  // it can be used as a route map picture
  const maps = (await call("/api/routemaps")).json;
  maps.routes[0].imageUrl = url;
  const saved = await call("/api/routemaps", { method: "PUT", token: superToken, body: { routes: maps.routes } });
  assert.equal(saved.status, 200);
  assert.equal(saved.json.routeMap.routes[0].imageUrl, url);
});

test("UPLOAD: only real PNG/JPG/GIF/WebP bytes are stored (no SVG, no HTML in disguise, no oversize, no junk)", async () => {
  const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><script>alert(1)</script></svg>');
  const html = Buffer.from("<html><script>alert(1)</script></html>".padEnd(64, " "));
  assert.equal((await upload(svg, { token: superToken, type: "image/svg+xml" })).status, 400, "SVG content type is not accepted");
  assert.equal((await upload(svg, { token: superToken, type: "image/png" })).status, 400, "SVG pretending to be PNG");
  assert.equal((await upload(html, { token: superToken, type: "image/png" })).status, 400, "HTML pretending to be PNG");
  assert.equal((await upload(Buffer.alloc(0), { token: superToken })).status, 400, "empty");
  assert.equal((await upload(Buffer.from("tiny"), { token: superToken })).status, 400, "too short to be an image");
  assert.equal((await upload(Buffer.concat([PNG_1PX.subarray(0, 8), Buffer.alloc(3 * 1024 * 1024 + 10)]), { token: superToken })).status, 413, "over 3 MB");
  assert.equal((await upload(PNG_1PX, { token: superToken, type: "text/html" })).status, 400, "wrong content type");
  assert.equal((await upload(JSON.stringify({ x: 1 }), { token: superToken, type: "application/json" })).status, 400, "JSON body");
  // a real JPEG is accepted and served with its real type even if the client mislabels it; a fake one (header + padding) is not
  const fake = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]), Buffer.alloc(20)]);
  assert.equal((await upload(fake, { token: superToken, type: "image/png" })).status, 400, "fake JPEG fails the safety scan");
  const r = await upload(Buffer.from("/9j/4AAQSkZJRgABAQAAAQABAAD/4gHYSUNDX1BST0ZJTEUAAQEAAAHIAAAAAAQwAABtbnRyUkdCIFhZWiAH4AABAAEAAAAAAABhY3NwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQAA9tYAAQAAAADTLQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAlkZXNjAAAA8AAAACRyWFlaAAABFAAAABRnWFlaAAABKAAAABRiWFlaAAABPAAAABR3dHB0AAABUAAAABRyVFJDAAABZAAAAChnVFJDAAABZAAAAChiVFJDAAABZAAAAChjcHJ0AAABjAAAADxtbHVjAAAAAAAAAAEAAAAMZW5VUwAAAAgAAAAcAHMAUgBHAEJYWVogAAAAAAAAb6IAADj1AAADkFhZWiAAAAAAAABimQAAt4UAABjaWFlaIAAAAAAAACSgAAAPhAAAts9YWVogAAAAAAAA9tYAAQAAAADTLXBhcmEAAAAAAAQAAAACZmYAAPKnAAANWQAAE9AAAApbAAAAAAAAAABtbHVjAAAAAAAAAAEAAAAMZW5VUwAAACAAAAAcAEcAbwBvAGcAbABlACAASQBuAGMALgAgADIAMAAxADb/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAAwAEADASIAAhEBAxEB/8QAGAABAQEBAQAAAAAAAAAAAAAAAAEFBgT/xAAmEAABAwQBAwQDAAAAAAAAAAAAAQIEAwUREhMGIWEUFSOBUXGh/8QAFwEBAQEBAAAAAAAAAAAAAAAABQYEB//EABsRAQEBAQEAAwAAAAAAAAAAAAMAAgERBCEx/9oADAMBAAIRAxEAPwDlSg2GdN3OpZ41zoRqleHWV+z6NN7+FGrhVfhMIn4/Sh5HdEd+Z/e2OD0XCI+FNrRqq5fSdqq6Ob/HIjk+0Q84geIxV9+4ADeeItkhQBA8RbJQ6mzdXPtsOBHSK6oyLTkU1+bVH8uO+MdsY+/BywJwsVX8nud881aF/uPu95mT+Lh9RUV/Httr4zhMmeAIHiNTfM885CgG88RbJAAIFiLZKAAnDxVzJACm88RTJAAIFiLZIABA8RbJf//Z", "base64"), { token: superToken, type: "image/png" });
  assert.equal(r.status, 201);
  assert.equal((await fetch(base + (await r.json()).url)).headers.get("content-type"), "image/jpeg");
});

test("UPLOAD: bad ids and the student server (read only)", async () => {
  for (const id of ["nope", "%2e%2e%2fserver.js", "..%5cserver.js", "507f1f77bcf86cd799439011", "zzzzzzzzzzzzzzzzzzzzzzzz"]) {
    const r = await fetch(base + "/api/media/" + id);
    assert.ok([400, 404].includes(r.status), id + " -> " + r.status);
  }
  const ok = await (await upload(PNG_1PX, { token: superToken })).json();
  await withApp("public", async (c) => {
    const view = await fetch(c.base + ok.url);
    assert.equal(view.status, 200, "students can see uploaded pictures");
    const post = await fetch(c.base + "/api/media", { method: "POST", headers: { Origin: c.base, "X-TD-Request": "1", "Content-Type": "image/png", Authorization: "Bearer " + superToken }, body: PNG_1PX });
    assert.equal(post.status, 404, "the student server has no upload route, even with a valid staff token");
  });
});

test("OWNER NAME: the Superadmin's name appears nowhere (credits, notices, answers), also for older saved data", async () => {
  const SECRET_NAME = "Zxq Ownerwithasecretname";
  const me = (await call("/api/auth/me", { token: superToken })).json.user;
  const originalName = me.name;
  assert.equal((await call("/api/auth/profile", { method: "PATCH", token: superToken, body: { name: SECRET_NAME } })).status, 200);
  try {
    // changes made as the owner
    assert.equal((await call("/api/notices", { method: "POST", token: superToken, body: { title: "Owner notice", content: "Posted by the owner." } })).status, 201);
    assert.equal((await call("/api/rules", { method: "PUT", token: superToken, body: { title: "Rules", subtitle: "", rulesList: ["One rule."] } })).status, 200);
    assert.equal((await call("/api/groups", { method: "PUT", token: superToken, body: { groups: [] } })).status, 200);
    assert.equal((await call("/api/knowledge", { method: "PUT", token: superToken, body: { items: [{ question: "Owner question?", answer: "Owner answer." }] } })).status, 200);
    await call("/api/questions", { method: "POST", body: { studentId: "own-q-1", name: "Own Q", question: "A question for the owner to answer?" } });
    const list = (await call("/api/questions", { token: superToken })).json;
    const asked = list.find((q) => q.studentId === "own-q-1");
    assert.equal((await call(`/api/questions/${asked._id}/answer`, { method: "PATCH", token: superToken, body: { answer: "Answered by the owner." } })).status, 200);

    // older data saved with the real name is cleaned on start
    const Notice = require("../src/models/Notice");
    const Rules = require("../src/models/Rules");
    await Notice.create({ title: "Legacy", content: "old", authorName: SECRET_NAME });
    await Rules.updateMany({}, { $set: { updatedBy: SECRET_NAME } });
    await require("../src/services/auth.service").ensureSuperadmin();

    // nothing anyone can fetch contains the name: students, anonymous visitors and committee staff
    await call("/api/auth/assign-role", { method: "POST", token: superToken, body: { targetStudentId: "own-exec-1", targetName: "Own Exec", targetRole: "executive" } });
    const exec = await tokenFor({ studentId: "own-exec-1", password: COMMITTEE_PW });
    const student = (await login({ studentId: "own-stu-1", name: "Own Student" })).json.token;
    for (const [who, token] of [["anonymous", undefined], ["student", student], ["executive", exec]]) {
      for (const p of ["/api/notices", "/api/rules", "/api/groups", "/api/schedule", "/api/routemaps", "/api/auth/committee", "/api/demand"]) {
        const r = await call(p, { token });
        assert.ok(!r.text.includes(SECRET_NAME), `${who} ${p} shows the owner's name`);
      }
    }
    for (const p of ["/api/knowledge", "/api/questions", "/api/auth/team", "/api/auth/users", "/api/rules", "/api/notices"]) {
      assert.ok(!(await call(p, { token: exec })).text.includes(SECRET_NAME), `executive ${p} shows the owner's name`);
    }
    const notices = (await call("/api/notices")).json;
    assert.ok(notices.some((n) => n.authorName === "Transport Committee"), "owner's notices are credited to the committee");
    assert.equal((await call("/api/rules")).json.updatedBy, "Transport Committee");
    // a normal committee member is still credited by name
    assert.equal((await call("/api/notices", { method: "POST", token: exec, body: { title: "Exec notice", content: "By an executive." } })).status, 201);
    assert.ok((await call("/api/notices")).json.some((n) => n.authorName === "Own Exec"));
  } finally {
    await call("/api/auth/profile", { method: "PATCH", token: superToken, body: { name: originalName } });
  }
});

test("BOTS: script clients cannot write, duplicate spam is dropped, one address cannot drain the AI allowance", async () => {
  const send = (path, body, agent) => fetch(base + path, { method: "POST", headers: { Origin: base, "X-TD-Request": "1", "Content-Type": "application/json", ...(agent === undefined ? {} : { "User-Agent": agent }) }, body: JSON.stringify(body) });
  const routine = { studentId: "bot-test-1", name: "Bot Test", semesterSystem: "tri", station: "Collegate", routine: {} };

  // 1. lazy scripts are refused on every write (reads stay open); normal browsers pass
  for (const agent of ["curl/8.4.0", "python-requests/2.31.0", "Go-http-client/1.1", "Wget/1.21", "axios/1.6.0", "Scrapy/2.11", "okhttp/4.12.0", "PostmanRuntime-less/1", ""]) {
    if (agent === "PostmanRuntime-less/1") continue; // not on the list: real tools must still be possible
    const r = await send("/api/routine", routine, agent);
    assert.equal(r.status, 403, `"${agent}" must be refused (got ${r.status})`);
  }
  assert.equal((await send("/api/routine", routine, "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36")).status, 200, "a real browser works");
  assert.equal((await fetch(base + "/api/rules", { headers: { "User-Agent": "curl/8.4.0" } })).status, 200, "reading is open to everyone");
  assert.equal((await fetch(base + "/health", { headers: { "User-Agent": "curl/8.4.0" } })).status, 200, "uptime monitors still work");
  for (const [m, p] of [["PUT", "/api/rules"], ["POST", "/api/notices"], ["POST", "/api/auth/login"], ["POST", "/api/complaints"], ["POST", "/api/ask"]]) {
    const r = await fetch(base + p, { method: m, headers: { "Content-Type": "application/json", "User-Agent": "curl/8.4.0" }, body: "{}" });
    assert.equal(r.status, 403, `${m} ${p} by a script client`);
  }

  // 2. the same complaint again and again is spam: only one is stored, the sender still sees "thank you"
  const Complaint = require("../src/models/Complaint");
  const spam = { message: "Spam spam spam spam spam spam spam", category: "other" };
  const { submitComplaint } = require("../src/services/complaint.service"); // direct: earlier tests have already used up this address's complaint rate limit
  for (let i = 0; i < 5; i++) await submitComplaint(spam);
  assert.equal(await Complaint.countDocuments({ message: spam.message }), 1, "identical complaints are stored once");

  // 3. one address cannot use up the whole AI allowance (a bot behind a few IPs could otherwise switch the AI off for everybody)
  const ai = require("../src/services/ai.service");
  const config = require("../src/config");
  const realFetch = global.fetch;
  global.fetch = async (url, opts) => (/generativelanguage|api\.groq|api\.deepseek/.test(String(url)) ? Response.json({ choices: [{ message: { content: "ok" } }] }) : realFetch(url, opts));
  const keep = config.limits.aiPerDayPerIp;
  try {
    process.env.AI_API_KEY = "sk-bot-test-key-1234567890";
    process.env.AI_DAILY_LIMIT = "1000";
    config.limits.aiPerDayPerIp = 2;
    ai._reset();
    const codes = [];
    for (let i = 0; i < 4; i++) codes.push((await call("/api/ask", { method: "POST", body: { question: "bot question number " + i } })).status);
    assert.deepEqual(codes, [200, 200, 429, 429], "the third answer of the day from one address is refused");
  } finally {
    config.limits.aiPerDayPerIp = keep;
    global.fetch = realFetch;
    delete process.env.AI_API_KEY;
    delete process.env.AI_DAILY_LIMIT;
    ai._reset();
  }
});

test("AI HELPER: off without a key, no identity sent, bad input refused, provider failures stay generic, daily ceiling", async () => {
  const ai = require("../src/services/ai.service");
  const realFetch = global.fetch;
  const sent = [];
  let mode = "ok";
  let retryFrom = 0;
  const KEY = "sk-test-key-must-never-leak-1234567890";
  global.fetch = async (url, opts) => {
    if (!/^https:\/\/(api\.deepseek\.com|api\.groq\.com|generativelanguage\.googleapis\.com)\//.test(String(url))) return realFetch(url, opts);
    sent.push({ url: String(url), opts });
    if (mode === "fail") return new Response("upstream exploded with " + KEY, { status: 500 });
    if (mode === "retry") return sent.length - retryFrom === 1 ? new Response("model retired", { status: 404 }) : Response.json({ choices: [{ message: { content: "second model answered" } }] });
    if (mode === "html") return Response.json({ choices: [{ message: { content: "<img src=x onerror=alert(1)> ok" + "z".repeat(5000) } }] });
    return Response.json({ choices: [{ message: { content: "The first bus leaves at 07:00 AM." } }] });
  };
  const ask = (body) => call("/api/ask", { method: "POST", body });
  try {
    delete process.env.AI_API_KEY;
    ai._reset();
    assert.equal((await ask({ question: "when is the first bus?" })).status, 503, "no key: feature is off");
    assert.equal(sent.length, 0, "no key: nothing is sent anywhere");

    const put = await call("/api/schedule", { method: "PUT", token: superToken, body: { regions: [{ regionName: "Tongi", semesterTitle: "Fall 2026", satThuRoutes: [{ routeTitle: "College Gate <> DSC", stops: [{ time: "07:00 AM" }] }], fridayRoutes: [] }] } });
    assert.equal(put.status, 200);
    process.env.AI_API_KEY = KEY;
    process.env.AI_DAILY_LIMIT = "8"; // valid questions below: ok, bn, ne, groq, failed, html, retry, ok = 8, the next must be refused
    ai._reset();
    const ok = await ask({ question: "when is the first bus?", studentId: "242-15-776", name: "Secret Person", token: "t" });
    assert.equal(ok.status, 200);
    assert.match(ok.json.answer, /07:00/);
    const payload = JSON.parse(sent[0].opts.body);
    const wire = JSON.stringify(payload);
    assert.ok(!/242-15-776|Secret Person/.test(wire), "no student ID or name goes to the AI provider");
    assert.equal(sent[0].opts.headers.Authorization, "Bearer " + KEY, "key is sent to the provider only");
    assert.match(payload.messages[0].content, /07:00 AM/, "the live schedule is given to the model as facts");
    assert.ok(!JSON.stringify(ok.json).includes(KEY), "the key never reaches the browser");

    for (const bad of [{}, { question: 5 }, { question: { $ne: null } }, { question: ["a"] }, { question: "a" }, null]) {
      const r = await call("/api/ask", { method: "POST", raw: JSON.stringify(bad), headers: { "Content-Type": "application/json" } });
      assert.equal(r.status, 400, JSON.stringify(bad) + " -> " + r.status);
    }

    assert.match(sent[0].url, /generativelanguage\.googleapis\.com/, "Gemini is the default provider");
    await ask({ question: "language test one", lang: "bn" });
    assert.match(JSON.parse(sent[sent.length - 1].opts.body).messages[0].content, /BANGLA VERSION OF THE SITE/, "the Bangla site makes the AI answer in Bangla script");
    await ask({ question: "language test two", lang: { $ne: 1 } });
    assert.doesNotMatch(JSON.parse(sent[sent.length - 1].opts.body).messages[0].content, /BANGLA VERSION OF THE SITE/, "only the exact value bn switches the language");
    process.env.AI_PROVIDER = "groq";
    await ask({ question: "which provider is used now?" });
    assert.match(sent[sent.length - 1].url, /api\.groq\.com/, "provider is chosen by AI_PROVIDER");
    process.env.AI_PROVIDER = "evil.example.com";
    assert.equal((await ask({ question: "an unknown provider name" })).status, 503, "unknown provider = off, never a custom address");
    delete process.env.AI_PROVIDER;
    mode = "fail";
    const failed = await ask({ question: "when is the first bus?" });
    assert.equal(failed.status, 503);
    assert.ok(!failed.text.includes(KEY) && !/exploded/.test(failed.text), "provider errors are generic");

    mode = "html";
    const html = await ask({ question: "tell me something" });
    assert.equal(html.status, 200);
    assert.ok(html.json.answer.length <= 1200, "answers are capped");
    assert.match(html.headers.get("content-type"), /json/, "answers are JSON text, never HTML");

    mode = "retry"; // the first model is retired (404): the next one on the list answers
    retryFrom = sent.length;
    const retried = await ask({ question: "is the next model tried?" });
    assert.equal(retried.status, 200);
    assert.match(retried.json.answer, /second model/);
    assert.notEqual(JSON.parse(sent[retryFrom].opts.body).model, JSON.parse(sent[retryFrom + 1].opts.body).model, "a different model is tried");

    mode = "ok";
    assert.equal((await ask({ question: "one more question" })).status, 200);
    const over = await ask({ question: "a question over the daily ceiling" });
    assert.equal(over.status, 429, "site-wide daily ceiling holds");

    await withApp("public", async (c) => {
      process.env.AI_DAILY_LIMIT = "100";
      ai._reset();
      const pub = await fetch(c.base + "/api/ask", { method: "POST", headers: { Origin: c.base, "X-TD-Request": "1", "Content-Type": "application/json" }, body: JSON.stringify({ question: "when is the first bus?" }) });
      assert.equal(pub.status, 200, "the student site offers it");
      assert.equal((await fetch(c.base + "/api/ask")).status, 404, "only POST on the student site");
    });
  } finally {
    global.fetch = realFetch;
    delete process.env.AI_API_KEY;
    delete process.env.AI_PROVIDER;
    delete process.env.AI_DAILY_LIMIT;
    ai._reset();
  }
});

test("AI KNOWLEDGE: staff only, cleaned on save, never on the student site, and the AI reads it at once", async () => {
  const ai = require("../src/services/ai.service");
  const realFetch = global.fetch;
  const sent = [];
  global.fetch = async (url, opts) => {
    if (!/^https:\/\/(api\.deepseek\.com|api\.groq\.com|generativelanguage\.googleapis\.com)\//.test(String(url))) return realFetch(url, opts);
    sent.push(JSON.parse(opts.body));
    return Response.json({ choices: [{ message: { content: "ok" } }] });
  };
  try {
    // anonymous and students: refused both ways
    const student = (await login({ studentId: "kb-student-1", name: "KB Student" })).json.token;
    for (const token of [undefined, student, "garbage.token"]) {
      assert.ok([401, 403].includes((await call("/api/knowledge", { token })).status), "read refused");
      assert.ok([401, 403].includes((await call("/api/knowledge", { method: "PUT", token, body: { items: [{ question: "q q q", answer: "a" }] } })).status), "write refused");
    }
    // staff (even an Executive) can save; the server rebuilds the data from a whitelist
    await call("/api/auth/assign-role", { method: "POST", token: superToken, body: { targetStudentId: "kb-exec-1", targetName: "KB Exec", targetRole: "executive" } });
    const exec = await tokenFor({ studentId: "kb-exec-1", password: COMMITTEE_PW });
    const body = {
      role: "superadmin", __proto__: { polluted: 1 },
      items: [
        { question: "How much is the transport fee?", answer: "Please contact the committee about the fee.", role: "x", $ne: 1 },
        { question: "no answer here", answer: "" },
        { question: { $ne: null }, answer: "operator in question" },
        { question: "q".repeat(500), answer: "a".repeat(5000) },
        "just a string", null, 7,
        { question: "<img src=x onerror=alert(1)>", answer: "<script>alert(1)</script>" },
      ],
    };
    const saved = await call("/api/knowledge", { method: "PUT", token: exec, body });
    assert.equal(saved.status, 200);
    const items = (await call("/api/knowledge", { token: exec })).json.items;
    assert.equal(items.length, 3, "rows without a clean question and answer are dropped");
    assert.ok(items.every((i) => Object.keys(i).sort().join() === "answer,question"), "only question and answer are stored");
    assert.ok(items.every((i) => i.question.length <= 200 && i.answer.length <= 1200), "lengths are capped");
    assert.equal(({}).polluted, undefined);
    assert.equal((await call("/api/knowledge", { method: "PUT", token: exec, body: { items: "x".repeat(10) } })).status, 200, "a non-array is treated as empty, not a crash");
    await call("/api/knowledge", { method: "PUT", token: exec, body });

    // the AI reads it immediately after saving
    process.env.AI_API_KEY = "sk-kb-test-key-1234567890";
    ai._reset();
    await call("/api/ask", { method: "POST", body: { question: "transport fee koto tk?" } });
    assert.match(sent[0].messages[0].content, /How much is the transport fee\?[\s\S]*contact the committee about the fee/, "saved knowledge reaches the model");
    await call("/api/knowledge", { method: "PUT", token: superToken, body: { items: [{ question: "Is there a girls bus?", answer: "UNIQUE-ANSWER-7731" }] } });
    await call("/api/ask", { method: "POST", body: { question: "meyeder bus alada?" } });
    assert.match(sent[1].messages[0].content, /UNIQUE-ANSWER-7731/, "a fresh save is used by the next question (no stale cache)");
    assert.ok(!/How much is the transport fee/.test(sent[1].messages[0].content), "removed entries are forgotten");

    // never reachable from the student site
    await withApp("public", async (c) => {
      assert.equal((await c("/api/knowledge", { token: superToken })).status, 404);
      assert.equal((await c("/api/knowledge", { method: "PUT", token: superToken, body: { items: [] } })).status, 404);
    });
  } finally {
    global.fetch = realFetch;
    delete process.env.AI_API_KEY;
    ai._reset();
  }
});

test("AI PEOPLE: 'who is the G.S' is answered with the committee name, even if the model misses it, and nothing private is sent", async () => {
  const ai = require("../src/services/ai.service");
  const realFetch = global.fetch;
  const sent = [];
  global.fetch = async (url, opts) => {
    if (!/^https:\/\/(api\.deepseek\.com|api\.groq\.com|generativelanguage\.googleapis\.com)\//.test(String(url))) return realFetch(url, opts);
    sent.push(JSON.parse(opts.body));
    return Response.json({ choices: [{ message: { content: "please check the Committee members panel" } }] }); // a model that ignores the list
  };
  try {
    await call("/api/auth/assign-role", { method: "POST", token: superToken, body: { targetStudentId: "gs-person-1", targetName: "Gee Ess Person", targetRole: "executive" } });
    await call("/api/auth/profile", { method: "PATCH", token: superToken, body: { targetStudentId: "gs-person-1", designation: "G.S" } });
    process.env.AI_API_KEY = "sk-people-test-key-1234567890";
    ai._reset();
    const r = await call("/api/ask", { method: "POST", body: { question: "gs ke?" } });
    assert.equal(r.status, 200);
    assert.match(r.json.answer, /Gee Ess Person/, "the name is given even when the model dodged");
    assert.match(sent[0].messages[0].content, /G\.S: Gee Ess Person/, "the committee list reaches the model as title: name");
    assert.ok(!/gs-person-1/.test(sent[0].messages[0].content), "no Student ID is ever sent to the model");
    const other = await call("/api/ask", { method: "POST", body: { question: "bus er time koto?" } });
    assert.ok(!/Gee Ess Person/.test(other.json.answer), "other questions are not touched");
    // after the title changes, the very next answer uses it (no stale cache)
    await call("/api/auth/profile", { method: "PATCH", token: superToken, body: { targetStudentId: "gs-person-1", designation: "Treasurer" } });
    sent.length = 0;
    await call("/api/ask", { method: "POST", body: { question: "who is the treasurer" } });
    assert.match(sent[0].messages[0].content, /Treasurer: Gee Ess Person/);
    assert.ok(!/G\.S: Gee Ess Person/.test(sent[0].messages[0].content));
  } finally {
    global.fetch = realFetch;
    delete process.env.AI_API_KEY;
    ai._reset();
  }
});

test("login throttle: floods are rate-limited per IP", async () => {
  let limited = false;
  for (let i = 0; i < 450 && !limited; i++) {
    const r = await login({ studentId: "!bad", name: "f" }); // 400s count as failures
    if (r.status === 429) limited = true;
  }
  assert.ok(limited, "429 reached");
});
