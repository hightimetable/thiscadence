import { beforeEach, describe, expect, it } from "vitest";

import { summariseAwards } from "@/lib/awards";
import { parseCanvasCourseUrl } from "@/lib/canvas";
import { adaptParticipation } from "@/lib/sbhs/adapters";
import { courseLinksStore, saveCourseLink } from "@/lib/store";
import type { Participation } from "@/lib/types";

const row = (year: string, categoryName: string, points: number): Participation =>
  ({ year, activity: "Activity", category: "", categoryName, points, pointsCap: null });

describe("award scheme", () => {
  it("gives one nomination for every 30 points in the same category, over all years", () => {
    const s = summariseAwards([row("2025", "Sports", 40), row("2026", "Sports", 19), row("2026", "Academic", 59)], []);
    expect(s.total).toBe(118);
    // 59 + 59 points: one nomination each, not three from the combined 118.
    expect(s.nominations).toBe(2);
  });

  it("reaches Bronze at 4 nominations and then aims for Silver at 8", () => {
    const s = summariseAwards([row("2026", "Sports", 120)], []);
    expect(s.reached?.name).toBe("Bronze award");
    expect(s.next).toMatchObject({ name: "Silver award", nominations: 8 });
    expect(summariseAwards([row("2026", "Sports", 119)], []).reached).toBeNull();
  });

  it("keeps manual points apart from verified ones and counts them only in their category", () => {
    const s = summariseAwards([row("2026", "Sports", 20)], [
      { id: "a", activity: "Carnival", points: "10", category: "sports" },
      { id: "b", activity: "Unknown", points: "60" },
    ]);
    expect(s).toMatchObject({ verified: 20, manual: 70, total: 90, nominations: 1, verifiedNominations: 0 });
  });

  it("treats an empty award record as no activities", () => {
    expect(adaptParticipation(false)).toEqual([]);
    expect(adaptParticipation({ "0": { year: "2026", activity: "Chess", points: 5 } })).toHaveLength(1);
    expect(() => adaptParticipation("nope")).toThrow();
  });
});

describe("Canvas course links", () => {
  beforeEach(() => courseLinksStore.set([]));

  it("takes the course number from a sydneyboyshigh.instructure.com course address", () => {
    expect(parseCanvasCourseUrl("https://sydneyboyshigh.instructure.com/courses/4348")).toEqual({
      ok: true, courseId: "4348", url: "https://sydneyboyshigh.instructure.com/courses/4348",
    });
    expect(parseCanvasCourseUrl(" sydneyboyshigh.instructure.com/courses/77/assignments?x=1 ")).toMatchObject({ ok: true, courseId: "77" });
  });

  it("refuses other sites and addresses without a course number", () => {
    for (const bad of [
      "", "hello", "https://sydneyboyshigh.instructure.com/", "https://sydneyboyshigh.instructure.com/courses/abc",
      "https://evil.com/courses/4348", "https://sydneyboyshigh.instructure.com.evil.com/courses/4348",
      "https://canvas.instructure.com/courses/4348", "javascript:alert(1)",
    ]) {
      expect(parseCanvasCourseUrl(bad).ok, bad).toBe(false);
    }
  });

  it("saves a course against one class only", () => {
    expect(saveCourseLink("Mathematics", "https://sydneyboyshigh.instructure.com/courses/4348").ok).toBe(true);
    expect(saveCourseLink("English", "https://sydneyboyshigh.instructure.com/courses/4348").ok).toBe(false);
    expect(saveCourseLink("mathematics ", "https://sydneyboyshigh.instructure.com/courses/5000").ok).toBe(true);
    expect(courseLinksStore.get()).toEqual([
      { id: "mathematics", className: "mathematics", courseId: "5000", url: "https://sydneyboyshigh.instructure.com/courses/5000" },
    ]);
  });
});
