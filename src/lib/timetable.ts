import { hmToSeconds } from "./time";
import type { Bell, Lesson } from "./types";

export interface Row {
  id: string;
  kind: "class" | "break" | "end";
  label: string;
  start: string;
  end: string | null;
  lesson: Lesson | null;
}

/** Joins the school's bell times with the student's lessons into the rows of a day. */
export function buildRows(bells: Bell[], lessons: Record<string, Lesson>): Row[] {
  const rows: Row[] = [];
  for (const bell of bells) {
    const lesson = lessons[bell.id] ?? null;
    if (lesson) {
      rows.push({ id: bell.id, kind: "class", label: lesson.title, start: bell.start, end: bell.end, lesson });
    } else if (bell.kind === "break") {
      // "Lunch 1" and "Lunch 2" are one break for the student.
      const name = bell.label.replace(/\s*\d+$/, "");
      const prev = rows.at(-1);
      if (prev && prev.kind === "break" && prev.label === name) prev.end = bell.end;
      else rows.push({ id: bell.id, kind: "break", label: name, start: bell.start, end: bell.end, lesson: null });
    } else if (bell.end === null) {
      rows.push({ id: bell.id, kind: "end", label: "End of day", start: bell.start, end: null, lesson: null });
    }
  }
  return rows;
}

export interface Status {
  phase: "none" | "before" | "during" | "between" | "after";
  current: Row | null;
  next: Row | null;
  /** Until the current row ends, or until the next one starts when nothing is on. */
  secondsLeft: number | null;
  progress: number | null;
}

/** Works out what is on now and what is next from seconds since midnight in Sydney. */
export function getStatus(rows: Row[], seconds: number): Status {
  const timed = rows.filter((r) => r.kind !== "end");
  const first = timed[0];
  if (!first) return { phase: "none", current: null, next: null, secondsLeft: null, progress: null };

  const current =
    timed.find((r) => r.end !== null && seconds >= hmToSeconds(r.start) && seconds < hmToSeconds(r.end)) ?? null;
  const next = timed.find((r) => hmToSeconds(r.start) > seconds) ?? null;

  if (current && current.end !== null) {
    const start = hmToSeconds(current.start);
    const end = hmToSeconds(current.end);
    return {
      phase: "during",
      current,
      next,
      secondsLeft: end - seconds,
      progress: end > start ? (seconds - start) / (end - start) : null,
    };
  }
  if (next) {
    return {
      phase: seconds < hmToSeconds(first.start) ? "before" : "between",
      current: null,
      next,
      secondsLeft: hmToSeconds(next.start) - seconds,
      progress: null,
    };
  }
  return { phase: "after", current: null, next: null, secondsLeft: null, progress: null };
}

const SUBJECT_HINTS: Array<[RegExp, number]> = [
  [/english/i, 1],
  [/values|philosophy/i, 2],
  [/math/i, 3],
  [/history/i, 4],
  [/science|physics|chemistry|biology/i, 5],
  [/geography/i, 6],
  [/pdhpe|sport|pe\b/i, 7],
  [/music|art|drama/i, 8],
];

/** A stable colour for a subject, as a design token. */
export function subjectColor(title: string): string {
  for (const [pattern, index] of SUBJECT_HINTS) if (pattern.test(title)) return `var(--subject-${index})`;
  let hash = 0;
  for (let i = 0; i < title.length; i++) hash = (hash * 31 + title.charCodeAt(i)) >>> 0;
  return `var(--subject-${(hash % 8) + 1})`;
}
