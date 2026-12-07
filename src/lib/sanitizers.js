/**
 * Rebuild documents from a whitelist. Nothing from req.body is ever stored as-is:
 * unknown fields are dropped, strings are capped, URLs and colours are verified.
 */
const { DAYS, GOING_TIMES, COMING_TIMES } = require("../config/constants");
const { str, isColor, safeUrl, slug, arrayOf } = require("./validate");


const uniqueKey = (base, seen) => {
  let key = base;
  while (seen.has(key)) key += "x";
  seen.add(key);
  return key;
};

/* ----- bus schedule ----- */
const cleanStops = (stops) =>
  arrayOf(stops, 60).map((s) => ({ time: str(s && s.time, 20), note: str(s && s.note, 120), mapUrl: safeUrl(s && s.mapUrl) }));

const cleanScheduleRoutes = (routes) =>
  arrayOf(routes, 20).map((r) => ({
    routeTitle: str(r && r.routeTitle, 120, "Route"),
    themeColor: isColor(r && r.themeColor) ? r.themeColor : "#2563eb",
    stops: cleanStops(r && r.stops),
  }));

function cleanRegions(regions) {
  const seen = new Set();
  const out = [];
  arrayOf(regions, 20).forEach((reg, i) => {
    if (!reg || typeof reg !== "object") return;
    out.push({
      regionKey: uniqueKey(slug(reg.regionKey || reg.regionName, `region${i + 1}`), seen),
      regionName: str(reg.regionName, 40, `Region ${i + 1}`),
      communityTitle: str(reg.communityTitle, 120),
      semesterTitle: str(reg.semesterTitle, 120),
      noticeNote: str(reg.noticeNote, 600),
      satThuRoutes: cleanScheduleRoutes(reg.satThuRoutes),
      fridayRoutes: cleanScheduleRoutes(reg.fridayRoutes),
    });
  });
  return out;
}

/* ----- route maps ----- */
/** Only pictures served by this site: an upload (/api/v1/media/<id>) or a bundled one (/img/name.png). Anything else becomes "". */
const localImage = (value) => {
  const url = typeof value === "string" ? value.trim() : "";
  return /^\/(?:api(?:\/v1)?\/media\/[0-9a-f]{24}|img\/[\w-]{1,60}\.(?:png|webp|jpe?g|gif))$/i.test(url) ? url : "";
};

function cleanRouteMaps(routes) {
  const seen = new Set();
  const out = [];
  arrayOf(routes, 20).forEach((r, i) => {
    if (!r || typeof r !== "object") return;
    out.push({
      routeKey: uniqueKey(slug(r.routeKey || r.routeName, `route${i + 1}`), seen),
      routeName: str(r.routeName, 60, `Route ${i + 1}`),
      imageUrl: localImage(r.imageUrl), // pictures are re-hosted on this site (upload from device); outside links would be blocked by the CSP anyway
      mapLink: safeUrl(r.mapLink),
      imageCaption: str(r.imageCaption, 200),
      stops: arrayOf(r.stops, 60).map((s) => ({
        stopName: str(s && s.stopName, 80),
        landmark: str(s && s.landmark, 120),
        mapUrl: safeUrl(s && s.mapUrl),
      })),
    });
  });
  return out;
}

/* ----- rules ----- */
const cleanRules = (body) => ({
  title: str(body && body.title, 80, "Rules & Guidelines"),
  subtitle: str(body && body.subtitle, 200),
  rulesList: arrayOf(body && body.rulesList, 50).map((r) => str(r, 400)).filter(Boolean),
});

/* ----- AI knowledge: question + answer pairs (both required, empty rows dropped) ----- */
const cleanKnowledge = (body) => ({
  items: arrayOf(body && body.items, 150)
    .map((i) => ({ question: str(i && i.question, 200), answer: str(i && i.answer, 1200) }))
    .filter((i) => i.question && i.answer),
});

/* ----- community groups (Messenger links). Completely empty rows are dropped; the service rejects half-filled ones. ----- */
/** A whole number from 0 to 10 million, or null when empty / not a number. */
function memberCount(value) {
  if (typeof value !== "number" && typeof value !== "string") return null;
  const text = String(value).trim().replace(/,/g, "");
  if (!/^[0-9]{1,8}$/.test(text)) return null;
  const n = Number(text);
  return n <= 10000000 ? n : null;
}

const cleanGroups = (body) =>
  arrayOf(body && body.groups, 30)
    .map((g) => ({ name: str(g && g.name, 60), description: str(g && g.description, 160), url: safeUrl(g && g.url), rawUrl: str(g && g.url, 600), members: memberCount(g && g.members) }))
    .filter((g) => g.name || g.rawUrl);

/* ----- student routine: only known days and known bus times survive ----- */
function cleanRoutine(input) {
  const out = {};
  for (const day of DAYS) {
    const d = input && typeof input === "object" ? input[day] : null;
    out[day] =
      d && typeof d === "object"
        ? { first: GOING_TIMES.includes(d.first) ? d.first : null, last: COMING_TIMES.includes(d.last) ? d.last : null }
        : null;
  }
  return out;
}

module.exports = { cleanRegions, cleanRouteMaps, cleanRules, cleanKnowledge, cleanGroups, cleanRoutine };
