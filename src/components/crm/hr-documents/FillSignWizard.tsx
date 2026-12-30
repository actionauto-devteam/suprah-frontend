"use client";

import * as React from "react";
import { CheckCircle2, Download, Eye, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Textarea } from "@/components/ui/textarea";
import { SignaturePad } from "@/components/create-load/SignaturePad";
import { userErrorMessage } from "@/lib/user-error";
import {
  AUTOSAVE_DEBOUNCE_MS,
  PERSONAL_INFO_FIELDS,
  WIZARD_STEPS,
  applyExclusiveChoice,
  applyPrefill,
  autocompleteForCanonical,
  composeDerivedCanonicalValues,
  derivePolicySections,
  employeeStatusLabel,
  exclusiveChoiceGroup,
  groupFieldsByPage,
  groupFieldsBySection,
  inputModeForCanonical,
  isSensitiveField,
  mergeCanonicalIntoValues,
  signerFormFields,
  toIsoDateInput,
  fieldValue,
  uniqueFormFields,
  validateCanonicalStep,
  validatePacketReviewStep,
  validateRequiredFields,
  validateSignStep,
  wizardProgressPercent,
  type AssignmentDetail,
  type CanonicalFieldDef,
  type DocumentField,
  type SiblingAssignment,
} from "@/lib/employee-documents";
import {
  downloadBlob,
  fetchAssignmentPdf,
  saveDocumentDraft,
  submitDocumentAssignment,
} from "@/lib/api/employee-documents";
import { PdfFrame } from "./PdfFrame";
import { SensitiveInput } from "./SensitiveInput";

type SaveState = "idle" | "saving" | "saved" | "error";

export type FillSignRuntime = {
  saveDraft: (
    values: Record<string, string>,
    canonicalValues: Record<string, string>,
    extras?: Record<string, unknown>,
  ) => Promise<void>;
  submit: (input: {
    values: Record<string, string>;
    canonicalValues: Record<string, string>;
    signatureDataUrl: string;
    signerName: string;
    consentAccepted: boolean;
    policiesAcknowledged?: boolean;
  }) => Promise<{ siblingAssignments?: SiblingAssignment[] } | void>;
  downloadSignedPdf: () => Promise<Blob>;
  loadPreviewPdf?: () => Promise<Blob>;
};

export function FillSignWizard({
  token,
  detail,
  onSubmitted,
  runtime,
  touchFriendly = false,
  saveSignatureToProfile = true,
  hidePdfPreview = false,
  completionTitle,
  completionBody,
  downloadLabel = "Download Signed PDF",
  nextAction,
}: {
  token: string;
  detail: AssignmentDetail;
  onSubmitted: (result?: { siblingAssignments?: SiblingAssignment[] }) => void;
  runtime?: FillSignRuntime;
  touchFriendly?: boolean;
  saveSignatureToProfile?: boolean;
  hidePdfPreview?: boolean;
  completionTitle?: string;
  completionBody?: string;
  downloadLabel?: string;
  nextAction?: { label: string; onClick: () => void } | null;
}) {
  const { assignment, template, prefill } = detail;
  const readOnly = assignment.status === "submitted" || assignment.status === "completed" || assignment.status === "voided";
  const [completed, setCompleted] = React.useState(
    assignment.status === "completed" || assignment.status === "submitted",
  );
  const policySections = React.useMemo(() => derivePolicySections(template), [template]);
  const uniqueFields = React.useMemo(
    () => uniqueFormFields(template.fields, policySections),
    [template.fields, policySections],
  );
  const signerFields = React.useMemo(() => signerFormFields(template.fields), [template.fields]);

  const [step, setStep] = React.useState(1);
  const [showPdf, setShowPdf] = React.useState(false);
  const [showAllFields, setShowAllFields] = React.useState(false);
  const [canonicalValues, setCanonicalValues] = React.useState<Record<string, string>>(() =>
    applyPrefill(assignment.canonicalValues || {}, prefill),
  );
  const [values, setValues] = React.useState<Record<string, string>>(assignment.values || {});
  const [policiesAcknowledged, setPoliciesAcknowledged] = React.useState(
    assignment.values?.policiesAcknowledged === "true",
  );
  const [viewedPages, setViewedPages] = React.useState<number[]>([]);
  const [reviewPage, setReviewPage] = React.useState(1);
  const [pdfPageCount, setPdfPageCount] = React.useState(template.pageCount || 0);
  const [pdfAvailable, setPdfAvailable] = React.useState(false);
  const [pdfUnavailableReason, setPdfUnavailableReason] = React.useState("");
  const [signature, setSignature] = React.useState<string | null>(null);
  const [signerName, setSignerName] = React.useState(
    composeDerivedCanonicalValues(canonicalValues).fullName || prefill.fullName || "",
  );
  const [consentAccepted, setConsentAccepted] = React.useState(false);
  const [saveState, setSaveState] = React.useState<SaveState>("idle");
  const [submitting, setSubmitting] = React.useState(false);
  const skipAutosave = React.useRef(true);
  const lastSaved = React.useRef("");

  const persist = React.useCallback(
    async (nextValues = values, nextCanonical = canonicalValues, acknowledged = policiesAcknowledged) => {
      if (readOnly) return;
      const composed = composeDerivedCanonicalValues(nextCanonical);
      const merged = mergeCanonicalIntoValues(template.fields, nextValues, composed);
      const snapshot = JSON.stringify({ merged, composed, acknowledged, step });
      if (snapshot === lastSaved.current) {
        setSaveState("saved");
        return;
      }
      setSaveState("saving");
      try {
        if (runtime) {
          await runtime.saveDraft(merged, composed, { policiesAcknowledged: acknowledged, step });
        } else {
          await saveDocumentDraft(token, assignment._id, merged, composed, {
            policiesAcknowledged: acknowledged,
          });
        }
        lastSaved.current = snapshot;
        setSaveState("saved");
      } catch (error) {
        setSaveState("error");
        toast.error(userErrorMessage(error, "save this draft"));
      }
    },
    [assignment._id, canonicalValues, policiesAcknowledged, readOnly, runtime, step, template.fields, token, values],
  );

  React.useEffect(() => {
    if (readOnly) return;
    if (skipAutosave.current) {
      skipAutosave.current = false;
      return;
    }
    const timer = window.setTimeout(() => {
      persist();
    }, AUTOSAVE_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [values, canonicalValues, policiesAcknowledged, persist, readOnly]);

  const loadPreviewPdf = React.useCallback(async () => {
    if (runtime?.loadPreviewPdf) return runtime.loadPreviewPdf();
    if (token) return fetchAssignmentPdf(token, assignment._id, "template");
    throw new Error("Missing PDF loader");
  }, [assignment._id, runtime, token]);

  React.useEffect(() => {
    let cancelled = false;
    loadPreviewPdf()
      .then(() => {
        if (!cancelled) {
          setPdfAvailable(true);
          setPdfUnavailableReason("");
        }
      })
      .catch(() => {
        if (!cancelled) {
          setPdfAvailable(false);
          setPdfUnavailableReason(
            "The full packet PDF cannot be opened from this signing link until a preview download is enabled. Read each section listed below, then acknowledge the packet.",
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [loadPreviewPdf]);

  React.useEffect(() => {
    if (step !== 3) return;
    setViewedPages((current) => (current.includes(reviewPage) ? current : [...current, reviewPage]));
  }, [reviewPage, step]);

  const goNext = async () => {
    if (step === 1) {
      const check = validateCanonicalStep(canonicalValues, PERSONAL_INFO_FIELDS);
      if (!check.ok) {
        toast.error(`Please complete: ${check.missing.join(", ")}`);
        return;
      }
    }
    if (step === 2) {
      const fields = showAllFields ? signerFields : uniqueFields;
      const check = validateRequiredFields(fields, values, composeDerivedCanonicalValues(canonicalValues));
      if (!check.ok) {
        toast.error(`Please complete: ${check.missing.map((field) => field.label).join(", ")}`);
        return;
      }
    }
    if (step === 3) {
      const check = validatePacketReviewStep(
        policiesAcknowledged,
        viewedPages,
        pdfAvailable ? pdfPageCount || template.pageCount : 0,
        pdfAvailable,
      );
      if (!check.ok) {
        toast.error(check.missing[0]);
        return;
      }
    }
    await persist();
    setStep((current) => Math.min(4, current + 1));
  };

  const submit = async () => {
    const composed = composeDerivedCanonicalValues(canonicalValues);
    const signCheck = validateSignStep({ signerName, signatureDataUrl: signature, consentAccepted });
    if (!signCheck.ok) {
      toast.error(signCheck.missing.join(". "));
      return;
    }
    setSubmitting(true);
    try {
      const merged = mergeCanonicalIntoValues(template.fields, values, composed);
      const payload = {
        values: merged,
        canonicalValues: composed,
        signatureDataUrl: signature!,
        signerName: signerName.trim(),
        consentAccepted,
        policiesAcknowledged,
      };
      const result = runtime
        ? await runtime.submit(payload)
        : await submitDocumentAssignment(token, assignment._id, payload);
      setCompleted(true);
      onSubmitted(
        result && typeof result === "object" && "siblingAssignments" in result
          ? { siblingAssignments: result.siblingAssignments }
          : undefined,
      );
    } catch (error) {
      toast.error(userErrorMessage(error, "submit this document"));
    } finally {
      setSubmitting(false);
    }
  };

  if (completed) {
    return (
      <div className="rounded-2xl border border-border/40 bg-card px-5 py-10 text-center">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/10">
          <CheckCircle2 className="h-6 w-6 text-emerald-500" />
        </div>
        <h2 className="text-lg font-bold">{completionTitle || "Packet submitted"}</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {completionBody ||
            (assignment.requiresCountersign
              ? "HR will countersign next. You can download the signed PDF now."
              : "Your signed PDF is ready to download.")}
        </p>
        <div className="mt-5 flex flex-col items-center justify-center gap-2 sm:flex-row">
          {nextAction && (
            <Button className={`gap-1.5 ${touchFriendly ? "h-12 px-5 text-base" : ""}`} onClick={nextAction.onClick}>
              {nextAction.label}
            </Button>
          )}
          <Button
            variant={nextAction ? "outline" : "default"}
            className={`gap-1.5 ${touchFriendly ? "h-12 px-5 text-base" : ""}`}
            onClick={async () => {
              try {
                const blob = runtime
                  ? await runtime.downloadSignedPdf()
                  : await fetchAssignmentPdf(token, assignment._id, "signed");
                downloadBlob(blob, `${template.title}-signed.pdf`);
              } catch (error) {
                toast.error(userErrorMessage(error, "download the signed PDF"));
              }
            }}
          >
            <Download className="h-4 w-4" />
            {downloadLabel}
          </Button>
        </div>
      </div>
    );
  }

  const inputClass = touchFriendly ? "h-12 text-base" : "text-base";
  const canPreviewPdf = !hidePdfPreview && pdfAvailable;
  const composed = composeDerivedCanonicalValues(canonicalValues);

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-border/40 bg-card px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-sm font-bold">{template.title}</p>
            <p className="text-[11px] text-muted-foreground">
              Step {step} of 4 · {WIZARD_STEPS[step - 1].label}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="h-6 rounded-full text-[10px]">
              {employeeStatusLabel(assignment.status)}
            </Badge>
            <span className="text-[11px] font-semibold text-muted-foreground">
              {saveState === "saving" ? "Saving…" : saveState === "saved" ? "Saved" : saveState === "error" ? "Save failed" : ""}
            </span>
            <Button type="button" variant="outline" size="sm" className="h-10 gap-1 text-[12px]" onClick={() => persist()}>
              Save draft
            </Button>
            {canPreviewPdf && (
              <Button type="button" variant="outline" size="sm" className="h-10 gap-1 text-[12px]" onClick={() => setShowPdf((value) => !value)}>
                <Eye className="h-3 w-3" />
                {showPdf ? "Hide PDF" : "Preview packet"}
              </Button>
            )}
          </div>
        </div>
        <Progress value={wizardProgressPercent(step)} className="mt-3 h-1.5" indicatorClassName="bg-emerald-500" />
        <div className="mt-3 grid grid-cols-4 gap-1">
          {WIZARD_STEPS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setStep(item.id)}
              className={`rounded-lg px-2 py-2 text-[10px] font-bold uppercase tracking-wide ${
                step === item.id ? "bg-emerald-500/10 text-emerald-600" : "text-muted-foreground hover:bg-muted/40"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div className={`grid gap-4 ${showPdf ? "lg:grid-cols-2" : ""}`}>
        {showPdf && canPreviewPdf && (
          <div className="h-[70vh]">
            <PdfFrame
              token={token}
              assignmentId={assignment._id}
              kind="template"
              title="Full packet PDF"
              loadBlob={loadPreviewPdf}
              mobilePager
            />
          </div>
        )}
        <div className="min-w-0 rounded-2xl border border-border/40 bg-card p-4 sm:p-5">
          {step === 1 && (
            <section className="space-y-4">
              <div>
                <h2 className="text-base font-bold">Your Info</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Enter each detail once. Your name, address, and other personal information fill every matching box in the packet.
                </p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {PERSONAL_INFO_FIELDS.map((field) => (
                  <CanonicalInput
                    key={field.key}
                    field={field}
                    value={canonicalValues[field.key] || (field.key === "streetAddress" ? canonicalValues.address || "" : "")}
                    inputClass={inputClass}
                    onChange={(value) => setCanonicalValues((current) => ({ ...current, [field.key]: value }))}
                  />
                ))}
              </div>
            </section>
          )}

          {step === 2 && (
            <section className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold">Pay, Tax & Form Details</h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Answer the remaining questions for this packet. Employer and HR boxes are completed later by a manager.
                  </p>
                </div>
                <Button type="button" variant="outline" size="sm" className="h-10 text-[12px]" onClick={() => setShowAllFields((value) => !value)}>
                  {showAllFields ? "Show unique fields" : "Show all fields by page"}
                </Button>
              </div>
              {showAllFields ? (
                <PageFields
                  fields={signerFields}
                  values={values}
                  canonicalValues={composed}
                  inputClass={inputClass}
                  onChange={(name, value) => setValues((current) => ({ ...current, [name]: value }))}
                  onToggle={(field, checked) => setValues((current) => applyExclusiveChoice(template.fields, current, field, checked))}
                />
              ) : uniqueFields.length === 0 ? (
                <p className="text-sm text-muted-foreground">This packet has no extra questions beyond your info, packet review, and signature.</p>
              ) : (
                groupFieldsBySection(uniqueFields).map((group) => (
                  <div key={group.section} className="space-y-3">
                    <p className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground">{group.section}</p>
                    <ChoiceAwareFields
                      fields={group.fields}
                      values={values}
                      inputClass={inputClass}
                      onChange={(name, value) => setValues((current) => ({ ...current, [name]: value }))}
                      onToggle={(field, checked) => setValues((current) => applyExclusiveChoice(template.fields, current, field, checked))}
                    />
                  </div>
                ))
              )}
            </section>
          )}

          {step === 3 && (
            <section className="space-y-4">
              <div>
                <h2 className="text-base font-bold">Read & Acknowledge Packet</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Read every page, including consents, policies, payroll forms, I-9, and W-4, then acknowledge the packet.
                </p>
              </div>
              {pdfAvailable ? (
                <div className="h-[62vh]">
                  <PdfFrame
                    token={token}
                    assignmentId={assignment._id}
                    kind="template"
                    title="Read the packet"
                    loadBlob={loadPreviewPdf}
                    page={reviewPage}
                    mobilePager
                    onPageCount={(count) => {
                      setPdfPageCount(count);
                    }}
                    onPageChange={setReviewPage}
                  />
                </div>
              ) : (
                <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-3 text-sm text-amber-800">
                  {pdfUnavailableReason}
                </p>
              )}
              {!pdfAvailable && (
                <div className="flex items-center justify-between gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    className="h-11"
                    disabled={reviewPage <= 1}
                    onClick={() => setReviewPage((page) => Math.max(1, page - 1))}
                  >
                    Previous page
                  </Button>
                  <p className="text-sm font-semibold">
                    {reviewPage} / {pdfPageCount || template.pageCount || policySections.length || 1}
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    className="h-11"
                    disabled={(pdfPageCount || template.pageCount) > 0 && reviewPage >= (pdfPageCount || template.pageCount)}
                    onClick={() => setReviewPage((page) => page + 1)}
                  >
                    Next page
                  </Button>
                </div>
              )}
              <div className="space-y-2">
                {policySections.map((section) => (
                  <div key={section.id} className="rounded-xl border border-border/40 px-3 py-3">
                    <p className="text-sm font-semibold">{section.title}</p>
                    {section.summary && <p className="mt-1 text-xs text-muted-foreground">{section.summary}</p>}
                    {section.body && <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-muted-foreground">{section.body}</p>}
                    {section.page && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="mt-2 h-9 text-[12px]"
                        onClick={() => {
                          setReviewPage(section.page || 1);
                          setShowPdf(true);
                        }}
                      >
                        Go to page {section.page}
                      </Button>
                    )}
                  </div>
                ))}
              </div>
              <label className="flex items-start gap-3 rounded-xl border border-border/40 px-3 py-3 text-sm">
                <Checkbox
                  checked={policiesAcknowledged}
                  onCheckedChange={(value) => setPoliciesAcknowledged(Boolean(value))}
                  className="mt-0.5"
                />
                I have read every page of this packet and acknowledge the policies, consents, and forms in it.
              </label>
            </section>
          )}

          {step === 4 && (
            <section className="space-y-4">
              <div>
                <h2 className="text-base font-bold">Review & Sign Once</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  One adopted signature is applied to every employee signature line. Today&apos;s date is filled as MM/DD/YYYY.
                  The IRS W-4 has no employee signature box; your electronic signature certificate covers that form.
                </p>
              </div>
              <div className="rounded-xl border border-border/40 bg-muted/20 px-3 py-3 text-sm">
                <p className="font-semibold">{composed.fullName || "Your name"}</p>
                <p className="text-xs text-muted-foreground">{composed.email}</p>
                <p className="mt-2 text-xs text-muted-foreground">
                  {PERSONAL_INFO_FIELDS.filter((field) => composed[field.key]).length} personal details saved ·{" "}
                  {uniqueFields.filter((field) => values[field.name]).length === 1
                    ? "1 form answer"
                    : `${uniqueFields.filter((field) => values[field.name]).length} form answers`}{" "}
                  ·{" "}
                  {policiesAcknowledged ? "Packet acknowledged" : "Packet still needs acknowledgment"}
                </p>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="signer-name">Type your full name</Label>
                <Input
                  id="signer-name"
                  value={signerName}
                  autoComplete="name"
                  className={inputClass}
                  onChange={(event) => setSignerName(event.target.value)}
                />
              </div>
              <div className="min-w-0 space-y-1.5 [&_.flex.items-center.gap-2]:flex-wrap">
                <Label>Adopt & apply signature</Label>
                <SignaturePad
                  value={signature}
                  onChange={setSignature}
                  saveToProfile={saveSignatureToProfile}
                  heightClassName={touchFriendly ? "h-48" : "h-40"}
                />
              </div>
              <label className="flex items-start gap-3 rounded-xl border border-border/40 px-3 py-3 text-sm">
                <Checkbox checked={consentAccepted} onCheckedChange={(value) => setConsentAccepted(Boolean(value))} className="mt-0.5" />
                I agree that my electronic signature is legally binding and has the same effect as a handwritten signature.
              </label>
            </section>
          )}

          <div className="mt-5 flex items-center justify-between gap-2">
            <Button
              type="button"
              variant="outline"
              className={touchFriendly ? "h-12 px-5 text-base" : undefined}
              disabled={step === 1}
              onClick={() => setStep((current) => Math.max(1, current - 1))}
            >
              Back
            </Button>
            {step < 4 ? (
              <Button type="button" className={touchFriendly ? "h-12 px-5 text-base" : undefined} onClick={goNext}>
                Continue
              </Button>
            ) : (
              <Button type="button" className={touchFriendly ? "h-12 px-5 text-base" : undefined} disabled={submitting} onClick={submit}>
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                Submit signed packet
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function CanonicalInput({
  field,
  value,
  inputClass,
  onChange,
}: {
  field: CanonicalFieldDef;
  value: string;
  inputClass?: string;
  onChange: (value: string) => void;
}) {
  const wide = field.key === "streetAddress" || field.key === "email";
  return (
    <div className={wide ? "sm:col-span-2 space-y-1.5" : "space-y-1.5"}>
      <Label htmlFor={`canonical-${field.key}`}>{field.label}</Label>
      {field.sensitive ? (
        <SensitiveInput
          id={`canonical-${field.key}`}
          value={value}
          onChange={onChange}
          className={inputClass}
        />
      ) : (
        <Input
          id={`canonical-${field.key}`}
          type={field.type === "date" ? "date" : field.type === "email" ? "email" : field.type === "phone" ? "tel" : "text"}
          inputMode={inputModeForCanonical(field)}
          autoComplete={autocompleteForCanonical(field.key)}
          value={field.type === "date" ? toIsoDateInput(value) : value}
          className={inputClass}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
    </div>
  );
}

function docsFieldDisplay(
  field: DocumentField,
  values: Record<string, string>,
  canonicalValues: Record<string, string>,
) {
  return fieldValue(field, values, canonicalValues);
}

function PageFields({
  fields,
  values,
  canonicalValues,
  inputClass,
  onChange,
  onToggle,
}: {
  fields: DocumentField[];
  values: Record<string, string>;
  canonicalValues: Record<string, string>;
  inputClass?: string;
  onChange: (name: string, value: string) => void;
  onToggle: (field: DocumentField, checked: boolean) => void;
}) {
  return (
    <div className="space-y-4">
      {groupFieldsByPage(fields).map((group) => (
        <div key={group.page} className="space-y-3">
          <p className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground">Page {group.page}</p>
          <ChoiceAwareFields
            fields={group.fields}
            values={values}
            canonicalValues={canonicalValues}
            inputClass={inputClass}
            onChange={onChange}
            onToggle={onToggle}
          />
        </div>
      ))}
    </div>
  );
}

function ChoiceAwareFields({
  fields,
  values,
  canonicalValues,
  inputClass,
  onChange,
  onToggle,
}: {
  fields: DocumentField[];
  values: Record<string, string>;
  canonicalValues?: Record<string, string>;
  inputClass?: string;
  onChange: (name: string, value: string) => void;
  onToggle: (field: DocumentField, checked: boolean) => void;
}) {
  const rendered = new Set<string>();
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {fields.map((field) => {
        const group = exclusiveChoiceGroup(field);
        if (group) {
          if (rendered.has(group)) return null;
          rendered.add(group);
          const options = fields.filter((item) => exclusiveChoiceGroup(item) === group);
          return (
            <fieldset key={group} className="sm:col-span-2 space-y-2 rounded-xl border border-border/40 px-3 py-3">
              <legend className="px-1 text-sm font-semibold">
                {group === "i9-citizenship"
                  ? "Citizenship or immigration status"
                  : group === "w4-filing-status"
                    ? "Filing status"
                    : "Pay method"}
              </legend>
              {options.map((option) => (
                <label key={option.id} className="flex min-h-12 items-center gap-3 text-base">
                  <input
                    type="radio"
                    name={group}
                    className="h-5 w-5"
                    checked={values[option.name] === "true"}
                    onChange={() => onToggle(option, true)}
                  />
                  {option.label}
                </label>
              ))}
            </fieldset>
          );
        }
        return (
          <FieldControl
            key={field.id}
            field={field}
            value={
              values[field.name] ||
              (canonicalValues ? docsFieldDisplay(field, values, canonicalValues) : "")
            }
            inputClass={inputClass}
            onChange={(value) => onChange(field.name, value)}
            onToggle={(checked) => onToggle(field, checked)}
          />
        );
      })}
    </div>
  );
}

function isDateLikeField(field: DocumentField): boolean {
  if (field.type === "date") return true;
  return /\b(date|dob|mmddyyyy|mm\/dd)\b/i.test(`${field.name} ${field.label}`);
}

function FieldControl({
  field,
  value,
  inputClass,
  onChange,
  onToggle,
}: {
  field: DocumentField;
  value: string;
  inputClass?: string;
  onChange: (value: string) => void;
  onToggle: (checked: boolean) => void;
}) {
  return (
    <div className={field.type === "textarea" || field.type === "checkbox" ? "sm:col-span-2 space-y-1.5" : "space-y-1.5"}>
      {field.type !== "checkbox" && <Label htmlFor={`field-${field.id}`}>{field.label}</Label>}
      {field.type === "checkbox" ? (
        <label className="flex items-start gap-3 text-sm">
          <Checkbox checked={value === "true"} onCheckedChange={(checked) => onToggle(Boolean(checked))} className="mt-0.5" />
          {field.label}
        </label>
      ) : field.type === "textarea" ? (
        <Textarea id={`field-${field.id}`} value={value} className="text-base" onChange={(event) => onChange(event.target.value)} />
      ) : field.type === "select" && field.options?.length ? (
        <select
          id={`field-${field.id}`}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className="h-12 w-full rounded-md border border-input bg-background px-2 text-base"
        >
          <option value="">Select…</option>
          {field.options.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      ) : isSensitiveField(field) ? (
        <SensitiveInput id={`field-${field.id}`} value={value} onChange={onChange} className={inputClass} />
      ) : (
        <Input
          id={`field-${field.id}`}
          type={isDateLikeField(field) ? "date" : field.type === "email" ? "email" : field.type === "phone" ? "tel" : field.type === "number" ? "number" : "text"}
          inputMode={field.type === "phone" || field.sensitive ? "numeric" : field.type === "email" ? "email" : "text"}
          value={isDateLikeField(field) ? toIsoDateInput(value) : value}
          className={inputClass}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
    </div>
  );
}
