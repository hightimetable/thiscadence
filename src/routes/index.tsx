import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, BookOpen, CalendarDays, CalendarOff, ChevronLeft, ChevronRight, ExternalLink, Megaphone, Newspaper, Trophy } from "lucide-react";
import { useState } from "react";

import { CycleTimetable, DayTimetable, NowCard, type ExtraItem } from "@/components/timetable";
import { EmptyState, ErrorState, Panel, Segmented, SourceBadge } from "@/components/ui-bits";
import { Skeleton } from "@/components/ui/skeleton";
import { summariseAwards } from "@/lib/awards";
import { buildCalItems, noticesForYear } from "@/lib/calendar";
import { CANVAS_HOME } from "@/lib/canvas";
import { pageHead } from "@/lib/head";
import { groupHomework } from "@/lib/homework";
import { useCycle, useDay, useNotices, useParticipation, useProfile, useSchoolEvents } from "@/lib/school-data";
import { lastSyncStore } from "@/lib/sbhs/auth";
import { awardsStore, eventsStore, homeworkStore, prefsStore, readNoticesStore, useDemo } from "@/lib/store";
import { addDays, dayMonth, dueLabel, shortDate, sydneyParts, syncedLabel, useNow, weekdayName } from "@/lib/time";

export const Route = createFileRoute("/")({
  head: () => pageHead("My day", "Today's timetable, current lesson, homework, notices and school events in one place."),
  component: Dashboard,
});

const QUICK_LINKS = [
  { label: "Canvas", href: CANVAS_HOME },
  { label: "Student Portal", href: "https://student.sbhs.net.au/" },
  { label: "Gmail", href: "https://mail.google.com/" },
];

function Dashboard() {
  const now = useNow(1000);
  const sydney = now ? sydneyParts(now) : null;
  const today = sydney?.date ?? null;
  const [picked, setPicked] = useState<string | null>(null);
  const date = picked ?? today;

  const lastSync = lastSyncStore.use();
  const demo = useDemo();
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
  const synced = lastSync ? syncedLabel(lastSync) : null;

  const participation = useParticipation();
  const awards = awardsStore.use();
  const awardTotals = summariseAwards(participation.data ?? [], awards.manualEntries);
  const points = awardTotals.total;
  const target = Number(awards.target) || 0;
  const viewAll = "inline-flex shrink-0 items-center gap-1 text-sm text-info hover:underline";

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-display text-3xl leading-tight tracking-tight sm:text-[2.5rem] 2xl:text-5xl">
            {greeting}
            {name ? <>, <span className="italic text-info/80">{name}</span></> : null}
          </h1>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <span className={`inline-flex items-center gap-2 rounded-full px-2.5 py-0.5 text-xs font-medium ${demo ? "bg-warning-soft text-warning" : "bg-success-soft text-success"}`}>
              <span className="size-1.5 rounded-full bg-current" />
              {demo ? "Demo preview, not synced with SBHS" : synced ? `Synced ${synced}` : "Syncing with SBHS…"}
            </span>
          </div>
        </div>
        <Segmented
          label="Timetable view"
          value={prefs.timetableView}
          options={[{ value: "daily", label: "Daily" }, { value: "cycle", label: "Cycle" }]}
          onChange={(timetableView) => prefsStore.update((p) => ({ ...p, timetableView }))}
        />
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_17rem] xl:grid-cols-[minmax(0,1fr)_20rem] xl:gap-6 2xl:mt-8 2xl:grid-cols-[minmax(0,1fr)_22rem] 2xl:gap-8">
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
            <section className="panel p-3 sm:p-4 2xl:p-5" aria-label="Timetable">
              <div className="mb-3 flex items-center gap-2 px-1 sm:px-2">
                <CalendarDays className="size-5 shrink-0 text-muted-foreground" strokeWidth={1.5} />
                <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-3 pl-1.5">
                  {date ? (
                    <>
                      <h2 className="text-xl font-semibold tracking-tight">{weekdayName(date)}</h2>
                      <span className="text-sm text-muted-foreground">
                        {dayMonth(date)}
                        {day.info && day.info.dayNumber > 0 ? `, Wk ${day.info.week}${day.info.weekType}` : ""}
                      </span>
                    </>
                  ) : (
                    <Skeleton className="h-8 w-56" />
                  )}
                </div>
                {picked && picked !== today ? (
                  <button type="button" onClick={() => setPicked(null)} className="shrink-0 px-1 text-sm font-medium text-info underline-offset-4 hover:underline">Today</button>
                ) : null}
                <button type="button" aria-label="Previous day" disabled={!date} onClick={() => date && setPicked(addDays(date, -1))} className="shrink-0 rounded-lg p-2 text-muted-foreground hover:bg-accent/60 hover:text-foreground">
                  <ChevronLeft className="size-4" />
                </button>
                <button type="button" aria-label="Next day" disabled={!date} onClick={() => date && setPicked(addDays(date, 1))} className="shrink-0 rounded-lg p-2 text-muted-foreground hover:bg-accent/60 hover:text-foreground">
                  <ChevronRight className="size-4" />
                </button>
              </div>

              {day.error ? (
                <ErrorState error={day.error} onRetry={day.retry} />
              ) : day.loading ? (
                <div className="space-y-1.5" aria-busy="true" aria-label="Loading timetable">
                  {Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="ml-[4.5rem] h-11 rounded-xl sm:ml-20" />)}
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
            </section>
          )}
        </div>

        <aside className="grid min-w-0 content-start gap-3 md:grid-cols-2 lg:grid-cols-1 xl:gap-4">
          {sydney && !todayDay.loading && !todayDay.error ? (
            todayDay.rows.length ? <NowCard rows={todayDay.rows} seconds={sydney.seconds} /> : (
              <section className="panel p-5"><p className="text-lg font-semibold tracking-tight">No school today</p><p className="mt-1 text-sm text-muted-foreground">{todayDay.offReason && todayDay.offReason !== "No school" ? `${todayDay.offReason}. ` : ""}Enjoy the break.</p></section>
            )
          ) : todayDay.error ? null : <Skeleton className="h-40 rounded-2xl" />}

          <Panel title="Homework" icon={BookOpen} action={<Link to="/homework" className={viewAll}>All homework <ChevronRight className="size-3.5" /></Link>}>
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

          <Panel title="Notices" icon={Megaphone} action={<SourceBadge kind="verified" />}>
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
                      {!read.includes(n.id) ? <span className="size-1.5 shrink-0 rounded-full bg-info/70" /> : null}
                      <span className="truncate font-medium">{n.title}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel title="Quick links" className="lg:hidden">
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

      <div className="mt-5 grid gap-3 md:grid-cols-2 xl:mt-6 xl:gap-4">
        <Panel title="Calendar" icon={CalendarDays} action={<Link to="/calendar" className={viewAll}>View all <ArrowRight className="size-3.5" /></Link>}>
          {upcoming.error ? (
            <p className="text-sm text-muted-foreground">School events didn't load.</p>
          ) : agenda.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nothing in the next two weeks.</p>
          ) : (
            <ul className="space-y-2.5">
              {agenda.slice(0, 3).map((e) => (
                <li key={e.id} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 text-sm">
                  <span className="size-2 rounded-full bg-info/70" />
                  <span className="truncate font-medium">{e.title}</span>
                  <span className="rounded-full bg-secondary px-2.5 py-0.5 text-xs font-medium text-muted-foreground">{e.date === today ? "Today" : shortDate(e.date)}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="Awards" icon={Trophy} action={<Link to="/awards" className={viewAll}>View all <ArrowRight className="size-3.5" /></Link>}>
          {participation.error ? (
            <p className="text-sm text-muted-foreground">Award points didn't load.</p>
          ) : (
            <>
              <p className="flex items-baseline justify-between gap-3 text-sm">
                <span>Points so far</span>
                <span className="font-medium tabular-nums">{participation.data ? `${points}${target > 0 ? ` of ${target}` : ""} pts` : "…"}</span>
              </p>
              {participation.data ? (
                <p className="mt-1 text-sm text-muted-foreground">
                  {awardTotals.nominations} {awardTotals.nominations === 1 ? "nomination" : "nominations"}
                  {awardTotals.next ? ` · ${awardTotals.next.nominations - awardTotals.nominations} more for the ${awardTotals.next.name}` : ""}
                </p>
              ) : null}
              {target > 0 && participation.data ? (
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-accent" role="progressbar" aria-label="Progress to your points target" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(Math.min(1, points / target) * 100)}>
                  <div className="h-full rounded-full bg-info/70" style={{ width: `${Math.min(100, (points / target) * 100)}%` }} />
                </div>
              ) : null}
            </>
          )}
        </Panel>
      </div>
    </div>
  );
}
