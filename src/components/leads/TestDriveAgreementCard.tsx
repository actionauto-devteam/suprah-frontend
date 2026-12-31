"use client";

import * as React from "react";
import { Car, Download, FileText, Loader2, MessageSquare, RefreshCw } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { searchInventoryVehicles, type InventoryVehicleSummary } from "@/lib/api/leadVehiclePreview";
import {
  downloadTestDriveAgreementPdf,
  fetchLeadTestDriveAgreement,
  fetchSignedTestDriveAgreement,
  resendLeadTestDriveAgreement,
  sendLeadTestDriveAgreement,
  TestDriveAgreementUnavailableError,
} from "@/lib/api/testDriveAgreement";
import { newClientRequestId } from "@/lib/api/leadComposer";
import { downloadBlob, openBlobInNewTab } from "@/lib/api/employee-documents";
import { isNativeApp } from "@/lib/native-app";
import {
  blockerCopy,
  formatSignerAddress,
  formatUsDate,
  formatUsDateTime,
  staffErrorMessage,
  statusLabel,
  vehicleLabel,
  type TestDriveAgreementSummary,
  type TestDriveLeadState,
  type TestDriveSignedDetail,
  type TestDriveVehicle,
} from "@/lib/test-drive-agreement";
import { toast } from "@/lib/readable-toast";

function vehicleName(vehicle: InventoryVehicleSummary): string {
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

export function TestDriveAgreementCard({
  leadId,
  autoOpenSend = false,
  onAutoOpenHandled,
  refreshKey = "",
}: {
  leadId: string;
  autoOpenSend?: boolean;
  onAutoOpenHandled?: () => void;
  refreshKey?: string;
}) {
  const [available, setAvailable] = React.useState<"unknown" | "yes" | "no">("unknown");
  const [state, setState] = React.useState<TestDriveLeadState | null>(null);
  const [loadError, setLoadError] = React.useState("");
  const [sendOpen, setSendOpen] = React.useState(false);
  const [viewOpen, setViewOpen] = React.useState(false);
  const [signed, setSigned] = React.useState<TestDriveSignedDetail | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [refreshing, setRefreshing] = React.useState(false);

  const load = React.useCallback(async () => {
    if (!leadId) return;
    setLoadError("");
    try {
      const next = await fetchLeadTestDriveAgreement(leadId);
      setState(next);
      setAvailable("yes");
    } catch (error) {
      if (error instanceof TestDriveAgreementUnavailableError) {
        setAvailable("no");
        setState(null);
        return;
      }
      setAvailable("yes");
      setLoadError(staffErrorMessage(error, "Couldn't load the test drive agreement."));
    }
  }, [leadId]);

  React.useEffect(() => {
    setAvailable("unknown");
    setState(null);
    void load();
  }, [load]);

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

  const downloadPdf = async (agreement?: TestDriveAgreementSummary | TestDriveSignedDetail | null) => {
    const target = agreement || signed || latest;
    if (!target) return;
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
    if (busy) return;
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
            {latest?.vehicle ? ` · ${vehicleLabel(latest.vehicle)}` : state?.suggestedVehicle ? ` · ${vehicleLabel(state.suggestedVehicle)}` : ""}
          </p>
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
                  ? `View signed · ${vehicleLabel(agreement.vehicle) || "agreement"}${agreement.signedAt ? ` · ${formatUsDateTime(agreement.signedAt)}` : ""}`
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
            ) : null}
          </>
        )}
      </div>

      <SendAgreementDialog
        open={sendOpen}
        onOpenChange={setSendOpen}
        leadId={leadId}
        state={state}
        onSent={() => void load()}
      />

      <Dialog open={viewOpen} onOpenChange={setViewOpen}>
        <DialogContent className="max-h-[90dvh] w-[calc(100vw-1rem)] overflow-y-auto sm:max-w-lg" data-testid="test-drive-agreement-signed">
          <DialogHeader>
            <DialogTitle>Signed test drive agreement</DialogTitle>
            <DialogDescription>
              {signed?.dealershipName || state?.dealershipName} · {vehicleLabel(signed?.vehicle || latest?.vehicle)}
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
            <p className="text-sm text-muted-foreground">The signed details couldn't be opened.</p>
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
  onSent,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  leadId: string;
  state: TestDriveLeadState | null;
  onSent: () => void;
}) {
  const suggested = state?.suggestedVehicle || null;
  const [mode, setMode] = React.useState<"suggested" | "search" | "typed">(suggested ? "suggested" : "search");
  const [query, setQuery] = React.useState("");
  const [results, setResults] = React.useState<InventoryVehicleSummary[]>([]);
  const [picked, setPicked] = React.useState<InventoryVehicleSummary | null>(null);
  const [year, setYear] = React.useState(suggested?.year || "");
  const [make, setMake] = React.useState(suggested?.make || "");
  const [model, setModel] = React.useState(suggested?.model || "");
  const [sending, setSending] = React.useState(false);
  const sendingRef = React.useRef(false);

  React.useEffect(() => {
    if (!open) return;
    setMode(suggested ? "suggested" : "search");
    setQuery("");
    setResults([]);
    setPicked(null);
    setYear(suggested?.year || "");
    setMake(suggested?.make || "");
    setModel(suggested?.model || "");
  }, [open, suggested]);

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

  const send = async () => {
    if (sendingRef.current) return;
    if (state && !state.canSend) {
      toast.error(state.blockers[0] ? blockerCopy(state.blockers[0]) : "This agreement can't be sent right now.");
      return;
    }
    let body: { vehicleId?: string; vehicle?: Partial<TestDriveVehicle>; clientRequestId: string } = {
      clientRequestId: newClientRequestId(),
    };
    if (mode === "search") {
      if (!picked) {
        toast.error("Pick a vehicle from inventory, or type the year, make, and model.");
        return;
      }
      body.vehicleId = picked.id;
    } else if (mode === "typed") {
      if (!make.trim() || !model.trim()) {
        toast.error("Enter the vehicle make and model.");
        return;
      }
      body.vehicle = { year: year.trim(), make: make.trim(), model: model.trim() };
    }
    sendingRef.current = true;
    setSending(true);
    try {
      await sendLeadTestDriveAgreement(leadId, body);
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
            Confirm the vehicle, then text {state?.customerFirstName || "the customer"} a link to review and sign on their phone.
          </DialogDescription>
        </DialogHeader>
        {state?.blockers?.length ? (
          <p role="alert" className="rounded-md border border-amber-300 bg-amber-50 p-2 text-xs text-amber-900 dark:border-amber-500/40 dark:bg-amber-950/30 dark:text-amber-200">
            {blockerCopy(state.blockers[0])}
          </p>
        ) : null}
        <div className="space-y-3">
          {suggested ? (
            <button
              type="button"
              onClick={() => setMode("suggested")}
              className={`flex w-full items-start gap-2 rounded-lg border p-3 text-left text-sm ${mode === "suggested" ? "border-emerald-600 bg-emerald-50 dark:bg-emerald-950/30" : ""}`}
              data-testid="test-drive-agreement-suggested"
            >
              <Car className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                <span className="block font-medium">{vehicleLabel(suggested)}</span>
                <span className="block text-xs text-muted-foreground">Vehicle already on this lead</span>
              </span>
            </button>
          ) : (
            <p className="text-xs text-muted-foreground">This lead has no vehicle yet. Pick one from inventory or type it in.</p>
          )}
          <div className="grid grid-cols-2 gap-2">
            <Button type="button" variant={mode === "search" ? "default" : "outline"} onClick={() => setMode("search")}>
              Change vehicle
            </Button>
            <Button type="button" variant={mode === "typed" ? "default" : "outline"} onClick={() => setMode("typed")}>
              Type vehicle
            </Button>
          </div>
          {mode === "search" && (
            <div className="space-y-2">
              <Label htmlFor="tda-vehicle-search">Search inventory</Label>
              <Input id="tda-vehicle-search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Stock, VIN, make, or model" />
              <ul className="max-h-40 space-y-1 overflow-y-auto">
                {results.map((vehicle) => (
                  <li key={vehicle.id}>
                    <button
                      type="button"
                      onClick={() => setPicked(vehicle)}
                      className={`w-full rounded-md border px-2 py-2 text-left text-xs ${picked?.id === vehicle.id ? "border-emerald-600 bg-emerald-50" : ""}`}
                    >
                      {vehicleName(vehicle)}
                      {vehicle.stockNumber ? ` · #${vehicle.stockNumber}` : ""}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {mode === "typed" && (
            <div className="grid grid-cols-[0.8fr_1fr_1fr] gap-2">
              <Input value={year} onChange={(event) => setYear(event.target.value)} placeholder="Year" />
              <Input value={make} onChange={(event) => setMake(event.target.value)} placeholder="Make" />
              <Input value={model} onChange={(event) => setModel(event.target.value)} placeholder="Model" />
            </div>
          )}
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

export default TestDriveAgreementCard;
