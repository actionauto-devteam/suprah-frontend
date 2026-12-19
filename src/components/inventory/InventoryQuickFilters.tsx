"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import {
  AGING_BUCKETS,
  PRICE_CHIPS,
  countBy,
  daysOnLotOf,
  leadCountOf,
  locationLabel,
  workStatus,
} from "@/lib/inventory-workbench";
import type { Vehicle } from "@/types/inventory";

export interface InventoryQuickFilterState {
  location?: string;
  workStatus?: string;
  aging?: string;
  priceChip?: string;
  bodyStyle?: string;
  hasLeads?: boolean;
}

interface InventoryQuickFiltersProps {
  vehicles: Vehicle[];
  filters: InventoryQuickFilterState;
  metricsReady: boolean;
  onChange: (key: keyof InventoryQuickFilterState, value: string | boolean | undefined) => void;
}

function Chip({
  active,
  label,
  count,
  onClick,
}: {
  active: boolean;
  label: string;
  count?: number;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "inline-flex min-h-8 items-center gap-1.5 rounded-full border px-2.5 text-[11px] font-semibold transition-colors",
        active
          ? "border-primary bg-primary/10 text-primary"
          : "border-border/60 bg-card text-muted-foreground hover:border-border hover:text-foreground",
      )}
    >
      <span>{label}</span>
      {count != null ? <span className="tabular-nums opacity-80">{count}</span> : null}
    </button>
  );
}

function ChipRow({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-1.5">
      <span className="mr-1 text-[11px] font-black uppercase tracking-[0.16em] text-muted-foreground">{title}</span>
      {children}
    </div>
  );
}

export function InventoryQuickFilters({ vehicles, filters, metricsReady, onChange }: InventoryQuickFiltersProps) {
  const locations = React.useMemo(() => {
    const counts = countBy(vehicles, (vehicle) => locationLabel(vehicle.location));
    return Object.entries(counts)
      .filter(([label]) => label && label !== "—")
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [vehicles]);

  const statuses = React.useMemo(() => {
    const counts = countBy(vehicles, (vehicle) => workStatus(vehicle));
    return (["Ready", "In recon", "Hold", "In transit", "Sold pending"] as const).map((label) => ({
      label,
      count: counts[label] || 0,
    }));
  }, [vehicles]);

  const aging = React.useMemo(() => {
    const counts = countBy(vehicles, (vehicle) => {
      const days = daysOnLotOf(vehicle);
      return AGING_BUCKETS.find((bucket) => days >= bucket.min && days <= bucket.max)?.id;
    });
    return AGING_BUCKETS.map((bucket) => ({ ...bucket, count: counts[bucket.id] || 0 }));
  }, [vehicles]);

  const bodies = React.useMemo(() => {
    const counts = countBy(vehicles, (vehicle) => vehicle.bodyStyle?.trim() || null);
    return Object.entries(counts).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [vehicles]);

  const leadsCount = metricsReady ? vehicles.filter((vehicle) => leadCountOf(vehicle) > 0).length : undefined;

  return (
    <div className="space-y-2 rounded-2xl border border-border/50 bg-card/70 p-2.5 dark:bg-zinc-900/50">
      <ChipRow title="Lot">
        <Chip active={!filters.location} label="All lots" count={vehicles.length} onClick={() => onChange("location", undefined)} />
        {locations.map(([label, count]) => (
          <Chip
            key={label}
            active={filters.location === label}
            label={label}
            count={count}
            onClick={() => onChange("location", filters.location === label ? undefined : label)}
          />
        ))}
      </ChipRow>

      <ChipRow title="Status">
        <Chip active={!filters.workStatus || filters.workStatus === "all"} label="Any" onClick={() => onChange("workStatus", undefined)} />
        {statuses.map((item) => (
          <Chip
            key={item.label}
            active={filters.workStatus === item.label}
            label={item.label}
            count={item.count}
            onClick={() => onChange("workStatus", filters.workStatus === item.label ? undefined : item.label)}
          />
        ))}
      </ChipRow>

      <ChipRow title="Age">
        <Chip active={!filters.aging} label="Any age" onClick={() => onChange("aging", undefined)} />
        {aging.map((bucket) => (
          <Chip
            key={bucket.id}
            active={filters.aging === bucket.id}
            label={bucket.label}
            count={bucket.count}
            onClick={() => onChange("aging", filters.aging === bucket.id ? undefined : bucket.id)}
          />
        ))}
      </ChipRow>

      <ChipRow title="Price">
        <Chip active={!filters.priceChip} label="Any price" onClick={() => onChange("priceChip", undefined)} />
        {PRICE_CHIPS.map((chip) => (
          <Chip
            key={chip.id}
            active={filters.priceChip === chip.id}
            label={chip.label}
            onClick={() => onChange("priceChip", filters.priceChip === chip.id ? undefined : chip.id)}
          />
        ))}
      </ChipRow>

      {bodies.length > 0 ? (
        <ChipRow title="Body">
          <Chip active={!filters.bodyStyle} label="Any body" onClick={() => onChange("bodyStyle", undefined)} />
          {bodies.map(([label, count]) => (
            <Chip
              key={label}
              active={filters.bodyStyle === label}
              label={label}
              count={count}
              onClick={() => onChange("bodyStyle", filters.bodyStyle === label ? undefined : label)}
            />
          ))}
        </ChipRow>
      ) : null}

      <ChipRow title="Leads">
        <Chip
          active={Boolean(filters.hasLeads)}
          label="Has leads"
          count={leadsCount}
          onClick={() => onChange("hasLeads", filters.hasLeads ? undefined : true)}
        />
      </ChipRow>
    </div>
  );
}
