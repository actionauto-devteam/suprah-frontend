'use client';

import { Car, Loader2 } from 'lucide-react';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';
import {
  VEHICLE_SOLD_PUSH_DESCRIPTION,
  VEHICLE_SOLD_PUSH_LABEL,
} from '@/lib/crm-vehicle-sold-push';

export function VehicleSoldPushToggle({
  enabled,
  saving,
  available,
  onChange,
}: {
  enabled: boolean;
  saving: boolean;
  available: boolean;
  onChange: (value: boolean) => void;
}) {
  if (!available) return null;

  return (
    <div
      className={cn(
        'rounded-xl border border-border/50 transition-all',
        enabled ? 'bg-emerald-50/40 dark:bg-emerald-950/10' : 'bg-background/60',
        saving && 'opacity-60',
      )}
    >
      <div className="flex items-center justify-between gap-3 px-3.5 py-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
            {saving ? <Loader2 className="size-4 animate-spin" /> : <Car className="size-4" />}
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-foreground">{VEHICLE_SOLD_PUSH_LABEL}</p>
            <p className="text-sm text-muted-foreground">{VEHICLE_SOLD_PUSH_DESCRIPTION}</p>
          </div>
        </div>
        <Switch
          aria-label={VEHICLE_SOLD_PUSH_LABEL}
          checked={enabled}
          onCheckedChange={onChange}
          disabled={saving}
          className="shrink-0 data-[state=checked]:bg-emerald-500"
        />
      </div>
    </div>
  );
}
