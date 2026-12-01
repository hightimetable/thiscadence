// Data adapters: turn raw SBHS responses into the app's own objects.
// Only fields SBHS returns are read; anything unrecognised is an error, never a guess.
import type { Bell, CycleDay, DayInfo, Lesson, NoticeList, Participation, Profile, SchoolEvent } from "../types";

type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => typeof x === "object" && x !== null && !Array.isArray(x);
const str = (x: unknown): string => (typeof x === "string" ? x.trim() : typeof x === "number" ? String(x) : "");
const obj = (x: unknown): Obj => (isObj(x) ? x : {});

class AdapterError extends Error {
  constructor(what: string) {
    super(`SBHS sent ${what} in a format Synchron doesn't recognise.`);
  }
}

export function adaptBells(raw: unknown): Bell[] {
  if (!isObj(raw)) throw new AdapterError("bell times");
  const bells = raw["bells"];
  if (!Array.isArray(bells)) return [];
  return bells.flatMap((b): Bell[] => {
    if (!isObj(b)) return [];
    const start = str(b["startTime"]) || str(b["time"]);
    if (!start) return [];
    const type = str(b["type"]);
    return [{
      id: str(b["period"]) || str(b["bell"]),
      label: str(b["bell"]),
      start,
      end: str(b["endTime"]) || null,
      kind: type === "T" ? "class" : type === "R" ? "break" : "other",
    }];
  });
}

export function adaptDays(raw: unknown): Record<string, DayInfo> {
  const out: Record<string, DayInfo> = {};
  for (const [date, d] of Object.entries(obj(raw))) {
    if (!isObj(d)) continue;
    out[date] = {
      date,
      term: Number(d["term"]) || 0,
      week: Number(d["week"]) || 0,
      weekType: str(d["weekType"]),
      dayNumber: Number(d["dayNumber"]) || 0,
      dayName: str(d["dayName"]),
    };
  }
  return out;
}

function adaptPeriods(periods: Obj, subjects: Obj): Record<string, Lesson> {
  const out: Record<string, Lesson> = {};
  for (const [key, p] of Object.entries(periods)) {
    if (!isObj(p)) continue;
    const code = str(p["title"]);
    if (!code) continue;
    const subject = obj(subjects[str(p["year"]) + code] ?? subjects[code]);
    out[key] = {
      period: key,
      title: str(subject["title"]) || code,
      teacher: str(p["fullTeacher"]) || str(subject["fullTeacher"]) || str(p["teacher"]),
      room: str(p["room"]),
      note: "",
    };
  }
  return out;
}

export function adaptDayTimetable(raw: unknown): Record<string, Lesson> {
  const outer = obj(obj(raw)["timetable"]);
  const inner = obj(outer["timetable"]);
  if (!isObj(inner["periods"])) {
    if (Array.isArray(inner["periods"])) return {}; // a day with no lessons
    throw new AdapterError("today's timetable");
  }
  const lessons = adaptPeriods(inner["periods"], obj(outer["subjects"]));
  for (const [key, v] of Object.entries(obj(obj(raw)["roomVariations"]))) {
    const lesson = lessons[key];
    const roomTo = str(obj(v)["roomTo"]);
    if (lesson && roomTo) {
      lesson.room = roomTo;
      lesson.note = "Room change";
    }
  }
  for (const [key, v] of Object.entries(obj(obj(raw)["classVariations"]))) {
    const lesson = lessons[key];
    const type = str(obj(v)["type"]);
    if (!lesson) continue;
    if (type === "nocover") lesson.note = "No teacher";
    if (type === "replacement") {
      lesson.teacher = str(obj(v)["casualSurname"]) || lesson.teacher;
      lesson.note = "Substitute";
    }
  }
  return lessons;
}

export function adaptCycle(raw: unknown): CycleDay[] {
  const root = obj(raw);
  if (!isObj(root["days"])) throw new AdapterError("the cycle timetable");
  const subjects = obj(root["subjects"]);
  return Object.entries(root["days"])
    .flatMap(([key, d]): CycleDay[] =>
      isObj(d) ? [{ dayNumber: Number(key) || 0, dayName: str(d["dayname"]), lessons: adaptPeriods(obj(d["periods"]), subjects) }] : [],
    )
    .sort((a, b) => a.dayNumber - b.dayNumber);
}

/** Notices arrive as HTML; only their text is shown. */
function htmlToText(html: string): string {
  const spaced = html.replace(/<\/(p|div|li|h\d)>|<br\s*\/?>/gi, "$&\n");
  const doc = new DOMParser().parseFromString(spaced, "text/html");
  return (doc.body.textContent ?? "").replace(/\n{3,}/g, "\n\n").trim();
}

export function adaptNotices(raw: unknown): NoticeList {
  const root = obj(raw);
  const list = root["notices"];
  if (!Array.isArray(list)) throw new AdapterError("the notices");
  return {
    date: str(root["date"]),
    notices: list.flatMap((n) => {
      if (!isObj(n)) return [];
      const title = str(n["title"]);
      if (!title) return [];
      const isMeeting = n["isMeeting"] === true || n["isMeeting"] === 1 || n["isMeeting"] === "1";
      return [{
        id: str(n["id"]) || title,
        title,
        body: htmlToText(str(n["content"])),
        author: str(n["authorName"]),
        audience: str(n["displayYears"]),
        isMeeting,
        meeting: isMeeting ? [str(n["meetingDate"]), str(n["meetingTime"])].filter(Boolean).join(" ") : "",
      }];
    }),
  };
}

export function adaptEvents(raw: unknown): SchoolEvent[] {
  if (!Array.isArray(raw)) throw new AdapterError("the school calendar");
  const out: SchoolEvent[] = [];
  raw.forEach((day, i) => {
    const date = str(obj(obj(day)["info"])["date"]);
    const items = obj(day)["items"];
    if (!date || !Array.isArray(items)) return;
    items.forEach((item, j) => {
      if (!isObj(item)) return;
      const title = str(item["title"]) || str(item["subject"]) || str(item["activity"]);
      if (!title) return;
      out.push({
        id: `${date}-${i}-${j}`,
        date,
        time: /^\d{1,2}:\d{2}/.test(str(item["time"])) ? str(item["time"]).slice(0, 5).padStart(5, "0") : "",
        title,
        detail: str(item["description"]),
        type: str(item["type"]),
      });
    });
  });
  return out;
}

export function adaptProfile(raw: unknown): Profile {
  const o = obj(raw);
  if (!str(o["givenName"]) && !str(o["surname"])) throw new AdapterError("your profile");
  return {
    givenName: str(o["givenName"]),
    surname: str(o["surname"]),
    yearGroup: str(o["yearGroup"]),
    rollClass: str(o["rollClass"]),
    email: str(o["email"]),
  };
}

export function adaptParticipation(raw: unknown): Participation[] {
  if (!Array.isArray(raw)) throw new AdapterError("your award scheme record");
  return raw.flatMap((p) => {
    if (!isObj(p) || !str(p["activity"])) return [];
    return [{
      year: str(p["year"]),
      activity: str(p["activity"]),
      category: str(p["categoryName"]) || str(p["category"]),
      points: Number(p["points"]) || 0,
    }];
  });
}
