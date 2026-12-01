import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { JsonButtons } from "@/components/json-io";
import { PageHeader, Panel, Segmented, SourceBadge } from "@/components/ui-bits";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { pageHead } from "@/lib/head";
import { useConnected, useProfile } from "@/lib/school-data";
import { disconnect, redirectUri, startLogin } from "@/lib/sbhs/auth";
import { isSbhsConfigured } from "@/lib/sbhs/config";
import { downloadJson, exportAll, importAll, prefsStore, resetAll } from "@/lib/store";
import type { Prefs } from "@/lib/types";

export const Route = createFileRoute("/settings")({
  head: () => pageHead("Settings", "Appearance, profile, calendar, notifications, your SBHS connection and your saved data."),
  component: SettingsPage,
});

function Toggle({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 py-2.5">
      <span>
        <span className="block font-medium">{label}</span>
        {hint ? <span className="block text-sm text-muted-foreground">{hint}</span> : null}
      </span>
      <Switch checked={checked} onCheckedChange={onChange} aria-label={label} />
    </label>
  );
}

function SettingsPage() {
  const prefs = prefsStore.use();
  const connected = useConnected();
  const profile = useProfile();
  const [callback, setCallback] = useState("");
  useEffect(() => setCallback(redirectUri()), []);
  const patch = (p: Partial<Prefs>) => prefsStore.update((old) => ({ ...old, ...p }));
  const configured = isSbhsConfigured();

  return (
    <div>
      <PageHeader title="Settings" />
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="SBHS account" action={<SourceBadge kind={connected ? "verified" : "demo"} />}>
          <p className="text-sm text-muted-foreground">
            {connected
              ? "Connected. Your timetable, notices and calendar come straight from SBHS to this browser and are not stored on any server."
              : "Not connected. Synchron is in demo mode and shows sample classes, notices and events."}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {connected ? (
              <>
                <Button variant="outline" onClick={() => { disconnect(); toast.success("SBHS account disconnected."); }}>Disconnect</Button>
                <Button variant="ghost" disabled={!configured} onClick={() => void startLogin()}>Reconnect</Button>
              </>
            ) : (
              <Button disabled={!configured} onClick={() => void startLogin()}>Connect SBHS account</Button>
            )}
          </div>
          {!configured ? (
            <p className="mt-3 rounded-xl bg-warning-soft px-3 py-2 text-sm text-warning">
              Connecting isn't switched on yet: this app's SBHS App ID hasn't been added.
            </p>
          ) : null}
          <p className="mt-3 text-sm text-muted-foreground">
            You sign in on the official SBHS page. Synchron never sees your password, and access is read-only.
          </p>
          {callback ? (
            <p className="mt-3 break-all text-xs text-muted-foreground">
              Return address to register with SBHS: <span className="font-medium text-foreground">{callback}</span>
            </p>
          ) : null}
        </Panel>

        <Panel title="Student profile">
          <div className="space-y-1.5">
            <Label htmlFor="display-name">Name to greet you with</Label>
            <Input id="display-name" maxLength={60} value={prefs.displayName} placeholder={profile.data?.givenName ?? "Your first name"} onChange={(e) => patch({ displayName: e.target.value })} />
            <p className="text-sm text-muted-foreground">Leave empty to use the name from {connected ? "your SBHS account" : "the demo student"}.</p>
          </div>
          {connected && profile.data ? (
            <dl className="mt-4 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-sm">
              <dt className="text-muted-foreground">Name</dt><dd>{profile.data.givenName} {profile.data.surname}</dd>
              {profile.data.yearGroup ? <><dt className="text-muted-foreground">Year</dt><dd>{profile.data.yearGroup}</dd></> : null}
              {profile.data.rollClass ? <><dt className="text-muted-foreground">Roll class</dt><dd>{profile.data.rollClass}</dd></> : null}
              {profile.data.email ? <><dt className="text-muted-foreground">Email</dt><dd className="truncate">{profile.data.email}</dd></> : null}
            </dl>
          ) : null}
        </Panel>

        <Panel title="Appearance and timetable">
          <div className="flex flex-wrap items-center justify-between gap-3 py-2">
            <span className="font-medium">Theme</span>
            <Segmented label="Theme" value={prefs.theme} options={[{ value: "light", label: "Light" }, { value: "dark", label: "Dark" }]} onChange={(theme) => patch({ theme })} />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 py-2">
            <span>
              <span className="block font-medium">School cycle</span>
              <span className="block text-sm text-muted-foreground">Which timetable opens first on My Synchron.</span>
            </span>
            <Segmented label="Default timetable" value={prefs.timetableView} options={[{ value: "daily", label: "Daily" }, { value: "cycle", label: "Cycle" }]} onChange={(timetableView) => patch({ timetableView })} />
          </div>
        </Panel>

        <Panel title="Calendar">
          <Toggle label="School calendar" checked={prefs.calendarVisibility.school} onChange={(school) => patch({ calendarVisibility: { ...prefs.calendarVisibility, school } })} />
          <Toggle label="Personal events" checked={prefs.calendarVisibility.personal} onChange={(personal) => patch({ calendarVisibility: { ...prefs.calendarVisibility, personal } })} />
          <Toggle label="Homework deadlines" checked={prefs.calendarVisibility.homework} onChange={(homework) => patch({ calendarVisibility: { ...prefs.calendarVisibility, homework } })} />
          <Toggle label="Show weekends" checked={prefs.showWeekends} onChange={(showWeekends) => patch({ showWeekends })} />
        </Panel>

        <Panel title="Notifications">
          <Toggle label="Homework due" hint="Overdue homework and homework due today, under the bell." checked={prefs.notifications.homework} onChange={(homework) => patch({ notifications: { ...prefs.notifications, homework } })} />
          <Toggle label="Unread notices" hint="Count school notices you haven't opened." checked={prefs.notifications.notices} onChange={(notices) => patch({ notifications: { ...prefs.notifications, notices } })} />
        </Panel>

        <Panel title="Your data">
          <p className="text-sm text-muted-foreground">
            Homework, personal events, links, award tracking and preferences are saved only in this browser. Export a copy to move them to another device. Exports never include your SBHS sign-in or school data.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <JsonButtons
              onExport={() => downloadJson("synchron-backup.json", exportAll())}
              onImport={(data) => {
                const sections = importAll(data);
                return sections ? `Imported ${sections} ${sections === 1 ? "section" : "sections"} from your backup.` : "That file isn't a Synchron backup.";
              }}
            />
            <AlertDialog>
              <AlertDialogTrigger asChild><Button variant="outline" size="sm" className="text-destructive">Reset local data</Button></AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Reset everything saved in this browser?</AlertDialogTitle>
                  <AlertDialogDescription>
                    This deletes your homework, personal events, links, award and Clipboard tracking, and preferences. It can't be undone. Your SBHS connection stays as it is.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction onClick={() => { resetAll(); toast.success("Local data reset."); }}>Reset data</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        </Panel>
      </div>
    </div>
  );
}
