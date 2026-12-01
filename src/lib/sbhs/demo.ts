// Demo mode: made-up sample content shown only while no SBHS account is connected.
// It is always labelled as sample data in the interface.
import { addDays } from "../time";
import type { Bell, CycleDay, Lesson, NoticeList, Profile, SchoolEvent } from "../types";

export const DEMO_PROFILE: Profile = {
  givenName: "Trevor",
  surname: "Li",
  yearGroup: "7",
  rollClass: "",
  email: "",
};

/** Used only if the school's public bell times can't be loaded in demo mode. */
export const DEMO_BELLS: Bell[] = [
  { id: "1", label: "1", start: "09:00", end: "10:00", kind: "class" },
  { id: "2", label: "2", start: "10:05", end: "11:05", kind: "class" },
  { id: "R", label: "Recess", start: "11:05", end: "11:22", kind: "break" },
  { id: "3", label: "3", start: "11:25", end: "12:25", kind: "class" },
  { id: "4", label: "4", start: "12:30", end: "13:30", kind: "class" },
  { id: "MTL1", label: "Lunch 1", start: "13:30", end: "13:50", kind: "break" },
  { id: "MTL2", label: "Lunch 2", start: "13:50", end: "14:07", kind: "break" },
  { id: "5", label: "5", start: "14:10", end: "15:10", kind: "class" },
  { id: "EoD", label: "End of Day", start: "15:10", end: null, kind: "other" },
];

const SUBJECTS: Array<[string, string, string]> = [
  ["7 English E", "R Hartley", "404"],
  ["7 Values Education 1", "A Brennan", "506"],
  ["7 Mathematics E", "W Okafor", "108"],
  ["7 History E", "M Castellanos", "402"],
  ["7 Science E", "V Lindqvist", "302"],
  ["7 Geography E", "S Marlowe", "211"],
  ["7 PDHPE E", "D Farrow", "Gym"],
  ["7 Music E", "K Yamada", "201"],
  ["7 Visual Arts E", "P Devlin", "105"],
  ["7 Technology E", "T Abara", "701"],
];

export function demoLessons(dayNumber: number): Record<string, Lesson> {
  const out: Record<string, Lesson> = {};
  for (let p = 1; p <= 5; p++) {
    // Day 7 lines up with the reference layout; other days rotate through the subjects.
    const index = dayNumber === 7 ? p - 1 : (dayNumber * 3 + p * 7) % SUBJECTS.length;
    const subject = SUBJECTS[index];
    if (!subject) continue;
    out[String(p)] = { period: String(p), title: subject[0], teacher: subject[1], room: subject[2], note: "" };
  }
  return out;
}

export function demoCycle(): CycleDay[] {
  const names = ["Mon", "Tue", "Wed", "Thu", "Fri"];
  return Array.from({ length: 15 }, (_, i) => ({
    dayNumber: i + 1,
    dayName: `${names[i % 5] ?? ""}${"ABC"[Math.floor(i / 5)] ?? ""}`,
    lessons: demoLessons(i + 1),
  }));
}

export function demoNotices(today: string): NoticeList {
  return {
    date: today,
    notices: [
      {
        id: "demo-1", title: "Sample notice: Library opening hours", author: "Sample author", audience: "All years",
        body: "This is a sample notice shown in demo mode. Real notices appear here once an SBHS account is connected.",
        isMeeting: false, meeting: "", years: [], dates: [], priority: 0,
      },
      {
        id: "demo-2", title: "Sample notice: Chess club meeting", author: "Sample author", audience: "Years 7–9",
        body: "A sample meeting notice, to show how meetings are marked.", isMeeting: true, meeting: "Lunch",
        years: ["7", "8", "9"], dates: [], priority: 0,
      },
      {
        id: "demo-3", title: "Sample notice: Uniform reminder", author: "Sample author", audience: "All years",
        body: "Another sample notice. None of this content comes from the school.", isMeeting: false, meeting: "",
        years: [], dates: [], priority: 0,
      },
    ],
  };
}

export function demoEvents(today: string): SchoolEvent[] {
  return [
    { id: "demo-e1", date: today, time: "15:30", title: "Sample event: After-school activity", detail: "", type: "sample" },
    { id: "demo-e2", date: addDays(today, 3), time: "", title: "Sample event: Year assembly", detail: "", type: "sample" },
    { id: "demo-e3", date: addDays(today, 9), time: "09:00", title: "Sample event: Excursion", detail: "", type: "sample" },
  ];
}
