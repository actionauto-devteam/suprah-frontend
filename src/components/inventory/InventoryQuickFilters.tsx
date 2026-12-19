"use client";

import * as React from "react";
import { ChevronDown, LayoutGrid, List, Search, SlidersHorizontal, X } from "lucide-react";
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
  countBy,
  daysOnLotOf,
  leadCountOf,
  locationLabel,
  summaryChipLabel,
  workStatus,
  type InventoryQuickFilterState,
  type QuickFilterGroup,
} from "@/lib/inventory-workbench";
import {
  DC_AGING_BUCKETS,
  clearInventoryFilter,
  countedValues,
  driveFacetKey,
  facetKey,
  inventoryFilterChips,
  type InventorySheetFilters,
} from "@/lib/inventory-filters";
import { inventoryGlass } from "@/components/inventory/inventory-surface";
import type { Vehicle } from "@/types/inventory";

export type { InventoryQuickFilterState };

interface InventoryQuickFiltersProps {
  vehicles: Vehicle[];
  filters: InventorySheetFilters & { search?: string };
  metricsReady: boolean;
  onChange: (key: string, value: string | number | boolean | undefined) => void;
  onClear?: () => void;
  resultCount?: number;
  showCost?: boolean;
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
        "relative inline-flex h-11 min-h-11 shrink-0 items-center rounded-full border px-3.5 text-sm font-medium transition-all",
        active
          ? "border-primary bg-primary text-primary-foreground shadow-md shadow-primary/30"
          : "border-border bg-background text-foreground hover:bg-muted dark:border-zinc-700 dark:bg-zinc-900/80",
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
    const bodies = countedValues(vehicles, (vehicle) => vehicle.bodyStyle).map((item) => [item.value, item.count] as [string, number]);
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
          <Chip key={label} active={facetKey(filters.bodyStyle) === facetKey(label)} label={label} count={count} onClick={() => onChange("bodyStyle", facetKey(filters.bodyStyle) === facetKey(label) ? undefined : label)} />
        ))}
      </>
    );
  }
  return (
    <Chip active={Boolean(filters.hasLeads)} label="Has leads" count={options.leadsCount} onClick={() => onChange("hasLeads", filters.hasLeads ? undefined : true)} />
  );
}

function Section({
  title,
  defaultOpen = false,
  activeCount = 0,
  children,
}: {
  title: string;
  defaultOpen?: boolean;
  activeCount?: number;
  children: React.ReactNode;
}) {
  const detailsRef = React.useRef<HTMLDetailsElement>(null);
  React.useEffect(() => {
    if (detailsRef.current) detailsRef.current.open = defaultOpen;
  }, [defaultOpen]);
  return (
    <details ref={detailsRef} className="group rounded-xl border border-border/60 bg-background/50 px-3 py-2 dark:border-zinc-700 dark:bg-zinc-900/40">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
        <span className="flex items-center gap-2">
          {title}
          {activeCount > 0 ? <Badge className="h-5 min-w-5 px-1.5 text-[11px]">{activeCount}</Badge> : null}
        </span>
        <ChevronDown className="size-4 shrink-0 transition-transform group-open:rotate-180" aria-hidden="true" />
      </summary>
      <div className="mt-3 space-y-3">{children}</div>
    </details>
  );
}

function FieldLabel({ children }: { children: React.ReactNode }) {
  return <p className="text-xs font-semibold text-foreground">{children}</p>;
}

function ChipGroup({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <FieldLabel>{label}</FieldLabel>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

function SearchPicker({
  label,
  value,
  options,
  placeholder,
  emptyHint,
  disabled,
  onChange,
}: {
  label: string;
  value?: string;
  options: Array<{ value: string; count: number }>;
  placeholder: string;
  emptyHint?: string;
  disabled?: boolean;
  onChange: (value: string | undefined) => void;
}) {
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const selected = options.find((option) => facetKey(option.value) === facetKey(value));
  const visible = options.filter((option) => option.value.toLowerCase().includes(query.trim().toLowerCase()));

  return (
    <div className="space-y-1.5">
      <FieldLabel>{label}</FieldLabel>
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((current) => !current)}
        className="flex h-11 w-full items-center justify-between rounded-xl border border-border bg-background px-3 text-left text-sm text-foreground disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-900/80"
      >
        <span className={cn(!selected && "text-muted-foreground")}>
          {disabled ? emptyHint || placeholder : selected ? `${selected.value} (${selected.count})` : placeholder}
        </span>
        <ChevronDown className="size-4 text-muted-foreground" />
      </button>
      {open && !disabled ? (
        <div className="rounded-xl border border-border bg-card p-2 dark:border-zinc-700">
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={`Search ${label.toLowerCase()}`}
            className="mb-2 h-11 rounded-xl"
          />
          <div className="max-h-44 space-y-1 overflow-y-auto">
            <button
              type="button"
              onClick={() => {
                onChange(undefined);
                setOpen(false);
                setQuery("");
              }}
              className="flex h-11 w-full items-center rounded-lg px-2 text-left text-sm text-muted-foreground hover:bg-muted"
            >
              Any {label.toLowerCase()}
            </button>
            {visible.map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => {
                  onChange(option.value);
                  setOpen(false);
                  setQuery("");
                }}
                className={cn(
                  "flex h-11 w-full items-center justify-between rounded-lg px-2 text-left text-sm hover:bg-muted",
                  facetKey(value) === facetKey(option.value) ? "bg-primary/10 font-semibold text-foreground" : "text-foreground",
                )}
              >
                <span>{option.value}</span>
                <span className="tabular-nums text-muted-foreground">{option.count}</span>
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function NumberField({
  label,
  value,
  placeholder,
  onCommit,
}: {
  label: string;
  value?: number;
  placeholder?: string;
  onCommit: (value: number | undefined) => void;
}) {
  const [draft, setDraft] = React.useState(value?.toString() ?? "");
  const commitRef = React.useRef(onCommit);
  commitRef.current = onCommit;
  React.useEffect(() => setDraft(value?.toString() ?? ""), [value]);
  React.useEffect(() => {
    const timer = window.setTimeout(() => {
      const digits = draft.replace(/[^0-9]/g, "");
      const next = digits === "" ? undefined : Number(digits);
      if (next !== undefined && !Number.isFinite(next)) return;
      if (next !== value) commitRef.current(next);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [draft, value]);
  return (
    <label className="block min-w-0 text-xs font-semibold text-foreground">
      {label}
      <Input value={draft} inputMode="numeric" placeholder={placeholder} onChange={(event) => setDraft(event.target.value)} className="mt-1 h-11 rounded-xl placeholder:font-normal placeholder:text-muted-foreground/55" />
    </label>
  );
}

function TextField({
  label,
  value,
  onCommit,
}: {
  label: string;
  value?: string;
  onCommit: (value: string | undefined) => void;
}) {
  const [draft, setDraft] = React.useState(value ?? "");
  const commitRef = React.useRef(onCommit);
  commitRef.current = onCommit;
  React.useEffect(() => setDraft(value ?? ""), [value]);
  React.useEffect(() => {
    const timer = window.setTimeout(() => {
      const next = draft.trim() || undefined;
      if (next !== value) commitRef.current(next);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [draft, value]);
  return (
    <label className="block text-xs font-semibold text-foreground">
      {label}
      <Input value={draft} placeholder={label} onChange={(event) => setDraft(event.target.value)} className="mt-1 h-11 rounded-xl" />
    </label>
  );
}

function FilterPanel({
  vehicles,
  filters,
  options,
  onChange,
  sortValue,
  onSortChange,
  sortOptions,
}: {
  vehicles: Vehicle[];
  filters: InventorySheetFilters;
  options: ReturnType<typeof useFilterOptions>;
  onChange: InventoryQuickFiltersProps["onChange"];
  sortValue?: string;
  onSortChange?: (value: string) => void;
  sortOptions?: Array<{ value: string; label: string }>;
}) {
  const makes = countedValues(vehicles, (vehicle) => vehicle.make);
  const models = countedValues(
    vehicles.filter((vehicle) => !filters.make || facetKey(vehicle.make) === facetKey(filters.make)),
    (vehicle) => vehicle.model,
  );
  const drives = countedValues(vehicles, (vehicle) => vehicle.driveTrain, driveFacetKey);
  const bodies = countedValues(vehicles, (vehicle) => vehicle.bodyStyle);
  const statuses = countedValues(vehicles, (vehicle) => vehicle.status, (value) => value.trim());
  const stockActive = Number(Boolean(filters.stock)) + Number(Boolean(filters.vin));
  const vehicleActive = ["make", "model", "driveTrain", "bodyStyle", "minYear", "maxYear", "minMileage", "maxMileage"].filter((key) => filters[key as keyof InventorySheetFilters] !== undefined).length;
  const marketingActive = ["location", "workStatus", "status", "hasLeads"].filter((key) => {
    const value = filters[key as keyof InventorySheetFilters];
    return value !== undefined && value !== "all";
  }).length;
  const purchaseActive = ["aging", "agingMin", "addedFrom", "addedTo", "minPrice", "maxPrice", "priceChip"].filter((key) => filters[key as keyof InventorySheetFilters] !== undefined).length;
  const otherActive = ["priceStaleDays", "minPhotos", "noPhotos"].filter((key) => filters[key as keyof InventorySheetFilters] !== undefined).length;

  return (
    <div className="space-y-2">
      <Section title="Stock / VIN" activeCount={stockActive}>
        <TextField label="Stock #" value={filters.stock} onCommit={(value) => onChange("stock", value)} />
        <TextField label="VIN" value={filters.vin} onCommit={(value) => onChange("vin", value)} />
      </Section>
      <Section title="Vehicle" defaultOpen activeCount={vehicleActive}>
        <div className="grid grid-cols-2 gap-3">
          <NumberField label="Year from" placeholder="2018" value={filters.minYear} onCommit={(value) => onChange("minYear", value)} />
          <NumberField label="Year to" placeholder="2026" value={filters.maxYear} onCommit={(value) => onChange("maxYear", value)} />
        </div>
        <SearchPicker
          label="Make"
          value={filters.make}
          options={makes}
          placeholder="Any make"
          onChange={(value) => {
            onChange("make", value);
            onChange("model", undefined);
          }}
        />
        <SearchPicker
          label="Model"
          value={filters.model}
          options={models}
          placeholder="Any model"
          emptyHint="Select a make first"
          disabled={!filters.make}
          onChange={(value) => onChange("model", value)}
        />
        <ChipGroup label="Drive Type">
          <Chip active={!filters.driveTrain} label="Any drive" onClick={() => onChange("driveTrain", undefined)} />
          {drives.map((drive) => (
            <Chip key={drive.key} active={driveFacetKey(filters.driveTrain) === drive.key} label={drive.value} count={drive.count} onClick={() => onChange("driveTrain", driveFacetKey(filters.driveTrain) === drive.key ? undefined : drive.value)} />
          ))}
        </ChipGroup>
        {bodies.length >= 2 ? (
          <ChipGroup label="Body Style">
            <GroupChoices group="bodyStyle" filters={filters} options={options} onChange={onChange} />
          </ChipGroup>
        ) : null}
        <div className="grid grid-cols-2 gap-3">
          <NumberField label="Mileage from" placeholder="0" value={filters.minMileage} onCommit={(value) => onChange("minMileage", value)} />
          <NumberField label="Mileage to" placeholder="100,000" value={filters.maxMileage} onCommit={(value) => onChange("maxMileage", value)} />
        </div>
      </Section>
      <Section title="Marketing" defaultOpen activeCount={marketingActive}>
        <ChipGroup label="Lot">
          <GroupChoices group="location" filters={filters} options={options} onChange={onChange} />
        </ChipGroup>
        <ChipGroup label="Status">
          <GroupChoices group="workStatus" filters={filters} options={options} onChange={onChange} />
        </ChipGroup>
        <ChipGroup label="Feed status">
          <Chip active={!filters.status || filters.status === "all"} label="Any feed status" onClick={() => onChange("status", undefined)} />
          {statuses.map((status) => (
            <Chip key={status.value} active={filters.status === status.value} label={status.value} count={status.count} onClick={() => onChange("status", filters.status === status.value ? undefined : status.value)} />
          ))}
        </ChipGroup>
        <ChipGroup label="Leads">
          <GroupChoices group="hasLeads" filters={filters} options={options} onChange={onChange} />
        </ChipGroup>
      </Section>
      <Section title="Purchase" activeCount={purchaseActive}>
        <ChipGroup label="Age">
          <Chip active={!filters.aging} label="Any age" onClick={() => onChange("aging", undefined)} />
          {DC_AGING_BUCKETS.map((bucket) => (
            <Chip key={bucket.id} active={filters.aging === bucket.id} label={bucket.label} onClick={() => onChange("aging", filters.aging === bucket.id ? undefined : bucket.id)} />
          ))}
        </ChipGroup>
        <NumberField label="Age above" placeholder="14" value={filters.agingMin} onCommit={(value) => onChange("agingMin", value)} />
        <div className="grid grid-cols-2 gap-3">
          <label className="block min-w-0 text-xs font-semibold text-foreground">
            Added from
            <Input type="date" value={filters.addedFrom || ""} onChange={(event) => onChange("addedFrom", event.target.value || undefined)} className="mt-1 h-11 rounded-xl" />
          </label>
          <label className="block min-w-0 text-xs font-semibold text-foreground">
            Added to
            <Input type="date" value={filters.addedTo || ""} onChange={(event) => onChange("addedTo", event.target.value || undefined)} className="mt-1 h-11 rounded-xl" />
          </label>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <NumberField label="Price from" placeholder="$0" value={filters.minPrice} onCommit={(value) => onChange("minPrice", value)} />
          <NumberField label="Price to" placeholder="$50,000" value={filters.maxPrice} onCommit={(value) => onChange("maxPrice", value)} />
        </div>
        <ChipGroup label="Price">
          <GroupChoices group="priceChip" filters={filters} options={options} onChange={onChange} />
        </ChipGroup>
      </Section>
      <Section title="Other" activeCount={otherActive}>
        <div className="grid grid-cols-2 gap-3">
          <NumberField label="Price stale days" placeholder="14" value={filters.priceStaleDays} onCommit={(value) => onChange("priceStaleDays", value)} />
          <NumberField label="Photos at least" placeholder="5" value={filters.minPhotos} onCommit={(value) => onChange("minPhotos", value)} />
        </div>
        <ChipGroup label="Photos">
          <Chip active={Boolean(filters.noPhotos)} label="No photos only" onClick={() => onChange("noPhotos", filters.noPhotos ? undefined : true)} />
        </ChipGroup>
      </Section>
      {sortValue && onSortChange && sortOptions ? (
        <Section title="Sort" activeCount={sortValue !== "make-asc" ? 1 : 0}>
          <ChipGroup label="Sort by">
            {sortOptions.map((option) => (
              <Chip key={option.value} active={sortValue === option.value} label={option.label} onClick={() => onSortChange(option.value)} />
            ))}
          </ChipGroup>
        </Section>
      ) : null}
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
  onClear,
  resultCount,
}: InventoryQuickFiltersProps) {
  const options = useFilterOptions(vehicles, metricsReady);
  const activeChips = inventoryFilterChips(filters);
  const activeCount = activeChips.length;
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
      {onSearchChange ? (
        <div className="relative min-w-0">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground/60" />
          <Input
            placeholder="Search stock, VIN, make..."
            className="h-11 rounded-xl border-border/60 bg-background/70 pl-10 pr-9 text-sm shadow-sm placeholder:text-muted-foreground/70 focus-visible:ring-2 focus-visible:ring-emerald-500/35 dark:border-zinc-700 dark:bg-zinc-900/80"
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

      <div className="flex items-center gap-2">
        {viewMode && onViewModeChange ? (
          <div className="flex shrink-0 items-center overflow-hidden rounded-xl border border-border/60 bg-background/60 shadow-sm dark:border-zinc-700">
            <button type="button" onClick={() => onViewModeChange("grid")} className={cn("flex h-11 w-11 items-center justify-center", viewMode === "grid" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted")} aria-label="Grid view" aria-pressed={viewMode === "grid"}>
              <LayoutGrid className="h-4 w-4" />
            </button>
            <button type="button" onClick={() => onViewModeChange("list")} className={cn("flex h-11 w-11 items-center justify-center border-l border-border/50", viewMode === "list" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted")} aria-label="List view" aria-pressed={viewMode === "list"}>
              <List className="h-4 w-4" />
            </button>
          </div>
        ) : null}

        <div className="md:hidden">
          <button
            type="button"
            onClick={() => setSheetOpen(true)}
            className={cn(
              "inline-flex h-11 shrink-0 items-center gap-1.5 rounded-xl border px-3 text-sm font-medium transition",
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
            <PopoverContent align="end" side="bottom" collisionPadding={16} className="flex max-h-[min(32rem,calc(100dvh-7rem))] w-[min(32rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border-border bg-card p-0">
              <div className="min-h-0 flex-1 overflow-y-auto p-4">
                <FilterPanel vehicles={vehicles} filters={filters} options={options} onChange={onChange} sortValue={sortValue} onSortChange={onSortChange} sortOptions={sortOptions} />
              </div>
              <FilterFooter resultCount={resultCount} onClear={onClear} onShow={() => setPopoverOpen(false)} />
            </PopoverContent>
          </Popover>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <div className="-mx-0.5 flex min-w-0 items-center gap-1.5 overflow-x-auto px-0.5 pr-10 [scrollbar-width:none]">
            {GROUPS.filter((group) => group.id !== "bodyStyle" || options.bodies.length >= 2).map((group) => {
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
                    "relative inline-flex h-11 min-h-11 shrink-0 items-center rounded-full border px-3.5 text-sm font-medium transition-all",
                    active ? "border-primary bg-primary text-primary-foreground shadow-md shadow-primary/30" : "border-border bg-background text-foreground hover:bg-muted dark:border-zinc-700 dark:bg-zinc-900/80",
                  )}
                >
                  {summaryChipLabel(group.id, filters)}
                </button>
              );
            })}
          </div>
          <div className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-linear-to-l from-background to-transparent md:hidden dark:from-zinc-950" />
        </div>
        {sortValue && onSortChange && sortOptions ? (
          <div className="hidden shrink-0 md:block">
            <PillSelect value={sortValue} onValueChange={onSortChange} options={sortOptions} active={sortValue !== "make-asc"} ariaLabel="Sort inventory" />
          </div>
        ) : null}
      </div>

      {activeChips.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5 px-0.5">
          {activeChips.map((chip) => (
            <button
              key={chip.key}
              type="button"
              onClick={() => {
                const next = clearInventoryFilter(filters, chip.key);
                onChange(chip.key, undefined);
                if (chip.key === "minYear") onChange("maxYear", undefined);
                if (chip.key === "minPrice") onChange("maxPrice", undefined);
                if (chip.key === "minMileage") onChange("maxMileage", undefined);
                if (chip.key === "addedFrom") onChange("addedTo", undefined);
                if (chip.key === "make") onChange("model", undefined);
                void next;
              }}
              className="inline-flex h-11 items-center gap-1 rounded-full border border-border bg-background px-3 text-xs font-medium text-foreground dark:border-zinc-700 dark:bg-zinc-900/80"
            >
              {chip.label}
              <X className="size-3" />
            </button>
          ))}
          <button
            type="button"
            onClick={onClear}
            className="inline-flex h-11 items-center rounded-full border border-border px-3 text-xs font-semibold text-foreground dark:border-zinc-700"
          >
            Clear all
          </button>
        </div>
      ) : null}

      {sortValue && onSortChange && sortOptions ? (
        <div className="md:hidden">
          <PillSelect value={sortValue} onValueChange={onSortChange} options={sortOptions} active={sortValue !== "make-asc"} ariaLabel="Sort inventory" className="h-auto min-h-9 w-full min-w-0 justify-between whitespace-normal" />
        </div>
      ) : null}

      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent
          side="bottom"
          className="flex max-h-[92dvh] flex-col rounded-t-2xl md:hidden"
          onOpenAutoFocus={(event) => event.preventDefault()}
        >
          <SheetHeader>
            <SheetTitle>Filters{activeCount > 0 ? ` · ${activeCount}` : ""}</SheetTitle>
            <SheetDescription>Narrow the lot without leaving the list.</SheetDescription>
          </SheetHeader>
          <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-3">
            <FilterPanel vehicles={vehicles} filters={filters} options={options} onChange={onChange} sortValue={sortValue} onSortChange={onSortChange} sortOptions={sortOptions} />
          </div>
          <FilterFooter resultCount={resultCount} onClear={onClear} onShow={() => setSheetOpen(false)} />
        </SheetContent>
      </Sheet>
    </div>
  );
}

function FilterFooter({
  resultCount,
  onClear,
  onShow,
}: {
  resultCount?: number;
  onClear?: () => void;
  onShow: () => void;
}) {
  return (
    <div className="flex gap-2 border-t border-border/60 px-4 py-3">
      <button type="button" onClick={onClear} className="h-11 flex-1 rounded-xl border border-border text-sm font-semibold">
        Clear all
      </button>
      <button type="button" onClick={onShow} className="h-11 flex-1 rounded-xl bg-primary text-sm font-semibold text-primary-foreground">
        Show {resultCount ?? 0} results
      </button>
    </div>
  );
}
