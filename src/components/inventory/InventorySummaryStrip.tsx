"use client";

import { Car, Clock3, Truck, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import { inventorySummary } from "@/lib/inventory-workbench";
import { inventoryGlass } from "@/components/inventory/inventory-surface";
import type { Vehicle } from "@/types/inventory";

const TONE = {
  default: { text: "text-foreground", chip: "bg-primary/12 text-primary", glow: "bg-primary/20" },
  warn: { text: "text-amber-600 dark:text-amber-400", chip: "bg-amber-500/12 text-amber-600 dark:text-amber-400", glow: "bg-amber-500/20" },
  good: { text: "text-emerald-600 dark:text-emerald-400", chip: "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400", glow: "bg-emerald-500/20" },
  info: { text: "text-sky-600 dark:text-sky-400", chip: "bg-sky-500/12 text-sky-600 dark:text-sky-400", glow: "bg-sky-500/20" },
} as const;

export function InventorySummaryStrip({
  vehicles,
  metricsReady,
  active,
  onSelect,
}: {
  vehicles: Vehicle[];
  metricsReady: boolean;
  active?: { aging?: string; hasLeads?: boolean; workStatus?: string };
  onSelect: (next: { aging?: string; hasLeads?: boolean; workStatus?: string }) => void;
}) {
  const summary = inventorySummary(vehicles, metricsReady);
  const cards = [
    {
      id: "total",
      label: "Lot",
      value: summary.total,
      sub: "active cars",
      icon: <Car />,
      tone: "default" as const,
      selected: !active?.aging && !active?.hasLeads && !active?.workStatus,
      onClick: () => onSelect({}),
    },
    {
      id: "aged",
      label: "90d+",
      value: summary.aged90,
      sub: "need a push",
      icon: <Clock3 />,
      tone: "warn" as const,
      selected: active?.aging === "90+",
      onClick: () => onSelect({ aging: active?.aging === "90+" ? undefined : "90+" }),
    },
    {
      id: "leads",
      label: "Leads",
      value: metricsReady ? summary.withLeads : "—",
      sub: "customer interest",
      icon: <Users />,
      tone: "good" as const,
      selected: Boolean(active?.hasLeads),
      onClick: () => onSelect({ hasLeads: active?.hasLeads ? undefined : true }),
    },
    {
      id: "transit",
      label: "Transit",
      value: summary.inTransit,
      sub: "on a load",
      icon: <Truck />,
      tone: "info" as const,
      selected: active?.workStatus === "In transit",
      onClick: () => onSelect({ workStatus: active?.workStatus === "In transit" ? undefined : "In transit" }),
    },
  ];

  return (
    <section aria-label="Lot at a glance" className="flex gap-2 overflow-x-auto pb-0.5 [scrollbar-width:none] md:grid md:grid-cols-4 md:overflow-visible">
      {cards.map((card) => {
        const tone = TONE[card.tone];
        return (
          <button
            key={card.id}
            type="button"
            onClick={card.onClick}
            aria-pressed={card.selected}
            className={cn(
              inventoryGlass,
              "group min-w-[7.5rem] flex-1 overflow-hidden p-3 text-left transition-transform hover:-translate-y-0.5 md:min-w-0",
              card.selected && "border-primary/40 ring-2 ring-primary/20",
            )}
          >
            <div aria-hidden className={cn("pointer-events-none absolute -right-8 -top-8 size-20 rounded-full blur-2xl", tone.glow, "opacity-60")} />
            <div className="relative flex items-start justify-between gap-2">
              <span className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">{card.label}</span>
              <span className={cn("grid size-7 place-items-center rounded-lg [&>svg]:size-3.5", tone.chip)}>{card.icon}</span>
            </div>
            <div className={cn("relative mt-1.5 text-2xl font-bold tabular-nums tracking-tight", tone.text)}>{card.value}</div>
            <div className="relative mt-0.5 text-xs text-muted-foreground">{card.sub}</div>
          </button>
        );
      })}
    </section>
  );
}
