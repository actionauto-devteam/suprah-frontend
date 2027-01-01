"use client";

import * as React from "react";
import { Car, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { searchInventoryVehicles, type InventoryVehicleSummary } from "@/lib/api/leadVehiclePreview";
import {
  MAX_AGREEMENT_VEHICLES,
  coverageLabel,
  vehicleLabel,
  type SendAgreementVehicleInput,
  type TestDriveAgreementVehicle,
  type TestDriveVehicle,
  type TestDriveVehicleCoverage,
} from "@/lib/test-drive-agreement";

export type DraftAgreementVehicle = {
  key: string;
  vehicleId?: string;
  vehicle: TestDriveVehicle;
  coverage?: TestDriveVehicleCoverage;
};

function inventoryName(vehicle: InventoryVehicleSummary): string {
  return [vehicle.year, vehicle.make, vehicle.model, vehicle.trim].filter(Boolean).join(" ") || "Vehicle";
}

function fromInventory(vehicle: InventoryVehicleSummary): TestDriveVehicle {
  const snapshot: TestDriveVehicle = {
    year: vehicle.year ? String(vehicle.year) : "",
    make: vehicle.make || "",
    model: vehicle.model || "",
    trim: vehicle.trim || "",
    vin: vehicle.vin || "",
    stock: vehicle.stockNumber || "",
    label: "",
    vehicleId: vehicle.id,
  };
  snapshot.label = vehicleLabel(snapshot);
  return snapshot;
}

function fromTyped(year: string, make: string, model: string): TestDriveVehicle {
  const snapshot: TestDriveVehicle = {
    year: year.trim(),
    make: make.trim(),
    model: model.trim(),
    trim: "",
    vin: "",
    stock: "",
    label: "",
    vehicleId: null,
  };
  snapshot.label = vehicleLabel(snapshot);
  return snapshot;
}

export function draftFromVehicle(vehicle: TestDriveVehicle | TestDriveAgreementVehicle, index = 0): DraftAgreementVehicle {
  return {
    key: `${vehicle.vehicleId || vehicle.vin || vehicle.label || "vehicle"}-${index}`,
    vehicleId: vehicle.vehicleId || undefined,
    vehicle,
    coverage: "coverage" in vehicle ? vehicle.coverage : undefined,
  };
}

export function draftsToSendInput(drafts: DraftAgreementVehicle[]): SendAgreementVehicleInput[] {
  return drafts.map((draft) =>
    draft.vehicleId ? { vehicleId: draft.vehicleId } : { vehicle: { year: draft.vehicle.year, make: draft.vehicle.make, model: draft.vehicle.model, trim: draft.vehicle.trim, vin: draft.vehicle.vin, stock: draft.vehicle.stock } },
  );
}

export function AgreementVehicleEditor({
  vehicles,
  onChange,
  allowRemove = true,
  showCoverage = false,
}: {
  vehicles: DraftAgreementVehicle[];
  onChange: (vehicles: DraftAgreementVehicle[]) => void;
  allowRemove?: boolean;
  showCoverage?: boolean;
}) {
  const [mode, setMode] = React.useState<"search" | "typed">("search");
  const [pickerOpen, setPickerOpen] = React.useState(vehicles.length === 0);
  const [query, setQuery] = React.useState("");
  const [results, setResults] = React.useState<InventoryVehicleSummary[]>([]);
  const [year, setYear] = React.useState("");
  const [make, setMake] = React.useState("");
  const [model, setModel] = React.useState("");

  React.useEffect(() => {
    if (mode !== "search") return;
    const needle = query.replace(/\s+/g, " ").trim();
    if (needle.length < 2) {
      setResults([]);
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      searchInventoryVehicles(needle, controller.signal)
        .then(setResults)
        .catch(() => {
          if (!controller.signal.aborted) setResults([]);
        });
    }, 250);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [mode, query]);

  const addVehicle = (next: DraftAgreementVehicle) => {
    if (vehicles.length >= MAX_AGREEMENT_VEHICLES) return;
    const duplicate = vehicles.some((row) => {
      if (row.vehicleId && next.vehicleId) return row.vehicleId === next.vehicleId;
      return vehicleLabel(row.vehicle).toLowerCase() === vehicleLabel(next.vehicle).toLowerCase();
    });
    if (duplicate) return;
    onChange([...vehicles, next]);
    setQuery("");
    setResults([]);
    setYear("");
    setMake("");
    setModel("");
    setPickerOpen(false);
  };

  return (
    <div className="space-y-2" data-testid="tda-vehicle-editor">
      <div className="flex items-center justify-between gap-2">
        <Label className="text-xs font-semibold">Vehicles on this agreement</Label>
        <span className="text-[11px] text-muted-foreground">{vehicles.length} of {MAX_AGREEMENT_VEHICLES}</span>
      </div>
      {vehicles.length === 0 ? (
        <p className="text-xs text-muted-foreground">Add at least one vehicle before texting the agreement.</p>
      ) : (
        <ul className="space-y-1.5">
          {vehicles.map((row) => (
            <li
              key={row.key}
              className="flex items-start justify-between gap-2 rounded-lg border p-2.5"
              data-testid="tda-vehicle-row"
            >
              <span className="flex min-w-0 items-start gap-2">
                <Car className="mt-0.5 h-4 w-4 shrink-0" />
                <span className="min-w-0">
                  <span className="block text-sm font-medium">{vehicleLabel(row.vehicle) || "Vehicle"}</span>
                  {showCoverage && row.coverage ? (
                    <span className="block text-[11px] text-muted-foreground">{coverageLabel(row.coverage)}</span>
                  ) : null}
                </span>
              </span>
              {allowRemove ? (
                <button
                  type="button"
                  onClick={() => onChange(vehicles.filter((item) => item.key !== row.key))}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-md border"
                  aria-label={`Remove ${vehicleLabel(row.vehicle) || "vehicle"}`}
                  data-testid="tda-vehicle-remove"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {vehicles.length >= MAX_AGREEMENT_VEHICLES ? (
        <p className="text-xs text-muted-foreground" data-testid="tda-vehicle-cap">
          This agreement already has {MAX_AGREEMENT_VEHICLES} vehicles.
        </p>
      ) : (
        <Button
          type="button"
          variant="outline"
          className="h-10 w-full"
          onClick={() => setPickerOpen(true)}
          data-testid="tda-add-vehicle"
        >
          <Plus className="h-4 w-4" />
          + Add vehicle
        </Button>
      )}
      {pickerOpen && vehicles.length < MAX_AGREEMENT_VEHICLES ? (
        <div className="space-y-2 rounded-lg border p-2.5" data-testid="tda-vehicle-picker">
          <div className="grid grid-cols-2 gap-2">
            <Button type="button" variant={mode === "search" ? "default" : "outline"} onClick={() => setMode("search")}>
              Search inventory
            </Button>
            <Button type="button" variant={mode === "typed" ? "default" : "outline"} onClick={() => setMode("typed")}>
              Type vehicle
            </Button>
          </div>
          {mode === "search" ? (
            <div className="space-y-2">
              <Input
                id="tda-vehicle-search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Stock, VIN, make, or model"
                data-testid="tda-vehicle-search"
              />
              <ul className="max-h-36 space-y-1 overflow-y-auto">
                {results.map((vehicle) => (
                  <li key={vehicle.id}>
                    <button
                      type="button"
                      onClick={() =>
                        addVehicle({
                          key: vehicle.id,
                          vehicleId: vehicle.id,
                          vehicle: fromInventory(vehicle),
                        })
                      }
                      className="flex w-full items-center justify-between rounded-md border px-2 py-2 text-left text-xs"
                    >
                      <span>
                        {inventoryName(vehicle)}
                        {vehicle.stockNumber ? ` · #${vehicle.stockNumber}` : ""}
                      </span>
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="grid grid-cols-[0.8fr_1fr_1fr] gap-2">
                <Input value={year} onChange={(event) => setYear(event.target.value)} placeholder="Year" />
                <Input value={make} onChange={(event) => setMake(event.target.value)} placeholder="Make" />
                <Input value={model} onChange={(event) => setModel(event.target.value)} placeholder="Model" />
              </div>
              <Button
                type="button"
                variant="outline"
                className="w-full"
                disabled={!make.trim() || !model.trim()}
                onClick={() =>
                  addVehicle({
                    key: `typed-${year}-${make}-${model}-${vehicles.length}`,
                    vehicle: fromTyped(year, make, model),
                  })
                }
                data-testid="tda-vehicle-add-typed"
              >
                Add vehicle
              </Button>
            </div>
          )}
          {vehicles.length > 0 ? (
            <Button type="button" variant="ghost" className="w-full" onClick={() => setPickerOpen(false)}>
              Cancel
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
