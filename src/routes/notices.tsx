import { createFileRoute } from "@tanstack/react-router";
import { ExternalLink, Newspaper, Search } from "lucide-react";
import { useState } from "react";

import { EmptyState, ErrorState, PageHeader, Segmented, SourceBadge } from "@/components/ui-bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { pageHead } from "@/lib/head";
import { useConnected, useNotices } from "@/lib/school-data";
import { readNoticesStore } from "@/lib/store";
import { shortDate, useToday } from "@/lib/time";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/notices")({
  head: () => pageHead("Notices", "School notices and daily news, with search and read tracking."),
  component: NoticesPage,
});

type Filter = "all" | "unread" | "meetings";

function NoticesPage() {
  const today = useToday();
  const connected = useConnected();
  const notices = useNotices(today);
  const read = readNoticesStore.use();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [openId, setOpenId] = useState<string | null>(null);

  const all = notices.data?.notices ?? [];
  const q = query.trim().toLowerCase();
  const list = all.filter(
    (n) =>
      (filter === "all" || (filter === "unread" ? !read.includes(n.id) : n.isMeeting)) &&
      (q === "" || `${n.title} ${n.body} ${n.author}`.toLowerCase().includes(q)),
  );
  const markRead = (id: string) => readNoticesStore.update((ids) => (ids.includes(id) ? ids : [...ids, id]));

  return (
    <div>
      <PageHeader
        title="Notices"
        subtitle={notices.data?.date && /^\d{4}-\d{2}-\d{2}$/.test(notices.data.date) ? `Daily notices for ${shortDate(notices.data.date)}` : "Daily notices from the school"}
        actions={
          <>
            <SourceBadge kind={connected ? "verified" : "demo"} />
            <Button asChild variant="outline" size="sm">
              <a href="https://student.sbhs.net.au/" target="_blank" rel="noreferrer">Student Portal <ExternalLink /></a>
            </Button>
          </>
        }
      />

      <div className="mb-6 flex flex-wrap items-center gap-3">
        <div className="relative min-w-52 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input className="bg-card pl-9" placeholder="Search notices" aria-label="Search notices" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        <Segmented
          label="Filter notices"
          value={filter}
          options={[{ value: "all", label: "All" }, { value: "unread", label: "Unread" }, { value: "meetings", label: "Meetings" }]}
          onChange={setFilter}
        />
        {all.some((n) => !read.includes(n.id)) ? (
          <Button variant="ghost" size="sm" onClick={() => readNoticesStore.update((ids) => [...new Set([...ids, ...all.map((n) => n.id)])])}>Mark all read</Button>
        ) : null}
      </div>

      {notices.error ? (
        <ErrorState error={notices.error} onRetry={() => void notices.refetch()} />
      ) : !notices.data ? (
        <div className="space-y-2">{Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-20 rounded-2xl" />)}</div>
      ) : all.length === 0 ? (
        <EmptyState icon={Newspaper} title="No notices today" text="When the school posts notices, they'll appear here." />
      ) : list.length === 0 ? (
        <EmptyState icon={Search} title="Nothing matches" text="Try a different search or filter." />
      ) : (
        <ul className="space-y-2">
          {list.map((n) => {
            const unread = !read.includes(n.id);
            const open = openId === n.id;
            return (
              <li key={n.id} className="panel">
                <button
                  type="button"
                  aria-expanded={open}
                  className="grid w-full grid-cols-[auto_minmax(0,1fr)] items-start gap-3 p-4 text-left"
                  onClick={() => { setOpenId(open ? null : n.id); markRead(n.id); }}
                >
                  <span className={cn("mt-2 size-2 rounded-full", unread ? "bg-info" : "bg-transparent")} aria-label={unread ? "Unread" : undefined} />
                  <span className="min-w-0">
                    <span className={cn("block", unread ? "font-semibold" : "font-medium")}>{n.title}</span>
                    <span className="mt-1 flex flex-wrap gap-x-3 text-sm text-muted-foreground">
                      {n.author ? <span>{n.author}</span> : null}
                      {n.audience ? <span>{n.audience}</span> : null}
                      {n.isMeeting ? <span className="font-medium text-info">Meeting{n.meeting ? ` · ${n.meeting}` : ""}</span> : null}
                    </span>
                    {open ? <span className="mt-3 block whitespace-pre-line text-[0.95rem] leading-relaxed">{n.body || "This notice has no further text."}</span> : null}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
