import { createFileRoute } from "@tanstack/react-router";
import { ExternalLink } from "lucide-react";

import { ManualList } from "@/components/manual-list";
import { PageHeader } from "@/components/ui-bits";
import { Button } from "@/components/ui/button";
import { pageHead } from "@/lib/head";
import { clipboardStore, linksStore } from "@/lib/store";
import type { ClipboardData, ManualItem } from "@/lib/types";

export const Route = createFileRoute("/clipboard")({
  head: () => pageHead("Clipboard", "Keep your own notes on teams, attendance, absences and extracurricular activities."),
  component: ClipboardPage,
});

function ClipboardPage() {
  const data = clipboardStore.use();
  const links = linksStore.use();
  const official = links.find((l) => l.id === "clipboard")?.["url"] ?? "https://portal.clipboard.app/sbhs/calendar";
  const set = (key: keyof ClipboardData) => (items: ManualItem[]) => clipboardStore.update((c) => ({ ...c, [key]: items }));

  return (
    <div>
      <PageHeader
        title="Clipboard"
        subtitle="Your own tracking for sport and activities."
        actions={<Button asChild size="sm"><a href={official} target="_blank" rel="noreferrer">Open official Clipboard <ExternalLink /></a></Button>}
      />
      <p className="mb-6 rounded-2xl border bg-warning-soft px-4 py-3 text-sm text-warning">
        This Cadence can't read or change anything in Clipboard: SBHS doesn't offer a documented way to do that. Everything below is typed in by you and is not checked against the school's records. For sign-ups, rolls and absence notes, use the official Clipboard.
      </p>
      <div className="grid gap-4 lg:grid-cols-2">
        <ManualList
          title="Teams"
          fields={[{ key: "name", label: "Team", required: true }, { key: "season", label: "Season" }, { key: "training", label: "Training" }]}
          items={data.teams}
          onChange={set("teams")}
          empty="No teams added."
        />
        <ManualList
          title="Attendance"
          fields={[{ key: "activity", label: "Activity", required: true }, { key: "date", label: "Date", type: "date", required: true }, { key: "status", label: "Status" }]}
          items={data.attendance}
          onChange={set("attendance")}
          empty="No attendance noted."
        />
        <ManualList
          title="Absences"
          fields={[{ key: "activity", label: "Activity", required: true }, { key: "date", label: "Date", type: "date", required: true }, { key: "reason", label: "Reason" }]}
          items={data.absences}
          onChange={set("absences")}
          empty="No absences noted."
        />
        <ManualList
          title="Extracurricular"
          fields={[{ key: "name", label: "Activity", required: true }, { key: "when", label: "When" }, { key: "where", label: "Where" }]}
          items={data.extracurricular}
          onChange={set("extracurricular")}
          empty="No activities added."
        />
      </div>
    </div>
  );
}
