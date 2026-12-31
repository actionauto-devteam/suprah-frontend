"use client";

import * as React from "react";
import { useParams } from "next/navigation";
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { SignaturePad } from "@/components/create-load/SignaturePad";
import {
  groupManagerFields,
  managerApprovalFormFields,
  managerFieldDisplayLabel,
  managerJobDetailFields,
  todayUsDate,
  type DocumentField,
} from "@/lib/employee-documents";
import {
  fetchPublicManagerApprovalPdf,
  getPublicManagerApproval,
  submitPublicManagerApproval,
  type ManagerApprovalDetail,
  type WorkLocation,
} from "@/lib/api/onboarding-packet-v2";
import { PdfFrame } from "@/components/crm/hr-documents/PdfFrame";

export default function ManagerApprovalPage() {
  const params = useParams<{ token: string }>();
  const token = Array.isArray(params?.token) ? params.token[0] : params?.token || "";
  const [detail, setDetail] = React.useState<ManagerApprovalDetail | null>(null);
  const [error, setError] = React.useState("");
  const [loading, setLoading] = React.useState(true);
  const [signature, setSignature] = React.useState<string | null>(null);
  const [signerName, setSignerName] = React.useState("");
  const [note, setNote] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const [done, setDone] = React.useState(false);
  const [managerFields, setManagerFields] = React.useState<DocumentField[]>([]);
  const [managerValues, setManagerValues] = React.useState<Record<string, string>>({});
  const [locations, setLocations] = React.useState<WorkLocation[]>([]);
  const [workLocationId, setWorkLocationId] = React.useState("");

  React.useEffect(() => {
    if (!token) {
      setError("This manager approval link is invalid.");
      setLoading(false);
      return;
    }
    getPublicManagerApproval(token)
      .then((next) => {
        setDetail(next);
        const sourceFields = next.managerFields?.length ? next.managerFields : next.template.fields;
        const jobFields = managerJobDetailFields(sourceFields);
        const remainingNames = new Set((next.remainingEmployerFields || []).map((field) => field.name));
        const fields = [
          ...jobFields,
          ...managerApprovalFormFields(sourceFields).filter((field) => {
            if (jobFields.some((job) => job.name === field.name)) return false;
            if (remainingNames.size === 0) return true;
            return remainingNames.has(field.name);
          }),
        ];
        const today = todayUsDate();
        const values: Record<string, string> = { ...(next.assignment.values || {}) };
        for (const field of fields) {
          if (/date reviewed|date signed/i.test(`${field.name} ${field.label}`) && !values[field.name]) values[field.name] = today;
        }
        setManagerFields(fields);
        setManagerValues(values);
        const payloadLocations = Array.isArray((next as { workLocations?: WorkLocation[] }).workLocations)
          ? (next as { workLocations?: WorkLocation[] }).workLocations || []
          : [];
        setLocations(
          payloadLocations.length > 0
            ? payloadLocations
            : [
                { id: "orem", name: "Orem", street: "", city: "", state: "", zip: "" },
                { id: "lehi", name: "Lehi", street: "", city: "", state: "", zip: "" },
              ],
        );
        if (next.assignment.status === "completed" || next.assignment.status === "awaiting_i9") setDone(true);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : "This manager approval link could not be opened.");
      })
      .finally(() => setLoading(false));
  }, [token]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (error || !detail) {
    return (
      <div className="flex min-h-screen items-center justify-center px-4">
        <div className="w-full max-w-md rounded-2xl border border-border/40 bg-card px-5 py-8 text-center">
          <AlertCircle className="mx-auto mb-3 h-6 w-6 text-amber-600" />
          <h1 className="text-lg font-bold">Manager Approval</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {error || "This manager approval link is invalid."} You can also approve from Team Engagement › Documents after signing in.
          </p>
        </div>
      </div>
    );
  }

  if (done) {
    return (
      <div className="flex min-h-screen items-center justify-center px-4">
        <div className="w-full max-w-md rounded-2xl border border-border/40 bg-card px-5 py-8 text-center">
          <CheckCircle2 className="mx-auto mb-3 h-6 w-6 text-emerald-600" />
          <h1 className="text-lg font-bold">Packet approved</h1>
          <p className="mt-2 text-sm text-muted-foreground">Thank you. HR can continue onboarding from the employee file.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background px-4 py-5">
      <div className="mx-auto max-w-6xl space-y-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground">{detail.dealershipName || "Manager Approval"}</p>
          <h1 className="text-lg font-bold">Manager Approval · {detail.template.title}</h1>
          <p className="text-sm text-muted-foreground">Review {detail.assignment.employeeName}&apos;s packet, then approve.</p>
        </div>
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(280px,0.8fr)]">
          <div className="h-[70vh]">
            <PdfFrame
              title="Signed packet"
              loadBlob={() => fetchPublicManagerApprovalPdf(token)}
              forceCanvas
              fitPage
            />
          </div>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="public-work-location">Work location</Label>
              <select
                id="public-work-location"
                value={workLocationId}
                onChange={(event) => setWorkLocationId(event.target.value)}
                className="h-10 w-full rounded-md border border-input bg-background px-2 text-sm"
              >
                <option value="">Choose Orem or Lehi</option>
                {locations.map((location) => (
                  <option key={location.id} value={location.id}>
                    {location.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="public-manager-name">Your name</Label>
              <Input id="public-manager-name" value={signerName} onChange={(event) => setSignerName(event.target.value)} />
            </div>
            <SignaturePad value={signature} onChange={setSignature} trimMargins />
            <Textarea value={note} onChange={(event) => setNote(event.target.value)} placeholder="Optional note" />
            {managerFields.map((field) => (
              <div key={field.id} className="space-y-1">
                <Label htmlFor={`public-manager-${field.id}`}>{managerFieldDisplayLabel(field, "")}</Label>
                <Input
                  id={`public-manager-${field.id}`}
                  value={managerValues[field.name] || ""}
                  onChange={(event) => setManagerValues((current) => ({ ...current, [field.name]: event.target.value }))}
                />
              </div>
            ))}
            {groupManagerFields(managerFields).length === 0 && managerFields.length === 0 && (
              <p className="text-xs text-muted-foreground">No extra manager fields were returned for this packet.</p>
            )}
            <Button
              className="h-12 w-full"
              disabled={!signature || !workLocationId || saving}
              onClick={async () => {
                if (!signature || !workLocationId) return;
                setSaving(true);
                try {
                  const job = (pattern: RegExp) => {
                    const field = managerFields.find((item) => pattern.test(`${item.name} ${item.label}`));
                    return field ? managerValues[field.name] || undefined : undefined;
                  };
                  await submitPublicManagerApproval(token, {
                    signatureDataUrl: signature,
                    signerName: signerName || undefined,
                    note: note || undefined,
                    values: managerValues,
                    department: job(/department|role/i),
                    startDate: job(/start date|first day of employment/i),
                    approvedDaysOff: job(/approved days? off/i),
                    workLocationId,
                  });
                  setDone(true);
                } catch (err) {
                  setError(err instanceof Error ? err.message : "Manager approval could not be saved.");
                } finally {
                  setSaving(false);
                }
              }}
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              Approve packet
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
