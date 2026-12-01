import { addDays } from "./time";
import type { CalendarVisibility, Homework, PersonalEvent, SchoolEvent } from "./types";

export interface CalItem {
  id: string;
  refId: string;
  date: string;
  time: string;
  title: string;
  detail: string;
  kind: "school" | "personal" | "homework";
  color: string;
  done: boolean;
}

export const CATEGORY_COLORS: Record<string, string> = {
  personal: "var(--subject-2)",
  study: "var(--subject-5)",
  sport: "var(--subject-7)",
  music: "var(--subject-8)",
  other: "var(--subject-4)",
};

export const KIND_COLORS = { school: "var(--primary)", homework: "var(--subject-3)" } as const;

/** One list for the calendar; school, personal and homework entries keep their own kind. */
export function buildCalItems(input: {
  school: SchoolEvent[];
  personal: PersonalEvent[];
  homework: Homework[];
  visibility: CalendarVisibility;
}): CalItem[] {
  const items: CalItem[] = [];
  if (input.visibility.school) {
    for (const e of input.school) {
      items.push({
        id: `s-${e.id}`, refId: e.id, date: e.date, time: e.time, title: e.title, detail: e.detail,
        kind: "school", color: KIND_COLORS.school, done: false,
      });
    }
  }
  if (input.visibility.personal) {
    for (const e of input.personal) {
      const first = e.start.slice(0, 10);
      const last = e.end.slice(0, 10) >= first ? e.end.slice(0, 10) : first;
      for (let day = first, n = 0; day <= last && n < 60; day = addDays(day, 1), n++) {
        items.push({
          id: `p-${e.id}-${day}`, refId: e.id, date: day,
          time: e.allDay || day !== first ? "" : e.start.slice(11, 16),
          title: e.title, detail: e.notes, kind: "personal",
          color: CATEGORY_COLORS[e.category] ?? "var(--subject-2)", done: false,
        });
      }
    }
  }
  if (input.visibility.homework) {
    for (const h of input.homework) {
      items.push({
        id: `h-${h.id}`, refId: h.id, date: h.dueDate, time: "", title: h.title, detail: h.subject,
        kind: "homework", color: KIND_COLORS.homework, done: h.completed,
      });
    }
  }
  return items.sort((a, b) => (a.date + (a.time || "00:00")).localeCompare(b.date + (b.time || "00:00")));
}
