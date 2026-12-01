import { createFileRoute, Link } from "@tanstack/react-router";

import { ManualList } from "@/components/manual-list";
import { ErrorState, PageHeader, Panel, SourceBadge } from "@/components/ui-bits";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { pageHead } from "@/lib/head";
import { useConnected, useParticipation } from "@/lib/school-data";
import { awardsStore } from "@/lib/store";
import type { AwardsData, ManualItem } from "@/lib/types";

export const Route = createFileRoute("/awards")({
  head: () => pageHead("Awards", "Award scheme progress, points, levels, a personal plan and house standings."),
  component: AwardsPage,
});

const points = (item: ManualItem) => Number(item["points"]) || 0;

function AwardsPage() {
  const connected = useConnected();
  const participation = useParticipation();
  const awards = awardsStore.use();
  const set = (key: keyof Omit<AwardsData, "target">) => (items: ManualItem[]) => awardsStore.update((a) => ({ ...a, [key]: items }));

  const years = [...new Set((participation.data ?? []).map((p) => p.year))].sort();
  const latest = years.at(-1) ?? "";
  const verifiedList = (participation.data ?? []).filter((p) => p.year === latest);
  const verified = verifiedList.reduce((sum, p) => sum + p.points, 0);
  const byCategory = new Map<string, number>();
  for (const p of verifiedList) {
    const name = p.categoryName || p.category || "Uncategorised";
    byCategory.set(name, (byCategory.get(name) ?? 0) + p.points);
  }
  const manual = awards.manualEntries.reduce((sum, e) => sum + points(e), 0);
  const total = verified + manual;
  const target = Number(awards.target) || 0;
  const levels = [...awards.targets].sort((a, b) => points(a) - points(b));
  const reached = levels.filter((l) => points(l) <= total).at(-1);
  const nextLevel = levels.find((l) => points(l) > total);

  return (
    <div>
      <PageHeader title="Awards" subtitle="Points come from SBHS when connected. Anything you type in is marked as entered by you." />

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Current progress">
          <p className="flex items-baseline gap-2">
            <span className="text-5xl font-medium tabular-nums tracking-tight">{total}</span>
            <span className="text-muted-foreground">{target > 0 ? `of ${target} points` : "points"}</span>
          </p>
          {target > 0 ? <Progress className="mt-4 h-2" value={Math.min(100, (total / target) * 100)} aria-label="Progress to your target" /> : null}
          <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-xl bg-muted/60 p-3">
              <dt className="flex flex-wrap items-center gap-2 text-muted-foreground">Verified <SourceBadge kind="verified" /></dt>
              <dd className="mt-1 text-xl font-medium tabular-nums">{connected ? (participation.data ? verified : "…") : "—"}</dd>
            </div>
            <div className="rounded-xl bg-muted/60 p-3">
              <dt className="flex flex-wrap items-center gap-2 text-muted-foreground">Manual <SourceBadge kind="manual" /></dt>
              <dd className="mt-1 text-xl font-medium tabular-nums">{manual}</dd>
            </div>
          </dl>
          <label className="mt-4 flex flex-wrap items-center gap-3 text-sm">
            <span className="text-muted-foreground">Your points target</span>
            <Input className="w-28" type="number" min={0} inputMode="numeric" value={awards.target} placeholder="Not set" onChange={(e) => awardsStore.update((a) => ({ ...a, target: e.target.value.slice(0, 6) }))} />
          </label>
          {levels.length ? (
            <p className="mt-4 text-sm text-muted-foreground">
              {reached ? <>Level reached: <span className="font-medium text-foreground">{reached["name"]}</span>. </> : null}
              {nextLevel ? <>{points(nextLevel) - total} more points to <span className="font-medium text-foreground">{nextLevel["name"]}</span>.</> : "You've reached every level you listed."}
            </p>
          ) : null}
        </Panel>

        <Panel title={latest ? `Verified activities · ${latest}` : "Verified activities"} action={<SourceBadge kind="verified" />}>
          {!connected ? (
            <p className="text-sm text-muted-foreground">
              Award scheme points only come from the school. <Link to="/settings" className="font-medium text-info hover:underline">Connect your SBHS account</Link> to see them. No sample points are shown here.
            </p>
          ) : participation.error ? (
            <ErrorState error={participation.error} onRetry={() => void participation.refetch()} />
          ) : !participation.data ? (
            <Skeleton className="h-32" />
          ) : verifiedList.length === 0 ? (
            <p className="text-sm text-muted-foreground">SBHS hasn't recorded any activities for you yet.</p>
          ) : (
            <>
              <ul className="mb-3 flex flex-wrap gap-2 text-sm" aria-label="Points by category">
                {[...byCategory].map(([name, sum]) => (
                  <li key={name} className="rounded-full bg-muted/60 px-3 py-1">
                    {name} <span className="font-medium tabular-nums">{sum}</span>
                  </li>
                ))}
              </ul>
              <ul className="divide-y text-sm">
                {verifiedList.map((p, i) => (
                  <li key={`${p.activity}-${i}`} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 py-2">
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{p.activity}</span>
                      <span className="text-muted-foreground">
                        {[p.categoryName, p.category && p.category !== p.categoryName ? p.category : ""].filter(Boolean).join(" · ")}
                      </span>
                    </span>
                    <span className="text-right tabular-nums">
                      <span className="block">{p.points}</span>
                      {p.pointsCap !== null ? <span className="block text-xs text-muted-foreground">cap {p.pointsCap}</span> : null}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Panel>

        <ManualList
          title="Award levels"
          description="Add the levels and point requirements from the school's award scheme booklet."
          fields={[{ key: "name", label: "Level", required: true }, { key: "points", label: "Points needed", type: "number", required: true }]}
          items={levels}
          onChange={set("targets")}
          empty="No levels added yet."
        />
        <ManualList
          title="Personal award plan"
          description="Activities you plan to do and the points you expect from them."
          fields={[{ key: "activity", label: "Activity", required: true }, { key: "points", label: "Expected points", type: "number" }, { key: "by", label: "By", type: "date" }]}
          items={awards.plan}
          onChange={set("plan")}
          empty="Nothing planned yet."
        />
        <ManualList
          title="Manual points"
          description="Track points the school hasn't recorded yet. These are added to your total."
          fields={[{ key: "activity", label: "Activity", required: true }, { key: "points", label: "Points", type: "number", required: true }, { key: "date", label: "Date", type: "date" }]}
          items={awards.manualEntries}
          onChange={set("manualEntries")}
          empty="No manual points yet."
        />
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
