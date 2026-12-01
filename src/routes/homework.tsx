import { createFileRoute } from "@tanstack/react-router";
import { BookOpen, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { JsonButtons } from "@/components/json-io";
import { EmptyState, PageHeader } from "@/components/ui-bits";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { pageHead } from "@/lib/head";
import { groupHomework } from "@/lib/homework";
import { cleanHomework, downloadJson, exportHomework, homeworkStore, importInto, remove, uid, upsert } from "@/lib/store";
import { dueLabel, shortDate, useToday } from "@/lib/time";
import { subjectColor } from "@/lib/timetable";
import type { Homework, Priority } from "@/lib/types";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/homework")({
  head: () => pageHead("Homework", "Track homework by subject, due date and priority, with upcoming, overdue and completed lists."),
  component: HomeworkPage,
});

const PRIORITY_LABEL: Record<Priority, string> = { low: "Low", normal: "Normal", high: "High" };

const blank = (dueDate: string): Homework => ({
  id: "", title: "", subject: "", description: "", dueDate, completed: false, priority: "normal",
  source: "manual", canvasCourseId: null, canvasAssignmentId: null,
});

function HomeworkPage() {
  const today = useToday();
  const items = homeworkStore.use();
  const [query, setQuery] = useState("");
  const [subject, setSubject] = useState("all");
  const [priority, setPriority] = useState("all");
  const [draft, setDraft] = useState<Homework | null>(null);

  const subjects = [...new Set(items.map((h) => h.subject).filter(Boolean))].sort();
  const q = query.trim().toLowerCase();
  const filtered = items.filter(
    (h) =>
      (subject === "all" || h.subject === subject) &&
      (priority === "all" || h.priority === priority) &&
      (q === "" || `${h.title} ${h.subject} ${h.description}`.toLowerCase().includes(q)),
  );
  const groups = today ? groupHomework(filtered, today) : null;

  const save = () => {
    if (!draft) return;
    const title = draft.title.trim();
    if (!title) return void toast.error("Give the homework a title.");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.dueDate)) return void toast.error("Choose a due date.");
    upsert(homeworkStore, { ...draft, id: draft.id || uid(), title, subject: draft.subject.trim(), description: draft.description.trim() });
    setDraft(null);
    toast.success(draft.id ? "Homework updated." : "Homework added.");
  };

  const section = (title: string, list: Homework[], tone?: string) =>
    list.length === 0 ? null : (
      <section>
        <h2 className={cn("mb-2 text-sm font-semibold", tone ?? "text-muted-foreground")}>{title} · {list.length}</h2>
        <ul className="space-y-2">
          {list.map((h) => (
            <li key={h.id} className="panel grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-3 p-4">
              <Checkbox
                className="mt-1"
                checked={h.completed}
                aria-label={h.completed ? `Mark ${h.title} as not done` : `Mark ${h.title} as done`}
                onCheckedChange={(v) => upsert(homeworkStore, { ...h, completed: v === true })}
              />
              <div className="min-w-0">
                <p className={cn("font-medium", h.completed && "text-muted-foreground line-through")}>{h.title}</p>
                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
                  {h.subject ? (
                    <span className="inline-flex items-center gap-1.5">
                      <span className="size-2 rounded-full" style={{ backgroundColor: subjectColor(h.subject) }} />
                      {h.subject}
                    </span>
                  ) : null}
                  <span className={cn(!h.completed && today && h.dueDate < today && "font-medium text-destructive")}>
                    {h.completed || !today ? `Due ${shortDate(h.dueDate)}` : `${dueLabel(h.dueDate, today)} · ${shortDate(h.dueDate)}`}
                  </span>
                  {h.priority !== "normal" ? (
                    <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium", h.priority === "high" ? "bg-destructive/10 text-destructive" : "bg-secondary")}>
                      {PRIORITY_LABEL[h.priority]} priority
                    </span>
                  ) : null}
                </div>
                {h.description ? <p className="mt-2 whitespace-pre-line text-sm text-muted-foreground">{h.description}</p> : null}
              </div>
              <div className="flex gap-1">
                <Button size="icon" variant="ghost" className="size-8" aria-label={`Edit ${h.title}`} onClick={() => setDraft(h)}><Pencil /></Button>
                <Button size="icon" variant="ghost" className="size-8" aria-label={`Delete ${h.title}`} onClick={() => { remove(homeworkStore, h.id); toast.success("Homework deleted."); }}><Trash2 /></Button>
              </div>
            </li>
          ))}
        </ul>
      </section>
    );

  return (
    <div>
      <PageHeader
        title="Homework"
        subtitle="Saved in this browser. Deadlines also appear in your calendar."
        actions={
          <>
            <JsonButtons
              onExport={() => downloadJson("synchron-homework.json", exportHomework())}
              onImport={(data) => {
                const count = importInto(homeworkStore, cleanHomework(data));
                return count ? `Imported ${count} homework ${count === 1 ? "item" : "items"}.` : "No usable homework was found in that file.";
              }}
            />
            <Button size="sm" disabled={!today} onClick={() => today && setDraft(blank(today))}><Plus /> Add homework</Button>
          </>
        }
      />

      <div className="mb-6 flex flex-wrap gap-2">
        <div className="relative min-w-52 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input className="bg-card pl-9" placeholder="Search homework" aria-label="Search homework" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        <Select value={subject} onValueChange={setSubject}>
          <SelectTrigger className="w-44 bg-card" aria-label="Filter by subject"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All subjects</SelectItem>
            {subjects.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={priority} onValueChange={setPriority}>
          <SelectTrigger className="w-40 bg-card" aria-label="Filter by priority"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Any priority</SelectItem>
            <SelectItem value="high">High</SelectItem>
            <SelectItem value="normal">Normal</SelectItem>
            <SelectItem value="low">Low</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {!groups ? (
        <div className="space-y-2"><Skeleton className="h-20 rounded-2xl" /><Skeleton className="h-20 rounded-2xl" /></div>
      ) : items.length === 0 ? (
        <EmptyState icon={BookOpen} title="No homework yet" text="Add your first piece of homework to start tracking deadlines." action={<Button size="sm" onClick={() => today && setDraft(blank(today))}><Plus /> Add homework</Button>} />
      ) : filtered.length === 0 ? (
        <EmptyState icon={Search} title="Nothing matches" text="Try a different search or filter." />
      ) : (
        <div className="space-y-8">
          {section("Overdue", groups.overdue, "text-destructive")}
          {section("Upcoming", groups.upcoming)}
          {section("Completed", groups.completed)}
        </div>
      )}

      <p className="mt-10 rounded-2xl border border-dashed p-4 text-sm text-muted-foreground">
        <span className="font-medium text-foreground">Canvas assignments:</span> importing from Canvas needs an authorised Canvas connection, which isn't set up. Until then, add homework here by hand.
      </p>

      <Dialog open={draft !== null} onOpenChange={(o) => !o && setDraft(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>{draft?.id ? "Edit homework" : "Add homework"}</DialogTitle></DialogHeader>
          {draft ? (
            <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); save(); }}>
              <div className="space-y-1.5">
                <Label htmlFor="hw-title">Title</Label>
                <Input id="hw-title" autoFocus maxLength={200} value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="hw-subject">Subject</Label>
                  <Input id="hw-subject" maxLength={100} list="hw-subjects" value={draft.subject} onChange={(e) => setDraft({ ...draft, subject: e.target.value })} />
                  <datalist id="hw-subjects">{subjects.map((s) => <option key={s} value={s} />)}</datalist>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="hw-due">Due date</Label>
                  <Input id="hw-due" type="date" required value={draft.dueDate} onChange={(e) => setDraft({ ...draft, dueDate: e.target.value })} />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>Priority</Label>
                <Select value={draft.priority} onValueChange={(v) => setDraft({ ...draft, priority: v as Priority })}>
                  <SelectTrigger aria-label="Priority"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="high">High</SelectItem>
                    <SelectItem value="normal">Normal</SelectItem>
                    <SelectItem value="low">Low</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="hw-desc">Description</Label>
                <Textarea id="hw-desc" rows={3} maxLength={5000} value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} />
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setDraft(null)}>Cancel</Button>
                <Button type="submit">Save homework</Button>
              </DialogFooter>
            </form>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
