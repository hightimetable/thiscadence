// School data for the screens. Connected: live from SBHS. Not connected: labelled demo data.
// Responses stay in this browser's memory and are never sent to or kept on a server.
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";

import { dayOffReason, termEvents } from "./calendar";
import {
  adaptBells, adaptCycle, adaptDayTimetable, adaptDays, adaptEvents, adaptNotices, adaptParticipation, adaptProfile,
  adaptTerms,
} from "./sbhs/adapters";
import { effectiveClientId, sbhsSettingsStore, sessionEndedStore, tokensStore } from "./sbhs/auth";
import { sbhsGet } from "./sbhs/client";
import { DEMO_BELLS, DEMO_PROFILE, demoCycle, demoEvents, demoLessons, demoNotices } from "./sbhs/demo";
import { shortDate } from "./time";
import { buildRows } from "./timetable";
import type { NoticeList, SchoolEvent } from "./types";

const HOUR = 3_600_000;
const common = { retry: false, refetchOnWindowFocus: false } as const;

/**
 * A query whose result only appears after this component has mounted. Pages hydrate
 * lazily, so data another component already loaded must not show up mid-hydration.
 */
function useClientQuery<T>(options: { queryKey: readonly unknown[]; queryFn: () => Promise<T>; enabled?: boolean; staleTime: number }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const query = useQuery({ ...common, ...options });
  return {
    data: mounted ? query.data : undefined,
    error: mounted ? query.error : null,
    isPending: !mounted || query.isPending,
    dataUpdatedAt: query.dataUpdatedAt,
    refetch: query.refetch,
  };
}

export function useConnected(): boolean {
  return tokensStore.use() !== null;
}

/**
 * connected: signed in. ended: SBHS expired or revoked the sign-in. disconnected: ready to sign in.
 * unconfigured: no Client ID yet, so signing in isn't possible.
 */
export type ConnectionState = "connected" | "ended" | "disconnected" | "unconfigured";

export function useConnection(): ConnectionState {
  const connected = useConnected();
  const ended = sessionEndedStore.use();
  const settings = sbhsSettingsStore.use();
  if (connected) return "connected";
  if (!effectiveClientId(settings)) return "unconfigured";
  return ended ? "ended" : "disconnected";
}

/** Term dates and non-teaching days for the current year (public, no sign-in needed). */
export function useTerms() {
  return useClientQuery({
    queryKey: ["sbhs", "terms"],
    staleTime: 12 * HOUR,
    queryFn: async () => adaptTerms(await sbhsGet("calendar/terms.json")),
  });
}

/** Bell times, calendar day and lessons for one date. */
export function useDay(date: string | null) {
  const connected = useConnected();
  const source = connected ? "sbhs" : "demo";

  const days = useClientQuery({
    queryKey: ["sbhs", "days", date],
    enabled: date !== null,
    staleTime: HOUR,
    queryFn: async () => adaptDays(await sbhsGet("calendar/days.json", { from: date ?? "", to: date ?? "" })),
  });
  const info = (date !== null ? days.data?.[date] : undefined) ?? null;
  // SBHS lists weekends and holidays too, with day number 0.
  const schoolDay = info !== null && info.dayNumber > 0;
  const terms = useTerms();

  const bells = useClientQuery({
    queryKey: ["sbhs", "bells", date, source],
    enabled: schoolDay,
    staleTime: HOUR,
    queryFn: async () => {
      try {
        return adaptBells(await sbhsGet("timetable/bells.json", { date: date ?? "" }));
      } catch (error) {
        if (connected) throw error;
        return DEMO_BELLS;
      }
    },
  });

  const lessons = useClientQuery({
    queryKey: ["lessons", source, date],
    enabled: schoolDay,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      if (!connected) return demoLessons(info?.dayNumber ?? 0);
      const day = adaptDayTimetable(await sbhsGet("timetable/daytimetable.json", { date: date ?? "" }, true));
      // SBHS can answer with a different day than the one asked for; never show it under the wrong date.
      if (day.date && date && day.date !== date) {
        throw new Error(`SBHS sent the timetable for ${shortDate(day.date)} instead of ${shortDate(date)}.`);
      }
      return day.lessons;
    },
  });

  const rows = useMemo(
    () => (bells.data && lessons.data ? buildRows(bells.data, lessons.data) : []),
    [bells.data, lessons.data],
  );
  const error = days.error ?? bells.error ?? lessons.error;

  return {
    source,
    info,
    rows,
    error,
    /** Why there's no school, when SBHS lists no school day for this date. */
    offReason: date !== null && !schoolDay && !days.isPending && !days.error ? dayOffReason(date, terms.data, info?.dayName) : "",
    loading: date === null || (!error && (days.isPending || (schoolDay && (bells.isPending || lessons.isPending)))),
    updatedAt: lessons.dataUpdatedAt,
    retry: () => {
      void days.refetch();
      void bells.refetch();
      void lessons.refetch();
    },
  };
}

export function useCycle(enabled: boolean) {
  const connected = useConnected();
  return useClientQuery({
    queryKey: ["cycle", connected],
    enabled,
    staleTime: HOUR,
    queryFn: async () => (connected ? adaptCycle(await sbhsGet("timetable/timetable.json", {}, true)) : demoCycle()),
  });
}

/**
 * Daily notices or barcode station news. `date` asks for a particular day; without it SBHS
 * picks the current one. The date SBHS actually answered for is in the result's `date`.
 */
export function useNotices(today: string | null, options: { kind?: "daily" | "barcode"; date?: string | null } = {}) {
  const connected = useConnected();
  const kind = options.kind ?? "daily";
  const date = options.date && options.date !== today ? options.date : null;
  return useClientQuery({
    queryKey: ["notices", kind, connected, today, date],
    enabled: today !== null,
    staleTime: 10 * 60_000,
    queryFn: async (): Promise<NoticeList> => {
      if (!connected) return kind === "daily" ? demoNotices(date ?? today ?? "") : { date: date ?? today ?? "", notices: [] };
      const params: Record<string, string> = date ? { date } : {};
      return kind === "daily"
        ? adaptNotices(await sbhsGet("dailynews/list.json", params, true))
        : adaptNotices(await sbhsGet("barcodenews/list.json", params, true), "barcode-");
    },
  });
}

export function useSchoolEvents(from: string | null, to: string | null) {
  const connected = useConnected();
  const terms = useTerms();
  const query = useClientQuery({
    queryKey: ["events", connected, from, to],
    enabled: from !== null && to !== null,
    staleTime: 10 * 60_000,
    queryFn: async (): Promise<SchoolEvent[]> => {
      if (connected) {
        return adaptEvents(await sbhsGet("diarycalendar/events.json", { from: from ?? "", to: to ?? "" }, true));
      }
      const start = from ?? "";
      const end = to ?? "";
      // Sample events sit around the real "today", which the caller's range may not include.
      return demoEvents(new Date().toLocaleDateString("en-CA", { timeZone: "Australia/Sydney" })).filter(
        (e) => e.date >= start && e.date <= end,
      );
    },
  });
  // Term dates and non-teaching days are public school information, added to the same list.
  const data = useMemo(
    () => (query.data && terms.data && from && to ? [...termEvents(terms.data, from, to), ...query.data] : query.data),
    [query.data, terms.data, from, to],
  );
  return { ...query, data };
}

export function useProfile() {
  const connected = useConnected();
  return useClientQuery({
    queryKey: ["profile", connected],
    staleTime: HOUR,
    queryFn: async () => (connected ? adaptProfile(await sbhsGet("details/userinfo.json", {}, true)) : DEMO_PROFILE),
  });
}

/** Award scheme points. Only ever verified school data: there is no demo version. */
export function useParticipation() {
  const connected = useConnected();
  return useClientQuery({
    queryKey: ["participation", connected],
    enabled: connected,
    staleTime: HOUR,
    queryFn: async () => adaptParticipation(await sbhsGet("details/participation.json", {}, true)),
  });
}
