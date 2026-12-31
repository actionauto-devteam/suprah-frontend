"use client";

import * as React from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { userErrorMessage } from "@/lib/user-error";
import {
  DEFAULT_WORK_LOCATIONS,
  employerSettingsSaved,
  getEmployerSettings,
  saveEmployerSettings,
  type EmployerSettings,
  type WorkLocation,
} from "@/lib/api/onboarding-packet-v2";

export function EmployerSettingsPanel({ token }: { token: string }) {
  const [settings, setSettings] = React.useState<EmployerSettings | null>(null);
  const [editing, setEditing] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState("");

  React.useEffect(() => {
    if (!token) return;
    getEmployerSettings(token)
      .then((next) => {
        setSettings(next);
        setEditing(!employerSettingsSaved(next));
      })
      .catch((err) => {
        setSettings({ ein: "", legalBusinessName: "", locations: DEFAULT_WORK_LOCATIONS.map((item) => ({ ...item })) });
        setEditing(true);
        setError(err instanceof Error ? err.message : "Employer settings could not be loaded.");
      });
  }, [token]);

  if (!settings) {
    return (
      <div className="rounded-xl border border-border/40 bg-card px-4 py-3 text-sm text-muted-foreground">
        Loading employer settings…
      </div>
    );
  }

  const saved = employerSettingsSaved(settings);
  if (saved && !editing) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/40 bg-card px-4 py-2.5" data-testid="employer-settings">
        <p className="text-sm">
          <span className="font-semibold">Employer settings</span>
          <span className="text-muted-foreground">
            {" "}
            · EIN saved · {settings.locations.map((location) => location.name).join(" and ")}
          </span>
        </p>
        <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => setEditing(true)}>
          Edit
        </Button>
      </div>
    );
  }

  const updateLocation = (name: string, patch: Partial<WorkLocation>) => {
    setSettings((current) =>
      current
        ? {
            ...current,
            locations: current.locations.map((location) => (location.name === name ? { ...location, ...patch } : location)),
          }
        : current,
    );
  };

  return (
    <div className="rounded-xl border border-border/40 bg-card px-4 py-4" data-testid="employer-settings">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-sm font-bold">Employer settings</p>
          <p className="mt-1 text-[11px] text-muted-foreground">
            EIN, legal business name, and work-location addresses are used on the W-4 and I-9. Enter the real values here.
          </p>
        </div>
        {saved && (
          <Button size="sm" variant="ghost" className="h-8 text-xs" onClick={() => setEditing(false)}>
            Done
          </Button>
        )}
      </div>
      {error && <p className="mt-2 text-xs text-rose-600">{error}</p>}
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="employer-legal-name">Legal business name</Label>
          <Input
            id="employer-legal-name"
            value={settings.legalBusinessName}
            onChange={(event) => setSettings({ ...settings, legalBusinessName: event.target.value })}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="employer-ein">EIN</Label>
          <Input
            id="employer-ein"
            value={settings.ein}
            onChange={(event) => setSettings({ ...settings, ein: event.target.value })}
            placeholder="00-0000000"
          />
        </div>
      </div>
      <div className="mt-4 grid gap-3 lg:grid-cols-2">
        {settings.locations.map((location) => (
          <div key={location.name} className="space-y-2 rounded-xl border border-border/40 p-3">
            <p className="text-sm font-semibold">{location.name}</p>
            <Input
              value={location.streetAddress}
              onChange={(event) => updateLocation(location.name, { streetAddress: event.target.value })}
              placeholder="Street address"
            />
            <div className="grid grid-cols-3 gap-2">
              <Input value={location.city} onChange={(event) => updateLocation(location.name, { city: event.target.value })} placeholder="City" />
              <Input value={location.state} onChange={(event) => updateLocation(location.name, { state: event.target.value })} placeholder="State" />
              <Input value={location.zip} onChange={(event) => updateLocation(location.name, { zip: event.target.value })} placeholder="ZIP" />
            </div>
          </div>
        ))}
      </div>
      <Button
        className="mt-3"
        disabled={saving}
        onClick={async () => {
          setSaving(true);
          setError("");
          try {
            const next = await saveEmployerSettings(token, settings);
            setSettings(next);
            setEditing(!employerSettingsSaved(next));
            toast.success("Employer settings saved");
          } catch (saveError) {
            const message = userErrorMessage(saveError, "save employer settings");
            setError(message);
            toast.error(message);
          } finally {
            setSaving(false);
          }
        }}
      >
        {saving && <Loader2 className="h-4 w-4 animate-spin" />}
        Save employer settings
      </Button>
    </div>
  );
}
