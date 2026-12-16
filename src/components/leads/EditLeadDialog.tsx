"use client";

import * as React from "react";
import { Loader2, ScanBarcode } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { userErrorMessage } from "@/lib/user-error";
import { DriverLicenseScanDialog, type LicenseAppliedValues } from "./DriverLicenseScanDialog";

export interface EditLeadValues {
  firstName: string;
  lastName: string;
  phone: string;
  email: string;
  address: string;
  tags: string;
  source: string;
  location: string;
  opportunityValue: string;
  vehicleYear: string;
  vehicleMake: string;
  vehicleModel: string;
}

export interface EditLeadChanges {
  firstName?: string;
  lastName?: string;
  phone?: string;
  email?: string;
  address?: string;
  tags?: string[];
  source?: string;
  location?: string;
  opportunityValue?: number | null;
  vehicle?: {
    year?: string;
    make?: string;
    model?: string;
  };
}

interface EditLeadDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initial: EditLeadValues;
  locations: string[];
  onSave: (changes: EditLeadChanges) => void | Promise<void>;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const fieldClass = "h-11 sm:h-10";

const splitTags = (value: string) =>
  value
    .split(",")
    .map((tag) => tag.trim())
    .filter(Boolean);

const parseMoney = (value: string): number | null | "invalid" => {
  const cleaned = value.replace(/[$,\s]/g, "");
  if (!cleaned) return null;
  const parsed = Number(cleaned);
  if (!Number.isFinite(parsed) || parsed < 0) return "invalid";
  return parsed;
};

export function buildLeadChanges(baseline: EditLeadValues, draft: EditLeadValues): EditLeadChanges {
  const changes: EditLeadChanges = {};
  const differs = (key: keyof EditLeadValues) => draft[key].trim() !== baseline[key].trim();

  if (differs("firstName")) changes.firstName = draft.firstName.trim();
  if (differs("lastName")) changes.lastName = draft.lastName.trim();
  if (differs("phone")) changes.phone = draft.phone.trim();
  if (draft.email.trim().toLowerCase() !== baseline.email.trim().toLowerCase()) changes.email = draft.email.trim();
  if (differs("address")) changes.address = draft.address.trim();
  const nextTags = splitTags(draft.tags);
  if (nextTags.join(",") !== splitTags(baseline.tags).join(",")) changes.tags = nextTags;
  if (differs("source")) changes.source = draft.source.trim();
  if (differs("location")) changes.location = draft.location.trim();
  const nextValue = parseMoney(draft.opportunityValue);
  if (nextValue !== "invalid" && nextValue !== parseMoney(baseline.opportunityValue)) changes.opportunityValue = nextValue;

  const vehicle: NonNullable<EditLeadChanges["vehicle"]> = {};
  if (differs("vehicleYear")) vehicle.year = draft.vehicleYear.trim();
  if (differs("vehicleMake")) vehicle.make = draft.vehicleMake.trim();
  if (differs("vehicleModel")) vehicle.model = draft.vehicleModel.trim();
  if (Object.keys(vehicle).length > 0) changes.vehicle = vehicle;

  return changes;
}

function EditLeadForm({
  initial,
  locations,
  saving,
  setSaving,
  firstNameRef,
  onSave,
  onCancel,
  onDone,
}: {
  initial: EditLeadValues;
  locations: string[];
  saving: boolean;
  setSaving: (saving: boolean) => void;
  firstNameRef: React.RefObject<HTMLInputElement | null>;
  onSave: (changes: EditLeadChanges) => void | Promise<void>;
  onCancel: () => void;
  onDone: () => void;
}) {
  const [baseline] = React.useState(initial);
  const [draft, setDraft] = React.useState(initial);
  const [error, setError] = React.useState("");
  const [scanOpen, setScanOpen] = React.useState(false);
  const [scanApplied, setScanApplied] = React.useState(false);

  const update = (key: keyof EditLeadValues) => (event: React.ChangeEvent<HTMLInputElement>) => {
    const value = event.target.value;
    setDraft((current) => ({ ...current, [key]: value }));
    setError("");
  };

  const firstNameMissing = !draft.firstName.trim() && (Boolean(baseline.firstName.trim()) || draft.firstName !== baseline.firstName);
  const trimmedEmail = draft.email.trim();
  const emailChanged = trimmedEmail.toLowerCase() !== baseline.email.trim().toLowerCase();
  const emailInvalid = emailChanged && Boolean(trimmedEmail) && !EMAIL_PATTERN.test(trimmedEmail);
  const valueInvalid = parseMoney(draft.opportunityValue) === "invalid";
  const canSave = !firstNameMissing && !emailInvalid && !valueInvalid;

  const applyLicenseScan = (values: LicenseAppliedValues) => {
    setDraft((current) => ({
      ...current,
      ...(values.firstName !== undefined ? { firstName: values.firstName } : {}),
      ...(values.lastName !== undefined ? { lastName: values.lastName } : {}),
      ...(values.address !== undefined ? { address: values.address } : {}),
    }));
    setScanApplied(true);
    setError("");
  };

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    event.stopPropagation();
    if (!canSave || saving) return;
    const changes = buildLeadChanges(baseline, draft);
    if (Object.keys(changes).length === 0) {
      onDone();
      return;
    }
    setSaving(true);
    setError("");
    try {
      await onSave(changes);
      onDone();
    } catch (err) {
      setError(userErrorMessage(err, "save the lead details"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <DialogHeader className="shrink-0 border-b pb-3 pl-4 pr-12 pt-4 text-left sm:pl-6 sm:pt-5">
        <DialogTitle>Edit lead</DialogTitle>
        <DialogDescription>Change this customer&apos;s details, then press Save changes.</DialogDescription>
      </DialogHeader>

      <form onSubmit={(event) => void submit(event)} noValidate className="flex min-h-0 flex-1 flex-col">
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6">
          <div className="space-y-1.5">
            <Button type="button" variant="outline" className="h-11 w-full sm:h-10" onClick={() => setScanOpen(true)} disabled={saving}>
              <ScanBarcode className="h-4 w-4" />
              Scan driver&apos;s license
            </Button>
            {scanApplied && (
              <p role="status" className="text-xs text-emerald-700 dark:text-emerald-400">
                Name and address filled in from the license. Check them, then save.
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="min-w-0 space-y-1.5">
              <Label htmlFor="edit-lead-first-name">First name *</Label>
              <Input
                ref={firstNameRef}
                id="edit-lead-first-name"
                value={draft.firstName}
                onChange={update("firstName")}
                autoComplete="off"
                aria-invalid={firstNameMissing}
                className={fieldClass}
                data-testid="edit-lead-first-name"
              />
            </div>
            <div className="min-w-0 space-y-1.5">
              <Label htmlFor="edit-lead-last-name">Last name</Label>
              <Input
                id="edit-lead-last-name"
                value={draft.lastName}
                onChange={update("lastName")}
                autoComplete="off"
                className={fieldClass}
                data-testid="edit-lead-last-name"
              />
            </div>
          </div>
          {firstNameMissing && (
            <p role="alert" className="text-xs text-red-600 dark:text-red-400">
              Add a first name.
            </p>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="min-w-0 space-y-1.5">
              <Label htmlFor="edit-lead-phone">Phone</Label>
              <Input
                id="edit-lead-phone"
                type="tel"
                inputMode="tel"
                value={draft.phone}
                onChange={update("phone")}
                autoComplete="off"
                placeholder="(801) 555-0100"
                className={fieldClass}
                data-testid="edit-lead-phone"
              />
            </div>
            <div className="min-w-0 space-y-1.5">
              <Label htmlFor="edit-lead-email">Email</Label>
              <Input
                id="edit-lead-email"
                type="email"
                inputMode="email"
                value={draft.email}
                onChange={update("email")}
                autoComplete="off"
                placeholder="name@example.com"
                aria-invalid={emailInvalid}
                className={fieldClass}
                data-testid="edit-lead-email"
              />
              {emailInvalid && (
                <p role="alert" className="text-xs text-red-600 dark:text-red-400">
                  Enter a full email address.
                </p>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="edit-lead-address">Address</Label>
            <Input
              id="edit-lead-address"
              value={draft.address}
              onChange={update("address")}
              autoComplete="off"
              className={fieldClass}
              data-testid="edit-lead-address"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="edit-lead-tags">Tags</Label>
            <Input
              id="edit-lead-tags"
              value={draft.tags}
              onChange={update("tags")}
              autoComplete="off"
              placeholder="Trade-in, Cash buyer"
              className={fieldClass}
              data-testid="edit-lead-tags"
            />
            <p className="text-xs text-muted-foreground">Put a comma between tags.</p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="min-w-0 space-y-1.5">
              <Label htmlFor="edit-lead-source">Lead source</Label>
              <Input
                id="edit-lead-source"
                value={draft.source}
                onChange={update("source")}
                autoComplete="off"
                className={fieldClass}
                data-testid="edit-lead-source"
              />
            </div>
            <div className="min-w-0 space-y-1.5">
              <Label htmlFor="edit-lead-location">Location</Label>
              <Input
                id="edit-lead-location"
                value={draft.location}
                onChange={update("location")}
                autoComplete="off"
                placeholder="Orem"
                list="edit-lead-location-options"
                className={fieldClass}
                data-testid="edit-lead-location"
              />
              <datalist id="edit-lead-location-options">
                {locations.map((loc) => (
                  <option key={loc} value={loc} />
                ))}
              </datalist>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="edit-lead-value">Opportunity value ($)</Label>
            <Input
              id="edit-lead-value"
              inputMode="decimal"
              value={draft.opportunityValue}
              onChange={update("opportunityValue")}
              autoComplete="off"
              placeholder="15000"
              aria-invalid={valueInvalid}
              className={fieldClass}
              data-testid="edit-lead-value"
            />
            {valueInvalid && (
              <p role="alert" className="text-xs text-red-600 dark:text-red-400">
                Enter an amount of zero or more, or leave it empty.
              </p>
            )}
          </div>

          <fieldset className="min-w-0 space-y-1.5">
            <legend className="mb-1.5 text-sm font-medium">Vehicle</legend>
            <div className="grid grid-cols-[0.8fr_1fr_1fr] gap-2">
              <div className="min-w-0 space-y-1.5">
                <Label htmlFor="edit-lead-vehicle-year" className="text-xs text-muted-foreground">Year</Label>
                <Input
                  id="edit-lead-vehicle-year"
                  inputMode="numeric"
                  value={draft.vehicleYear}
                  onChange={update("vehicleYear")}
                  autoComplete="off"
                  placeholder="2024"
                  className={fieldClass}
                  data-testid="edit-lead-vehicle-year"
                />
              </div>
              <div className="min-w-0 space-y-1.5">
                <Label htmlFor="edit-lead-vehicle-make" className="text-xs text-muted-foreground">Make</Label>
                <Input
                  id="edit-lead-vehicle-make"
                  value={draft.vehicleMake}
                  onChange={update("vehicleMake")}
                  autoComplete="off"
                  placeholder="Toyota"
                  className={fieldClass}
                  data-testid="edit-lead-vehicle-make"
                />
              </div>
              <div className="min-w-0 space-y-1.5">
                <Label htmlFor="edit-lead-vehicle-model" className="text-xs text-muted-foreground">Model</Label>
                <Input
                  id="edit-lead-vehicle-model"
                  value={draft.vehicleModel}
                  onChange={update("vehicleModel")}
                  autoComplete="off"
                  placeholder="Camry"
                  className={fieldClass}
                  data-testid="edit-lead-vehicle-model"
                />
              </div>
            </div>
          </fieldset>

          {error && (
            <p role="alert" className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-500/40 dark:bg-red-950/30 dark:text-red-300" data-testid="edit-lead-error">
              {error}
            </p>
          )}
        </div>

        <div className="flex shrink-0 gap-2 border-t bg-background px-4 py-3 sm:justify-end sm:px-6">
          <Button
            type="button"
            variant="outline"
            onClick={onCancel}
            disabled={saving}
            className="h-11 flex-1 sm:h-10 sm:flex-none"
            data-testid="edit-lead-cancel"
          >
            Cancel
          </Button>
          <Button
            type="submit"
            disabled={saving || !canSave}
            className="h-11 flex-1 bg-emerald-600 text-white hover:bg-emerald-500 sm:h-10 sm:flex-none"
            data-testid="edit-lead-save"
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            Save changes
          </Button>
        </div>
      </form>

      <DriverLicenseScanDialog
        open={scanOpen}
        onOpenChange={setScanOpen}
        current={{ firstName: draft.firstName, lastName: draft.lastName, address: draft.address }}
        onApply={applyLicenseScan}
        saveHint="Nothing is saved until you press Save changes."
      />
    </>
  );
}

export function EditLeadDialog({ open, onOpenChange, initial, locations, onSave }: EditLeadDialogProps) {
  const [saving, setSaving] = React.useState(false);
  const firstNameRef = React.useRef<HTMLInputElement>(null);

  const handleOpenChange = (next: boolean) => {
    if (!next && saving) return;
    onOpenChange(next);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        className="z-[120] flex w-[calc(100vw-1rem)] max-h-[90dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-lg"
        overlayClassName="z-[120]"
        data-testid="edit-lead-dialog"
        onOpenAutoFocus={(event) => {
          if (window.matchMedia?.("(pointer: fine)").matches) {
            event.preventDefault();
            firstNameRef.current?.focus();
          }
        }}
      >
        <EditLeadForm
          initial={initial}
          locations={locations}
          saving={saving}
          setSaving={setSaving}
          firstNameRef={firstNameRef}
          onSave={onSave}
          onCancel={() => handleOpenChange(false)}
          onDone={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
}
