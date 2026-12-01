import { createFileRoute, Link } from "@tanstack/react-router";
import { BookOpen, CalendarDays, CalendarOff, ChevronLeft, ChevronRight, ExternalLink, Newspaper } from "lucide-react";
import { useState } from "react";

import { CycleTimetable, DayTimetable, NowCard, type ExtraItem } from "@/components/timetable";
import { EmptyState, ErrorState, Panel, Segmented, SourceBadge } from "@/components/ui-bits";
import { Skeleton } from "@/components/ui/skeleton";
import { buildCalItems, noticesForYear } from "@/lib/calendar";
import { pageHead } from "@/lib/head";
import { groupHomework } from "@/lib/homework";
import { useConnection, useCycle, useDay, useNotices, useProfile, useSchoolEvents } from "@/lib/school-data";
import { eventsStore, homeworkStore, prefsStore, readNoticesStore } from "@/lib/store";
import { addDays, dayMonth, dueLabel, shortDate, sydneyParts, useNow, weekdayName } from "@/lib/time";

export const Route = createFileRoute("/")({
  head: () => pageHead("My Synchron", "Today's timetable, current lesson, homework, notices and school events in one place."),
  component: Dashboard,
});

const QUICK_LINKS = [
  { label: "Canvas", href: "https://canvas.sydneyhigh.school/" },
  { label: "Student Portal", href: "https://student.sbhs.net.au/" },
  { label: "Gmail", href: "https://mail.google.com/" },
];

function Dashboard() {
  const now = useNow(1000);
  const sydney = now ? sydneyParts(now) : null;
  const today = sydney?.date ?? null;
  const [picked, setPicked] = useState<string | null>(null);
  const date = picked ?? today;

  const connection = useConnection();
  const connected = connection === "connected";
  const prefs = prefsStore.use();
  const profile = useProfile();
  const day = useDay(date);
  const todayDay = useDay(today);
  const cycle = useCycle(prefs.timetableView === "cycle");
  const homework = homeworkStore.use();
  const personal = eventsStore.use();
  const read = readNoticesStore.use();
  const notices = useNotices(today);
  const myNotices = noticesForYear(notices.data?.notices ?? [], profile.data?.yearGroup ?? "");
  const upcoming = useSchoolEvents(today, today ? addDays(today, 14) : null);
  const dayEvents = useSchoolEvents(date, date);

  const name = prefs.displayName || profile.data?.givenName || "";
  const hour = sydney ? Math.floor(sydney.seconds / 3600) : null;
  const greeting = hour === null ? "Hello" : hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

  const extras: ExtraItem[] = date
    ? buildCalItems({ school: dayEvents.data ?? [], personal, homework: homework.filter((h) => !h.completed), visibility: { school: true, personal: true, homework: true } })
        .filter((i) => i.date === date)
        .map((i) => ({ id: i.id, time: i.time, title: i.title, source: i.kind === "school" ? "School calendar" : i.kind === "personal" ? "Personal" : "Homework due" }))
    : [];

  const groups = today ? groupHomework(homework, today) : null;
  const dueSoon = groups && today ? [...groups.overdue, ...groups.upcoming.filter((h) => h.dueDate <= addDays(today, 7))] : [];
  const agenda = today
    ? buildCalItems({ school: upcoming.data ?? [], personal, homework: [], visibility: { school: true, personal: true, homework: false } })
        .filter((i) => i.date >= today && i.date <= addDays(today, 14))
        .slice(0, 5)
    : [];
  const synced = connected && day.updatedAt
    ? new Date(day.updatedAt).toLocaleTimeString("en-AU", { timeZone: "Australia/Sydney", hour: "numeric", minute: "2-digit" })
    : null;

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-display text-6xl leading-[0.95] tracking-tight sm:text-7xl">
            {greeting}
            {name ? <>, <span className="marker italic">{name}</span></> : null}
          </h1>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {connected ? (
              <span className="inline-flex items-center gap-2 rounded-full bg-success-soft px-3 py-1 text-sm font-medium text-success">
                <span className="size-1.5 rounded-full bg-current" />
                {synced ? `Synced today at ${synced}` : "Syncing with SBHS…"}
              </span>
            ) : (
              <>
                <span className="inline-flex items-center gap-2 rounded-full bg-warning-soft px-3 py-1 text-sm font-medium text-warning">
                  <span className="size-1.5 rounded-full bg-current" />
                  {connection === "ended" ? "SBHS session ended · showing sample classes" : "Demo mode · sample classes, not your real timetable"}
                </span>
                <Link to="/settings" className="text-sm font-medium text-info underline-offset-4 hover:underline">{connection === "ended" ? "Reconnect SBHS" : "Connect SBHS"}</Link>
              </>
            )}
          </div>
        </div>
        <Segmented
          label="Timetable view"
          value={prefs.timetableView}
          options={[{ value: "daily", label: "Daily" }, { value: "cycle", label: "Cycle" }]}
          onChange={(timetableView) => prefsStore.update((p) => ({ ...p, timetableView }))}
        />
      </div>

      <div className="mt-8 grid gap-8 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0">
          {prefs.timetableView === "cycle" ? (
            cycle.error ? (
              <ErrorState error={cycle.error} onRetry={() => void cycle.refetch()} />
            ) : cycle.data ? (
              <CycleTimetable days={cycle.data} todayNumber={todayDay.info?.dayNumber ?? null} />
            ) : (
              <Skeleton className="h-96 rounded-2xl" />
            )
          ) : (
            <>
              <div className="mb-5 flex items-center gap-3 sm:pl-6">
                <button type="button" aria-label="Previous day" disabled={!date} onClick={() => date && setPicked(addDays(date, -1))} className="rounded-lg p-2 text-muted-foreground hover:bg-accent/60 hover:text-foreground">
                  <ChevronLeft className="size-4" />
                </button>
                <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-3 sm:flex-none sm:px-6">
                  {date ? (
                    <>
                      <h2 className="text-2xl font-semibold tracking-tight">{weekdayName(date)}</h2>
                      <span className="text-muted-foreground">
                        {dayMonth(date)}
                        {day.info && day.info.dayNumber > 0 ? `, Wk ${day.info.week}${day.info.weekType}` : ""}
                      </span>
                    </>
                  ) : (
                    <Skeleton className="h-8 w-56" />
                  )}
                </div>
                <button type="button" aria-label="Next day" disabled={!date} onClick={() => date && setPicked(addDays(date, 1))} className="rounded-lg p-2 text-muted-foreground hover:bg-accent/60 hover:text-foreground">
                  <ChevronRight className="size-4" />
                </button>
                {picked && picked !== today ? (
                  <button type="button" onClick={() => setPicked(null)} className="text-sm font-medium text-info underline-offset-4 hover:underline">Today</button>
                ) : null}
              </div>

              {day.error ? (
                <ErrorState error={day.error} onRetry={day.retry} />
              ) : day.loading ? (
                <div className="space-y-2" aria-busy="true" aria-label="Loading timetable">
                  {Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="ml-20 h-16 rounded-2xl sm:ml-24" />)}
                </div>
              ) : day.rows.length === 0 ? (
                <>
                  <EmptyState
                    icon={CalendarOff}
                    title={day.offReason || "No lessons on this day"}
                    text={day.offReason ? "SBHS lists no school day for this date." : "Nothing is timetabled for you on this day."}
                  />
                  {extras.length ? <div className="mt-4"><DayTimetable rows={[]} seconds={null} extras={extras} /></div> : null}
                </>
              ) : (
                <DayTimetable rows={day.rows} seconds={date === today && sydney ? sydney.seconds : null} extras={extras} />
              )}
            </>
          )}
        </div>

        <aside className="min-w-0 space-y-4">
          {sydney && !todayDay.loading && !todayDay.error ? (
            todayDay.rows.length ? <NowCard rows={todayDay.rows} seconds={sydney.seconds} /> : (
              <section className="panel p-6"><p className="text-xl font-semibold tracking-tight">No school today</p><p className="mt-1 text-sm text-muted-foreground">{todayDay.offReason && todayDay.offReason !== "No school" ? `${todayDay.offReason}. ` : ""}Enjoy the break.</p></section>
            )
          ) : todayDay.error ? null : <Skeleton className="h-52 rounded-2xl" />}

          <Panel title="Homework" action={<Link to="/homework" className="text-sm text-info hover:underline">All homework</Link>}>
            {dueSoon.length === 0 ? (
              <p className="flex items-center gap-2 text-sm text-muted-foreground"><BookOpen className="size-4" /> Nothing due in the next week.</p>
            ) : (
              <ul className="space-y-2.5">
                {dueSoon.slice(0, 4).map((h) => (
                  <li key={h.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-3 text-sm">
                    <span className="truncate font-medium">{h.title}</span>
                    <span className={today && h.dueDate < today ? "text-destructive" : "text-muted-foreground"}>{today ? dueLabel(h.dueDate, today) : ""}</span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel title="Notices" action={<SourceBadge kind={connected ? "verified" : "demo"} />}>
            {notices.error ? (
              <p className="text-sm text-muted-foreground">Notices didn't load. <button type="button" className="text-info hover:underline" onClick={() => void notices.refetch()}>Try again</button></p>
            ) : !notices.data ? (
              <Skeleton className="h-16" />
            ) : myNotices.length === 0 ? (
              <p className="flex items-center gap-2 text-sm text-muted-foreground"><Newspaper className="size-4" /> No notices today.</p>
            ) : (
              <ul className="space-y-2.5">
                {myNotices.slice(0, 3).map((n) => (
                  <li key={n.id} className="text-sm">
                    <Link to="/notices" className="flex items-baseline gap-2 hover:underline">
                      {!read.includes(n.id) ? <span className="size-1.5 shrink-0 rounded-full bg-info" /> : null}
                      <span className="truncate font-medium">{n.title}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel title="Coming up" action={<Link to="/calendar" className="text-sm text-info hover:underline">Calendar</Link>}>
            {upcoming.error ? (
              <p className="text-sm text-muted-foreground">School events didn't load.</p>
            ) : agenda.length === 0 ? (
              <p className="flex items-center gap-2 text-sm text-muted-foreground"><CalendarDays className="size-4" /> Nothing in the next two weeks.</p>
            ) : (
              <ul className="space-y-2.5">
                {agenda.map((e) => (
                  <li key={e.id} className="grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-3 text-sm">
                    <span className="w-24 text-muted-foreground">{shortDate(e.date)}</span>
                    <span className="truncate font-medium">{e.title}</span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel title="Quick links">
            <div className="flex flex-wrap gap-2">
              {QUICK_LINKS.map((l) => (
                <a key={l.href} href={l.href} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-full border bg-surface px-3 py-1.5 text-sm font-medium hover:bg-accent/60">
                  {l.label} <ExternalLink className="size-3.5 text-muted-foreground" />
                </a>
              ))}
            </div>
          </Panel>
        </aside>
      </div>
    </div>
  );
}
