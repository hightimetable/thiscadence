import { addDays, weekdayIndex } from "./time";
import type { CalendarVisibility, Homework, Notice, PersonalEvent, SchoolEvent, Terms } from "./types";

/**
 * Why there is no school on a date, from the term dates SBHS publishes and the name
 * SBHS gives the day ("holiday", "weekend").
 */
export function dayOffReason(date: string, terms: Terms | undefined, dayName = ""): string {
  const label = terms?.publicHolidays[date] ?? terms?.developmentDays[date];
  if (weekdayIndex(date) >= 5) return "Weekend";
  if (label) return label;
  if (terms && terms.terms.length > 0 && !terms.terms.some((t) => date >= t.start && date <= t.end)) return "School holidays";
  return dayName.toLowerCase() === "holiday" ? "Holiday" : "No school";
}

/** Term starts and ends, and weekday non-teaching days, as school calendar entries. */
export function termEvents(terms: Terms, from: string, to: string): SchoolEvent[] {
  const out: SchoolEvent[] = [];
  const add = (date: string, title: string) => {
    if (date >= from && date <= to) out.push({ id: `term-${date}-${title}`, date, time: "", title, detail: "", type: "term" });
  };
  for (const t of terms.terms) {
    add(t.start, `Term ${t.term} starts`);
    add(t.end, `Term ${t.term} ends`);
  }
  for (const [date, label] of Object.entries({ ...terms.developmentDays, ...terms.publicHolidays })) {
    if (weekdayIndex(date) < 5) add(date, label || "No school");
  }
  return out;
}

/** Notices for one year group. Notices that don't name any year are for everyone. */
export function noticesForYear(notices: Notice[], yearGroup: string): Notice[] {
  if (!yearGroup) return notices;
  return notices.filter((n) => n.years.length === 0 || n.years.includes(yearGroup));
}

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
