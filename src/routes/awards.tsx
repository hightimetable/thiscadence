import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Circle, CircleCheck, RefreshCw } from "lucide-react";

import { ManualList } from "@/components/manual-list";
import { ErrorState, PageHeader, Panel, SourceBadge } from "@/components/ui-bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { AWARD_LEVELS, categoryNames, POINTS_PER_NOMINATION, summariseAwards } from "@/lib/awards";
import { pageHead } from "@/lib/head";
import { useParticipation } from "@/lib/school-data";
import { awardsStore, clipboardStore } from "@/lib/store";
import type { AwardsData, ManualItem } from "@/lib/types";

export const Route = createFileRoute("/awards")({
  head: () => pageHead("Awards", "Award scheme points, nominations, award levels, verified activities and a personal plan."),
  component: AwardsPage,
});

const points = (item: ManualItem) => Number(item["points"]) || 0;
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

function AwardsPage() {
  const participation = useParticipation();
  const awards = awardsStore.use();
  const clipboard = clipboardStore.use();
  const set = (key: keyof Omit<AwardsData, "target">) => (items: ManualItem[]) => awardsStore.update((a) => ({ ...a, [key]: items }));

  const rows = participation.data ?? [];
  const loaded = participation.data !== undefined;
  const failed = !loaded && participation.error !== null;
  const summary = summariseAwards(rows, awards.manualEntries);
  const years = [...new Set(rows.map((p) => p.year))].sort().reverse();
  const target = Number(awards.target) || 0;
  const { next, reached, nominations } = summary;
  const activities = [...clipboard.teams, ...clipboard.extracurricular];

  return (
    <div>
      <PageHeader title="Awards" subtitle="Points come from SBHS. Anything you type in is marked as entered by you." />

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Current progress">
          <p className="flex items-baseline gap-2">
            <span className="text-5xl font-medium tabular-nums tracking-tight">{loaded || failed ? summary.total : "…"}</span>
            <span className="text-muted-foreground">{target > 0 ? `of ${target} points` : "points in total"}</span>
          </p>
          {target > 0 ? <Progress className="mt-4 h-2" value={Math.min(100, (summary.total / target) * 100)} aria-label="Progress to your target" /> : null}
          {failed ? (
            <p role="alert" className="mt-3 text-sm text-warning">Your SBHS points didn't load, so this counts only the points you entered.</p>
          ) : null}
          <dl className="mt-4 grid grid-cols-3 gap-3 text-sm">
            <div className="rounded-xl bg-muted/60 p-3">
              <dt className="flex flex-wrap items-center gap-2 text-muted-foreground">Verified <SourceBadge kind="verified" /></dt>
              <dd className="mt-1 text-xl font-medium tabular-nums">{loaded ? summary.verified : failed ? "–" : "…"}</dd>
            </div>
            <div className="rounded-xl bg-muted/60 p-3">
              <dt className="flex flex-wrap items-center gap-2 text-muted-foreground">Manual <SourceBadge kind="manual" /></dt>
              <dd className="mt-1 text-xl font-medium tabular-nums">{summary.manual}</dd>
            </div>
            <div className="rounded-xl bg-muted/60 p-3">
              <dt className="text-muted-foreground">Nominations</dt>
              <dd className="mt-1 text-xl font-medium tabular-nums">{loaded || failed ? nominations : "…"}</dd>
            </div>
          </dl>
          {loaded || failed ? (
            <p className="mt-4 text-sm text-muted-foreground">
              {reached ? <>Level reached: <span className="font-medium text-foreground">{reached.name}</span>. </> : null}
              {next ? <>{plural(next.nominations - nominations, "more nomination")} to the <span className="font-medium text-foreground">{next.name}</span>.</> : "You've reached every award level."}
              {summary.manual > 0 ? ` ${plural(summary.verifiedNominations, "nomination")} from SBHS points alone.` : ""}
            </p>
          ) : null}
          <label className="mt-4 flex flex-wrap items-center gap-3 text-sm">
            <span className="text-muted-foreground">Your points target</span>
            <Input className="w-28" type="number" min={0} inputMode="numeric" value={awards.target} placeholder="Not set" onChange={(e) => awardsStore.update((a) => ({ ...a, target: e.target.value.slice(0, 6) }))} />
          </label>
        </Panel>

        <Panel title="Award levels">
          <p className="-mt-1 mb-2 text-sm text-muted-foreground">
            The school gives one nomination for every {POINTS_PER_NOMINATION} points in the same category, counted over all your years. This is worked out from your points; the school confirms each award and may apply yearly limits.
          </p>
          <ol className="divide-y" aria-label="Award levels">
            {AWARD_LEVELS.map((level) => {
              const done = nominations >= level.nominations;
              return (
                <li key={level.name} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 py-2.5">
                  <span className="flex min-w-0 items-center gap-2 font-medium">
                    {done ? <CircleCheck className="size-4 shrink-0 text-success" /> : <Circle className="size-4 shrink-0 text-muted-foreground" />}
                    <span className="truncate">{level.name}</span>
                  </span>
                  <span className="text-sm tabular-nums text-muted-foreground">
                    {done ? "Reached" : `${nominations} of ${level.nominations} nominations`}
                  </span>
                  <Progress className="col-span-2 h-1.5" value={Math.min(100, (nominations / level.nominations) * 100)} aria-label={`Progress to the ${level.name}`} />
                </li>
              );
            })}
          </ol>
        </Panel>

        <Panel title="Points by category">
          {!loaded && !failed ? (
            <Skeleton className="h-32" />
          ) : summary.categories.length === 0 ? (
            <p className="text-sm text-muted-foreground">No points yet. Categories appear here as soon as SBHS records an activity or you add manual points.</p>
          ) : (
            <ul className="divide-y text-sm">
              {summary.categories.map((c) => (
                <li key={c.key} className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 gap-y-1.5 py-2.5">
                  <span className="min-w-0 break-words font-medium">{c.name}</span>
                  <span className="tabular-nums">{c.points} pts</span>
                  {c.key ? (
                    <>
                      <Progress className="col-span-2 h-1.5" value={((c.points % POINTS_PER_NOMINATION) / POINTS_PER_NOMINATION) * 100} aria-label={`Progress to the next nomination in ${c.name}`} />
                      <span className="col-span-2 text-muted-foreground">
                        {plural(c.nominations, "nomination")} · {c.toNext} more points to the next
                        {c.manual > 0 ? ` · includes ${c.manual} entered by you` : ""}
                      </span>
                    </>
                  ) : (
                    <span className="col-span-2 text-muted-foreground">Entered by you without a category, so these don't count towards nominations. Edit them under Manual points to choose one.</span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel
          title="Verified activities"
          action={
            <div className="flex items-center gap-2">
              <SourceBadge kind="verified" />
              <Button size="icon" variant="ghost" className="size-8" aria-label="Reload activities from SBHS" onClick={() => void participation.refetch()}><RefreshCw /></Button>
            </div>
          }
        >
          {failed ? (
            <ErrorState error={participation.error} onRetry={() => void participation.refetch()} />
          ) : !loaded ? (
            <Skeleton className="h-32" />
          ) : rows.length === 0 ? (
            <p className="text-sm text-muted-foreground">SBHS hasn't recorded any activities for you yet. Teachers add points when a program finishes for the year.</p>
          ) : (
            years.map((year) => {
              const list = rows.filter((p) => p.year === year);
              return (
                <section key={year} className="mb-3 last:mb-0">
                  <h3 className="flex items-baseline justify-between gap-3 border-b pb-1.5 text-sm font-semibold">
                    <span>{year || "Year not given"}</span>
                    <span className="font-normal tabular-nums text-muted-foreground">{list.reduce((sum, p) => sum + p.points, 0)} pts</span>
                  </h3>
                  <ul className="divide-y text-sm">
                    {list.map((p, i) => (
                      <li key={`${p.activity}-${i}`} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 py-2">
                        <span className="min-w-0">
                          <span className="block break-words font-medium">{p.activity}</span>
                          <span className="text-muted-foreground">{p.categoryName || (p.category ? `Category ${p.category}` : "")}</span>
                        </span>
                        <span className="text-right tabular-nums">
                          <span className="block">{p.points}</span>
                          {p.pointsCap !== null ? <span className="block text-xs text-muted-foreground">cap {p.pointsCap}</span> : null}
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })
          )}
        </Panel>

        <ManualList
          title="Manual points"
          description="Track points the school hasn't recorded yet. They are added to your total, and to a category's nominations when you choose one."
          fields={[
            { key: "activity", label: "Activity", required: true },
            { key: "points", label: "Points", type: "number", required: true },
            { key: "category", label: "Category", type: "select", options: categoryNames(rows) },
            { key: "date", label: "Date", type: "date" },
          ]}
          items={awards.manualEntries}
          onChange={set("manualEntries")}
          empty="No manual points yet. Use Add for points you're still waiting on."
        />
        <ManualList
          title="Personal award plan"
          description="Activities you plan to do and the points you expect from them. These are not counted until they are earned."
          fields={[{ key: "activity", label: "Activity", required: true }, { key: "points", label: "Expected points", type: "number" }, { key: "by", label: "By", type: "date" }]}
          items={awards.plan}
          onChange={set("plan")}
          empty="Nothing planned yet. Use Add to plan your next activity."
        />

        <Panel
          title="Attendance and activities"
          action={
            <div className="flex items-center gap-2">
              <SourceBadge kind="manual" />
              <Link to="/clipboard" className="inline-flex shrink-0 items-center gap-1 text-sm text-info hover:underline">Open Clipboard <ArrowRight className="size-3.5" /></Link>
            </div>
          }
        >
          <p className="-mt-1 mb-3 text-sm text-muted-foreground">
            SBHS doesn't share attendance or sign-ups with apps, so this shows what you noted on the Clipboard page. Programs usually need good attendance before their points are awarded.
          </p>
          <dl className="grid grid-cols-3 gap-3 text-sm">
            {([["Activities", activities.length], ["Sessions attended", clipboard.attendance.length], ["Absences", clipboard.absences.length]] as const).map(([label, count]) => (
              <div key={label} className="rounded-xl bg-muted/60 p-3">
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="mt-1 text-xl font-medium tabular-nums">{count}</dd>
              </div>
            ))}
          </dl>
          {activities.length ? (
            <ul className="mt-3 flex flex-wrap gap-2 text-sm" aria-label="Your teams and activities">
              {activities.map((a) => <li key={a.id} className="rounded-full bg-muted/60 px-3 py-1">{a["name"]}</li>)}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-muted-foreground">No teams or activities noted yet.</p>
          )}
        </Panel>

        <ManualList
          title="House standings"
          description="SBHS doesn't publish house standings through its student service, so enter them yourself."
          fields={[{ key: "house", label: "House", required: true }, { key: "points", label: "Points", type: "number", required: true }]}
          items={[...awards.houseStandings].sort((a, b) => points(b) - points(a))}
          onChange={set("houseStandings")}
          empty="No house standings entered."
        />
      </div>
    </div>
  );
}
