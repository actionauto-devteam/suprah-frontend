"use client";

import * as React from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { SignaturePad } from "@/components/create-load/SignaturePad";
import { userErrorMessage } from "@/lib/user-error";
import {
  groupManagerFields,
  managerApprovalFormFields,
  managerFieldDisplayLabel,
  managerJobDetailFields,
  todayUsDate,
  type DocumentAssignment,
  type DocumentField,
  type RemainingEmployerField,
} from "@/lib/employee-documents";
import { countersignDocumentAssignment, getDocumentAssignment } from "@/lib/api/employee-documents";
import type { WorkLocation } from "@/lib/api/onboarding-packet-v2";
import { PdfFrame } from "./PdfFrame";

function jobValue(fields: DocumentField[], values: Record<string, string>, pattern: RegExp): string {
  const field = fields.find((item) => pattern.test(`${item.name} ${item.label}`));
  return field ? values[field.name] || "" : "";
}

export function ManagerApprovalDialog({
  token,
  assignment,
  onOpenChange,
  onDone,
}: {
  token: string;
  assignment: DocumentAssignment | null;
  onOpenChange: (open: boolean) => void;
  onDone: () => void;
}) {
  const [signature, setSignature] = React.useState<string | null>(null);
  const [signerName, setSignerName] = React.useState("");
  const [note, setNote] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const [managerFields, setManagerFields] = React.useState<DocumentField[]>([]);
  const [managerValues, setManagerValues] = React.useState<Record<string, string>>({});
  const [remainingEmployerFields, setRemainingEmployerFields] = React.useState<RemainingEmployerField[]>([]);
  const [locations, setLocations] = React.useState<WorkLocation[]>([]);
  const [workLocationId, setWorkLocationId] = React.useState("");

  React.useEffect(() => {
    if (!assignment) {
      setSignature(null);
      setSignerName("");
      setNote("");
      setManagerFields([]);
      setManagerValues({});
      setRemainingEmployerFields([]);
      setLocations([]);
      setWorkLocationId("");
      return;
    }
    let cancelled = false;
    getDocumentAssignment(token, assignment._id)
      .then((detail) => {
        if (cancelled || !detail) return;
        const sourceFields = detail.managerFields?.length ? detail.managerFields : detail.template.fields;
        const jobFields = managerJobDetailFields(sourceFields);
        const remainingNames = new Set((detail.remainingEmployerFields || []).map((field) => field.name));
        const employerFields = managerApprovalFormFields(sourceFields).filter((field) => {
          if (jobFields.some((job) => job.name === field.name)) return false;
          if (remainingNames.size === 0) return true;
          return remainingNames.has(field.name);
        });
        const fields = [...jobFields, ...employerFields];
        const today = todayUsDate();
        const next: Record<string, string> = { ...(detail.assignment.values || {}) };
        for (const field of fields) {
          const haystack = `${field.name} ${field.label}`.toLowerCase();
          if (/date reviewed|date signed/.test(haystack) && !next[field.name]) next[field.name] = today;
        }
        setManagerFields(fields);
        setManagerValues(next);
        setRemainingEmployerFields(detail.remainingEmployerFields || []);
        setLocations((detail.workLocations || []).map((location) => ({
          id: location.id,
          name: location.name,
          streetAddress: location.streetAddress,
          city: location.city,
          state: location.state,
          zip: location.zip,
          address: location.address,
        })));
      })
      .catch(() => {
        if (!cancelled) {
          setManagerFields([]);
          setRemainingEmployerFields([]);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [assignment, token]);

  return (
    <Dialog open={Boolean(assignment)} onOpenChange={onOpenChange}>
      <DialogContent
        className="flex h-[96dvh] max-h-[96dvh] w-[min(98vw,1440px)] max-w-[min(98vw,1440px)] flex-col overflow-hidden p-4 sm:max-w-[min(98vw,1440px)] sm:p-6"
        data-testid="manager-approval-modal"
      >
        <DialogHeader>
          <DialogTitle>Manager Approval · {assignment?.templateTitle}</DialogTitle>
          <DialogDescription>
            Review {assignment?.employeeName}&apos;s signed packet here, fill the manager fields, then approve.
          </DialogDescription>
        </DialogHeader>
        {assignment && (
          <div className="grid min-h-0 flex-1 gap-4 overflow-hidden lg:grid-cols-[minmax(0,1.6fr)_minmax(320px,0.8fr)]">
            <div className="min-h-[58vh] min-w-0 overflow-hidden lg:min-h-0">
              <PdfFrame token={token} assignmentId={assignment._id} kind="signed" title="Signed packet" forceCanvas fitPage />
            </div>
            <div className="min-h-0 space-y-3 overflow-y-auto pr-1">
              {locations.length > 0 && (
                <div className="space-y-1.5">
                  <Label htmlFor="manager-work-location">Work location</Label>
                  <select
                    id="manager-work-location"
                    value={workLocationId}
                    onChange={(event) => setWorkLocationId(event.target.value)}
                    className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
                  >
                    <option value="">Choose the work location</option>
                    {locations.map((location) => (
                      <option key={location.id || location.name} value={location.id || location.name}>
                        {location.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div className="space-y-1.5">
                <Label htmlFor="manager-approval-name">Your name</Label>
                <Input id="manager-approval-name" value={signerName} onChange={(event) => setSignerName(event.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Manager signature</Label>
                <SignaturePad value={signature} onChange={setSignature} trimMargins />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="manager-approval-note">Note</Label>
                <Textarea id="manager-approval-note" value={note} onChange={(event) => setNote(event.target.value)} />
              </div>
              {managerFields.length > 0 && (
                <div className="space-y-3 rounded-xl border border-border/40 p-3">
                  <p className="text-sm font-semibold">Manager fields</p>
                  <p className="text-xs text-muted-foreground">
                    Fill department or role, official start date, and approved days off. Employer tax boxes stay limited to what the employer must complete.
                  </p>
                  {managerFields.filter((field) => managerJobDetailFields([field]).length > 0).map((field) => (
                    <div key={field.id} className="space-y-1">
                      <Label htmlFor={`manager-${field.id}`}>{field.label}</Label>
                      <Input
                        id={`manager-${field.id}`}
                        type={field.type === "date" || /date/i.test(field.label) ? "date" : "text"}
                        value={managerValues[field.name] || ""}
                        onChange={(event) => setManagerValues((current) => ({ ...current, [field.name]: event.target.value }))}
                      />
                    </div>
                  ))}
                  {groupManagerFields(managerFields.filter((field) => managerJobDetailFields([field]).length === 0)).map((group) => (
                    <div key={group.section} className="space-y-2">
                      <p className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground">{group.section}</p>
                      {group.fields.map((field) => (
                        <div key={field.id} className="space-y-1">
                          <Label htmlFor={`manager-${field.id}`}>{managerFieldDisplayLabel(field, group.section)}</Label>
                          {field.type === "checkbox" ? (
                            <label className="flex items-center gap-2 text-sm">
                              <input
                                type="checkbox"
                                checked={managerValues[field.name] === "true"}
                                onChange={(event) =>
                                  setManagerValues((current) => ({ ...current, [field.name]: event.target.checked ? "true" : "" }))
                                }
                              />
                              {managerFieldDisplayLabel(field, group.section)}
                            </label>
                          ) : (
                            <Input
                              id={`manager-${field.id}`}
                              type={field.type === "date" || /date/i.test(field.label) ? "date" : "text"}
                              value={managerValues[field.name] || ""}
                              onChange={(event) => setManagerValues((current) => ({ ...current, [field.name]: event.target.value }))}
                            />
                          )}
                          {remainingEmployerFields.find((item) => item.name === field.name)?.reason && (
                            <p className="text-[11px] text-muted-foreground">
                              {remainingEmployerFields.find((item) => item.name === field.name)?.reason}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            disabled={!assignment || !signature || (locations.length > 0 && !workLocationId) || saving}
            onClick={async () => {
              if (!assignment || !signature || (locations.length > 0 && !workLocationId)) return;
              setSaving(true);
              try {
                await countersignDocumentAssignment(token, assignment._id, {
                  signatureDataUrl: signature,
                  signerName: signerName || undefined,
                  note: note || undefined,
                  values: Object.keys(managerValues).length ? managerValues : undefined,
                  department: jobValue(managerFields, managerValues, /department|role/i) || undefined,
                  startDate: jobValue(managerFields, managerValues, /start date|first day of employment/i) || undefined,
                  approvedDaysOff: jobValue(managerFields, managerValues, /approved days? off/i) || undefined,
                  workLocationId: workLocationId || undefined,
                });
                toast.success("Packet approved");
                onDone();
              } catch (error) {
                toast.error(userErrorMessage(error, "approve this packet"));
              } finally {
                setSaving(false);
              }
            }}
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            Approve packet
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
