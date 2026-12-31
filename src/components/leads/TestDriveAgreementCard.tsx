"use client";

import * as React from "react";
import { Download, FileText, Loader2, MessageSquare, Plus, RefreshCw } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AgreementVehicleEditor, draftFromVehicle, draftsToSendInput, type DraftAgreementVehicle } from "@/components/test-drive-agreement/AgreementVehicleEditor";
import { LicensePhotoPair } from "@/components/test-drive-agreement/LicensePhotoPair";
import { StoreLocationPicker } from "@/components/test-drive-agreement/StoreLocationPicker";
import { searchInventoryVehicles, type InventoryVehicleSummary } from "@/lib/api/leadVehiclePreview";
import {
  addSignedAgreementVehicle,
  downloadTestDriveAddendumPdf,
  downloadTestDriveAgreementPdf,
  fetchLeadTestDriveAgreement,
  fetchSignedTestDriveAgreement,
  fetchTestDriveLocations,
  resendLeadTestDriveAgreement,
  sendLeadTestDriveAgreement,
  TestDriveAgreementUnavailableError,
} from "@/lib/api/testDriveAgreement";
import { newClientRequestId } from "@/lib/api/leadComposer";
import { downloadBlob, openBlobInNewTab } from "@/lib/api/employee-documents";
import { isNativeApp } from "@/lib/native-app";
import {
  blockerCopy,
  coverageLabel,
  formatSignerAddress,
  formatUsDate,
  formatUsDateTime,
  pickDefaultStore,
  sendVehiclesPayload,
  staffErrorMessage,
  statusLabel,
  storeAddressText,
  vehicleLabel,
  vehiclesLabel,
  type TestDriveAgreementSummary,
  type TestDriveLeadState,
  type TestDriveSignedDetail,
  type TestDriveStore,
  type TestDriveVehicle,
} from "@/lib/test-drive-agreement";
import { toast } from "@/lib/readable-toast";

function inventoryName(vehicle: InventoryVehicleSummary): string {
  return [vehicle.year, vehicle.make, vehicle.model, vehicle.trim].filter(Boolean).join(" ") || "Vehicle";
}

async function saveAgreementPdf(blob: Blob, filename: string) {
  const file = new File([blob], filename, { type: blob.type || "application/pdf" });
  if (isNativeApp() && typeof navigator.canShare === "function" && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: filename });
      return;
    } catch (error) {
      if ((error as { name?: string } | null)?.name === "AbortError") return;
    }
  }
  downloadBlob(blob, filename);
  if (isNativeApp()) openBlobInNewTab(blob);
}

function agreementVehicles(agreement: TestDriveAgreementSummary | TestDriveSignedDetail | null | undefined) {
  if (!agreement) return [];
  if (agreement.vehicles?.length) return agreement.vehicles;
  if (!agreement.vehicle) return [];
  return [{ ...agreement.vehicle, id: agreement.vehicle.vehicleId || null, coverage: agreement.status === "signed" ? "original" as const : "unsigned" as const, addendumId: null }];
}

export function TestDriveAgreementCard({
  leadId,
  autoOpenSend = false,
  onAutoOpenHandled,
  refreshKey = "",
  previewState,
}: {
  leadId: string;
  autoOpenSend?: boolean;
  onAutoOpenHandled?: () => void;
  refreshKey?: string;
  previewState?: TestDriveLeadState | null;
}) {
  const preview = Boolean(previewState);
  const [available, setAvailable] = React.useState<"unknown" | "yes" | "no">(preview ? "yes" : "unknown");
  const [state, setState] = React.useState<TestDriveLeadState | null>(previewState || null);
  const [stores, setStores] = React.useState<TestDriveStore[]>(previewState?.stores || []);
  const [loadError, setLoadError] = React.useState("");
  const [sendOpen, setSendOpen] = React.useState(false);
  const [addOpen, setAddOpen] = React.useState(false);
  const [viewOpen, setViewOpen] = React.useState(false);
  const [signed, setSigned] = React.useState<TestDriveSignedDetail | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [refreshing, setRefreshing] = React.useState(false);

  const load = React.useCallback(async () => {
    if (previewState) {
      setState(previewState);
      setStores(previewState.stores);
      setAvailable("yes");
      return;
    }
    if (!leadId) return;
    setLoadError("");
    try {
      const next = await fetchLeadTestDriveAgreement(leadId);
      setState(next);
      setAvailable("yes");
      if (next.stores.length) {
        setStores(next.stores);
      } else {
        try {
          const locations = await fetchTestDriveLocations(leadId);
          setStores(locations.stores);
          if (!next.defaultStoreId && locations.defaultStoreId) {
            setState({ ...next, stores: locations.stores, defaultStoreId: locations.defaultStoreId });
          }
        } catch {
          setStores([]);
        }
      }
    } catch (error) {
      if (error instanceof TestDriveAgreementUnavailableError) {
        setAvailable("no");
        setState(null);
        return;
      }
      setAvailable("yes");
      setLoadError(staffErrorMessage(error, "Couldn't load the test drive agreement."));
    }
  }, [leadId, previewState]);

  React.useEffect(() => {
    setAvailable(preview ? "yes" : "unknown");
    setState(previewState || null);
    void load();
  }, [load, preview, previewState]);

  React.useEffect(() => {
    if (!refreshKey || available !== "yes") return;
    void load();
  }, [refreshKey, available, load]);

  React.useEffect(() => {
    if (!autoOpenSend || available !== "yes") return;
    setSendOpen(true);
    onAutoOpenHandled?.();
  }, [autoOpenSend, available, onAutoOpenHandled]);

  if (available !== "yes") return null;

  const latest = state?.latest || null;
  const unsigned = latest && latest.status !== "signed";
  const signedAgreements = (state?.agreements || []).filter((agreement) => agreement.status === "signed");
  const latestVehicles = latest?.vehicles?.length ? latest.vehicles : latest?.vehicle ? [{ ...latest.vehicle, coverage: latest.status === "signed" ? "original" as const : "unsigned" as const, id: null, addendumId: null }] : [];

  const refreshStatus = async () => {
    if (refreshing) return;
    setRefreshing(true);
    try {
      await load();
    } finally {
      setRefreshing(false);
    }
  };

  const openSigned = async (agreementId: string) => {
    if (preview && previewState) {
      const summary = previewState.agreements.find((row) => row.id === agreementId) || previewState.latest;
      if (!summary) return;
      setSigned({
        ...summary,
        dealershipName: previewState.dealershipName,
        disclosureText: previewState.disclosure.text,
        disclosureAcknowledged: true,
        entryMethod: "scan",
        signer: {
          firstName: "Jordan",
          middleName: "",
          lastName: "Lee",
          street: "100 Main St",
          city: "Lehi",
          state: "UT",
          postalCode: "84043",
          dateOfBirth: "1990-04-12",
          licenseNumber: "D1234567",
          licenseState: "UT",
          licenseExpiration: "2029-04-12",
          insuranceCarrier: "Example Mutual",
        },
        signatureDataUrl: null,
        signatureSha256: null,
        licenseFrontUrl: summary.licenseFrontUrl || null,
        licenseBackUrl: summary.licenseBackUrl || null,
      });
      setViewOpen(true);
      return;
    }
    setBusy(true);
    try {
      const detail = await fetchSignedTestDriveAgreement(leadId, agreementId);
      setSigned(detail);
      setViewOpen(true);
    } catch (error) {
      toast.error(staffErrorMessage(error, "Couldn't open the signed agreement."));
    } finally {
      setBusy(false);
    }
  };

  const downloadAddendum = async (agreementId: string, addendumId: string) => {
    if (preview) return;
    setBusy(true);
    try {
      const blob = await downloadTestDriveAddendumPdf(leadId, agreementId, addendumId);
      await saveAgreementPdf(blob, "test-drive-addendum.pdf");
    } catch (error) {
      toast.error(staffErrorMessage(error, "Couldn't download the addendum PDF."));
    } finally {
      setBusy(false);
    }
  };

  const downloadPdf = async (agreement?: TestDriveAgreementSummary | TestDriveSignedDetail | null) => {
    const target = agreement || signed || latest;
    if (!target || preview) return;
    setBusy(true);
    try {
      const blob = await downloadTestDriveAgreementPdf(leadId, target.id);
      await saveAgreementPdf(blob, `test-drive-agreement-${vehicleLabel(target.vehicle).replace(/[^\w]+/g, "-") || "vehicle"}.pdf`);
    } catch (error) {
      toast.error(staffErrorMessage(error, "Couldn't download the PDF."));
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    if (busy || preview) return;
    setBusy(true);
    try {
      await resendLeadTestDriveAgreement(leadId, newClientRequestId());
      toast.success("Test drive agreement resent.");
      await load();
    } catch (error) {
      toast.error(staffErrorMessage(error, "Couldn't resend the agreement."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="space-y-2 rounded-lg border p-3"
      style={{ borderColor: "var(--border-1)" }}
      data-testid="test-drive-agreement-card"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-semibold">Test drive agreement</p>
          <p className="text-[11px] text-(--text-secondary)" data-testid="test-drive-agreement-status">
            {loadError || statusLabel(latest?.status)}
            {latestVehicles.length ? ` · ${vehiclesLabel(latestVehicles)}` : state?.suggestedVehicle ? ` · ${vehicleLabel(state.suggestedVehicle)}` : ""}
          </p>
          {latest?.store ? (
            <p className="text-[11px] text-(--text-secondary)" data-testid="test-drive-agreement-store">
              {storeAddressText(latest.store)}
            </p>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => void refreshStatus()}
            disabled={refreshing}
            className="inline-flex h-8 items-center gap-1 rounded-md border px-2 text-[11px] font-semibold max-lg:h-10"
            style={{ borderColor: "var(--border-1)" }}
            data-testid="test-drive-agreement-refresh"
          >
            {refreshing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
            Refresh
          </button>
          <FileText className="h-4 w-4 shrink-0 text-emerald-600" />
        </div>
      </div>
      {latestVehicles.length > 0 ? (
        <ul className="space-y-1" data-testid="test-drive-agreement-vehicles">
          {latestVehicles.map((vehicle, index) => (
            <li key={`${vehicleLabel(vehicle)}-${index}`} className="flex items-start justify-between gap-2 text-[11px]">
              <span className="min-w-0 font-medium">{vehicleLabel(vehicle)}</span>
              <span className="shrink-0 text-(--text-secondary)">{coverageLabel(vehicle.coverage)}</span>
            </li>
          ))}
        </ul>
      ) : null}
      {state?.blockers?.length ? (
        <p role="status" className="text-[11px] leading-snug text-amber-700 dark:text-amber-300">
          {blockerCopy(state.blockers[0])}
        </p>
      ) : null}
      {latest?.lastSmsError ? (
        <p role="status" className="text-[11px] leading-snug text-amber-700 dark:text-amber-300">
          Last text failed: {latest.lastSmsError}
        </p>
      ) : null}
      <div className="grid gap-1.5">
        {latest?.status === "signed" || signedAgreements.length > 0 ? (
          <>
            {(signedAgreements.length > 0 ? signedAgreements : latest ? [latest] : []).map((agreement, index) => (
              <button
                key={agreement.id}
                type="button"
                onClick={() => void openSigned(agreement.id)}
                disabled={busy}
                className="flex h-9 w-full items-center justify-center gap-1.5 rounded-md border text-xs font-semibold max-lg:h-11"
                style={{ borderColor: "var(--border-1)" }}
                data-testid={index === 0 ? "test-drive-agreement-view" : `test-drive-agreement-view-${agreement.id}`}
              >
                {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileText className="h-3.5 w-3.5" />}
                {signedAgreements.length > 1
                  ? `View signed · ${vehiclesLabel(agreement.vehicles) || vehicleLabel(agreement.vehicle) || "agreement"}${agreement.signedAt ? ` · ${formatUsDateTime(agreement.signedAt)}` : ""}`
                  : "View signed agreement"}
              </button>
            ))}
            <button
              type="button"
              onClick={() => void downloadPdf(signedAgreements[0] || latest)}
              disabled={busy}
              className="flex h-9 w-full items-center justify-center gap-1.5 rounded-md border text-xs font-semibold max-lg:h-11"
              style={{ borderColor: "var(--border-1)" }}
              data-testid="test-drive-agreement-pdf"
            >
              <Download className="h-3.5 w-3.5" />
              Download PDF
            </button>
            <button
              type="button"
              onClick={() => setAddOpen(true)}
              className="flex h-9 w-full items-center justify-center gap-1.5 rounded-md border text-xs font-semibold max-lg:h-11"
              style={{ borderColor: "var(--border-1)" }}
              data-testid="test-drive-agreement-add-vehicle"
            >
              <Plus className="h-3.5 w-3.5" />
              + Add vehicle
            </button>
            <button
              type="button"
              onClick={() => setSendOpen(true)}
              className="flex h-9 w-full items-center justify-center gap-1.5 rounded-md bg-emerald-600 text-xs font-semibold text-white max-lg:h-11"
              data-testid="test-drive-agreement-send"
            >
              <MessageSquare className="h-3.5 w-3.5" />
              Text Test Drive Agreement
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() => setSendOpen(true)}
              className="flex h-9 w-full items-center justify-center gap-1.5 rounded-md bg-emerald-600 text-xs font-semibold text-white max-lg:h-11"
              data-testid="test-drive-agreement-send"
            >
              <MessageSquare className="h-3.5 w-3.5" />
              Text Test Drive Agreement
            </button>
            {unsigned ? (
              <>
                <button
                  type="button"
                  onClick={() => setSendOpen(true)}
                  className="flex h-9 w-full items-center justify-center gap-1.5 rounded-md border text-xs font-semibold max-lg:h-11"
                  style={{ borderColor: "var(--border-1)" }}
                  data-testid="test-drive-agreement-edit-vehicles"
                >
                  Change vehicles or store
                </button>
                <button
                  type="button"
                  onClick={() => void resend()}
                  disabled={busy}
                  className="flex h-9 w-full items-center justify-center gap-1.5 rounded-md border text-xs font-semibold max-lg:h-11"
                  style={{ borderColor: "var(--border-1)" }}
                  data-testid="test-drive-agreement-resend"
                >
                  {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                  Resend agreement
                </button>
              </>
            ) : null}
          </>
        )}
      </div>

      <SendAgreementDialog
        open={sendOpen}
        onOpenChange={setSendOpen}
        leadId={leadId}
        state={state}
        stores={stores}
        preview={preview}
        onSent={() => void load()}
      />

      <AddVehicleDialog
        open={addOpen}
        onOpenChange={setAddOpen}
        leadId={leadId}
        agreement={latest?.status === "signed" ? latest : signedAgreements[0] || null}
        customerFirstName={state?.customerFirstName || ""}
        preview={preview}
        onAdded={() => void load()}
      />

      <Dialog open={viewOpen} onOpenChange={setViewOpen}>
        <DialogContent className="max-h-[90dvh] w-[calc(100vw-1rem)] overflow-y-auto sm:max-w-lg" data-testid="test-drive-agreement-signed">
          <DialogHeader>
            <DialogTitle>Signed test drive agreement</DialogTitle>
            <DialogDescription>
              {signed?.dealershipName || state?.dealershipName}
              {signed?.store ? ` · ${storeAddressText(signed.store)}` : ""}
            </DialogDescription>
          </DialogHeader>
          {signed?.signer ? (
            <div className="space-y-2 text-sm">
              {signed.signedAt ? (
                <p data-testid="test-drive-agreement-signed-at">
                  <span className="font-medium">Signed: </span>
                  {formatUsDateTime(signed.signedAt)}
                </p>
              ) : null}
              <div data-testid="test-drive-agreement-signed-vehicles">
                <p className="font-medium">Vehicles</p>
                <ul className="mt-1 space-y-1">
                  {(signed.vehicles?.length ? signed.vehicles : agreementVehicles(signed)).map((vehicle, index) => (
                    <li key={`${vehicleLabel(vehicle)}-${index}`} className="rounded-md border px-2 py-1.5">
                      <p>{vehicleLabel(vehicle)}</p>
                      <p className="text-xs text-muted-foreground">
                        {coverageLabel(vehicle.coverage)}
                      </p>
                    </li>
                  ))}
                </ul>
              </div>
              {signed.addenda?.length ? (
                <div data-testid="test-drive-agreement-addenda">
                  <p className="font-medium">Addenda</p>
                  <ul className="mt-1 space-y-2">
                    {signed.addenda.map((addendum) => (
                      <li key={addendum.id} className="rounded-md border px-2 py-1.5">
                        <p>{vehicleLabel(addendum.vehicle)}</p>
                        <p className="text-xs text-muted-foreground">
                          {addendum.status === "signed"
                            ? `Addendum signed${addendum.signedAt ? ` · ${formatUsDateTime(addendum.signedAt)}` : ""}`
                            : addendum.status === "expired"
                              ? "Addendum link expired"
                              : "Addendum pending"}
                        </p>
                        {addendum.signatureDataUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={addendum.signatureDataUrl} alt="Addendum signature" className="mt-2 h-16 w-full rounded-md border bg-white object-contain" />
                        ) : null}
                        {addendum.status === "signed" ? (
                          <button
                            type="button"
                            className="mt-2 text-xs font-semibold underline"
                            onClick={() => void downloadAddendum(signed.id, addendum.id)}
                          >
                            Download addendum PDF
                          </button>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
              <p>
                <span className="font-medium">Driver: </span>
                {[signed.signer.firstName, signed.signer.middleName, signed.signer.lastName].filter(Boolean).join(" ")}
              </p>
              <p>
                <span className="font-medium">Address: </span>
                {formatSignerAddress(signed.signer)}
              </p>
              <p>
                <span className="font-medium">Date of birth: </span>
                {formatUsDate(signed.signer.dateOfBirth)}
              </p>
              <p>
                <span className="font-medium">License: </span>
                {signed.signer.licenseNumber} · {signed.signer.licenseState} · expires {formatUsDate(signed.signer.licenseExpiration)}
              </p>
              <div>
                <p className="font-medium">License photos</p>
                <div className="mt-2">
                  <LicensePhotoPair
                    frontUrl={signed.licenseFrontUrl}
                    backUrl={signed.licenseBackUrl}
                    onExpired={() => {
                      if (preview || !signed.id) return;
                      void fetchSignedTestDriveAgreement(leadId, signed.id)
                        .then(setSigned)
                        .catch(() => undefined);
                    }}
                  />
                </div>
              </div>
              <p>
                <span className="font-medium">Insurance: </span>
                {signed.signer.insuranceCarrier}
              </p>
              {signed.signatureDataUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={signed.signatureDataUrl} alt="Customer signature" className="h-24 w-full rounded-md border bg-white object-contain" />
              ) : null}
              <Button type="button" className="w-full" onClick={() => void downloadPdf(signed)}>
                <Download className="h-4 w-4" />
                Download PDF
              </Button>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">The signed details couldn&apos;t be opened.</p>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function SendAgreementDialog({
  open,
  onOpenChange,
  leadId,
  state,
  stores,
  preview,
  onSent,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  leadId: string;
  state: TestDriveLeadState | null;
  stores: TestDriveStore[];
  preview: boolean;
  onSent: () => void;
}) {
  const suggested = state?.suggestedVehicle || null;
  const latest = state?.latest && state.latest.status !== "signed" ? state.latest : null;
  const defaultStore = pickDefaultStore(stores, latest?.store?.id || state?.defaultStoreId);
  const [storeId, setStoreId] = React.useState(defaultStore?.id || "");
  const [vehicles, setVehicles] = React.useState<DraftAgreementVehicle[]>([]);
  const [sending, setSending] = React.useState(false);
  const sendingRef = React.useRef(false);

  React.useEffect(() => {
    if (!open) return;
    const nextStore = pickDefaultStore(stores, latest?.store?.id || state?.defaultStoreId);
    setStoreId(nextStore?.id || "");
    if (latest?.vehicles?.length) setVehicles(latest.vehicles.map((vehicle, index) => draftFromVehicle(vehicle, index)));
    else if (suggested) setVehicles([draftFromVehicle(suggested)]);
    else setVehicles([]);
  }, [open, latest, suggested, stores, state?.defaultStoreId]);

  const send = async () => {
    if (sendingRef.current) return;
    if (state && !state.canSend) {
      toast.error(state.blockers[0] ? blockerCopy(state.blockers[0]) : "This agreement can't be sent right now.");
      return;
    }
    if (vehicles.length === 0) {
      toast.error("Add at least one vehicle before texting the agreement.");
      return;
    }
    if (preview) {
      toast.success("Test drive agreement texted.");
      onOpenChange(false);
      return;
    }
    sendingRef.current = true;
    setSending(true);
    try {
      const payload = sendVehiclesPayload(draftsToSendInput(vehicles));
      const selected = stores.find((store) => store.id === storeId);
      await sendLeadTestDriveAgreement(leadId, {
        ...payload,
        locationId: selected?.id,
        clientRequestId: newClientRequestId(),
      });
      toast.success("Test drive agreement texted.");
      onOpenChange(false);
      onSent();
    } catch (error) {
      toast.error(staffErrorMessage(error, "Couldn't send the agreement."));
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] w-[calc(100vw-1rem)] overflow-y-auto sm:max-w-md" data-testid="test-drive-agreement-dialog">
        <DialogHeader>
          <DialogTitle>Text Test Drive Agreement</DialogTitle>
          <DialogDescription>
            Confirm the store and vehicles, then text {state?.customerFirstName || "the customer"} a link to review and sign on their phone.
          </DialogDescription>
        </DialogHeader>
        {state?.blockers?.length ? (
          <p role="alert" className="rounded-md border border-amber-300 bg-amber-50 p-2 text-xs text-amber-900 dark:border-amber-500/40 dark:bg-amber-950/30 dark:text-amber-200">
            {blockerCopy(state.blockers[0])}
          </p>
        ) : null}
        <div className="space-y-3">
          <StoreLocationPicker stores={stores} value={storeId} onChange={setStoreId} disabled={sending} />
          <AgreementVehicleEditor vehicles={vehicles} onChange={setVehicles} />
          <Button
            type="button"
            className="h-11 w-full"
            disabled={sending || Boolean(state && !state.canSend)}
            onClick={() => void send()}
            data-testid="test-drive-agreement-confirm-send"
          >
            {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Send text"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function AddVehicleDialog({
  open,
  onOpenChange,
  leadId,
  agreement,
  customerFirstName,
  preview,
  onAdded,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  leadId: string;
  agreement: TestDriveAgreementSummary | null;
  customerFirstName: string;
  preview: boolean;
  onAdded: () => void;
}) {
  const [mode, setMode] = React.useState<"search" | "typed">("search");
  const [query, setQuery] = React.useState("");
  const [results, setResults] = React.useState<InventoryVehicleSummary[]>([]);
  const [picked, setPicked] = React.useState<InventoryVehicleSummary | null>(null);
  const [year, setYear] = React.useState("");
  const [make, setMake] = React.useState("");
  const [model, setModel] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    setMode("search");
    setQuery("");
    setResults([]);
    setPicked(null);
    setYear("");
    setMake("");
    setModel("");
  }, [open]);

  React.useEffect(() => {
    if (!open || mode !== "search") return;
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
  }, [open, mode, query]);

  const add = async () => {
    if (!agreement) return;
    const body: { vehicleId?: string; vehicle?: Partial<TestDriveVehicle>; clientRequestId: string } = {
      clientRequestId: newClientRequestId(),
    };
    if (mode === "search") {
      if (!picked) {
        toast.error("Pick a vehicle from inventory, or type the year, make, and model.");
        return;
      }
      body.vehicleId = picked.id;
    } else {
      if (!make.trim() || !model.trim()) {
        toast.error("Enter the vehicle make and model.");
        return;
      }
      body.vehicle = { year: year.trim(), make: make.trim(), model: model.trim() };
    }
    if (preview) {
      toast.success("Addendum texted to the customer.");
      onOpenChange(false);
      return;
    }
    setSaving(true);
    try {
      await addSignedAgreementVehicle(leadId, body);
      toast.success("Addendum texted. The customer needs to sign it before this vehicle is covered.");
      onOpenChange(false);
      onAdded();
    } catch (error) {
      toast.error(staffErrorMessage(error, "Couldn't add the vehicle."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] w-[calc(100vw-1rem)] overflow-y-auto sm:max-w-md" data-testid="test-drive-agreement-add-dialog">
        <DialogHeader>
          <DialogTitle>+ Add vehicle</DialogTitle>
          <DialogDescription>
            Adding a vehicle automatically texts {customerFirstName || "the customer"} a short addendum to sign. The original agreement stays signed.
          </DialogDescription>
        </DialogHeader>
        <p className="rounded-md border border-amber-300 bg-amber-50 p-2 text-xs text-amber-900 dark:border-amber-500/40 dark:bg-amber-950/30 dark:text-amber-200" data-testid="tda-addendum-notice">
          This texts the customer a quick addendum. They do not fill out the full agreement again.
        </p>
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
            <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Stock, VIN, make, or model" />
            <ul className="max-h-40 space-y-1 overflow-y-auto">
              {results.map((vehicle) => (
                <li key={vehicle.id}>
                  <button
                    type="button"
                    onClick={() => setPicked(vehicle)}
                    className={`w-full rounded-md border px-2 py-2 text-left text-xs ${picked?.id === vehicle.id ? "border-emerald-600 bg-emerald-50" : ""}`}
                  >
                    {inventoryName(vehicle)}
                    {vehicle.stockNumber ? ` · #${vehicle.stockNumber}` : ""}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <div className="grid grid-cols-[0.8fr_1fr_1fr] gap-2">
            <Input value={year} onChange={(event) => setYear(event.target.value)} placeholder="Year" />
            <Input value={make} onChange={(event) => setMake(event.target.value)} placeholder="Make" />
            <Input value={model} onChange={(event) => setModel(event.target.value)} placeholder="Model" />
          </div>
        )}
        <Button type="button" className="h-11 w-full" disabled={saving} onClick={() => void add()} data-testid="tda-add-vehicle-confirm">
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : "Add vehicle and text addendum"}
        </Button>
      </DialogContent>
    </Dialog>
  );
}

export default TestDriveAgreementCard;
