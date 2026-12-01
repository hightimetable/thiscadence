import { Check, Pencil, Plus, Trash2, X } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Panel, SourceBadge } from "@/components/ui-bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { uid } from "@/lib/store";
import type { ManualItem } from "@/lib/types";

export interface Field {
  key: string;
  label: string;
  type?: "text" | "number" | "date" | "url";
  required?: boolean;
}

function isWebUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

/** A list the student keeps by hand: add, edit and remove rows. */
export function ManualList({ title, description, fields, items, onChange, empty, badge = true }: {
  title: string;
  description?: string;
  fields: Field[];
  items: ManualItem[];
  onChange: (items: ManualItem[]) => void;
  empty: string;
  badge?: boolean;
}) {
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<Record<string, string>>({});

  const begin = (item: ManualItem | null) => {
    setEditing(item ? item.id : "new");
    setDraft(item ? { ...item } : {});
  };

  const save = () => {
    for (const f of fields) {
      const value = (draft[f.key] ?? "").trim();
      if (f.required && value === "") return toast.error(`${f.label} is needed.`);
      if (f.type === "url" && value !== "" && !isWebUrl(value)) return toast.error("Enter a full web address starting with https://");
    }
    const item: ManualItem = { id: editing === "new" || editing === null ? uid() : editing };
    for (const f of fields) item[f.key] = (draft[f.key] ?? "").trim();
    onChange(editing === "new" ? [...items, item] : items.map((x) => (x.id === item.id ? item : x)));
    setEditing(null);
    return undefined;
  };

  const form = (
    <form
      className="flex flex-wrap items-end gap-2 rounded-xl bg-muted/60 p-3"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      {fields.map((f) => (
        <label key={f.key} className="min-w-32 flex-1 text-xs font-medium text-muted-foreground">
          {f.label}
          <Input
            className="mt-1 bg-card text-foreground"
            type={f.type === "url" ? "url" : (f.type ?? "text")}
            value={draft[f.key] ?? ""}
            onChange={(e) => setDraft((d) => ({ ...d, [f.key]: e.target.value }))}
          />
        </label>
      ))}
      <Button type="submit" size="sm"><Check /> Save</Button>
      <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(null)}><X /> Cancel</Button>
    </form>
  );

  return (
    <Panel
      title={title}
      action={
        <div className="flex items-center gap-2">
          {badge ? <SourceBadge kind="manual" /> : null}
          <Button size="sm" variant="outline" onClick={() => begin(null)} aria-label={`Add to ${title}`}>
            <Plus /> Add
          </Button>
        </div>
      }
    >
      {description ? <p className="-mt-1 mb-3 text-sm text-muted-foreground">{description}</p> : null}
      {items.length === 0 && editing !== "new" ? <p className="py-3 text-sm text-muted-foreground">{empty}</p> : null}
      <ul className="divide-y">
        {items.map((item) =>
          editing === item.id ? (
            <li key={item.id} className="py-2">{form}</li>
          ) : (
            <li key={item.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 py-2.5">
              <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-0.5">
                {fields.map((f, i) => {
                  const value = item[f.key] ?? "";
                  if (value === "") return null;
                  if (f.type === "url") {
                    return (
                      <a key={f.key} href={value} target="_blank" rel="noreferrer" className="truncate text-sm text-info underline-offset-2 hover:underline">
                        {value}
                      </a>
                    );
                  }
                  return (
                    <span key={f.key} className={i === 0 ? "font-medium" : "text-sm text-muted-foreground"}>
                      {i === 0 ? value : `${f.label}: ${value}`}
                    </span>
                  );
                })}
              </div>
              <div className="flex shrink-0 gap-1">
                <Button size="icon" variant="ghost" className="size-8" aria-label="Edit" onClick={() => begin(item)}><Pencil /></Button>
                <Button size="icon" variant="ghost" className="size-8" aria-label="Remove" onClick={() => onChange(items.filter((x) => x.id !== item.id))}><Trash2 /></Button>
              </div>
            </li>
          ),
        )}
      </ul>
      {editing === "new" ? <div className="mt-2">{form}</div> : null}
    </Panel>
  );
}
