"use client";

import * as React from "react";
import { LayoutGrid, List, Search, SlidersHorizontal, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { PillSelect } from "@/components/shop-inventory-filters";
import {
  AGING_BUCKETS,
  PRICE_CHIPS,
  activeQuickFilterChips,
  activeQuickFilterCount,
  countBy,
  daysOnLotOf,
  leadCountOf,
  locationLabel,
  summaryChipLabel,
  workStatus,
  type InventoryQuickFilterState,
  type QuickFilterGroup,
} from "@/lib/inventory-workbench";
import { inventoryGlass } from "@/components/inventory/inventory-surface";
import type { Vehicle } from "@/types/inventory";

export type { InventoryQuickFilterState };

interface InventoryQuickFiltersProps {
  vehicles: Vehicle[];
  filters: InventoryQuickFilterState & { search?: string };
  metricsReady: boolean;
  onChange: (key: string, value: string | boolean | undefined) => void;
  search?: string;
  onSearchChange?: (value: string) => void;
  viewMode?: "grid" | "list";
  onViewModeChange?: (mode: "grid" | "list") => void;
  sortValue?: string;
  onSortChange?: (value: string) => void;
  sortOptions?: Array<{ value: string; label: string }>;
  defaultFiltersOpen?: boolean;
}

const GROUPS: Array<{ id: QuickFilterGroup; title: string }> = [
  { id: "location", title: "Lot" },
  { id: "workStatus", title: "Status" },
  { id: "aging", title: "Age" },
  { id: "priceChip", title: "Price" },
  { id: "bodyStyle", title: "Body" },
  { id: "hasLeads", title: "Has leads" },
];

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
        "relative h-9 shrink-0 rounded-xl px-3.5 text-sm font-medium transition-all",
        active
          ? "bg-primary text-primary-foreground shadow-md shadow-primary/30"
          : "text-muted-foreground hover:bg-foreground/5 hover:text-foreground",
      )}
    >
      {label}
      {count != null ? <span className="ml-1.5 tabular-nums opacity-80">{count}</span> : null}
    </button>
  );
}

function useFilterOptions(vehicles: Vehicle[], metricsReady: boolean) {
  return React.useMemo(() => {
    const locations = Object.entries(countBy(vehicles, (vehicle) => locationLabel(vehicle.location)))
      .filter(([label]) => label && label !== "—")
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    const statusCounts = countBy(vehicles, (vehicle) => workStatus(vehicle));
    const statuses = (["Ready", "In recon", "Hold", "In transit", "Sold pending"] as const).map((label) => ({
      label,
      count: statusCounts[label] || 0,
    }));
    const agingCounts = countBy(vehicles, (vehicle) => {
      const days = daysOnLotOf(vehicle);
      return AGING_BUCKETS.find((bucket) => days >= bucket.min && days <= bucket.max)?.id;
    });
    const aging = AGING_BUCKETS.map((bucket) => ({ ...bucket, count: agingCounts[bucket.id] || 0 }));
    const bodies = Object.entries(countBy(vehicles, (vehicle) => vehicle.bodyStyle?.trim() || null)).sort(
      (a, b) => b[1] - a[1] || a[0].localeCompare(b[0]),
    );
    const leadsCount = metricsReady ? vehicles.filter((vehicle) => leadCountOf(vehicle) > 0).length : undefined;
    return { locations, statuses, aging, bodies, leadsCount, total: vehicles.length };
  }, [metricsReady, vehicles]);
}

function GroupChoices({
  group,
  filters,
  options,
  onChange,
}: {
  group: QuickFilterGroup;
  filters: InventoryQuickFilterState;
  options: ReturnType<typeof useFilterOptions>;
  onChange: InventoryQuickFiltersProps["onChange"];
}) {
  if (group === "location") {
    return (
      <>
        <Chip active={!filters.location} label="All lots" count={options.total} onClick={() => onChange("location", undefined)} />
        {options.locations.map(([label, count]) => (
          <Chip key={label} active={filters.location === label} label={label} count={count} onClick={() => onChange("location", filters.location === label ? undefined : label)} />
        ))}
      </>
    );
  }
  if (group === "workStatus") {
    return (
      <>
        <Chip active={!filters.workStatus || filters.workStatus === "all"} label="Any" onClick={() => onChange("workStatus", undefined)} />
        {options.statuses.map((item) => (
          <Chip key={item.label} active={filters.workStatus === item.label} label={item.label} count={item.count} onClick={() => onChange("workStatus", filters.workStatus === item.label ? undefined : item.label)} />
        ))}
      </>
    );
  }
  if (group === "aging") {
    return (
      <>
        <Chip active={!filters.aging} label="Any age" onClick={() => onChange("aging", undefined)} />
        {options.aging.map((bucket) => (
          <Chip key={bucket.id} active={filters.aging === bucket.id} label={bucket.label} count={bucket.count} onClick={() => onChange("aging", filters.aging === bucket.id ? undefined : bucket.id)} />
        ))}
      </>
    );
  }
  if (group === "priceChip") {
    return (
      <>
        <Chip active={!filters.priceChip} label="Any price" onClick={() => onChange("priceChip", undefined)} />
        {PRICE_CHIPS.map((chip) => (
          <Chip key={chip.id} active={filters.priceChip === chip.id} label={chip.label} onClick={() => onChange("priceChip", filters.priceChip === chip.id ? undefined : chip.id)} />
        ))}
      </>
    );
  }
  if (group === "bodyStyle") {
    return (
      <>
        <Chip active={!filters.bodyStyle} label="Any body" onClick={() => onChange("bodyStyle", undefined)} />
        {options.bodies.map(([label, count]) => (
          <Chip key={label} active={filters.bodyStyle === label} label={label} count={count} onClick={() => onChange("bodyStyle", filters.bodyStyle === label ? undefined : label)} />
        ))}
      </>
    );
  }
  return (
    <Chip active={Boolean(filters.hasLeads)} label="Has leads" count={options.leadsCount} onClick={() => onChange("hasLeads", filters.hasLeads ? undefined : true)} />
  );
}

function FilterPanel({
  filters,
  options,
  onChange,
}: {
  filters: InventoryQuickFilterState;
  options: ReturnType<typeof useFilterOptions>;
  onChange: InventoryQuickFiltersProps["onChange"];
}) {
  return (
    <div className="space-y-3">
      {GROUPS.map((group) => (
        <div key={group.id} className="space-y-1.5">
          <p className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground">{group.title}</p>
          <div className="flex flex-wrap gap-1.5">
            <GroupChoices group={group.id} filters={filters} options={options} onChange={onChange} />
          </div>
        </div>
      ))}
    </div>
  );
}

export function InventoryQuickFilters({
  vehicles,
  filters,
  metricsReady,
  onChange,
  search,
  onSearchChange,
  viewMode,
  onViewModeChange,
  sortValue,
  onSortChange,
  sortOptions,
  defaultFiltersOpen = false,
}: InventoryQuickFiltersProps) {
  const options = useFilterOptions(vehicles, metricsReady);
  const activeCount = activeQuickFilterCount(filters);
  const activeChips = activeQuickFilterChips(filters);
  const [sheetOpen, setSheetOpen] = React.useState(defaultFiltersOpen);
  const [popoverOpen, setPopoverOpen] = React.useState(false);

  React.useEffect(() => {
    setSheetOpen(defaultFiltersOpen);
  }, [defaultFiltersOpen]);

  const filtersButton = (
    <button
      type="button"
      className={cn(
        "inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border px-3 text-sm font-medium transition",
        activeCount > 0
          ? "border-primary/30 bg-primary/10 text-foreground"
          : "border-border bg-background/60 text-foreground hover:bg-muted",
      )}
    >
      <SlidersHorizontal className="size-4" />
      Filters
      {activeCount > 0 ? <Badge className="h-5 min-w-5 px-1.5 text-[11px]">{activeCount}</Badge> : null}
    </button>
  );

  return (
    <div className={cn(inventoryGlass, "space-y-2 p-2")}>
      <div className="flex items-center gap-2">
        {onSearchChange ? (
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground/60" />
            <Input
              placeholder="Search make, model, VIN, stock #..."
              className="h-10 rounded-xl border-border/60 bg-background/70 pl-10 pr-9 text-sm shadow-sm placeholder:text-muted-foreground/50 focus-visible:ring-2 focus-visible:ring-emerald-500/35 dark:border-zinc-700 dark:bg-zinc-900/80"
              value={search || ""}
              onChange={(event) => onSearchChange(event.target.value)}
            />
            {search ? (
              <button
                type="button"
                onClick={() => onSearchChange("")}
                className="absolute right-3 top-1/2 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded-full bg-muted-foreground/20"
                aria-label="Clear inventory search"
              >
                <X className="h-3 w-3 text-muted-foreground" />
              </button>
            ) : null}
          </div>
        ) : null}

        {viewMode && onViewModeChange ? (
          <div className="flex shrink-0 items-center overflow-hidden rounded-xl border border-border/60 bg-background/60 shadow-sm dark:border-zinc-700">
            <button type="button" onClick={() => onViewModeChange("grid")} className={cn("flex h-10 w-10 items-center justify-center", viewMode === "grid" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted")} aria-label="Grid view" aria-pressed={viewMode === "grid"}>
              <LayoutGrid className="h-4 w-4" />
            </button>
            <button type="button" onClick={() => onViewModeChange("list")} className={cn("flex h-10 w-10 items-center justify-center border-l border-border/50", viewMode === "list" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted")} aria-label="List view" aria-pressed={viewMode === "list"}>
              <List className="h-4 w-4" />
            </button>
          </div>
        ) : null}

        <div className="md:hidden">
          <button
            type="button"
            onClick={() => setSheetOpen(true)}
            className={cn(
              "inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border px-3 text-sm font-medium transition",
              activeCount > 0
                ? "border-primary/30 bg-primary/10 text-foreground"
                : "border-border bg-background/60 text-foreground hover:bg-muted",
            )}
          >
            <SlidersHorizontal className="size-4" />
            Filters
            {activeCount > 0 ? <Badge className="h-5 min-w-5 px-1.5 text-[11px]">{activeCount}</Badge> : null}
          </button>
        </div>
        <div className="hidden md:block">
          <Popover open={popoverOpen} onOpenChange={setPopoverOpen}>
            <PopoverTrigger asChild>{filtersButton}</PopoverTrigger>
            <PopoverContent align="end" className="w-[min(28rem,calc(100vw-2rem))] rounded-2xl border-border bg-card p-4">
              <FilterPanel filters={filters} options={options} onChange={onChange} />
            </PopoverContent>
          </Popover>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <div className="-mx-0.5 flex min-w-0 flex-1 items-center gap-1 overflow-x-auto px-0.5 [scrollbar-width:none]">
          {GROUPS.map((group) => {
            const active = group.id === "hasLeads" ? Boolean(filters.hasLeads) : Boolean(filters[group.id] && filters[group.id] !== "all");
            return (
              <button
                key={group.id}
                type="button"
                onClick={() => {
                  if (group.id === "hasLeads") onChange("hasLeads", filters.hasLeads ? undefined : true);
                  else if (window.matchMedia("(min-width: 768px)").matches) setPopoverOpen(true);
                  else setSheetOpen(true);
                }}
                aria-pressed={active}
                className={cn(
                  "relative h-9 shrink-0 rounded-xl px-3.5 text-sm font-medium transition-all",
                  active ? "bg-primary text-primary-foreground shadow-md shadow-primary/30" : "text-muted-foreground hover:bg-foreground/5 hover:text-foreground",
                )}
              >
                {summaryChipLabel(group.id, filters)}
              </button>
            );
          })}
        </div>
        {sortValue && onSortChange && sortOptions ? (
          <div className="hidden shrink-0 md:block">
            <PillSelect value={sortValue} onValueChange={onSortChange} options={sortOptions} active={sortValue !== "make-asc"} ariaLabel="Sort inventory" />
          </div>
        ) : null}
      </div>

      {activeChips.length > 0 ? (
        <div className="flex flex-wrap gap-1.5 px-0.5">
          {activeChips.map((chip) => (
            <button
              key={chip.key}
              type="button"
              onClick={() => onChange(chip.key, undefined)}
              className="inline-flex h-8 items-center gap-1 rounded-lg bg-foreground/10 px-2.5 text-xs font-medium text-foreground"
            >
              {chip.label}
              <X className="size-3" />
            </button>
          ))}
        </div>
      ) : null}

      {sortValue && onSortChange && sortOptions ? (
        <div className="md:hidden">
          <PillSelect value={sortValue} onValueChange={onSortChange} options={sortOptions} active={sortValue !== "make-asc"} ariaLabel="Sort inventory" className="h-auto min-h-9 w-full min-w-0 justify-between whitespace-normal" />
        </div>
      ) : null}

      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent side="bottom" className="max-h-[80dvh] rounded-t-2xl md:hidden">
          <SheetHeader>
            <SheetTitle>Filters</SheetTitle>
            <SheetDescription>Narrow the lot without leaving the list.</SheetDescription>
          </SheetHeader>
          <div className="overflow-y-auto px-4 pb-6">
            <FilterPanel filters={filters} options={options} onChange={onChange} />
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
