/** The bus timetable slots students choose from. Keep in sync with GOING_TIMES / COMING_TIMES in src/config/constants.js. */

export const DAYS = ["Saturday", "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday"];

export const GOING_BUSES = [["07:00", "7:00 AM"], ["08:30", "8:30 AM"], ["10:00", "10:00 AM"], ["12:00", "12:00 PM"]];
export const COMING_BUSES = [["11:15", "11:15 AM"], ["13:30", "1:30 PM"], ["16:20", "4:20 PM"], ["18:10", "6:10 PM"]];

export const GOING_LABELS = GOING_BUSES.map(([, label]) => label);
export const COMING_LABELS = COMING_BUSES.map(([, label]) => label);
