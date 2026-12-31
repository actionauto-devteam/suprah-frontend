"use client";

import * as React from "react";
import { MapPin } from "lucide-react";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { storeAddressText, type TestDriveStore } from "@/lib/test-drive-agreement";

export function StoreLocationPicker({
  stores,
  value,
  onChange,
  disabled = false,
}: {
  stores: TestDriveStore[];
  value: string;
  onChange: (storeId: string) => void;
  disabled?: boolean;
}) {
  const selected = stores.find((store) => store.id === value || store.code === value) || null;

  return (
    <div className="space-y-1.5" data-testid="tda-store-picker">
      <Label htmlFor="tda-store" className="flex items-center gap-1.5 text-xs font-semibold">
        <MapPin className="h-3.5 w-3.5" />
        Test drive store
      </Label>
      {stores.length === 0 ? (
        <p className="rounded-md border px-3 py-2 text-xs text-muted-foreground" data-testid="tda-store-empty">
          No store locations are available yet. The agreement will use the dealership&apos;s default store.
        </p>
      ) : (
        <Select value={selected?.id || value} onValueChange={onChange} disabled={disabled}>
          <SelectTrigger id="tda-store" className="h-11 w-full" data-testid="tda-store-select">
            <SelectValue placeholder="Choose a store" />
          </SelectTrigger>
          <SelectContent className="z-350 max-w-[calc(100vw-2rem)]">
            {stores.map((store) => (
              <SelectItem key={store.id} value={store.id}>
                {store.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
      {selected ? (
        <p className="rounded-md border bg-muted/30 px-3 py-2 text-xs leading-5 text-muted-foreground" data-testid="tda-store-address">
          {selected.address ? storeAddressText(selected) : `${selected.name}. No street address is saved for this store yet.`}
        </p>
      ) : null}
    </div>
  );
}
