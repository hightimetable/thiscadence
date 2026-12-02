import { QueryClient } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";

import { importSchoolData } from "@/lib/school-data";
import { enterDemo, exitDemo, tokensStore } from "@/lib/sbhs/auth";
import { sbhsGet } from "@/lib/sbhs/client";
import { homeworkStore, isDemo, upsert } from "@/lib/store";
import type { Homework } from "@/lib/types";

const hw = (id: string): Homework => ({
  id, title: id, subject: "", description: "", dueDate: "2026-12-03", completed: false, priority: "normal",
  source: "manual", canvasCourseId: null, canvasAssignmentId: null,
});

afterEach(() => {
  exitDemo();
  tokensStore.set(null);
  homeworkStore.reset();
  vi.unstubAllGlobals();
});

describe("demo preview", () => {
  it("opens without a sign-in and loads every page's data without contacting SBHS", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    enterDemo();
    expect(isDemo()).toBe(true);
    const client = new QueryClient();
    await importSchoolData(client, () => {});
    expect(client.getQueryData(["demo", "profile"])).toMatchObject({ givenName: "Alex", surname: "Demo" });
    expect(client.getQueryCache().getAll().every((q) => q.queryKey[0] === "demo" && q.state.status === "success")).toBe(true);
    await expect(sbhsGet("details/userinfo.json", {}, true)).rejects.toThrow();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("keeps demo data apart from the student's own saved data", () => {
    upsert(homeworkStore, hw("real-1"));
    enterDemo();
    expect(homeworkStore.get().map((h) => h.id)).not.toContain("real-1");
    upsert(homeworkStore, hw("made-in-demo"));
    exitDemo();
    expect(homeworkStore.get().map((h) => h.id)).toEqual(["real-1"]);
    enterDemo();
    expect(homeworkStore.get().map((h) => h.id)).not.toContain("made-in-demo");
  });

  it("does not open for a signed-in student", () => {
    tokensStore.set({ accessToken: "t", refreshToken: null, expiresAt: Date.now() + 3_600_000 });
    enterDemo();
    expect(isDemo()).toBe(false);
  });
});
