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
  WIZARD_STEPS,
  applyPrefill,
  canonicalFieldsForTemplate,
  derivePolicySections,
  employeeStatusLabel,
  groupFieldsByPage,
  groupFieldsBySection,
  isSensitiveField,
  mergeCanonicalIntoValues,
  uniqueFormFields,
  validateCanonicalStep,
  validatePoliciesStep,
  validateRequiredFields,
  validateSignStep,
  wizardProgressPercent,
  type AssignmentDetail,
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
  const canonicalDefs = React.useMemo(() => canonicalFieldsForTemplate(template.fields), [template.fields]);
  const uniqueFields = React.useMemo(
    () => uniqueFormFields(template.fields, policySections),
    [template.fields, policySections],
  );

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
  const [signature, setSignature] = React.useState<string | null>(null);
  const [signerName, setSignerName] = React.useState(canonicalValues.fullName || prefill.fullName || "");
  const [consentAccepted, setConsentAccepted] = React.useState(false);
  const [saveState, setSaveState] = React.useState<SaveState>("idle");
  const [submitting, setSubmitting] = React.useState(false);
  const skipAutosave = React.useRef(true);

  const persist = React.useCallback(
    async (nextValues = values, nextCanonical = canonicalValues, acknowledged = policiesAcknowledged) => {
      if (readOnly) return;
      setSaveState("saving");
      try {
        const merged = mergeCanonicalIntoValues(template.fields, nextValues, nextCanonical);
        if (runtime) {
          await runtime.saveDraft(merged, nextCanonical, { policiesAcknowledged: acknowledged, step });
        } else {
          await saveDocumentDraft(token, assignment._id, merged, nextCanonical, {
            policiesAcknowledged: acknowledged,
          });
        }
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
    }, 900);
    return () => window.clearTimeout(timer);
  }, [values, canonicalValues, policiesAcknowledged, persist, readOnly]);

  const goNext = async () => {
    if (step === 1) {
      const check = validateCanonicalStep(canonicalValues, canonicalDefs);
      if (!check.ok) {
        toast.error(`Please complete: ${check.missing.join(", ")}`);
        return;
      }
    }
    if (step === 2) {
      const fields = showAllFields ? template.fields.filter((field) => field.type !== "signature") : uniqueFields;
      const check = validateRequiredFields(fields, values, canonicalValues);
      if (!check.ok) {
        toast.error(`Please complete: ${check.missing.map((field) => field.label).join(", ")}`);
        return;
      }
    }
    if (step === 3) {
      const check = validatePoliciesStep(policiesAcknowledged, policySections);
      if (!check.ok) {
        toast.error(check.missing[0]);
        return;
      }
    }
    await persist();
    setStep((current) => Math.min(4, current + 1));
  };

  const submit = async () => {
    const signCheck = validateSignStep({ signerName, signatureDataUrl: signature, consentAccepted });
    if (!signCheck.ok) {
      toast.error(signCheck.missing.join(". "));
      return;
    }
    setSubmitting(true);
    try {
      const merged = mergeCanonicalIntoValues(template.fields, values, canonicalValues);
      const payload = {
        values: merged,
        canonicalValues,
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

  const inputClass = touchFriendly ? "h-12 text-base" : undefined;
  const canPreviewPdf = !hidePdfPreview && Boolean(runtime?.loadPreviewPdf || token);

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
            <Button type="button" variant="outline" size="sm" className="h-8 gap-1 text-[11px]" onClick={() => persist()}>
              Save draft
            </Button>
            {canPreviewPdf && (
              <Button type="button" variant="outline" size="sm" className="h-8 gap-1 text-[11px]" onClick={() => setShowPdf((value) => !value)}>
                <Eye className="h-3 w-3" />
                {showPdf ? "Hide PDF" : "Preview Full PDF"}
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
              className={`rounded-lg px-2 py-1.5 text-[10px] font-bold uppercase tracking-wide ${
                step === item.id ? "bg-emerald-500/10 text-emerald-600" : "text-muted-foreground hover:bg-muted/40"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div className={`grid gap-4 ${showPdf ? "lg:grid-cols-2" : ""}`}>
        {showPdf && (
          <div className="h-[70vh]">
            <PdfFrame
              token={token}
              assignmentId={assignment._id}
              kind="template"
              title="Full packet PDF"
              loadBlob={runtime?.loadPreviewPdf}
            />
          </div>
        )}
        <div className="rounded-2xl border border-border/40 bg-card p-4 sm:p-5">
          {step === 1 && (
            <section className="space-y-4">
              <div>
                <h2 className="text-base font-bold">Your Info</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Entered once — automatically fills across every page of your packet.
                </p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {canonicalDefs.map((field) => (
                  <div key={field.key} className={field.key === "address" ? "sm:col-span-2 space-y-1.5" : "space-y-1.5"}>
                    <Label htmlFor={`canonical-${field.key}`}>{field.label}</Label>
                    {field.sensitive ? (
                      <SensitiveInput
                        id={`canonical-${field.key}`}
                        value={canonicalValues[field.key] || ""}
                        onChange={(value) => setCanonicalValues((current) => ({ ...current, [field.key]: value }))}
                        className={inputClass}
                      />
                    ) : (
                      <Input
                        id={`canonical-${field.key}`}
                        type={field.type === "date" ? "date" : field.type === "email" ? "email" : field.type === "phone" ? "tel" : "text"}
                        value={canonicalValues[field.key] || ""}
                        className={inputClass}
                        onChange={(event) =>
                          setCanonicalValues((current) => ({ ...current, [field.key]: event.target.value }))
                        }
                      />
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {step === 2 && (
            <section className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold">Pay, Tax & Form-Specific Details</h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Only the unique questions for this packet. Repeated name and address boxes stay filled from step 1.
                  </p>
                </div>
                <Button type="button" variant="outline" size="sm" className="h-8 text-[11px]" onClick={() => setShowAllFields((value) => !value)}>
                  {showAllFields ? "Show unique fields" : "Show all fields by page"}
                </Button>
              </div>
              {showAllFields ? (
                <PageFields
                  fields={template.fields.filter((field) => field.type !== "signature")}
                  values={values}
                  canonicalValues={canonicalValues}
                  onChange={(name, value) => setValues((current) => ({ ...current, [name]: value }))}
                />
              ) : uniqueFields.length === 0 ? (
                <p className="text-sm text-muted-foreground">This packet has no extra questions beyond your info, policies, and signature.</p>
              ) : (
                groupFieldsBySection(uniqueFields).map((group) => (
                  <div key={group.section} className="space-y-3">
                    <p className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground">{group.section}</p>
                    <div className="grid gap-3 sm:grid-cols-2">
                      {group.fields.map((field) => (
                        <FieldControl
                          key={field.id}
                          field={field}
                          value={values[field.name] || ""}
                          onChange={(value) => setValues((current) => ({ ...current, [field.name]: value }))}
                        />
                      ))}
                    </div>
                  </div>
                ))
              )}
            </section>
          )}

          {step === 3 && (
            <section className="space-y-4">
              <div>
                <h2 className="text-base font-bold">Policies & Acknowledgments</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Read each policy, then acknowledge the whole packet once.
                </p>
              </div>
              {policySections.length === 0 ? (
                <p className="text-sm text-muted-foreground">This packet has no separate policy pages.</p>
              ) : (
                <div className="space-y-2">
                  {policySections.map((section) => (
                    <div key={section.id} className="rounded-xl border border-border/40 px-3 py-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-semibold">{section.title}</p>
                          {section.summary && <p className="mt-1 text-xs text-muted-foreground">{section.summary}</p>}
                          {section.body && <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-muted-foreground">{section.body}</p>}
                        </div>
                        {section.page && canPreviewPdf && (
                          <Button type="button" variant="ghost" size="sm" className="h-7 shrink-0 text-[11px]" onClick={() => setShowPdf(true)}>
                            Jump to PDF
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
              {policySections.length > 0 && (
                <label className="flex items-start gap-2 rounded-xl border border-border/40 px-3 py-3 text-sm">
                  <Checkbox
                    checked={policiesAcknowledged}
                    onCheckedChange={(value) => setPoliciesAcknowledged(Boolean(value))}
                    className="mt-0.5"
                  />
                  I have read and acknowledge all policies in this packet
                </label>
              )}
            </section>
          )}

          {step === 4 && (
            <section className="space-y-4">
              <div>
                <h2 className="text-base font-bold">Review & Sign Once</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Your signature and today&apos;s date will automatically be applied to all signature lines in the official PDF.
                </p>
              </div>
              <div className="rounded-xl border border-border/40 bg-muted/20 px-3 py-3 text-sm">
                <p className="font-semibold">{canonicalValues.fullName || "Your name"}</p>
                <p className="text-xs text-muted-foreground">{canonicalValues.email}</p>
                <p className="mt-2 text-xs text-muted-foreground">
                  {canonicalDefs.filter((field) => canonicalValues[field.key]).length} personal details saved ·{" "}
                  {uniqueFields.filter((field) => values[field.name]).length} form answers ·{" "}
                  {policySections.length > 0 ? (policiesAcknowledged ? "Policies acknowledged" : "Policies still need acknowledgment") : "No extra policies"}
                </p>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="signer-name">Type your full name</Label>
                <Input
                  id="signer-name"
                  value={signerName}
                  className={inputClass}
                  onChange={(event) => setSignerName(event.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Adopt & apply signature</Label>
                <SignaturePad
                  value={signature}
                  onChange={setSignature}
                  saveToProfile={saveSignatureToProfile}
                  heightClassName={touchFriendly ? "h-48" : "h-40"}
                />
              </div>
              <label className="flex items-start gap-2 rounded-xl border border-border/40 px-3 py-3 text-sm">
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

function PageFields({
  fields,
  values,
  canonicalValues,
  onChange,
}: {
  fields: DocumentField[];
  values: Record<string, string>;
  canonicalValues: Record<string, string>;
  onChange: (name: string, value: string) => void;
}) {
  return (
    <div className="space-y-4">
      {groupFieldsByPage(fields).map((group) => (
        <div key={group.page} className="space-y-3">
          <p className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground">Page {group.page}</p>
          <div className="grid gap-3 sm:grid-cols-2">
            {group.fields.map((field) => (
              <FieldControl
                key={field.id}
                field={field}
                value={field.canonicalKey ? canonicalValues[field.canonicalKey] || values[field.name] || "" : values[field.name] || ""}
                onChange={(value) => onChange(field.name, value)}
              />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function FieldControl({
  field,
  value,
  onChange,
}: {
  field: DocumentField;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className={field.type === "textarea" || field.type === "checkbox" ? "sm:col-span-2 space-y-1.5" : "space-y-1.5"}>
      {field.type !== "checkbox" && <Label htmlFor={`field-${field.id}`}>{field.label}</Label>}
      {field.type === "checkbox" ? (
        <label className="flex items-start gap-2 text-sm">
          <Checkbox checked={value === "true"} onCheckedChange={(checked) => onChange(checked ? "true" : "")} className="mt-0.5" />
          {field.label}
        </label>
      ) : field.type === "textarea" ? (
        <Textarea id={`field-${field.id}`} value={value} onChange={(event) => onChange(event.target.value)} />
      ) : field.type === "select" && field.options?.length ? (
        <select
          id={`field-${field.id}`}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
        >
          <option value="">Select…</option>
          {field.options.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      ) : isSensitiveField(field) ? (
        <SensitiveInput id={`field-${field.id}`} value={value} onChange={onChange} />
      ) : (
        <Input
          id={`field-${field.id}`}
          type={field.type === "date" ? "date" : field.type === "email" ? "email" : field.type === "phone" ? "tel" : field.type === "number" ? "number" : "text"}
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
    </div>
  );
}
