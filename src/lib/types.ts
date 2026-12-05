// Typed models. User-created data lives in the browser; school data is fetched live.

export type Priority = "low" | "normal" | "high";

export interface Homework {
  id: string;
  title: string;
  subject: string;
  description: string;
  dueDate: string; // YYYY-MM-DD
  completed: boolean;
  priority: Priority;
  source: "manual" | "canvas";
  canvasCourseId: string | null;
  canvasAssignmentId: string | null;
}

export type EventCategory = "personal" | "study" | "sport" | "music" | "other";

export interface PersonalEvent {
  id: string;
  title: string;
  start: string; // YYYY-MM-DDTHH:mm:ss
  end: string;
  allDay: boolean;
  calendar: "personal";
  category: EventCategory;
  notes: string;
}

/** A row the student typed in themselves; every value is text. */
export type ManualItem = { id: string } & Record<string, string>;

export interface CalendarVisibility {
  school: boolean;
  personal: boolean;
  homework: boolean;
}

export interface Prefs {
  theme: "light" | "dark";
  displayName: string;
  timetableView: "daily" | "cycle";
  showWeekends: boolean;
  calendarVisibility: CalendarVisibility;
  notifications: { homework: boolean; notices: boolean };
}

export interface AwardsData {
  target: string;
  targets: ManualItem[];
  plan: ManualItem[];
  manualEntries: ManualItem[];
  houseStandings: ManualItem[];
}

/** A class's own Canvas course, pasted in by the student. */
export interface CourseLink {
  /** The class name, lower-cased, so the same class is found again. */
  id: string;
  className: string;
  courseId: string;
  url: string;
}

export interface ClipboardData {
  teams: ManualItem[];
  attendance: ManualItem[];
  absences: ManualItem[];
  extracurricular: ManualItem[];
}

// ---- School data (application objects produced by the adapters) ----

export interface Bell {
  id: string;
  label: string;
  start: string; // HH:mm
  end: string | null;
  kind: "class" | "break" | "other";
}

export interface DayInfo {
  date: string;
  term: number;
  week: number;
  weekType: string;
  dayNumber: number;
  dayName: string;
}

export interface Lesson {
  period: string;
  title: string;
  teacher: string;
  room: string;
  note: string;
}

export interface CycleDay {
  dayNumber: number;
  dayName: string;
  lessons: Record<string, Lesson>;
}

export interface Notice {
  id: string;
  title: string;
  body: string;
  author: string;
  audience: string;
  isMeeting: boolean;
  meeting: string;
  /** Year groups the notice is for; empty when SBHS doesn't say. */
  years: string[];
  /** Dates the notice runs on, as SBHS sends them. */
  dates: string[];
  /** Higher numbers come first; 0 when SBHS sends no weighting. */
  priority: number;
}

export interface NoticeList {
  date: string;
  notices: Notice[];
}

export interface SchoolEvent {
  id: string;
  date: string;
  time: string;
  title: string;
  detail: string;
  type: string;
}

export interface Profile {
  givenName: string;
  surname: string;
  yearGroup: string;
  rollClass: string;
  email: string;
}

export interface Participation {
  year: string;
  activity: string;
  category: string;
  categoryName: string;
  points: number;
  /** The points cap SBHS returns for this entry, when it returns one. */
  pointsCap: number | null;
}

/** One day's lessons as SBHS returned them, with the date SBHS says they are for. */
export interface DayLessons {
  date: string;
  dayName: string;
  routine: string;
  lessons: Record<string, Lesson>;
}

export interface Terms {
  terms: Array<{ term: number; start: string; end: string }>;
  /** Date -> the label SBHS gives that day. */
  publicHolidays: Record<string, string>;
  developmentDays: Record<string, string>;
}
