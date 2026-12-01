import { describe, expect, it } from "vitest";

import { groupHomework } from "@/lib/homework";
import { DEMO_BELLS, demoLessons } from "@/lib/sbhs/demo";
import { buildRows, getStatus } from "@/lib/timetable";
import type { Homework } from "@/lib/types";

const at = (h: number, m: number, s = 0) => h * 3600 + m * 60 + s;
const rows = buildRows(DEMO_BELLS, demoLessons(7));

describe("current lesson from bell times", () => {
  it("highlights period 2 at 10:59:37 with 5:23 left until recess", () => {
    const status = getStatus(rows, at(10, 59, 37));
    expect(status.current?.id).toBe("2");
    expect(status.secondsLeft).toBe(323);
    expect(status.next?.label).toBe("Recess");
  });

  it("shows recess and lunch as breaks between lessons", () => {
    expect(rows.map((r) => r.kind === "break" ? r.label : r.kind)).toEqual([
      "class", "class", "Recess", "class", "class", "Lunch", "class", "end",
    ]);
    expect(getStatus(rows, at(13, 55)).current?.label).toBe("Lunch");
  });

  it("counts down to the next lesson between bells and finishes after the last one", () => {
    const between = getStatus(rows, at(10, 2));
    expect(between.current).toBeNull();
    expect(between.next?.id).toBe("2");
    expect(between.secondsLeft).toBe(180);
    expect(getStatus(rows, at(15, 30)).phase).toBe("after");
    expect(getStatus(rows, at(8, 0)).phase).toBe("before");
  });
});

describe("homework sections", () => {
  const hw = (id: string, dueDate: string, completed = false): Homework => ({
    id, title: id, subject: "", description: "", dueDate, completed, priority: "normal",
    source: "manual", canvasCourseId: null, canvasAssignmentId: null,
  });

  it("splits into overdue, upcoming and completed, sorted by due date", () => {
    const groups = groupHomework(
      [hw("late", "2026-11-28"), hw("far", "2026-12-10"), hw("today", "2026-12-01"), hw("done", "2026-11-20", true)],
      "2026-12-01",
    );
    expect(groups.overdue.map((h) => h.id)).toEqual(["late"]);
    expect(groups.upcoming.map((h) => h.id)).toEqual(["today", "far"]);
    expect(groups.completed.map((h) => h.id)).toEqual(["done"]);
  });
});
