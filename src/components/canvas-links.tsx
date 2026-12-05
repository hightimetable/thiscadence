import { ExternalLink, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { ErrorState, Panel, SourceBadge } from "@/components/ui-bits";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { CANVAS_EXAMPLE, classKey, NO_CANVAS_LINK } from "@/lib/canvas";
import { useCycle } from "@/lib/school-data";
import { courseLinksStore, removeCourseLink, saveCourseLink } from "@/lib/store";
import { cn } from "@/lib/utils";

const useCourseLink = (title: string) => courseLinksStore.use().find((l) => l.id === classKey(title));

/** Paste, replace or remove the Canvas course for one class. Rendered only while open. */
export function CanvasLinkDialog({ title, onClose }: { title: string; onClose: () => void }) {
  const link = useCourseLink(title);
  const [value, setValue] = useState(link?.url ?? "");
  const [error, setError] = useState("");

  const save = () => {
    const result = saveCourseLink(title, value);
    if (!result.ok) return setError(result.error);
    toast.success(`${title} now opens Canvas course ${result.courseId}.`);
    onClose();
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {link ? `Linked to Canvas course ${link.courseId}. Paste a different address to replace it.` : NO_CANVAS_LINK}
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="canvas-course-url">Canvas course address</Label>
            <Input
              id="canvas-course-url"
              autoFocus
              inputMode="url"
              value={value}
              placeholder={CANVAS_EXAMPLE}
              aria-invalid={error ? true : undefined}
              aria-describedby="canvas-course-help"
              onChange={(e) => {
                setValue(e.target.value);
                setError("");
              }}
            />
            {error ? (
              <p id="canvas-course-help" role="alert" className="text-sm text-destructive">{error}</p>
            ) : (
              <p id="canvas-course-help" className="text-sm text-muted-foreground">
                Open the course in Canvas, copy the address from the top of the browser and paste it here.
              </p>
            )}
          </div>
          <DialogFooter className="gap-2">
            {link ? (
              <Button
                type="button"
                variant="outline"
                className="text-destructive sm:mr-auto"
                onClick={() => {
                  removeCourseLink(title);
                  toast.success(`Canvas link removed from ${title}.`);
                  onClose();
                }}
              >
                <Trash2 /> Remove link
              </Button>
            ) : null}
            <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
            <Button type="submit">Save link</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** A class name that opens its Canvas course in a new tab, or asks for the course link when none is saved. */
export function ClassLink({ title, className }: { title: string; className?: string }) {
  const link = useCourseLink(title);
  const [asking, setAsking] = useState(false);
  const style = cn("cursor-pointer rounded-sm text-left underline-offset-4 hover:underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring", className);

  if (link) {
    return (
      <a href={link.url} target="_blank" rel="noreferrer" className={style} title={`Open ${title} in Canvas (new tab)`}>
        {title}
      </a>
    );
  }
  return (
    <>
      <button type="button" className={style} title="Add this class's Canvas course" onClick={() => setAsking(true)}>
        {title}
      </button>
      {asking ? <CanvasLinkDialog title={title} onClose={() => setAsking(false)} /> : null}
    </>
  );
}

/** Settings: every class from the timetable, with its Canvas course or a prompt to add one. */
export function CanvasLinksPanel() {
  const cycle = useCycle(true);
  const links = courseLinksStore.use();
  const [editing, setEditing] = useState<string | null>(null);

  const names = new Map<string, string>();
  for (const day of cycle.data ?? []) {
    for (const lesson of Object.values(day.lessons)) if (lesson.period !== "RC") names.set(classKey(lesson.title), lesson.title);
  }
  // Links saved for classes that are no longer on the timetable stay listed, so they can be removed.
  for (const l of links) if (!names.has(l.id)) names.set(l.id, l.className);
  const classes = [...names.entries()].sort((a, b) => a[1].localeCompare(b[1], undefined, { numeric: true }));
  const linked = classes.filter(([id]) => links.some((l) => l.id === id)).length;

  return (
    <Panel title="Canvas course links" action={<SourceBadge kind="manual" />} className="lg:col-span-2">
      <p className="-mt-1 mb-3 text-sm text-muted-foreground">
        Each class has its own Canvas course. Paste the course address once and the class name on your timetable opens it in a new tab.
        {classes.length ? ` ${linked} of ${classes.length} classes linked.` : ""}
      </p>
      {cycle.error ? <div className="mb-3"><ErrorState error={cycle.error} onRetry={() => void cycle.refetch()} /></div> : null}
      {!cycle.data && !cycle.error ? (
        <Skeleton className="h-32" />
      ) : classes.length === 0 ? (
        <p className="py-3 text-sm text-muted-foreground">Your classes appear here once your timetable has loaded.</p>
      ) : (
        <ul className="divide-y" aria-label="Classes and their Canvas courses">
          {classes.map(([id, name]) => {
            const link = links.find((l) => l.id === id);
            return (
              <li key={id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-2.5">
                <div className="min-w-0">
                  <p className="truncate font-medium">{name}</p>
                  {link ? (
                    <a href={link.url} target="_blank" rel="noreferrer" className="inline-flex max-w-full items-center gap-1.5 text-sm text-info underline-offset-2 hover:underline">
                      <span className="truncate">Canvas course {link.courseId}</span>
                      <ExternalLink className="size-3.5 shrink-0" />
                    </a>
                  ) : (
                    <p className="text-sm text-warning">Needs a Canvas link</p>
                  )}
                </div>
                <div className="flex shrink-0 gap-1">
                  {link ? (
                    <>
                      <Button size="icon" variant="ghost" className="size-8" aria-label={`Change the Canvas link for ${name}`} onClick={() => setEditing(name)}><Pencil /></Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="size-8"
                        aria-label={`Remove the Canvas link from ${name}`}
                        onClick={() => {
                          removeCourseLink(name);
                          toast.success(`Canvas link removed from ${name}.`);
                        }}
                      >
                        <Trash2 />
                      </Button>
                    </>
                  ) : (
                    <Button size="sm" variant="outline" aria-label={`Add a Canvas link for ${name}`} onClick={() => setEditing(name)}><Plus /> Add link</Button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {editing ? <CanvasLinkDialog title={editing} onClose={() => setEditing(null)} /> : null}
    </Panel>
  );
}
