import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { CalendarDays, ChevronLeft, ChevronRight, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { JsonButtons } from "@/components/json-io";
import { EmptyState, PageHeader, Segmented, SourceBadge } from "@/components/ui-bits";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { buildCalItems, CATEGORY_COLORS, KIND_COLORS, type CalItem } from "@/lib/calendar";
import { pageHead } from "@/lib/head";
import { useConnected, useSchoolEvents } from "@/lib/school-data";
import {
  cleanEvents, cleanVisibility, downloadJson, eventsStore, exportCalendar, homeworkStore, importInto, prefsStore,
  remove, uid, upsert,
} from "@/lib/store";
import { addDays, addMonths, formatTime, monthYear, shortDate, startOfMonth, startOfWeek, useToday, weekdayIndex } from "@/lib/time";
import type { EventCategory, PersonalEvent } from "@/lib/types";
import { cn } from "@/lib/utils";

type View = "month" | "week" | "agenda";

export const Route = createFileRoute("/calendar")({
  validateSearch: (search: Record<string, unknown>): { view?: View } => {
    const view = search["view"];
    return view === "week" || view === "agenda" ? { view } : {};
  },
  head: () => pageHead("Calendar", "School calendar, personal events and homework deadlines in month, week and agenda views."),
  component: CalendarPage,
});

const CATEGORIES: Array<{ value: EventCategory; label: string }> = [
  { value: "personal", label: "Personal" },
  { value: "study", label: "Study" },
  { value: "sport", label: "Sport" },
  { value: "music", label: "Music" },
  { value: "other", label: "Other" },
];
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

interface Draft {
  id: string | null;
  title: string;
  allDay: boolean;
  startDate: string;
  startTime: string;
  endDate: string;
  endTime: string;
  category: EventCategory;
  notes: string;
}

const newDraft = (date: string): Draft => ({
  id: null, title: "", allDay: true, startDate: date, startTime: "16:00", endDate: date, endTime: "17:00", category: "personal", notes: "",
});

const toDraft = (e: PersonalEvent): Draft => ({
  id: e.id, title: e.title, allDay: e.allDay, startDate: e.start.slice(0, 10), startTime: e.start.slice(11, 16),
  endDate: e.end.slice(0, 10), endTime: e.end.slice(11, 16), category: e.category, notes: e.notes,
});

function Chip({ item, onClick }: { item: CalItem; onClick?: () => void }) {
  const body = (
    <>
      <span className="size-1.5 shrink-0 rounded-full" style={{ backgroundColor: item.color }} />
      <span className={cn("truncate", item.done && "line-through opacity-60")}>{item.time ? `${formatTime(item.time)} ` : ""}{item.title}</span>
    </>
  );
  const cls = "flex w-full items-center gap-1.5 rounded-md px-1.5 py-0.5 text-left text-xs";
  return onClick ? (
    <button type="button" onClick={onClick} className={cn(cls, "hover:bg-accent/70")} title={item.title}>{body}</button>
  ) : (
    <span className={cls} title={item.title}>{body}</span>
  );
}

function CalendarPage() {
  const { view = "month" } = Route.useSearch();
  const navigate = useNavigate();
  const today = useToday();
  const [anchorPick, setAnchor] = useState<string | null>(null);
  const anchor = anchorPick ?? today;
  const [draft, setDraft] = useState<Draft | null>(null);

  const connected = useConnected();
  const prefs = prefsStore.use();
  const vis = prefs.calendarVisibility;
  const personal = eventsStore.use();
  const homework = homeworkStore.use();

  let from: string | null = null;
  let to: string | null = null;
  if (anchor) {
    if (view === "month") {
      from = startOfWeek(startOfMonth(anchor));
      to = addDays(from, 41);
    } else if (view === "week") {
      from = startOfWeek(anchor);
      to = addDays(from, 6);
    } else {
      from = anchor;
      to = addDays(anchor, 30);
    }
  }
  const school = useSchoolEvents(vis.school ? from : null, vis.school ? to : null);
  const items = buildCalItems({ school: school.data ?? [], personal, homework, visibility: vis });
  const itemsOn = (date: string) => items.filter((i) => i.date === date);
  const days = from && to ? Array.from({ length: view === "month" ? 42 : view === "week" ? 7 : 31 }, (_, i) => addDays(from, i)) : [];
  const shownDays = prefs.showWeekends ? days : days.filter((d) => weekdayIndex(d) < 5);
  const columns = prefs.showWeekends ? 7 : 5;

  const open = (item: CalItem) => {
    if (item.kind === "personal") {
      const event = personal.find((e) => e.id === item.refId);
      if (event) setDraft(toDraft(event));
    } else if (item.kind === "homework") {
      void navigate({ to: "/homework" });
    }
  };
  const openable = (item: CalItem) => (item.kind === "school" ? undefined : () => open(item));
  const setVis = (key: keyof typeof vis, value: boolean) =>
    prefsStore.update((p) => ({ ...p, calendarVisibility: { ...p.calendarVisibility, [key]: value } }));
  const step = (dir: number) => {
    if (!anchor) return;
    setAnchor(view === "month" ? addMonths(anchor, dir) : addDays(anchor, dir * (view === "week" ? 7 : 30)));
  };

  const save = () => {
    if (!draft) return;
    const title = draft.title.trim();
    if (!title) return void toast.error("Give the event a title.");
    const start = `${draft.startDate}T${draft.allDay ? "00:00" : draft.startTime}:00`;
    const end = `${draft.endDate < draft.startDate ? draft.startDate : draft.endDate}T${draft.allDay ? "23:59" : draft.endTime}:00`;
    if (end < start) return void toast.error("The event can't end before it starts.");
    upsert(eventsStore, {
      id: draft.id ?? uid(), title, start, end, allDay: draft.allDay, calendar: "personal", category: draft.category, notes: draft.notes.trim(),
    });
    setDraft(null);
    toast.success(draft.id ? "Event updated." : "Event added.");
  };

  return (
    <div>
      <PageHeader
        title="Calendar"
        subtitle="School events stay separate from the events you add yourself."
        actions={
          <>
            <JsonButtons
              onExport={() => downloadJson("synchron-personal-calendar.json", exportCalendar())}
              onImport={(data) => {
                const count = importInto(eventsStore, cleanEvents(data));
                const visibility = typeof data === "object" && data !== null ? (data as Record<string, unknown>)["calendarVisibility"] : undefined;
                if (visibility !== undefined) prefsStore.update((p) => ({ ...p, calendarVisibility: cleanVisibility(visibility) }));
                return count ? `Imported ${count} personal ${count === 1 ? "event" : "events"}.` : "No usable events were found in that file.";
              }}
            />
            <Button size="sm" disabled={!anchor} onClick={() => anchor && setDraft(newDraft(today ?? anchor))}><Plus /> New event</Button>
          </>
        }
      />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon" aria-label="Earlier" onClick={() => step(-1)}><ChevronLeft /></Button>
          <Button variant="ghost" size="icon" aria-label="Later" onClick={() => step(1)}><ChevronRight /></Button>
          <h2 className="ml-2 text-xl font-semibold tracking-tight">
            {anchor ? (view === "month" ? monthYear(anchor) : view === "week" && from && to ? `${shortDate(from)} – ${shortDate(to)}` : `From ${shortDate(anchor)}`) : ""}
          </h2>
          {anchorPick ? <Button variant="link" size="sm" onClick={() => setAnchor(null)}>Today</Button> : null}
        </div>
        <Segmented
          label="Calendar view"
          value={view}
          options={[{ value: "month", label: "Month" }, { value: "week", label: "Week" }, { value: "agenda", label: "Agenda" }]}
          onChange={(v) => void navigate({ to: "/calendar", search: v === "month" ? {} : { view: v } })}
        />
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
        {([
          ["school", "School calendar", KIND_COLORS.school],
          ["personal", "Personal events", CATEGORY_COLORS["personal"] ?? ""],
          ["homework", "Homework", KIND_COLORS.homework],
        ] as const).map(([key, label, color]) => (
          <label key={key} className="flex items-center gap-2">
            <Switch checked={vis[key]} onCheckedChange={(v) => setVis(key, v)} aria-label={`Show ${label.toLowerCase()}`} />
            <span className="size-2 rounded-full" style={{ backgroundColor: color }} />
            {label}
          </label>
        ))}
        {vis.school ? <SourceBadge kind={connected ? "verified" : "demo"} /> : null}
      </div>
      {school.error && vis.school ? (
        <p role="alert" className="mb-4 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-2 text-sm">
          School events didn't load: {school.error.message}{" "}
          <button type="button" className="font-medium text-info hover:underline" onClick={() => void school.refetch()}>Try again</button>
        </p>
      ) : null}

      {!anchor ? (
        <Skeleton className="h-[32rem] rounded-2xl" />
      ) : view === "agenda" ? (
        shownDays.every((d) => itemsOn(d).length === 0) ? (
          <EmptyState icon={CalendarDays} title="Nothing in the next 30 days" text="Add a personal event, or switch on more calendars above." />
        ) : (
          <ul className="panel divide-y">
            {shownDays.filter((d) => itemsOn(d).length > 0).map((d) => (
              <li key={d} className="grid gap-2 p-4 sm:grid-cols-[9rem_minmax(0,1fr)]">
                <p className={cn("text-sm font-medium", d === today && "text-info")}>{d === today ? "Today" : shortDate(d)}</p>
                <ul className="space-y-1.5">
                  {itemsOn(d).map((item) => (
                    <li key={item.id} className="flex items-baseline gap-2 text-sm">
                      <span className="size-2 shrink-0 translate-y-[-1px] rounded-full" style={{ backgroundColor: item.color }} />
                      {item.kind === "school" ? (
                        <span className="min-w-0 flex-1">{item.title}</span>
                      ) : (
                        <button type="button" className={cn("min-w-0 flex-1 text-left hover:underline", item.done && "line-through opacity-60")} onClick={() => open(item)}>{item.title}</button>
                      )}
                      <span className="shrink-0 text-muted-foreground">{item.time ? formatTime(item.time) : item.kind === "homework" ? "Homework due" : "All day"}</span>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        )
      ) : (
        <div className="panel overflow-x-auto">
          <div className={cn("grid min-w-[40rem]", columns === 7 ? "grid-cols-7" : "grid-cols-5")}>
            {WEEKDAYS.slice(0, columns).map((w) => (
              <div key={w} className="border-b px-2 py-2 text-xs font-medium text-muted-foreground">{w}</div>
            ))}
            {shownDays.map((d) => {
              const list = itemsOn(d);
              const limit = view === "month" ? 3 : 12;
              return (
                <div key={d} className={cn("border-b border-r p-1.5 last:border-r-0", view === "month" ? "min-h-28" : "min-h-72", view === "month" && d.slice(0, 7) !== anchor.slice(0, 7) && "bg-muted/40")}>
                  <button
                    type="button"
                    onClick={() => setDraft(newDraft(d))}
                    aria-label={`Add an event on ${shortDate(d)}`}
                    className={cn("mb-1 flex size-7 items-center justify-center rounded-full text-sm tabular-nums hover:bg-accent", d === today && "bg-primary font-semibold text-primary-foreground hover:bg-primary")}
                  >
                    {Number(d.slice(8))}
                  </button>
                  <div className="space-y-0.5">
                    {list.slice(0, limit).map((item) => {
                      const onClick = openable(item);
                      return <Chip key={item.id} item={item} {...(onClick ? { onClick } : {})} />;
                    })}
                    {list.length > limit ? <p className="px-1.5 text-xs text-muted-foreground">+{list.length - limit} more</p> : null}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <Dialog open={draft !== null} onOpenChange={(o) => !o && setDraft(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>{draft?.id ? "Edit event" : "New personal event"}</DialogTitle></DialogHeader>
          {draft ? (
            <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); save(); }}>
              <div className="space-y-1.5">
                <Label htmlFor="ev-title">Title</Label>
                <Input id="ev-title" value={draft.title} maxLength={200} autoFocus onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
              </div>
              <label className="flex items-center gap-2 text-sm">
                <Switch checked={draft.allDay} onCheckedChange={(allDay) => setDraft({ ...draft, allDay })} /> All day
              </label>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="ev-start">Starts</Label>
                  <Input id="ev-start" type="date" required value={draft.startDate} onChange={(e) => setDraft({ ...draft, startDate: e.target.value, endDate: e.target.value > draft.endDate ? e.target.value : draft.endDate })} />
                  {!draft.allDay ? <Input type="time" required aria-label="Start time" value={draft.startTime} onChange={(e) => setDraft({ ...draft, startTime: e.target.value })} /> : null}
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="ev-end">Ends</Label>
                  <Input id="ev-end" type="date" required value={draft.endDate} min={draft.startDate} onChange={(e) => setDraft({ ...draft, endDate: e.target.value })} />
                  {!draft.allDay ? <Input type="time" required aria-label="End time" value={draft.endTime} onChange={(e) => setDraft({ ...draft, endTime: e.target.value })} /> : null}
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>Category</Label>
                <Select value={draft.category} onValueChange={(v) => setDraft({ ...draft, category: v as EventCategory })}>
                  <SelectTrigger aria-label="Category"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {CATEGORIES.map((c) => (
                      <SelectItem key={c.value} value={c.value}>
                        <span className="mr-2 inline-block size-2 rounded-full" style={{ backgroundColor: CATEGORY_COLORS[c.value] }} />
                        {c.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ev-notes">Notes</Label>
                <Textarea id="ev-notes" rows={3} maxLength={5000} value={draft.notes} onChange={(e) => setDraft({ ...draft, notes: e.target.value })} />
              </div>
              <DialogFooter className="gap-2 sm:justify-between">
                {draft.id ? (
                  <Button type="button" variant="ghost" className="text-destructive" onClick={() => { remove(eventsStore, draft.id ?? ""); setDraft(null); toast.success("Event deleted."); }}>
                    <Trash2 /> Delete
                  </Button>
                ) : <span />}
                <div className="flex gap-2">
                  <Button type="button" variant="outline" onClick={() => setDraft(null)}>Cancel</Button>
                  <Button type="submit">Save event</Button>
                </div>
              </DialogFooter>
            </form>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
