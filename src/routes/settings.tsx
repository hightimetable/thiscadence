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
import { useConnection, useProfile } from "@/lib/school-data";
import { defaultRedirectUri, disconnect, sbhsSettingsStore, startLogin } from "@/lib/sbhs/auth";
import { SBHS_APP_ID } from "@/lib/sbhs/config";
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
  const connection = useConnection();
  const connected = connection === "connected";
  const profile = useProfile();
  const sbhs = sbhsSettingsStore.use();
  const [callback, setCallback] = useState("");
  useEffect(() => setCallback(defaultRedirectUri()), []);
  const patch = (p: Partial<Prefs>) => prefsStore.update((old) => ({ ...old, ...p }));
  const configured = connection !== "unconfigured";
  const customUri = sbhs.redirectUri.trim();
  const uriValid = customUri === "" || /^https?:\/\/\S+$/.test(customUri);
  const connect = () => {
    startLogin().catch((e: unknown) => toast.error(e instanceof Error ? e.message : "Couldn't start the SBHS sign-in."));
  };
  const status = {
    connected: ["Connected", "bg-success-soft text-success", "Your timetable, notices, calendar and award points come straight from SBHS to this browser and are not stored on any server."],
    ended: ["Session ended", "bg-warning-soft text-warning", "SBHS ended your sign-in, or access was removed. Reconnect to see your real timetable again. Until then Synchron shows sample data."],
    disconnected: ["Not connected", "bg-warning-soft text-warning", "Synchron is in demo mode and shows sample classes, notices and events."],
    unconfigured: ["Not set up", "bg-secondary text-muted-foreground", "Add the Client ID of your SBHS app below to switch on signing in. Until then Synchron shows sample data."],
  }[connection];

  return (
    <div>
      <PageHeader title="Settings" />
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="SBHS account" action={<SourceBadge kind={connected ? "verified" : "demo"} />}>
          <p role="status" className="flex flex-wrap items-center gap-2 text-sm">
            <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-medium ${status[1]}`}>
              <span className="size-1.5 rounded-full bg-current" />
              {status[0]}
            </span>
          </p>
          <p className="mt-2 text-sm text-muted-foreground">{status[2]}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {connected ? (
              <>
                <Button variant="outline" onClick={() => { disconnect(); toast.success("SBHS account disconnected."); }}>Disconnect</Button>
                <Button variant="ghost" disabled={!uriValid} onClick={connect}>Reconnect</Button>
              </>
            ) : (
              <Button disabled={!configured || !uriValid} onClick={connect}>
                {connection === "ended" ? "Reconnect SBHS account" : "Connect SBHS account"}
              </Button>
            )}
          </div>
          <p className="mt-3 text-sm text-muted-foreground">
            You sign in on the official SBHS page. Synchron never sees your password, and access is read-only.
          </p>

          <div className="mt-5 space-y-4 border-t pt-4">
            <div className="space-y-1.5">
              <Label htmlFor="sbhs-client-id">Client ID (App ID)</Label>
              <Input
                id="sbhs-client-id"
                maxLength={200}
                autoComplete="off"
                spellCheck={false}
                value={sbhs.clientId}
                placeholder={SBHS_APP_ID || "From My SBHS Apps in the Student Portal"}
                onChange={(e) => sbhsSettingsStore.update((v) => ({ ...v, clientId: e.target.value }))}
              />
              <p className="text-sm text-muted-foreground">
                The public ID of your registered SBHS app. Never paste the App Secret, an access token or a refresh token here.
              </p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="sbhs-redirect">Return address (redirect URI)</Label>
              <Input
                id="sbhs-redirect"
                type="url"
                maxLength={500}
                autoComplete="off"
                spellCheck={false}
                value={sbhs.redirectUri}
                placeholder={callback}
                aria-invalid={!uriValid}
                onChange={(e) => sbhsSettingsStore.update((v) => ({ ...v, redirectUri: e.target.value }))}
              />
              {!uriValid ? (
                <p className="text-sm text-destructive">Enter a full web address starting with https://</p>
              ) : (
                <p className="break-all text-sm text-muted-foreground">
                  Must match the address registered with SBHS exactly. Leave empty to use{" "}
                  <span className="font-medium text-foreground">{callback}</span>
                </p>
              )}
            </div>
          </div>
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
