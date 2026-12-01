// School data for the screens. Connected: live from SBHS. Not connected: labelled demo data.
// Responses stay in this browser's memory and are never sent to or kept on a server.
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";

import {
  adaptBells, adaptCycle, adaptDayTimetable, adaptDays, adaptEvents, adaptNotices, adaptParticipation, adaptProfile,
} from "./sbhs/adapters";
import { tokensStore } from "./sbhs/auth";
import { sbhsGet } from "./sbhs/client";
import { DEMO_BELLS, DEMO_PROFILE, demoCycle, demoEvents, demoLessons, demoNotices } from "./sbhs/demo";
import { buildRows } from "./timetable";
import type { SchoolEvent } from "./types";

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

  const bells = useClientQuery({
    queryKey: ["sbhs", "bells", date, source],
    enabled: info !== null,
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
    enabled: info !== null,
    staleTime: 5 * 60_000,
    queryFn: async () =>
      connected
        ? adaptDayTimetable(await sbhsGet("timetable/daytimetable.json", { date: date ?? "" }, true))
        : demoLessons(info?.dayNumber ?? 0),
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
    loading: date === null || (!error && (days.isPending || (info !== null && (bells.isPending || lessons.isPending)))),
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

export function useNotices(today: string | null) {
  const connected = useConnected();
  return useClientQuery({
    queryKey: ["notices", connected, today],
    enabled: today !== null,
    staleTime: 10 * 60_000,
    queryFn: async () =>
      connected ? adaptNotices(await sbhsGet("dailynews/list.json", {}, true)) : demoNotices(today ?? ""),
  });
}

export function useSchoolEvents(from: string | null, to: string | null) {
  const connected = useConnected();
  return useClientQuery({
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
