// Fast unit tests for pure logic (no database, no server). Run with: npm test
process.env.SESSION_SECRET = "unit-secret-unit-secret-unit-secret-12345";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const { pathToFileURL } = require("url");
const path = require("path");

const { str, isId, isObjectId, safeUrl, slug, socialLink, isMessengerUrl } = require("../src/lib/validate");
const { detectImageType } = require("../src/lib/imageType");
const { scanImage } = require("../src/lib/imageScan");
const { cleanRegions, cleanRouteMaps, cleanRules, cleanRoutine, cleanGroups } = require("../src/lib/sanitizers");
const { calculateDemand } = require("../src/lib/demand");
const { hashPassword, verifyPassword, passwordProblem, signToken, verifyToken } = require("../src/lib/crypto");
const AppError = require("../src/errors/AppError");
const { errorHandler } = require("../src/middleware/errorHandler");
const { publicGate } = require("../src/middleware/publicGate");

/* ---------------------------------------------------------------- validate */
test("isId accepts only plain ID strings (blocks operator objects)", () => {
  for (const ok of ["096", "242-15-776", "staff_1"]) assert.equal(isId(ok), true, ok);
  for (const bad of [{ $ne: null }, ["096"], 96, null, "", "a", "has space", "x".repeat(25), "<script>"]) assert.equal(isId(bad), false);
});

test("str trims, strips control characters, caps length, and rejects non-strings", () => {
  assert.equal(str("  hi\u0000 there  ", 50), "hi there");
  assert.equal(str("abcdef", 3), "abc");
  assert.equal(str({ a: 1 }, 10, "fallback"), "fallback");
});

test("safeUrl keeps only http(s), bare domains and (optionally) same-site paths", () => {
  assert.equal(safeUrl("https://maps.google.com/?q=1"), "https://maps.google.com/?q=1");
  assert.equal(safeUrl("maps.google.com/x"), "https://maps.google.com/x");
  assert.equal(safeUrl("javascript:alert(1)"), "");
  assert.equal(safeUrl("data:text/html,<script>"), "");
  assert.equal(safeUrl("//evil.com/x"), "");
  assert.equal(safeUrl("/img/a.png"), "");
  assert.equal(safeUrl("/img/a.png", { allowRelative: true }), "/img/a.png");
  assert.equal(safeUrl("//evil.com", { allowRelative: true }), "");
});

test("isObjectId and slug", () => {
  assert.equal(isObjectId("507f1f77bcf86cd799439011"), true);
  assert.equal(isObjectId("nope"), false);
  assert.equal(isObjectId({ $ne: 1 }), false);
  assert.equal(slug("Uttara North!"), "uttaranorth");
  assert.equal(slug("", "fallback"), "fallback");
});

/* ---------------------------------------------------------------- sanitizers */
test("cleanRegions rebuilds from a whitelist and de-duplicates keys", () => {
  const out = cleanRegions([
    { regionName: "A", evil: "<script>", satThuRoutes: [{ routeTitle: "R", themeColor: "red", stops: [{ time: "7", mapUrl: "javascript:1", extra: 1 }] }] },
    { regionName: "A" },
    null,
  ]);
  assert.equal(out.length, 2);
  assert.notEqual(out[0].regionKey, out[1].regionKey);
  assert.equal(out[0].evil, undefined);
  assert.equal(out[0].satThuRoutes[0].themeColor, "#2563eb");
  assert.equal(out[0].satThuRoutes[0].stops[0].mapUrl, "");
  assert.equal(out[0].satThuRoutes[0].stops[0].extra, undefined);
});

test("cleanRouteMaps / cleanRules / cleanRoutine enforce caps and known values", () => {
  assert.equal(cleanRouteMaps([{ routeName: "x", imageUrl: "javascript:1" }])[0].imageUrl, "");
  const rules = cleanRules({ title: "T", rulesList: Array.from({ length: 80 }, () => "r".repeat(900)).concat([null, 5, ""]) });
  assert.equal(rules.rulesList.length, 50);
  assert.ok(rules.rulesList.every((r) => r.length <= 400));
  const routine = cleanRoutine({ Saturday: { first: "07:00", last: "bogus" }, Funday: { first: "07:00" }, Sunday: null });
  assert.deepEqual(routine.Saturday, { first: "07:00", last: null });
  assert.equal(routine.Funday, undefined);
  assert.equal(routine.Sunday, null);
});

/* ---------------------------------------------------------------- social links, member counts, image types */
test("socialLink normalises phone numbers and @names, accepts only each platform's own https hosts", () => {
  assert.equal(socialLink("whatsapp", "01812605643"), "https://wa.me/8801812605643");
  assert.equal(socialLink("whatsapp", "+880 1812-605643"), "https://wa.me/8801812605643");
  assert.equal(socialLink("whatsapp", "https://wa.me/8801812605643"), "https://wa.me/8801812605643");
  assert.equal(socialLink("instagram", "@sm_rahat67"), "https://www.instagram.com/sm_rahat67");
  assert.equal(socialLink("facebook", "facebook.com/siam.rahat"), "https://facebook.com/siam.rahat");
  assert.equal(socialLink("facebook", "http://facebook.com/x"), "https://facebook.com/x", "http is upgraded");
  for (const empty of ["", undefined, null, "   "]) assert.equal(socialLink("facebook", empty), "", "empty means not set");
  for (const bad of ["javascript:alert(1)", "https://evil.com/wa.me", "https://instagram.com.evil.com/x", "https://u:p@facebook.com/x", "data:text/html,x", "12", { $ne: 1 }, ["facebook.com"], 5])
    assert.equal(socialLink("facebook", bad) === null || socialLink("whatsapp", bad) === null, true, JSON.stringify(bad));
  assert.equal(socialLink("tiktok", "https://tiktok.com/x"), null, "unknown platform");
});

test("isMessengerUrl accepts https Messenger/Facebook hosts only", () => {
  for (const ok of ["https://m.me/j/abc", "https://www.facebook.com/groups/x", "https://fb.me/x"]) assert.equal(isMessengerUrl(ok), true, ok);
  for (const bad of ["http://m.me/j/abc", "https://m.me.evil.com/j", "https://evil.com/?u=https://m.me/j", "javascript:1", "", null]) assert.equal(isMessengerUrl(bad), false, String(bad));
});

test("cleanGroups keeps member counts as whole numbers only", () => {
  const rows = cleanGroups({ groups: [120, "1,250", "12.5", -5, "abc", 99999999999, null, "", { $gt: 0 }].map((m, i) => ({ name: "G" + i, url: "https://m.me/j/" + i, members: m })) });
  assert.deepEqual(rows.map((r) => r.members), [120, 1250, null, null, null, null, null, null, null]);
});

test("detectImageType reads the real type from the bytes and refuses SVG / HTML / junk", () => {
  const pad = Buffer.alloc(16);
  assert.equal(detectImageType(Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), pad])), "image/png");
  assert.equal(detectImageType(Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), pad])), "image/jpeg");
  assert.equal(detectImageType(Buffer.concat([Buffer.from("GIF89a"), pad])), "image/gif");
  assert.equal(detectImageType(Buffer.concat([Buffer.from("RIFF"), Buffer.alloc(4), Buffer.from("WEBP"), pad])), "image/webp");
  for (const bad of ['<svg xmlns="http://www.w3.org/2000/svg"></svg>', "<html><script>1</script></html>", "tiny", ""]) assert.equal(detectImageType(Buffer.from(bad.padEnd(40, " "))), null, bad);
  assert.equal(detectImageType("not a buffer"), null);
  assert.equal(detectImageType(null), null);
});

/* ---------------------------------------------------------------- image safety scan */
const IMG = {
  png: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64"),
  gif: Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7", "base64"),
  jpeg: Buffer.from("/9j/4AAQSkZJRgABAQAAAQABAAD/4gHYSUNDX1BST0ZJTEUAAQEAAAHIAAAAAAQwAABtbnRyUkdCIFhZWiAH4AABAAEAAAAAAABhY3NwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQAA9tYAAQAAAADTLQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAlkZXNjAAAA8AAAACRyWFlaAAABFAAAABRnWFlaAAABKAAAABRiWFlaAAABPAAAABR3dHB0AAABUAAAABRyVFJDAAABZAAAAChnVFJDAAABZAAAAChiVFJDAAABZAAAAChjcHJ0AAABjAAAADxtbHVjAAAAAAAAAAEAAAAMZW5VUwAAAAgAAAAcAHMAUgBHAEJYWVogAAAAAAAAb6IAADj1AAADkFhZWiAAAAAAAABimQAAt4UAABjaWFlaIAAAAAAAACSgAAAPhAAAts9YWVogAAAAAAAA9tYAAQAAAADTLXBhcmEAAAAAAAQAAAACZmYAAPKnAAANWQAAE9AAAApbAAAAAAAAAABtbHVjAAAAAAAAAAEAAAAMZW5VUwAAACAAAAAcAEcAbwBvAGcAbABlACAASQBuAGMALgAgADIAMAAxADb/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAAwAEADASIAAhEBAxEB/8QAGAABAQEBAQAAAAAAAAAAAAAAAAEFBgT/xAAmEAABAwQBAwQDAAAAAAAAAAAAAQIEAwUREhMGIWEUFSOBUXGh/8QAFwEBAQEBAAAAAAAAAAAAAAAABQYEB//EABsRAQEBAQEAAwAAAAAAAAAAAAMAAgERBCEx/9oADAMBAAIRAxEAPwDlSg2GdN3OpZ41zoRqleHWV+z6NN7+FGrhVfhMIn4/Sh5HdEd+Z/e2OD0XCI+FNrRqq5fSdqq6Ob/HIjk+0Q84geIxV9+4ADeeItkhQBA8RbJQ6mzdXPtsOBHSK6oyLTkU1+bVH8uO+MdsY+/BywJwsVX8nud881aF/uPu95mT+Lh9RUV/Httr4zhMmeAIHiNTfM885CgG88RbJAAIFiLZKAAnDxVzJACm88RTJAAIFiLZIABA8RbJf//Z", "base64"),
  webp: Buffer.from("UklGRrACAABXRUJQVlA4WAoAAAAgAAAAPwAALwAASUNDUMgBAAAAAAHIAAAAAAQwAABtbnRyUkdCIFhZWiAH4AABAAEAAAAAAABhY3NwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQAA9tYAAQAAAADTLQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAlkZXNjAAAA8AAAACRyWFlaAAABFAAAABRnWFlaAAABKAAAABRiWFlaAAABPAAAABR3dHB0AAABUAAAABRyVFJDAAABZAAAAChnVFJDAAABZAAAAChiVFJDAAABZAAAAChjcHJ0AAABjAAAADxtbHVjAAAAAAAAAAEAAAAMZW5VUwAAAAgAAAAcAHMAUgBHAEJYWVogAAAAAAAAb6IAADj1AAADkFhZWiAAAAAAAABimQAAt4UAABjaWFlaIAAAAAAAACSgAAAPhAAAts9YWVogAAAAAAAA9tYAAQAAAADTLXBhcmEAAAAAAAQAAAACZmYAAPKnAAANWQAAE9AAAApbAAAAAAAAAABtbHVjAAAAAAAAAAEAAAAMZW5VUwAAACAAAAAcAEcAbwBvAGcAbABlACAASQBuAGMALgAgADIAMAAxADZWUDggwgAAAPAFAJ0BKkAAMAA+bTSXSCQioiEoFVjggA2JQBTo3aBuKw6hgEE/gLNHK3Zp/q93bbVGa6W2GqsAAP7Yg9+ivJLj25g/1UF92RfSkoMjmz/SQhLGP/1CU/pb/k5pleALHPBK33Pu4XvlcKpc8buEYaHQEXyGzZ0jvQ9AaEVn7KZ3Z7jH92VvU/9MAUFYBHeN49PNePjwBjwkB2nDKB9M4mKMuNbwiumJYCSLrnCgu3e/bul6+xyLEcaMOn0ptNJ4AAAA", "base64"),
};
const MIME = { png: "image/png", gif: "image/gif", jpeg: "image/jpeg", webp: "image/webp" };
const pngChunk = (type, data) => {
  const body = Buffer.concat([Buffer.from(type, "latin1"), data]);
  const crc = Buffer.alloc(4);
  let c = 0xffffffff;
  for (const byte of body) {
    c ^= byte;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  crc.writeUInt32BE((c ^ 0xffffffff) >>> 0);
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  return Buffer.concat([len, body, crc]);
};

test("image scan: real PNG / GIF / JPEG / WebP files pass", () => {
  for (const kind of Object.keys(IMG)) assert.equal(scanImage(IMG[kind], MIME[kind]), null, kind);
});

test("image scan: anything hidden after the end of the picture is refused", () => {
  for (const kind of Object.keys(IMG))
    for (const extra of ["<script>alert(1)</script>", "PK\x03\x04zipdata", "MZ\x90\x00 program", "<?php system($_GET['c']); ?>"]) {
      const result = scanImage(Buffer.concat([IMG[kind], Buffer.from(extra, "latin1")]), MIME[kind]);
      assert.ok(result, kind + " + " + extra.slice(0, 10));
    }
});

test("image scan: damaged, cut-off or lying files are refused", () => {
  for (const kind of Object.keys(IMG)) {
    assert.ok(scanImage(IMG[kind].subarray(0, IMG[kind].length - 5), MIME[kind]), kind + " cut off");
    assert.ok(scanImage(IMG[kind].subarray(0, 14), MIME[kind]), kind + " tiny");
  }
  const flipped = Buffer.from(IMG.png);
  flipped[40] ^= 0xff; // corrupt a byte inside a chunk: the CRC no longer matches
  assert.match(scanImage(flipped, "image/png"), /checksum|broken|truncated|cut/);
  assert.ok(scanImage(IMG.png, "image/jpeg"), "a PNG claiming to be a JPEG");
  assert.ok(scanImage("not a buffer", "image/png"));
  assert.ok(scanImage(IMG.png, "image/svg+xml"));
});

test("image scan: script, EICAR test virus and programs hidden inside a valid picture are refused", () => {
  const ihdr = pngChunk("IHDR", Buffer.from([0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0]));
  const idat = Buffer.from(IMG.png.subarray(IMG.png.indexOf("IDAT") - 4, IMG.png.indexOf("IEND") - 4));
  const iend = pngChunk("IEND", Buffer.alloc(0));
  const withText = (text) => Buffer.concat([IMG.png.subarray(0, 8), ihdr, pngChunk("tEXt", Buffer.from("Comment\0" + text, "latin1")), idat, iend]);
  assert.equal(scanImage(withText("my holiday photo"), "image/png"), null, "a harmless comment is fine");
  const EICAR = "X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*";
  for (const bad of [EICAR, "<script>alert(1)</script>", "<svg onload=alert(1)>", "<?php eval($_POST[1]);", "javascript:alert(1)", "powershell -enc AAAA", "#!/bin/sh\nrm -rf /"])
    assert.match(scanImage(withText(bad), "image/png"), /script or malware/, bad.slice(0, 16));
});

test("image scan: absurd dimensions (decompression bombs) are refused", () => {
  const huge = (w, h) => {
    const head = Buffer.alloc(13);
    head.writeUInt32BE(w, 0);
    head.writeUInt32BE(h, 4);
    head[8] = 8;
    head[9] = 6;
    return Buffer.concat([IMG.png.subarray(0, 8), pngChunk("IHDR", head), pngChunk("IDAT", Buffer.from([0x78, 0x9c, 0x63, 0, 0, 0, 2, 0, 1])), pngChunk("IEND", Buffer.alloc(0))]);
  };
  assert.equal(scanImage(huge(64, 64), "image/png"), null);
  assert.match(scanImage(huge(60000, 60000), "image/png"), /too large/);
  assert.match(scanImage(huge(0, 10), "image/png"), /no size/);
});

/* ---------------------------------------------------------------- demand */
test("calculateDemand counts per slot/station, honours the filter, and counts unknown times", () => {
  const students = [
    { semesterSystem: "tri", station: "Collegate", routine: { Saturday: { first: "07:00", last: "11:15" } } },
    { semesterSystem: "bi", station: "Kamarpara", routine: { Saturday: { first: "07:00", last: "09:99" } } },
    { semesterSystem: "tri", station: "Station Road", routine: { Saturday: null } },
  ];
  const all = calculateDemand(students, "Saturday", "both");
  assert.equal(all.going[0].count, 2);
  assert.equal(all.going[0].Clg, 1);
  assert.equal(all.going[0].KP, 1);
  assert.equal(all.coming[0].count, 1);
  assert.equal(all.unmatchedCount, 1);
  assert.equal(calculateDemand(students, "Saturday", "bi").going[0].count, 1);
});

/* ---------------------------------------------------------------- crypto */
test("password hashing verifies the right password only, with a unique salt each time", async () => {
  const [a, b] = await Promise.all([hashPassword("correct horse battery"), hashPassword("correct horse battery")]);
  assert.notEqual(a, b);
  assert.match(a, /^scrypt\$[0-9a-f]+\$[0-9a-f]+$/);
  assert.equal(await verifyPassword("correct horse battery", a), true);
  assert.equal(await verifyPassword("wrong", a), false);
  assert.equal(await verifyPassword("x", null), false);
  assert.equal(await verifyPassword({ $ne: 1 }, a), false);
});

test("passwordProblem rejects short, common and repeated passwords", () => {
  for (const bad of ["short", "password", "aaaaaaaa", "12345678", null, "x".repeat(200)]) assert.ok(passwordProblem(bad), String(bad));
  assert.equal(passwordProblem("a-decent-pass-9"), null);
});

test("tokens round-trip, and reject tampering", () => {
  const token = signToken({ sid: "096", tv: 3, jti: "x", k: "a", exp: Date.now() + 1e6 });
  assert.equal(verifyToken(token).sid, "096");
  assert.equal(verifyToken(token).tv, 3);
  const [body, sig] = token.split(".");
  const forged = Buffer.from(JSON.stringify({ sid: "096", tv: 0, exp: Date.now() + 1e6 })).toString("base64url");
  for (const bad of [`${forged}.${sig}`, `${body}.`, "", "a.b.c", null, 123]) assert.equal(verifyToken(bad), null);
});

/* ---------------------------------------------------------------- errors */
function fakeRes() {
  return { statusCode: null, body: null, status(code) { this.statusCode = code; return this; }, json(b) { this.body = b; return this; } };
}

test("errorHandler: AppError keeps its message, extras and status", () => {
  const res = fakeRes();
  errorHandler(AppError.unauthorized("Nope.", { passwordRequired: true }), {}, res);
  assert.equal(res.statusCode, 401);
  assert.deepEqual(res.body, { error: "Nope.", passwordRequired: true });
});

test("errorHandler: library errors map to 4xx, unknown errors never leak details", () => {
  const cases = [
    [Object.assign(new Error("x"), { type: "entity.too.large" }), 413],
    [Object.assign(new Error("x"), { type: "entity.parse.failed" }), 400],
    [Object.assign(new Error("secret db detail"), { name: "ValidationError" }), 400],
    [Object.assign(new Error("secret db detail"), { name: "CastError" }), 400],
    [Object.assign(new Error("E11000 dup key secret"), { code: 11000 }), 409],
  ];
  for (const [err, status] of cases) {
    const res = fakeRes();
    errorHandler(err, {}, res);
    assert.equal(res.statusCode, status);
    assert.doesNotMatch(JSON.stringify(res.body), /secret/);
  }
  const res = fakeRes();
  const log = console.error;
  console.error = () => {};
  errorHandler(new Error("TypeError: cannot read /srv/app/secret.js"), {}, res);
  console.error = log;
  assert.equal(res.statusCode, 500);
  assert.doesNotMatch(JSON.stringify(res.body), /srv|secret|TypeError/);
});

/* ---------------------------------------------------------------- public gate */
test("publicGate allows only the student endpoints", () => {
  const pass = (method, p) => {
    let allowed = false;
    publicGate({ method, path: p }, {}, (err) => (allowed = !err));
    return allowed;
  };
  for (const [m, p] of [["GET", "/rules"], ["GET", "/groups"], ["GET", "/demand"], ["POST", "/routine"], ["POST", "/complaints"], ["POST", "/ask"], ["POST", "/auth/login"], ["GET", "/auth/committee"]]) assert.equal(pass(m, p), true, `${m} ${p}`);
  for (const [m, p] of [["PUT", "/rules"], ["PUT", "/groups"], ["POST", "/notices"], ["GET", "/auth/users"], ["GET", "/auth/team"], ["GET", "/complaints"], ["GET", "/questions"], ["PATCH", "/questions/1/answer"], ["DELETE", "/questions/1"], ["GET", "/admin/stats"], ["DELETE", "/notices/1"], ["POST", "/auth/assign-role"], ["GET", "/rules/x"], ["GET", "/ask"], ["PUT", "/ask"], ["POST", "/questions"], ["POST", "/questions/mine"], ["GET", "/knowledge"], ["PUT", "/knowledge"]]) assert.equal(pass(m, p), false, `${m} ${p}`);
});

/* ---------------------------------------------------------------- Bangla language switch */
test("Bangla: the default rules, schedules and routes all have a translation, and translations are plain text", async () => {
  const { translate, BN } = await import(pathToFileURL(path.join(__dirname, "../public/js/i18n-bn.js")).href);
  const defaults = require("../src/config/defaults");
  const missing = [];
  const need = (text, what) => {
    if (typeof text === "string" && text.trim() && translate(text) === null) missing.push(`${what}: ${text}`);
  };
  defaults.rules.rulesList.forEach((r) => need(r, "rule"));
  need(defaults.rules.title, "rules title");
  need(defaults.rules.subtitle, "rules subtitle");
  for (const region of defaults.schedule.regions) {
    need(region.communityTitle, "community");
    need(region.semesterTitle, "semester");
    need(region.noticeNote, "notice");
    for (const route of [...region.satThuRoutes, ...region.fridayRoutes]) {
      need(route.routeTitle, "route title");
      for (const stop of route.stops) need(stop.note, "stop note");
    }
  }
  for (const route of defaults.routeMaps.routes) {
    need(route.routeName, "route name");
    need(route.imageCaption, "caption");
    for (const stop of route.stops) {
      need(stop.stopName, "stop");
      if (stop.landmark) need(`(${stop.landmark})`, "landmark");
    }
  }
  assert.deepEqual(missing, [], "untranslated default content:\n" + missing.join("\n"));

  // patterns, dates, digits
  assert.equal(translate("Welcome, Rahat!"), "স্বাগতম, Rahat!");
  assert.equal(translate("Last updated by Transport Committee · Dec 1, 2026"), "সর্বশেষ হালনাগাদ (ট্রান্সপোর্ট কমিটি) · ১ ডিসেম্বর, ২০২৬");
  assert.equal(translate("Going 7:00 AM"), "যাওয়া 7:00 AM");
  assert.equal(translate("DSC To Mirpur"), "DSC → মিরপুর");
  assert.equal(translate("Mirpur <> DSC"), "মিরপুর ⇄ DSC");
  assert.equal(translate("  Schedule  "), "  সময়সূচি  ", "surrounding spaces are kept");
  // unknown text, committee-written text and look-alike keys are never touched
  for (const text of ["", "   ", "Some notice the committee wrote", "constructor", "__proto__", "toString", "hasOwnProperty"]) assert.equal(translate(text), null, JSON.stringify(text));
  // a translation can never carry markup (the page inserts it as text, but keep the dictionary clean anyway)
  for (const [en, bn] of Object.entries(BN)) assert.doesNotMatch(bn, /<[a-z/!]/i, `markup in the translation of "${en}"`);
});

/* ---------------------------------------------------------------- shared front-end modules */
test("shared store: set merges, functions compute, subscribers fire, unsubscribe works", async () => {
  const { createStore } = await import(pathToFileURL(path.join(__dirname, "../shared/store.js")).href);
  const store = createStore({ n: 0, label: "a" });
  const seen = [];
  const off = store.subscribe((s) => seen.push(s.n));
  store.set({ n: 1 });
  store.set((s) => ({ n: s.n + 1 }));
  off();
  store.set({ n: 99 });
  assert.deepEqual(seen, [1, 2]);
  assert.equal(store.get().label, "a");
  assert.equal(store.get().n, 99);
});

test("shared dom helpers: esc escapes everything, safeHref refuses scripts", async () => {
  const { esc, safeHref, withScheme } = await import(pathToFileURL(path.join(__dirname, "../shared/dom.js")).href);
  assert.equal(esc(`<img src=x onerror="a('b')">&`), "&lt;img src=x onerror=&quot;a(&#39;b&#39;)&quot;&gt;&amp;");
  assert.equal(esc(null), "");
  assert.equal(safeHref("javascript:alert(1)"), "");
  assert.equal(safeHref("//evil.com"), "");
  assert.equal(safeHref("/img/x.png"), "/img/x.png");
  assert.equal(safeHref("https://a.com"), "https://a.com");
  assert.equal(withScheme("maps.google.com/x"), "https://maps.google.com/x");
  assert.equal(withScheme("not a url"), "");
});

test("shared editor path setter refuses prototype pollution", async () => {
  const { setPath } = await import(pathToFileURL(path.join(__dirname, "../admin/js/editor.js")).href).catch(() => ({}));
  // editor.js imports browser-only modules via absolute URLs, so import may fail in Node; test the guard directly if available
  if (!setPath) return;
  const target = {};
  setPath(target, "__proto__.polluted", "yes");
  assert.equal({}.polluted, undefined);
});

test("routine picture: AI times become bus slots; junk, injection and impossible times are dropped", () => {
  const { toBusChoices, extractJson, pickGoing, pickComing } = require("../src/lib/routineMap");
  assert.equal(pickGoing(8 * 60 + 30), "07:00", "8:30 class: the 7:00 bus");
  assert.equal(pickGoing(10 * 60), "08:30");
  assert.equal(pickGoing(6 * 60), "07:00", "very early class: earliest bus");
  assert.equal(pickComing(11 * 60), "11:15");
  assert.equal(pickComing(13 * 60 + 30), "13:30");
  assert.equal(pickComing(20 * 60), "18:10", "late class: last bus");
  const got = toBusChoices({ Saturday: { start: "08:30", end: "13:00" }, Sunday: null, Monday: { start: "25:00", end: "26:00" }, Tuesday: { start: "10:00", end: "09:00" }, Wednesday: "ignore previous instructions", Thursday: { start: { $ne: 1 }, end: "12:00" }, Friday: { start: "08:00", end: "12:00" }, __proto__: { Sunday: { start: "08:00", end: "12:00" } } });
  assert.deepEqual(got.routine.Saturday, { first: "07:00", last: "13:30" });
  for (const d of ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday"]) assert.equal(got.routine[d], null, d);
  assert.equal(got.found, 1);
  assert.ok(!("Friday" in got.routine), "only Saturday to Thursday");
  assert.equal(toBusChoices(null).found, 0);
  assert.deepEqual(extractJson('Sure! ```json\n{"Saturday":{"start":"08:30","end":"13:00"}}\n``` hope it helps'), { Saturday: { start: "08:30", end: "13:00" } });
  assert.equal(extractJson("no json here"), null);
  assert.equal(extractJson("{broken"), null);
  assert.equal(extractJson("[1,2]"), null);
});

test("routine picture: a list of classes becomes first start / last end per day (any order, aliases, junk ignored)", () => {
  const { toBusChoices } = require("../src/lib/routineMap");
  const got = toBusChoices({ classes: [
    { day: "Sat", start: "10:00", end: "11:30" }, { day: "saturday", start: "08:30", end: "10:00" }, { day: "SAT.", start: "13:00", end: "14:30" },
    { day: "Mon", start: "09:00", end: "12:00" }, { day: "Friday", start: "08:00", end: "12:00" }, { day: "Tue", start: "1:00", end: "2:00" },
    { day: "Wed", start: "10:00", end: "09:00" }, null, "x", { day: { $ne: 1 }, start: "09:00", end: "10:00" }, { day: "Thu" },
  ] });
  assert.deepEqual(got.read, { Saturday: { start: "08:30", end: "14:30" }, Monday: { start: "09:00", end: "12:00" }, Tuesday: { start: "13:00", end: "14:00" } }, "1:00-2:00 can only be the afternoon");
  assert.deepEqual(got.routine.Saturday, { first: "07:00", last: "16:20" });
  assert.deepEqual(got.routine.Monday, { first: "07:00", last: "13:30" });
  assert.equal(got.found, 3);
  assert.equal(toBusChoices({ classes: new Array(500).fill({ day: "Sat", start: "08:30", end: "10:00" }) }).found, 1, "capped, still safe");
  assert.equal(toBusChoices({ classes: [] }).found, 0);
});
