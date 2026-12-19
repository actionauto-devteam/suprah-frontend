"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { InventoryQuickFilters } from "@/components/inventory/InventoryQuickFilters";
import { InventoryStaffBoard } from "@/components/inventory/InventoryStaffBoard";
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

function PreviewInner() {
  const params = useSearchParams();
  const scene = params.get("scene") || "list";
  const theme = params.get("theme") === "light" ? "light" : "dark";
  const [vehicle, setVehicle] = React.useState<Vehicle | null>(PREVIEW_VEHICLES[0]);
  const [transferOpen, setTransferOpen] = React.useState(scene === "transfer");
  const [leadsOpen, setLeadsOpen] = React.useState(scene === "leads");
  const [holdOpen, setHoldOpen] = React.useState(false);
  const [shareOpen, setShareOpen] = React.useState(false);
  const [dealOpen, setDealOpen] = React.useState(false);
  const [menuHint, setMenuHint] = React.useState(scene === "menu");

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
    if (scene === "transfer" || scene === "leads" || scene === "menu") {
      setVehicle(PREVIEW_VEHICLES[0]);
    }
  }, [scene]);

  const getToken = React.useCallback(async () => "preview", []);

  return (
    <div className="min-h-screen bg-background px-3 py-4 text-foreground sm:px-6">
      <div className="mx-auto flex w-full max-w-8xl flex-col gap-3">
        <header className="rounded-2xl border border-border/40 bg-card px-4 py-3 dark:bg-zinc-900/60">
          <p className="text-[11px] font-black uppercase tracking-[0.25em] text-primary/80">Dealership</p>
          <h1 className="text-2xl font-black uppercase tracking-tight">
            All <span className="text-primary">Inventory</span>
          </h1>
          <p className="text-xs text-muted-foreground">Preview with sample cars only. No customer records.</p>
          <p className="mt-1 text-xs font-bold tabular-nums">{PREVIEW_VEHICLES.length} vehicles</p>
        </header>

        <InventoryQuickFilters
          vehicles={PREVIEW_VEHICLES}
          filters={scene === "chips" ? { hasLeads: true, aging: "31-60" } : {}}
          metricsReady
          onChange={() => undefined}
        />

        {menuHint ? (
          <p className="text-xs text-muted-foreground">Open the ⋯ menu on the first row to see Create managed load, Change status, Video, and Finance application.</p>
        ) : null}

        <InventoryStaffBoard
          vehicles={PREVIEW_VEHICLES}
          metricsReady
          showCost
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
