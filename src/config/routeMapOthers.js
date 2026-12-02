/**
 * Routes for every area except Tongi (which lives in defaults.js). The stops are only the place names that appear on the
 * committee's published Fall 2026 timetables: no map pictures or map links are invented. The committee can add a route
 * map picture, a map link and landmarks on the committee site (Routes & maps). Seeded only into an empty database.
 */
const stop = (stopName, landmark = "") => ({ stopName, landmark, mapUrl: "" });
const DSC = stop("DSC Campus", "Terminal");

const route = (routeName, stops) => ({ routeName, imageUrl: "", mapLink: "", imageCaption: "", stops });

module.exports = [
  route("Mirpur <> DSC", [stop("ECB Chattor"), stop("Pallabi Bus Stand"), stop("Mirpur-11"), stop("Mirpur-10"), stop("Mirpur-01", "SONY Cinema Hall"), DSC]),
  route("Mugda <> DSC", [stop("Mugda"), DSC]),
  route("Konabari–Kashimpur <> DSC", [stop("Kashimpur"), DSC]),
  route("Savar <> DSC", [stop("Savar"), stop("C&B"), stop("Nabinagar"), DSC]),
  route("Baipail <> DSC", [stop("Baipail"), stop("C&B"), stop("Polashbari U-turn"), stop("Nabinagar"), DSC]),
  route("Narayanganj <> DSC", [stop("Narayanganj"), DSC]),
  route("Dhanmondi <> DSC", [stop("Dhanmondi"), stop("Technical Bus Stand"), DSC]),
  route("Uttara <> DSC", [stop("Rajlokkhi"), stop("Moylar Mor"), DSC]),
];
