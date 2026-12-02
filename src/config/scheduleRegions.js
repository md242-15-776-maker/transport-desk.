/**
 * Fall 2026 bus schedules for every route except Tongi (which lives in defaults.js), copied from the committee's
 * published timetables. Seeded only into an empty database; afterwards the committee edits them on the committee site.
 *
 * route(title, colour, stops): each stop is "07:00 AM" or ["07:00 AM", "note"]. No map links are invented.
 */
const TO = "#2563eb"; // buses going to DSC
const FROM = "#15803d"; // buses coming back from DSC

const route = (routeTitle, themeColor, stops) => ({
  routeTitle,
  themeColor,
  stops: stops.map((s) => (Array.isArray(s) ? { time: s[0], note: s[1] || "", mapUrl: "" } : { time: s, note: "", mapUrl: "" })),
});

module.exports = [
  {
    regionKey: "mirpur",
    regionName: "Mirpur",
    communityTitle: "DIU Transport Support",
    semesterTitle: "Transport Schedule of Mirpur Route · Fall-2026 (Regular Service)",
    satThuRoutes: [
      route("ECB Chattor To Mirpur-10 To SONY To DSC", TO, ["07:00 AM", "10:00 AM"]),
      route("Pallabi Bus Stand To Mirpur-10 To SONY To DSC", TO, ["07:00 AM", "10:00 AM"]),
      route("Mirpur-01 SONY Cinema Hall To DSC", TO, ["07:00 AM", "08:30 AM", "10:00 AM", "12:00 PM"]),
      route("DSC To Mirpur", FROM, [
        ["11:15 AM", "DSC-(Mirpur 01 SONY)"],
        ["01:30 PM", "DSC-(Mirpur 01,10,11,Pallabi,ECB)"],
        ["04:20 PM", "DSC-(Mirpur 01,10,11,Pallabi,ECB)"],
        ["06:10 PM", "DSC-(Mirpur 01,10,11,Pallabi,ECB)"],
      ]),
    ],
    fridayRoutes: [route("Mirpur <> DSC (Friday, Regular)", TO, [["07:30 AM", "Mirpur 10 to DSC"], ["06:10 PM", "DSC to Mirpur 01, 10"]])],
    noticeNote: "Only one or two buses are assigned for ECB.",
  },
  {
    regionKey: "mugda",
    regionName: "Mugda",
    communityTitle: "MUGDA Transport Community",
    semesterTitle: "Bus Schedule Regular · Fall 2026",
    satThuRoutes: [route("MUGDA To DSC", TO, ["06:20 AM"]), route("DSC To MUGDA", FROM, ["04:20 PM", "Coming soon"])],
    fridayRoutes: [],
    noticeNote: "",
  },
  {
    regionKey: "konabari-kashimpur",
    regionName: "Konabari–Kashimpur",
    communityTitle: "Konabari – Kashimpur Transport Community",
    semesterTitle: "Bus Schedule Regular · Fall 2026",
    satThuRoutes: [route("Kashimpur To DSC", TO, ["06:50 AM"]), route("DSC To Kashimpur", FROM, ["04:20 PM"])],
    fridayRoutes: [],
    noticeNote: "",
  },
  {
    regionKey: "savar",
    regionName: "Savar",
    communityTitle: "DIU – Savar Bus Community",
    semesterTitle: "Bus Schedule for Fall-26",
    satThuRoutes: [
      route("Savar To DSC", TO, ["07:00 AM", "10:00 AM"]),
      route("DSC To Savar", FROM, ["01:30 PM", "04:20 PM", "06:10 PM"]),
      route("C&B To DSC (Shuttle)", TO, ["08:30 AM", "12:00 PM"]),
      route("DSC To C&B (Shuttle)", FROM, ["11:15 AM"]),
    ],
    fridayRoutes: [route("Savar To DSC", TO, [["07:30 AM", "From Savar"]]), route("DSC To Savar", FROM, [["06:10 PM", "Will go up to Nabinagar"]])],
    noticeNote: "",
  },
  {
    regionKey: "baipail",
    regionName: "Baipail",
    communityTitle: "DIU Transport Support",
    semesterTitle: "Baipail Bus Schedule · Fall 2026",
    satThuRoutes: [
      route("Will go (To DSC)", TO, [
        ["07:00 AM", "Baipail to DSC"],
        ["08:30 AM", "C&B to DSC"],
        ["10:00 AM", "Polashbari U-turn to DSC"],
        ["12:00 PM", "C&B to DSC"],
      ]),
      route("Return bus (From DSC)", FROM, [
        ["11:15 AM", "DSC to C&B"],
        ["01:30 PM", "DSC to Polashbari U-turn"],
        ["04:20 PM", "DSC to Baipail"],
        ["06:10 PM", "DSC-C&B-Nabinagar"],
      ]),
    ],
    fridayRoutes: [],
    noticeNote: "",
  },
  {
    regionKey: "narayanganj",
    regionName: "Narayanganj",
    communityTitle: "Narayanganj Transport Community",
    semesterTitle: "Transport Schedule of Narayanganj Route · Fall-2026",
    satThuRoutes: [route("Narayanganj To DSC", TO, ["06:20 AM"]), route("DSC To Narayanganj", FROM, ["04:20 PM", ["06:00 PM", "Coming soon"]])],
    fridayRoutes: [],
    noticeNote: "Please ensure that everyone wears their ID card and waits at the designated bus stoppages.",
  },
  {
    regionKey: "dhanmondi",
    regionName: "Dhanmondi",
    communityTitle: "Dhanmondi Transport Community",
    semesterTitle: "Bus Schedule · Fall 2026",
    satThuRoutes: [
      route("Dhanmondi To DSC", TO, ["07:00 AM", "10:00 AM"]),
      route("DSC To Dhanmondi", FROM, ["01:30 PM", "04:20 PM", "06:10 PM"]),
      route("Technical Bus Stand To DSC (Shuttle Service)", TO, ["08:30 AM", "12:00 PM"]),
      route("DSC To Technical Bus Stand (Shuttle Service)", FROM, [
        ["11:15 AM", "Up to Technical Bus Stand"],
        ["01:30 PM", "Up to Technical Bus Stand"],
      ]),
    ],
    fridayRoutes: [route("Dhanmondi To DSC", TO, ["07:30 AM"]), route("DSC To Dhanmondi", FROM, ["02:20 PM", "06:10 PM"])],
    noticeNote: "",
  },
  {
    regionKey: "uttara",
    regionName: "Uttara",
    communityTitle: "DIU Uttara Students Community (USC)",
    semesterTitle: "Bus Schedule for Fall-26",
    satThuRoutes: [
      route("Rajlokkhi To DSC", TO, ["07:00 AM", "10:00 AM"]),
      route("DSC To Rajlokkhi", FROM, ["01:30 PM", "04:20 PM", "06:10 PM"]),
      route("Moylar Mor To DSC (Shuttle)", TO, ["07:00 AM", "08:30 AM", "10:00 AM", "12:00 PM"]),
      route("DSC To Moylar Mor (Shuttle)", FROM, [["11:15 AM", "Will go up to Moylar Mor"], "01:30 PM", "04:20 PM", "06:10 PM"]),
    ],
    fridayRoutes: [route("Rajlokkhi To DSC", TO, [["07:30 AM", "From Rajlokkhi"]]), route("DSC To Rajlokkhi", FROM, ["02:20 PM", "06:10 PM"])],
    noticeNote: "",
  },
];
