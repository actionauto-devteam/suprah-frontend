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
import { SignaturePad } from "@/components/create-load/SignaturePad";
import { userErrorMessage } from "@/lib/user-error";
import { formatDocDate, i9Section2DueDate, todayUsDate, toIsoDateInput, toUsDate, type DocumentAssignment } from "@/lib/employee-documents";
import { getI9Section2, submitI9Section2, type I9DocumentFields } from "@/lib/api/onboarding-packet-v2";

const EMPTY_DOC: I9DocumentFields = { title: "", issuingAuthority: "", number: "", expiration: "" };

export function I9Section2Dialog({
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
  const [loading, setLoading] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState("");
  const [documentChoice, setDocumentChoice] = React.useState<"list_a" | "list_b_c">("list_b_c");
  const [listA, setListA] = React.useState<I9DocumentFields>(EMPTY_DOC);
  const [listB, setListB] = React.useState<I9DocumentFields>(EMPTY_DOC);
  const [listC, setListC] = React.useState<I9DocumentFields>(EMPTY_DOC);
  const [firstDay, setFirstDay] = React.useState("");
  const [dueDate, setDueDate] = React.useState("");
  const [examinerName, setExaminerName] = React.useState("");
  const [examinerTitle, setExaminerTitle] = React.useState("");
  const [businessName, setBusinessName] = React.useState("");
  const [businessAddress, setBusinessAddress] = React.useState("");
  const [hint, setHint] = React.useState("");
  const [signature, setSignature] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!assignment) return;
    let cancelled = false;
    setLoading(true);
    setError("");
    getI9Section2(token, assignment._id)
      .then((draft) => {
        if (cancelled) return;
        const start = draft.startDate || assignment.startDate || assignment.managerStartDate || "";
        setFirstDay(toIsoDateInput(start) || start);
        setDueDate(draft.dueDate || assignment.i9Section2DueDate || i9Section2DueDate(start));
        setDocumentChoice(draft.suggestedListB ? "list_b_c" : "list_a");
        setListA(EMPTY_DOC);
        setListB(draft.suggestedListB || EMPTY_DOC);
        setListC(EMPTY_DOC);
        setExaminerName("");
        setExaminerTitle("");
        setBusinessName(draft.legalBusinessName);
        setBusinessAddress(draft.workLocation?.address || "");
        setHint(draft.documentChoiceHint);
        setSignature(null);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "I-9 Section 2 could not be loaded.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [assignment, token]);

  return (
    <Dialog open={Boolean(assignment)} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[92dvh] w-[min(96vw,760px)] max-w-[min(96vw,760px)] flex-col overflow-hidden sm:max-w-[min(96vw,760px)]" data-testid="i9-section2-dialog">
        <DialogHeader>
          <DialogTitle>I-9 Section 2 · {assignment?.employeeName}</DialogTitle>
          <DialogDescription>
            Complete the employer review after Manager Approval. Due {formatDocDate(dueDate) || "within 3 business days of the first day of employment"}.
          </DialogDescription>
        </DialogHeader>
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto pr-1">
          <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-900">
            {hint || "Use List A, or List B plus List C. The employee chooses which documents to present."} HR must see the original documents in person.
          </p>
          {error && <p className="text-sm text-rose-600">{error}</p>}
          {loading ? (
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
          ) : (
            <>
              <div className="grid gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  className={`rounded-xl border px-3 py-2 text-left text-sm ${documentChoice === "list_a" ? "border-emerald-400 bg-emerald-500/10" : "border-border/40"}`}
                  onClick={() => setDocumentChoice("list_a")}
                >
                  List A
                </button>
                <button
                  type="button"
                  className={`rounded-xl border px-3 py-2 text-left text-sm ${documentChoice === "list_b_c" ? "border-emerald-400 bg-emerald-500/10" : "border-border/40"}`}
                  onClick={() => setDocumentChoice("list_b_c")}
                >
                  List B and List C
                </button>
              </div>
              {documentChoice === "list_a" ? (
                <DocumentFields label="List A document" value={listA} onChange={setListA} />
              ) : (
                <>
                  <DocumentFields label="List B document" value={listB} onChange={setListB} />
                  <DocumentFields label="List C document" value={listC} onChange={setListC} />
                </>
              )}
              <div className="grid gap-3 sm:grid-cols-2">
                <Field
                  label="First day of employment"
                  type="date"
                  value={toIsoDateInput(firstDay) || firstDay}
                  onChange={(value) => {
                    setFirstDay(value);
                    setDueDate(i9Section2DueDate(value));
                  }}
                />
                <Field label="Examiner name" value={examinerName} onChange={setExaminerName} />
                <Field label="Examiner title" value={examinerTitle} onChange={setExaminerTitle} />
                <div className="space-y-1.5">
                  <Label>Business name</Label>
                  <p className="rounded-md border border-border/40 px-3 py-2 text-sm">{businessName || "Set in employer settings"}</p>
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>Business address</Label>
                <p className="rounded-md border border-border/40 px-3 py-2 text-sm">{businessAddress || "Chosen during Manager Approval"}</p>
              </div>
              <div className="space-y-1.5">
                <Label>Employer signature</Label>
                <SignaturePad value={signature} onChange={setSignature} trimMargins />
              </div>
            </>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button
            disabled={!assignment || !signature || saving || loading}
            onClick={async () => {
              if (!assignment || !signature) return;
              setSaving(true);
              try {
                await submitI9Section2(token, assignment._id, {
                  documentChoice,
                  listA: documentChoice === "list_a" ? dated(listA) : undefined,
                  listB: documentChoice === "list_b_c" ? dated(listB) : undefined,
                  listC: documentChoice === "list_b_c" ? dated(listC) : undefined,
                  firstDayOfEmployment: toUsDate(firstDay) || firstDay,
                  examinerName,
                  examinerTitle,
                  signedDate: todayUsDate(),
                  signatureDataUrl: signature,
                });
                toast.success("I-9 Section 2 saved");
                onDone();
              } catch (saveError) {
                toast.error(userErrorMessage(saveError, "save I-9 Section 2"));
              } finally {
                setSaving(false);
              }
            }}
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            Save Section 2
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function dated(document: I9DocumentFields): I9DocumentFields {
  return { ...document, expiration: document.expiration ? toUsDate(document.expiration) || document.expiration : "" };
}

function Field({
  label,
  value,
  onChange,
  type = "text",
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
}) {
  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      <Input type={type} value={value} onChange={(event) => onChange(event.target.value)} />
    </div>
  );
}

function DocumentFields({
  label,
  value,
  onChange,
}: {
  label: string;
  value: I9DocumentFields;
  onChange: (value: I9DocumentFields) => void;
}) {
  return (
    <div className="space-y-2 rounded-xl border border-border/40 p-3">
      <p className="text-sm font-semibold">{label}</p>
      <div className="grid gap-2 sm:grid-cols-2">
        <Field label="Document title" value={value.title} onChange={(title) => onChange({ ...value, title })} />
        <Field label="Issuing authority" value={value.issuingAuthority} onChange={(issuingAuthority) => onChange({ ...value, issuingAuthority })} />
        <Field label="Document number" value={value.number} onChange={(number) => onChange({ ...value, number })} />
        <Field label="Expiration" type="date" value={toIsoDateInput(value.expiration) || value.expiration} onChange={(expiration) => onChange({ ...value, expiration })} />
      </div>
    </div>
  );
}
