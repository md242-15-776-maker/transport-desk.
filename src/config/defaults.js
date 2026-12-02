/** Content seeded the first time the site starts. Committee members edit it afterwards. */

const COLLEGE_GATE = "https://maps.google.com/?q=Tongi+College+Gate";
const STATION_ROAD = "https://maps.google.com/?q=Tongi+Station+Road";
const DSC = "https://maps.google.com/?q=Daffodil+Smart+City+Bus+Terminal";

const schedule = {
  regions: [
    {
      regionKey: "tongi",
      regionName: "Tongi",
      communityTitle: "Tongi Transport Community",
      semesterTitle: "Transport Schedule for Fall 2026",
      satThuRoutes: [
        {
          routeTitle: "College Gate <> DSC",
          themeColor: "#2563eb",
          stops: [
            { time: "07:00 AM", note: "", mapUrl: COLLEGE_GATE },
            { time: "08:30 AM", note: "From Station Road", mapUrl: STATION_ROAD },
            { time: "10:00 AM", note: "", mapUrl: COLLEGE_GATE },
            { time: "12:00 PM", note: "From Station Road", mapUrl: STATION_ROAD },
          ],
        },
        {
          routeTitle: "DSC <> College Gate",
          themeColor: "#15803d",
          stops: [
            { time: "11:15 AM", note: "Till Station Road", mapUrl: STATION_ROAD },
            { time: "01:30 PM", note: "", mapUrl: DSC },
            { time: "04:20 PM", note: "", mapUrl: DSC },
            { time: "06:10 PM", note: "", mapUrl: DSC },
          ],
        },
      ],
      fridayRoutes: [
        { routeTitle: "College Gate <> DSC", themeColor: "#2563eb", stops: [{ time: "07:30 AM", note: "", mapUrl: COLLEGE_GATE }] },
        {
          routeTitle: "DSC <> College Gate",
          themeColor: "#15803d",
          stops: [
            { time: "02:20 PM", note: "Through Uttara", mapUrl: DSC },
            { time: "06:10 PM", note: "", mapUrl: DSC },
          ],
        },
      ],
      noticeNote: "University buses are strictly prohibited without a transport card, and all students must wear their ID cards while traveling or getting on the bus.",
    },
    ...require("./scheduleRegions"), // every other route, Fall 2026
  ],
};

const routeMaps = {
  routes: [
    {
      routeKey: "tongi-dsc",
      routeName: "Tongi <> DSC",
      imageUrl: "/img/tongi-route.png",
      mapLink: "https://maps.google.com/?q=Tongi+College+Gate",
      imageCaption: "Official Tongi Route Map & Corridor",
      stops: [
        { stopName: "Tongi College Gate", landmark: "Main Pickup Point", mapUrl: "https://maps.google.com/?q=Tongi+College+Gate" },
        { stopName: "Station Road", landmark: "Bus Stand Stoppage", mapUrl: "https://maps.google.com/?q=Tongi+Station+Road" },
        { stopName: "Kamarpara", landmark: "Mini Bus Stand", mapUrl: "https://maps.google.com/?q=Kamarpara+Tongi" },
        { stopName: "DSC Campus", landmark: "Terminal", mapUrl: "https://maps.google.com/?q=Daffodil+Smart+City+Bus+Terminal" },
      ],
    },
    ...require("./routeMapOthers"), // every other route
  ],
};

const rules = {
  title: "Rules & Guidelines",
  subtitle: "Official campus bus rules, boarding etiquette and safety guidelines.",
  rulesList: [
    "Every student must carry a valid transport card. Buses are strictly prohibited without one.",
    "Wear your university ID card while travelling and when boarding the bus.",
    "Be respectful to the driver, helper and fellow passengers. Harassment of any kind will be reported.",
    "Report problems, lost items or misconduct through the Complain box or to the transport committee.",
    "Seating arrangement (applies until further notice) – Seats for faculty: the first two seats on each side at the front of the bus are reserved for faculty.",
    "Seating arrangement – Seats for girls: from the seats after the faculty seats up to the middle of the bus are for girls.",
    "Seating arrangement – Boys and girls sitting together: if a boy and a girl want to sit together, they must use the designated seats in the middle of the bus.",
    "Seating arrangement – Seats for boys: the seats from the middle of the bus to the back are for boys.",
    "Seating arrangement – Seat beside the driver: girls are strictly not allowed to sit in the seat beside the driver.",
    "Seating arrangement – When faculty are not present: if no faculty are on the bus, girls may sit in the seats reserved for faculty.",
    "All students are kindly requested to follow the seating rules above. The committee will take action against anyone who does not follow them.",
  ],
};

const knowledge = { items: require("./knowledgeDefaults") };

const groups = { groups: [] }; // the committee adds the Messenger group links

module.exports = { schedule, routeMaps, rules, groups, knowledge };
