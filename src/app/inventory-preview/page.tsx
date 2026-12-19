"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { InventoryQuickFilters } from "@/components/inventory/InventoryQuickFilters";
import { InventoryStaffBoard } from "@/components/inventory/InventoryStaffBoard";
import { InventorySummaryStrip } from "@/components/inventory/InventorySummaryStrip";
import {
  InventoryHoldDialog,
  InventoryLeadsSheet,
  InventoryShareDialog,
  InventoryTransferDialog,
} from "@/components/inventory/InventoryWorkDialogs";
import { InventoryStartDealDialog } from "@/components/inventory/InventoryStartDealDialog";
import {
  PREVIEW_LEADS,
  PREVIEW_TRANSFER_BOARD,
  PREVIEW_VEHICLES,
} from "@/lib/inventory-preview-data";
import type { Vehicle } from "@/types/inventory";
import { matchesInventorySheetFilters, type InventorySheetFilters } from "@/lib/inventory-filters";

function PreviewInner() {
  const params = useSearchParams();
  const scene = params.get("scene") || "grid";
  const theme = params.get("theme") === "light" ? "light" : "dark";
  const [vehicle, setVehicle] = React.useState<Vehicle | null>(PREVIEW_VEHICLES[0]);
  const [transferOpen, setTransferOpen] = React.useState(scene === "transfer");
  const [leadsOpen, setLeadsOpen] = React.useState(scene === "leads");
  const [holdOpen, setHoldOpen] = React.useState(false);
  const [shareOpen, setShareOpen] = React.useState(false);
  const [dealOpen, setDealOpen] = React.useState(false);
  const [menuHint, setMenuHint] = React.useState(scene === "menu");
  const [filters, setFilters] = React.useState<InventorySheetFilters>(
    scene === "chips" ? { hasLeads: true, make: "Toyota" } : {},
  );
  const [search, setSearch] = React.useState("");
  const [viewMode, setViewMode] = React.useState<"grid" | "list">(scene === "list" ? "list" : "grid");
  const [sortValue, setSortValue] = React.useState("make-asc");

  React.useEffect(() => {
    const root = document.documentElement;
    root.classList.remove("light", "dark");
    root.classList.add(theme);
    root.setAttribute("data-theme", theme);
    try {
      localStorage.setItem("theme", theme);
    } catch {
      /* preview only */
    }
  }, [theme]);

  React.useEffect(() => {
    setTransferOpen(scene === "transfer");
    setLeadsOpen(scene === "leads");
    setMenuHint(scene === "menu");
    setFilters(scene === "chips" ? { hasLeads: true, make: "Toyota" } : {});
    setViewMode(scene === "list" ? "list" : "grid");
    if (scene === "transfer" || scene === "leads" || scene === "menu") {
      setVehicle(PREVIEW_VEHICLES[0]);
    }
  }, [scene]);

  const getToken = React.useCallback(async () => "preview", []);

  return (
    <div className="min-h-screen bg-background px-3 py-3 text-foreground sm:px-6">
      <div className="mx-auto flex w-full max-w-8xl flex-col gap-2 sm:gap-3">
        <header className="rounded-2xl border border-border/40 bg-card px-3 py-2 dark:bg-zinc-900/60 sm:px-4 sm:py-3">
          <p className="text-[11px] font-black uppercase tracking-[0.25em] text-primary/80">Dealership</p>
          <h1 className="text-xl font-black uppercase tracking-tight sm:text-2xl">
            All <span className="text-primary">Inventory</span>
          </h1>
          <p className="hidden text-xs text-muted-foreground sm:block">Preview with sample cars only. No customer records.</p>
          <p className="mt-1 text-xs font-bold tabular-nums">{PREVIEW_VEHICLES.length} vehicles</p>
        </header>

        <InventorySummaryStrip
          vehicles={PREVIEW_VEHICLES}
          metricsReady
          active={filters}
          onSelect={(next) => setFilters((current) => ({ ...current, ...next }))}
        />

        <InventoryQuickFilters
          vehicles={PREVIEW_VEHICLES}
          filters={filters}
          metricsReady
          search={search}
          onSearchChange={setSearch}
          viewMode={viewMode}
          onViewModeChange={setViewMode}
          sortValue={sortValue}
          onSortChange={setSortValue}
          sortOptions={[
            { value: "stockNumber-asc", label: "Stock #" },
            { value: "make-asc", label: "Make (A-Z)" },
            { value: "price-asc", label: "Price: Low to High" },
            { value: "age-desc", label: "Oldest on Lot" },
            { value: "photos-desc", label: "Most photos" },
            { value: "demand-desc", label: "Most leads" },
            { value: "cost-desc", label: "Cost: High to Low" },
          ]}
          defaultFiltersOpen={scene === "filters"}
          resultCount={PREVIEW_VEHICLES.filter((vehicle) => matchesInventorySheetFilters(vehicle, filters, true)).length}
          onClear={() => setFilters({})}
          showCost
          onChange={(key, value) => setFilters((current) => ({ ...current, [key]: value }))}
        />

        {menuHint ? (
          <p className="text-xs text-muted-foreground">Open the ⋯ menu on the first row to see Create managed load, Change status, Video, and Finance application.</p>
        ) : null}

        <InventoryStaffBoard
          vehicles={PREVIEW_VEHICLES.filter((vehicle) => matchesInventorySheetFilters(vehicle, filters, true))}
          metricsReady
          showCost
          layout={viewMode === "list" ? "list" : "cards"}
          actions={{
            onDetails: setVehicle,
            onLeads: (next) => {
              setVehicle(next);
              setLeadsOpen(true);
            },
            onTransfer: (next) => {
              setVehicle(next);
              setTransferOpen(true);
            },
            onHold: (next) => {
              setVehicle(next);
              setHoldOpen(true);
            },
            onStartDeal: (next) => {
              setVehicle(next);
              setDealOpen(true);
            },
            onShare: (next) => {
              setVehicle(next);
              setShareOpen(true);
            },
            onCreateLoad: () => undefined,
            onStatus: () => undefined,
            onVideo: () => undefined,
            onApply: () => undefined,
          }}
        />
      </div>

      <InventoryTransferDialog
        vehicle={vehicle}
        open={transferOpen}
        onOpenChange={setTransferOpen}
        previewBoard={PREVIEW_TRANSFER_BOARD}
      />
      <InventoryLeadsSheet
        vehicle={vehicle}
        open={leadsOpen}
        onOpenChange={setLeadsOpen}
        getToken={getToken}
        previewLeads={PREVIEW_LEADS[vehicle?.id || ""] || PREVIEW_LEADS["veh-preview-1"]}
      />
      <InventoryHoldDialog vehicle={vehicle} open={holdOpen} onOpenChange={setHoldOpen} getToken={getToken} preview />
      <InventoryShareDialog
        vehicle={vehicle}
        open={shareOpen}
        onOpenChange={setShareOpen}
        getToken={getToken}
        previewLeads={PREVIEW_LEADS[vehicle?.id || ""] || []}
      />
      <InventoryStartDealDialog
        vehicle={vehicle}
        open={dealOpen}
        onOpenChange={setDealOpen}
        getToken={getToken}
        previewLeads={PREVIEW_LEADS[vehicle?.id || ""] || []}
      />
    </div>
  );
}

export default function InventoryPreviewPage() {
  if (process.env.NODE_ENV === "production") {
    return <p className="p-6 text-sm text-muted-foreground">Preview is available in development only.</p>;
  }
  return (
    <React.Suspense fallback={<p className="p-6 text-sm">Loading preview…</p>}>
      <PreviewInner />
    </React.Suspense>
  );
}
