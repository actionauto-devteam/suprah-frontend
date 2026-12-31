"use client";

import * as React from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { userErrorMessage } from "@/lib/user-error";
import {
  getEmployerSettings,
  saveEmployerSettings,
  type EmployerSettings,
  type WorkLocation,
} from "@/lib/api/onboarding-packet-v2";

export function EmployerSettingsPanel({ token }: { token: string }) {
  const [settings, setSettings] = React.useState<EmployerSettings | null>(null);
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    if (!token) return;
    getEmployerSettings(token).then(setSettings);
  }, [token]);

  if (!settings) {
    return (
      <div className="rounded-xl border border-border/40 bg-card px-4 py-4 text-sm text-muted-foreground">
        Loading employer settings…
      </div>
    );
  }

  const updateLocation = (id: string, patch: Partial<WorkLocation>) => {
    setSettings((current) =>
      current
        ? { ...current, locations: current.locations.map((location) => (location.id === id ? { ...location, ...patch } : location)) }
        : current,
    );
  };

  return (
    <div className="rounded-xl border border-border/40 bg-card px-4 py-4" data-testid="employer-settings">
      <p className="text-sm font-bold">Employer settings</p>
      <p className="mt-1 text-[11px] text-muted-foreground">
        EIN and work-location addresses are used on the W-4 and I-9. Enter the real values here. Nothing is filled in for you.
      </p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="employer-name">Employer name</Label>
          <Input
            id="employer-name"
            value={settings.employerName}
            onChange={(event) => setSettings({ ...settings, employerName: event.target.value })}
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
          <div key={location.id} className="space-y-2 rounded-xl border border-border/40 p-3">
            <p className="text-sm font-semibold">{location.name}</p>
            <Input
              value={location.street}
              onChange={(event) => updateLocation(location.id, { street: event.target.value })}
              placeholder="Street address"
            />
            <div className="grid grid-cols-3 gap-2">
              <Input value={location.city} onChange={(event) => updateLocation(location.id, { city: event.target.value })} placeholder="City" />
              <Input value={location.state} onChange={(event) => updateLocation(location.id, { state: event.target.value })} placeholder="State" />
              <Input value={location.zip} onChange={(event) => updateLocation(location.id, { zip: event.target.value })} placeholder="ZIP" />
            </div>
          </div>
        ))}
      </div>
      <Button
        className="mt-3"
        disabled={saving}
        onClick={async () => {
          setSaving(true);
          try {
            const saved = await saveEmployerSettings(token, settings);
            setSettings(saved);
            toast.success("Employer settings saved");
          } catch (error) {
            toast.error(userErrorMessage(error, "save employer settings"));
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
