// Local storage service: everything the student creates stays in their browser.
import { useSyncExternalStore } from "react";
import { z } from "zod";

import { CANVAS_HOME, classKey, parseCanvasCourseUrl, type CanvasParse } from "./canvas";
import { demoHomework, demoPersonalEvents } from "./sbhs/demo";
import { sydneyParts } from "./time";
import type {
  AwardsData, CalendarVisibility, ClipboardData, CourseLink, Homework, ManualItem, PersonalEvent, Prefs,
} from "./types";

const PREFIX = "cadence.";

// The app was briefly called by another name: carry over what was saved under it, once.
const LEGACY_PREFIX = "bell" + "wise.";
if (typeof window !== "undefined") {
  try {
    const ls = window.localStorage;
    const old = Array.from({ length: ls.length }, (_, i) => ls.key(i) ?? "").filter((k) => k.startsWith(LEGACY_PREFIX));
    for (const key of old) {
      const next = PREFIX + key.slice(LEGACY_PREFIX.length);
      const value = ls.getItem(key);
      if (value !== null && ls.getItem(next) === null) ls.setItem(next, value);
      ls.removeItem(key);
    }
  } catch {
    // Storage is unavailable; nothing to carry over.
  }
}

export interface Store<T> {
  get(): T;
  set(value: T): void;
  update(fn: (value: T) => T): void;
  reset(): void;
  /** Reads the value in a component; the saved value appears once the page is running. */
  use(): T;
}

const dataStores: Array<{ reset(): void }> = [];

// ---- Demo preview ----
// While the demo preview is on, everything the visitor creates is kept apart from real
// data: under its own keys, in this tab only, and thrown away when the preview ends.
const DEMO_PREFIX = `${PREFIX}demo.`;
const DEMO_FLAG = `${DEMO_PREFIX}on`;
let demo: boolean | null = null;
const demoListeners = new Set<() => void>();
const forgetCached: Array<() => void> = [];

export function isDemo(): boolean {
  if (typeof window === "undefined") return false;
  if (demo === null) {
    try {
      demo = window.sessionStorage.getItem(DEMO_FLAG) === "1";
    } catch {
      demo = false;
    }
  }
  return demo;
}

/** Turns the demo preview on or off. Either way it starts from a clean set of demo data. */
export function setDemo(on: boolean) {
  try {
    const s = window.sessionStorage;
    const keys: string[] = [];
    for (let i = 0; i < s.length; i++) {
      const k = s.key(i);
      if (k?.startsWith(DEMO_PREFIX)) keys.push(k);
    }
    keys.forEach((k) => s.removeItem(k));
    if (on) s.setItem(DEMO_FLAG, "1");
  } catch {
    // Storage unavailable: the preview still works for this visit.
  }
  demo = on;
  forgetCached.forEach((f) => f());
  demoListeners.forEach((l) => l());
}

function subscribeDemo(listener: () => void) {
  demoListeners.add(listener);
  return () => {
    demoListeners.delete(listener);
  };
}

/** True while the demo preview is on; false until the page is running in the browser. */
export const useDemo = (): boolean => useSyncExternalStore(subscribeDemo, isDemo, () => false);

/** `demoSeed` is what a store of student-created data starts with in the demo preview. */
export function createStore<T>(key: string, initial: T, clean: (raw: unknown) => T, userData = true, demoSeed?: () => T): Store<T> {
  const listeners = new Set<() => void>();
  let cache: { value: T } | null = null;

  // Student-created data switches to its own demo copy; sign-in state never does.
  const place = () => {
    const inDemo = userData && isDemo();
    return { inDemo, storage: inDemo ? window.sessionStorage : window.localStorage, name: (inDemo ? DEMO_PREFIX : PREFIX) + key };
  };

  const read = (): T => {
    if (cache) return cache.value;
    let value = initial;
    try {
      const { inDemo, storage, name } = place();
      if (inDemo && demoSeed) value = demoSeed();
      const raw = storage.getItem(name);
      if (raw !== null) value = clean(JSON.parse(raw));
    } catch {
      // Unreadable: keep the starting value.
    }
    cache = { value };
    return value;
  };
  const emit = () => listeners.forEach((l) => l());
  const set = (value: T) => {
    cache = { value };
    try {
      const { storage, name } = place();
      storage.setItem(name, JSON.stringify(value));
    } catch {
      // Storage full or unavailable: the value still holds for this visit.
    }
    emit();
  };
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    const onStorage = (e: StorageEvent) => {
      if (e.key === PREFIX + key) {
        cache = null;
        listener();
      }
    };
    window.addEventListener("storage", onStorage);
    return () => {
      listeners.delete(listener);
      window.removeEventListener("storage", onStorage);
    };
  };
  const store: Store<T> = {
    get: read,
    set,
    update: (fn) => set(fn(read())),
    reset: () => {
      cache = { value: initial };
      try {
        const { storage, name } = place();
        storage.removeItem(name);
      } catch {
        // nothing to remove
      }
      emit();
    },
    use: () => useSyncExternalStore(subscribe, read, () => initial),
  };
  if (userData) {
    dataStores.push(store);
    forgetCached.push(() => {
      cache = null;
      emit();
    });
  }
  return store;
}

export const uid = () => crypto.randomUUID();

// ---- Cleaning (also used for imports, so placeholder or broken entries are dropped) ----

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const DATETIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/;

const homeworkSchema = z.object({
  id: z.string().min(1).max(100),
  title: z.string().min(1).max(200),
  subject: z.string().max(100).catch(""),
  description: z.string().max(5000).catch(""),
  dueDate: z.string().regex(DATE),
  completed: z.boolean().catch(false),
  priority: z.enum(["low", "normal", "high"]).catch("normal"),
  source: z.enum(["manual", "canvas"]).catch("manual"),
  canvasCourseId: z.string().nullable().catch(null),
  canvasAssignmentId: z.string().nullable().catch(null),
});

const eventSchema = z.object({
  id: z.string().min(1).max(100),
  title: z.string().min(1).max(200),
  start: z.string().regex(DATETIME),
  end: z.string().regex(DATETIME),
  allDay: z.boolean().catch(false),
  calendar: z.literal("personal").catch("personal"),
  category: z.enum(["personal", "study", "sport", "music", "other"]).catch("personal"),
  notes: z.string().max(5000).catch(""),
});

const visibilitySchema = z.object({
  school: z.boolean().catch(true),
  personal: z.boolean().catch(true),
  homework: z.boolean().catch(true),
});

export const DEFAULT_PREFS: Prefs = {
  theme: "light",
  displayName: "",
  timetableView: "daily",
  showWeekends: true,
  calendarVisibility: { school: true, personal: true, homework: true },
  notifications: { homework: true, notices: true },
};

const prefsSchema = z.object({
  theme: z.enum(["light", "dark"]).catch("light"),
  displayName: z.string().max(60).catch(""),
  timetableView: z.enum(["daily", "cycle"]).catch("daily"),
  showWeekends: z.boolean().catch(true),
  calendarVisibility: visibilitySchema.catch(DEFAULT_PREFS.calendarVisibility),
  notifications: z
    .object({ homework: z.boolean().catch(true), notices: z.boolean().catch(true) })
    .catch(DEFAULT_PREFS.notifications),
});

function record(raw: unknown): Record<string, unknown> {
  return typeof raw === "object" && raw !== null && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
}

function listOf(raw: unknown, key: string): unknown[] {
  if (Array.isArray(raw)) return raw;
  const inner = record(raw)[key];
  return Array.isArray(inner) ? inner : [];
}

export function cleanHomework(raw: unknown): Homework[] {
  return listOf(raw, "items").flatMap((r) => {
    const p = homeworkSchema.safeParse(r);
    return p.success ? [p.data] : [];
  });
}

export function cleanEvents(raw: unknown): PersonalEvent[] {
  return listOf(raw, "events").flatMap((r) => {
    const p = eventSchema.safeParse(r);
    return p.success ? [p.data] : [];
  });
}

export function cleanVisibility(raw: unknown): CalendarVisibility {
  const p = visibilitySchema.safeParse(raw);
  return p.success ? p.data : DEFAULT_PREFS.calendarVisibility;
}

export function cleanItems(raw: unknown): ManualItem[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, 500).flatMap((r) => {
    const o = record(r);
    const id = o["id"];
    if (typeof id !== "string" || id === "") return [];
    const item: ManualItem = { id };
    for (const [k, v] of Object.entries(o)) if (typeof v === "string") item[k] = v.slice(0, 500);
    return [item];
  });
}

function cleanPrefs(raw: unknown): Prefs {
  const p = prefsSchema.safeParse(raw);
  return p.success ? p.data : DEFAULT_PREFS;
}

function cleanAwards(raw: unknown): AwardsData {
  const o = record(raw);
  const target = o["target"];
  return {
    target: typeof target === "string" ? target.slice(0, 10) : "",
    targets: cleanItems(o["targets"]),
    plan: cleanItems(o["plan"]),
    manualEntries: cleanItems(o["manualEntries"]),
    houseStandings: cleanItems(o["houseStandings"]),
  };
}

function cleanClipboard(raw: unknown): ClipboardData {
  const o = record(raw);
  return {
    teams: cleanItems(o["teams"]),
    attendance: cleanItems(o["attendance"]),
    absences: cleanItems(o["absences"]),
    extracurricular: cleanItems(o["extracurricular"]),
  };
}

/** Only links that still pass the Canvas checks are kept, one per class. */
function cleanCourseLinks(raw: unknown): CourseLink[] {
  const seen = new Set<string>();
  return listOf(raw, "links").slice(0, 200).flatMap((r) => {
    const o = record(r);
    const className = typeof o["className"] === "string" ? o["className"].trim().slice(0, 200) : "";
    const parsed = parseCanvasCourseUrl(typeof o["url"] === "string" ? o["url"] : "");
    const id = classKey(className);
    if (!className || !parsed.ok || seen.has(id)) return [];
    seen.add(id);
    return [{ id, className, courseId: parsed.courseId, url: parsed.url }];
  });
}

// The Canvas link first shipped with an address that isn't the school's Canvas site.
const OLD_CANVAS_HOME = "https://canvas.sydneyhigh.school/";
const cleanLinks = (raw: unknown): ManualItem[] =>
  cleanItems(raw).map((l) => (l.id === "canvas" && l["url"] === OLD_CANVAS_HOME ? { ...l, url: CANVAS_HOME } : l));

const cleanIds = (raw: unknown): string[] =>
  Array.isArray(raw) ? raw.filter((x): x is string => typeof x === "string").slice(0, 2000) : [];

// ---- Stores ----

export const DEFAULT_LINKS: ManualItem[] = [
  { id: "student-portal", label: "Student Portal", url: "https://student.sbhs.net.au/" },
  { id: "canvas", label: "Canvas", url: CANVAS_HOME },
  { id: "gmail", label: "Gmail", url: "https://mail.google.com/" },
  { id: "clipboard", label: "Clipboard", url: "https://portal.clipboard.app/sbhs/calendar" },
  { id: "school-website", label: "School website", url: "https://www.sydneyboyshigh.com/" },
];

export const homeworkStore = createStore<Homework[]>("homework", [], cleanHomework, true, () => demoHomework(sydneyParts(new Date()).date));
export const eventsStore = createStore<PersonalEvent[]>("events", [], cleanEvents, true, () => demoPersonalEvents(sydneyParts(new Date()).date));
export const prefsStore = createStore<Prefs>("prefs", DEFAULT_PREFS, cleanPrefs);
export const awardsStore = createStore<AwardsData>("awards", cleanAwards(null), cleanAwards);
export const clipboardStore = createStore<ClipboardData>("clipboard", cleanClipboard(null), cleanClipboard);
export const linksStore = createStore<ManualItem[]>("links", DEFAULT_LINKS, cleanLinks);
export const courseLinksStore = createStore<CourseLink[]>("courseLinks", [], cleanCourseLinks);
export const canvasLinksStore = createStore<ManualItem[]>("canvasLinks", [], cleanItems);
export const readNoticesStore = createStore<string[]>("readNotices", [], cleanIds);

// ---- Reusable CRUD for lists ----

export function upsert<T extends { id: string }>(store: Store<T[]>, item: T) {
  store.update((list) => (list.some((x) => x.id === item.id) ? list.map((x) => (x.id === item.id ? item : x)) : [...list, item]));
}

export function remove<T extends { id: string }>(store: Store<T[]>, id: string) {
  store.update((list) => list.filter((x) => x.id !== id));
}

// ---- Canvas course links ----

/** Saves the pasted Canvas course for one class. A course already saved for another class is refused. */
export function saveCourseLink(className: string, input: string): CanvasParse {
  const parsed = parseCanvasCourseUrl(input);
  if (!parsed.ok) return parsed;
  const id = classKey(className);
  const other = courseLinksStore.get().find((l) => l.courseId === parsed.courseId && l.id !== id);
  if (other) {
    return { ok: false, error: `Course ${parsed.courseId} is already saved for ${other.className}. Each class has its own Canvas course.` };
  }
  upsert(courseLinksStore, { id, className: className.trim(), courseId: parsed.courseId, url: parsed.url });
  return parsed;
}

export const removeCourseLink = (className: string) => remove(courseLinksStore, classKey(className));

// ---- JSON import and export ----

export const exportHomework = () => ({ version: 1, items: homeworkStore.get() });
export const exportCalendar = () => ({
  version: 1,
  events: eventsStore.get(),
  calendarVisibility: prefsStore.get().calendarVisibility,
});

export function exportAll() {
  return {
    app: "cadence",
    version: 1,
    exportedAt: new Date().toISOString(),
    homework: exportHomework(),
    personalCalendar: exportCalendar(),
    awards: { version: 1, ...awardsStore.get() },
    clipboard: { version: 1, ...clipboardStore.get() },
    links: linksStore.get(),
    canvasLinks: { version: 1, pages: canvasLinksStore.get() },
    courseLinks: { version: 1, links: courseLinksStore.get() },
    preferences: prefsStore.get(),
    readNotices: readNoticesStore.get(),
  };
}

/** Merges imported rows into a list by id and reports how many were usable. */
export function importInto<T extends { id: string }>(store: Store<T[]>, incoming: T[]): number {
  store.update((list) => {
    const ids = new Set(incoming.map((x) => x.id));
    return [...list.filter((x) => !ids.has(x.id)), ...incoming];
  });
  return incoming.length;
}

/** Restores a full export. Sections that are missing are left as they are. */
export function importAll(raw: unknown): number {
  const o = record(raw);
  let sections = 0;
  const has = (key: string) => o[key] !== undefined && sections++ >= 0;
  if (has("homework")) homeworkStore.set(cleanHomework(o["homework"]));
  if (has("personalCalendar")) {
    eventsStore.set(cleanEvents(o["personalCalendar"]));
    const vis = record(o["personalCalendar"])["calendarVisibility"];
    if (vis !== undefined) prefsStore.update((p) => ({ ...p, calendarVisibility: cleanVisibility(vis) }));
  }
  if (has("awards")) awardsStore.set(cleanAwards(o["awards"]));
  if (has("clipboard")) clipboardStore.set(cleanClipboard(o["clipboard"]));
  if (has("links")) linksStore.set(cleanLinks(o["links"]));
  if (has("courseLinks")) courseLinksStore.set(cleanCourseLinks(o["courseLinks"]));
  if (has("canvasLinks")) canvasLinksStore.set(cleanItems(record(o["canvasLinks"])["pages"]));
  if (has("preferences")) prefsStore.set(cleanPrefs(o["preferences"]));
  if (has("readNotices")) readNoticesStore.set(cleanIds(o["readNotices"]));
  return sections;
}

export function resetAll() {
  dataStores.forEach((s) => s.reset());
}

export function downloadJson(filename: string, data: unknown) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
