"use client";

import * as React from "react";
import {
  CheckCircle2,
  Clock,
  Download,
  Eye,
  FileText,
  Loader2,
  Plus,
  Search,
  Send,
  ShieldCheck,
  Upload,
  UserPlus,
  X,
  Ban,
  Copy,
  Mail,
  MessageSquare,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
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
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { userErrorMessage } from "@/lib/user-error";
import { SignaturePad } from "@/components/create-load/SignaturePad";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import {
  ADMIN_STATUS_FILTERS,
  adminStatusLabel,
  assignmentMatchesSearch,
  assignmentRecipientEmail,
  assignmentRecipientName,
  assignmentRecipientPhone,
  formatDocDate,
  formatPhoneDisplay,
  isExternalNewHire,
  mailtoSigningLink,
  type DocumentAssignment,
  type DocumentStats,
  groupManagerFields,
  managerFieldDisplayLabel,
  managerFormFields,
  toTitleCaseLabel,
  todayUsDate,
  type DocumentField,
  type DocumentTemplate,
} from "@/lib/employee-documents";
import {
  archiveDocumentTemplate,
  countersignDocumentAssignment,
  downloadBlob,
  fetchAssignmentPdf,
  emailSendFailureMessage,
  getAssignmentSigningLink,
  getDocumentAssignment,
  listDocumentAssignments,
  listDocumentTemplates,
  remindDocumentAssignment,
  sendAssignmentEmail,
  sendAssignmentSms,
  uploadDocumentTemplate,
  voidDocumentAssignment,
} from "@/lib/api/employee-documents";
import { AssignDocumentDialog } from "./AssignDocumentDialog";
import { PdfFrame } from "./PdfFrame";
import { statusBadgeClass } from "./status";

const EMPTY_STATS: DocumentStats = {
  total: 0,
  inProgress: 0,
  awaitingCountersign: 0,
  completed: 0,
  overdue: 0,
};

export function DocumentsTab({ token }: { token: string }) {
  const [templates, setTemplates] = React.useState<DocumentTemplate[]>([]);
  const [assignments, setAssignments] = React.useState<DocumentAssignment[]>([]);
  const [stats, setStats] = React.useState<DocumentStats>(EMPTY_STATS);
  const [loading, setLoading] = React.useState(true);
  const [status, setStatus] = React.useState("all");
  const [search, setSearch] = React.useState("");
  const [uploadOpen, setUploadOpen] = React.useState(false);
  const [assignOpen, setAssignOpen] = React.useState(false);
  const [assignTab, setAssignTab] = React.useState<"new_hire" | "employee">("employee");
  const [assignTemplateId, setAssignTemplateId] = React.useState("");
  const [preview, setPreview] = React.useState<{ templateId?: string; assignmentId?: string; kind?: "template" | "signed"; title: string } | null>(null);
  const [countersignTarget, setCountersignTarget] = React.useState<DocumentAssignment | null>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const [nextTemplates, nextAssignments] = await Promise.all([
        listDocumentTemplates(token),
        listDocumentAssignments(token, { status: status === "submitted" ? undefined : status, search }),
      ]);
      setTemplates(nextTemplates);
      setAssignments(nextAssignments.assignments);
      setStats(nextAssignments.stats);
    } catch (error) {
      toast.error(userErrorMessage(error, "load employee documents"));
      setTemplates([]);
      setAssignments([]);
      setStats(EMPTY_STATS);
    } finally {
      setLoading(false);
    }
  }, [token, status, search]);

  React.useEffect(() => {
    load();
  }, [load]);

  const visibleAssignments = assignments.filter((assignment) => {
    if (status && status !== "all" && assignment.status !== status) return false;
    return assignmentMatchesSearch(assignment, search);
  });

  const kpis = [
    { label: "Total assigned", value: stats.total, icon: FileText },
    { label: "In Progress", value: stats.inProgress, icon: Clock },
    { label: "Awaiting Countersign", value: stats.awaitingCountersign, icon: ShieldCheck },
    { label: "Completed", value: stats.completed, icon: CheckCircle2 },
    { label: "Overdue", value: stats.overdue, icon: Ban },
  ];

  return (
    <div className="space-y-0">
      <div className="grid grid-cols-2 gap-2 border-b border-border/20 px-4 py-4 sm:grid-cols-5 xl:px-6">
        {kpis.map((kpi) => (
          <div key={kpi.label} className="rounded-xl border border-border/40 bg-muted/20 px-3 py-2.5">
            <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-muted-foreground/70">
              <kpi.icon className="h-3 w-3" />
              {kpi.label}
            </div>
            <p className="mt-1 text-lg font-bold tabular-nums">{kpi.value}</p>
          </div>
        ))}
      </div>

      <div className="border-b border-border/20 px-4 py-4 xl:px-6">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-sm font-bold">Templates</p>
            <p className="text-[11px] text-muted-foreground/70">Built-in onboarding packets and any PDFs you upload.</p>
          </div>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" className="h-8 gap-1.5 text-xs" onClick={() => setUploadOpen(true)}>
              <Upload className="h-3.5 w-3.5" />
              Upload PDF Template
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-8 gap-1.5 text-xs"
              onClick={() => {
                setAssignTemplateId(templates[0]?._id || "");
                setAssignTab("new_hire");
                setAssignOpen(true);
              }}
            >
              <MessageSquare className="h-3.5 w-3.5" />
              Send Onboarding Docs
            </Button>
            <Button
              size="sm"
              className="h-8 gap-1.5 text-xs"
              onClick={() => {
                setAssignTemplateId(templates[0]?._id || "");
                setAssignTab("employee");
                setAssignOpen(true);
              }}
            >
              <UserPlus className="h-3.5 w-3.5" />
              Assign Document
            </Button>
          </div>
        </div>
        {loading && templates.length === 0 ? (
          <div className="flex justify-center py-10">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground/30" />
          </div>
        ) : templates.length === 0 ? (
          <p className="py-6 text-center text-xs text-muted-foreground">No templates yet. Upload a fillable PDF to get started.</p>
        ) : (
          <div className="grid gap-2 md:grid-cols-2">
            {templates.map((template) => (
              <div key={template._id} className="rounded-xl border border-border/40 bg-card px-3 py-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{template.title}</p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      {template.pageCount || 0} pages · {template.fieldCount || template.fields.length} fields
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap justify-end gap-1">
                    {template.category && (
                      <Badge variant="outline" className="h-5 rounded-full px-2 text-[10px] capitalize">
                        {template.category}
                      </Badge>
                    )}
                    {template.requiresCountersign && (
                      <Badge variant="outline" className="h-5 rounded-full border-amber-500/20 bg-amber-500/10 px-2 text-[10px] text-amber-700">
                        Countersign
                      </Badge>
                    )}
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 gap-1 text-[11px]"
                    onClick={() => setPreview({ templateId: template._id, title: template.title })}
                  >
                    <Eye className="h-3 w-3" />
                    Preview PDF
                  </Button>
                  <Button
                    size="sm"
                    className="h-7 gap-1 text-[11px]"
                    onClick={() => {
                      setAssignTemplateId(template._id);
                      setAssignTab("employee");
                      setAssignOpen(true);
                    }}
                  >
                    <Send className="h-3 w-3" />
                    Assign
                  </Button>
                  {!template.builtIn && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 text-[11px] text-muted-foreground"
                      onClick={async () => {
                        try {
                          await archiveDocumentTemplate(token, template._id);
                          toast.success("Template archived");
                          load();
                        } catch (error) {
                          toast.error(userErrorMessage(error, "archive this template"));
                        }
                      }}
                    >
                      Archive
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="px-4 py-4 xl:px-6">
        <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm font-bold">Assignments</p>
          <div className="relative max-w-xs flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search name, phone, email, or document..."
              className="h-9 w-full rounded-xl border border-border bg-muted/30 pl-8 pr-7 text-[11px] font-bold placeholder:font-medium placeholder:text-muted-foreground focus:border-ring/50 focus:outline-none"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="absolute right-2 top-1/2 flex h-4 w-4 -translate-y-1/2 items-center justify-center rounded-full bg-muted text-muted-foreground"
              >
                <X className="h-2.5 w-2.5" />
              </button>
            )}
          </div>
        </div>
        <div className="mb-3 flex gap-1 overflow-x-auto" style={{ scrollbarWidth: "none" }}>
          {ADMIN_STATUS_FILTERS.map((filter) => (
            <button
              key={filter.id}
              type="button"
              onClick={() => setStatus(filter.id)}
              className={`h-7 shrink-0 rounded-full px-3 text-[11px] font-semibold ${
                status === filter.id ? "bg-emerald-500/10 text-emerald-600" : "text-muted-foreground hover:bg-muted/50"
              }`}
            >
              {filter.label}
            </button>
          ))}
        </div>
        {loading && assignments.length === 0 ? (
          <div className="flex justify-center py-10">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground/30" />
          </div>
        ) : visibleAssignments.length === 0 ? (
          <p className="py-8 text-center text-xs text-muted-foreground">No assignments match these filters.</p>
        ) : (
          <TooltipProvider>
          <div className="divide-y divide-border/20 rounded-xl border border-border/40">
            {visibleAssignments.map((assignment) => {
              const phone = assignmentRecipientPhone(assignment);
              const email = assignmentRecipientEmail(assignment);
              const smsFailed = assignment.smsDelivery?.status === "failed";
              const canShareLink =
                assignment.status !== "voided" &&
                (assignment.hasPublicLink || isExternalNewHire(assignment) || Boolean(phone) || Boolean(assignment.smsDelivery));
              const signedReady = assignment.status === "completed" || assignment.status === "submitted";
              return (
              <div key={assignment._id} className="flex flex-col gap-3 px-3 py-3 sm:flex-row sm:items-center">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="truncate text-sm font-semibold">{assignmentRecipientName(assignment)}</p>
                    {isExternalNewHire(assignment) && (
                      <Badge variant="outline" className="h-5 rounded-full border-sky-500/20 bg-sky-500/10 px-2 text-[10px] text-sky-700">
                        New Hire · SMS
                      </Badge>
                    )}
                    {assignment.openedAt && (
                      <Badge variant="outline" className="h-5 rounded-full px-2 text-[10px]">
                        Opened
                      </Badge>
                    )}
                    {smsFailed ? (
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Badge variant="outline" className="h-5 rounded-full border-rose-500/20 bg-rose-500/10 px-2 text-[10px] text-rose-600">
                            SMS Failed
                          </Badge>
                        </TooltipTrigger>
                        <TooltipContent>{assignment.smsDelivery?.lastError || "The last text could not be delivered."}</TooltipContent>
                      </Tooltip>
                    ) : assignment.smsDelivery?.lastSentAt ? (
                      <span className="text-[10px] text-muted-foreground">
                        SMS {formatDocDate(assignment.smsDelivery.lastSentAt)}
                      </span>
                    ) : null}
                  </div>
                  <p className="truncate text-[11px] text-muted-foreground">
                    {assignment.templateTitle}
                    {email ? ` · ${email}` : ""}
                    {phone ? ` · ${formatPhoneDisplay(phone)}` : ""}
                  </p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground/70">
                    Due {formatDocDate(assignment.dueDate)}
                    {assignment.overdue ? " · Overdue" : ""}
                    {assignment.openedAt ? ` · Opened ${formatDocDate(assignment.openedAt)}` : ""}
                  </p>
                </div>
                <Badge variant="outline" className={`h-6 w-fit rounded-full px-2 text-[10px] font-bold ${statusBadgeClass(assignment.status, assignment.overdue)}`}>
                  {assignment.overdue && assignment.status !== "completed" && assignment.status !== "voided"
                    ? "Overdue"
                    : adminStatusLabel(assignment.status)}
                </Badge>
                <div className="flex flex-wrap gap-1.5">
                  {assignment.status === "submitted" && (
                    <Button size="sm" className="h-7 text-[11px]" onClick={() => setCountersignTarget(assignment)}>
                      Countersign
                    </Button>
                  )}
                  {canShareLink && assignment.status !== "completed" && (
                    <>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 gap-1 text-[11px]"
                        onClick={async () => {
                          try {
                            const result = await sendAssignmentSms(token, assignment._id, {
                              phone: phone || undefined,
                            });
                            if (result.smsResult.status === "sent") toast.success("Text resent");
                            else toast.error(result.smsResult.error || "SMS failed to send");
                            load();
                          } catch (error) {
                            toast.error(userErrorMessage(error, "resend this text"));
                          }
                        }}
                      >
                        <MessageSquare className="h-3 w-3" />
                        Resend Text
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 gap-1 text-[11px]"
                        onClick={async () => {
                          try {
                            const link = await getAssignmentSigningLink(token, assignment._id);
                            if (!link.signingUrl) throw new Error("No signing link returned");
                            await navigator.clipboard.writeText(link.signingUrl);
                            toast.success("Signing link copied");
                          } catch (error) {
                            toast.error(userErrorMessage(error, "copy the signing link"));
                          }
                        }}
                      >
                        <Copy className="h-3 w-3" />
                        Copy Link
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 gap-1 text-[11px]"
                        onClick={async () => {
                          try {
                            const link = await getAssignmentSigningLink(token, assignment._id);
                            if (!link.signingUrl) throw new Error("No signing link returned");
                            window.location.href = mailtoSigningLink({
                              email: email || undefined,
                              recipientName: assignmentRecipientName(assignment),
                              signingUrl: link.signingUrl,
                            });
                          } catch (error) {
                            toast.error(userErrorMessage(error, "email the signing link"));
                          }
                        }}
                      >
                        <Mail className="h-3 w-3" />
                        Email Link
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 gap-1 text-[11px]"
                        onClick={async () => {
                          try {
                            const result = await sendAssignmentEmail(token, assignment._id, {
                              email: email || undefined,
                            });
                            if (result.emailResult.status === "sent") toast.success("Signing link emailed");
                            else toast.error(result.emailResult.error || "Email failed to send");
                            load();
                          } catch (error) {
                            toast.error(emailSendFailureMessage(error));
                          }
                        }}
                      >
                        <Mail className="h-3 w-3" />
                        Send Email
                      </Button>
                    </>
                  )}
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 gap-1 text-[11px]"
                    onClick={() =>
                      setPreview({
                        assignmentId: assignment._id,
                        kind: signedReady || assignment.signedPdfAvailable ? "signed" : "template",
                        title: assignment.templateTitle,
                      })
                    }
                  >
                    <Eye className="h-3 w-3" />
                    {signedReady ? "View Signed PDF" : "View"}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 gap-1 text-[11px]"
                    onClick={async () => {
                      try {
                        const blob = await fetchAssignmentPdf(
                          token,
                          assignment._id,
                          signedReady || assignment.signedPdfAvailable ? "signed" : "template",
                        );
                        downloadBlob(blob, `${assignment.templateTitle}.pdf`);
                      } catch (error) {
                        toast.error(userErrorMessage(error, "download this PDF"));
                      }
                    }}
                  >
                    <Download className="h-3 w-3" />
                    {signedReady ? "Download Signed PDF" : "PDF"}
                  </Button>
                  {assignment.status !== "completed" && assignment.status !== "voided" && (
                    <>
                      {!isExternalNewHire(assignment) && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 text-[11px]"
                          onClick={async () => {
                            try {
                              await remindDocumentAssignment(token, assignment._id);
                              toast.success("Reminder sent");
                            } catch (error) {
                              toast.error(userErrorMessage(error, "send a reminder"));
                            }
                          }}
                        >
                          Remind
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 text-[11px] text-rose-600"
                        onClick={async () => {
                          const reason = window.prompt("Reason for voiding this assignment?") ?? "";
                          try {
                            await voidDocumentAssignment(token, assignment._id, reason);
                            toast.success("Assignment voided");
                            load();
                          } catch (error) {
                            toast.error(userErrorMessage(error, "void this assignment"));
                          }
                        }}
                      >
                        Void
                      </Button>
                    </>
                  )}
                </div>
              </div>
              );
            })}
          </div>
          </TooltipProvider>
        )}
      </div>

      <UploadTemplateDialog
        open={uploadOpen}
        token={token}
        onOpenChange={setUploadOpen}
        onUploaded={() => {
          setUploadOpen(false);
          load();
        }}
      />
      <AssignDocumentDialog
        open={assignOpen}
        token={token}
        templates={templates}
        templateId={assignTemplateId}
        initialTab={assignTab}
        onTemplateIdChange={setAssignTemplateId}
        onOpenChange={setAssignOpen}
        onAssigned={() => {
          load();
        }}
      />
      <Dialog open={Boolean(preview)} onOpenChange={(open) => !open && setPreview(null)}>
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle>{preview?.title || "PDF preview"}</DialogTitle>
            <DialogDescription>Authenticated preview of the official packet.</DialogDescription>
          </DialogHeader>
          {preview && (
            <div className="h-[70vh]">
              <PdfFrame
                token={token}
                templateId={preview.templateId}
                assignmentId={preview.assignmentId}
                kind={preview.kind}
                title={preview.title}
              />
            </div>
          )}
        </DialogContent>
      </Dialog>
      <CountersignDialog
        token={token}
        assignment={countersignTarget}
        onOpenChange={(open) => !open && setCountersignTarget(null)}
        onDone={() => {
          setCountersignTarget(null);
          load();
        }}
      />
    </div>
  );
}

function UploadTemplateDialog({
  open,
  token,
  onOpenChange,
  onUploaded,
}: {
  open: boolean;
  token: string;
  onOpenChange: (open: boolean) => void;
  onUploaded: () => void;
}) {
  const [file, setFile] = React.useState<File | null>(null);
  const [title, setTitle] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [category, setCategory] = React.useState("onboarding");
  const [targetAudience, setTargetAudience] = React.useState("all");
  const [requiresCountersign, setRequiresCountersign] = React.useState(true);
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    if (!open) {
      setFile(null);
      setTitle("");
      setDescription("");
      setCategory("onboarding");
      setTargetAudience("all");
      setRequiresCountersign(true);
    }
  }, [open]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Upload PDF Template</DialogTitle>
          <DialogDescription>Upload a fillable PDF and choose who should sign it.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="template-file">PDF file</Label>
            <Input
              id="template-file"
              type="file"
              accept="application/pdf"
              onChange={(event) => {
                const next = event.target.files?.[0] || null;
                setFile(next);
                if (next && !title) setTitle(next.name.replace(/\.pdf$/i, ""));
              }}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="template-title">Title</Label>
            <Input id="template-title" value={title} onChange={(event) => setTitle(event.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="template-description">Description</Label>
            <Textarea id="template-description" value={description} onChange={(event) => setDescription(event.target.value)} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="template-category">Category</Label>
              <select
                id="template-category"
                value={category}
                onChange={(event) => setCategory(event.target.value)}
                className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
              >
                <option value="onboarding">Onboarding</option>
                <option value="policy">Policy</option>
                <option value="payroll">Payroll</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="template-audience">Target audience</Label>
              <select
                id="template-audience"
                value={targetAudience}
                onChange={(event) => setTargetAudience(event.target.value)}
                className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
              >
                <option value="all">All employees</option>
                <option value="sales">Sales</option>
                <option value="utah">Utah</option>
                <option value="philippines">Philippines</option>
              </select>
            </div>
          </div>
          <label className="flex items-center justify-between rounded-xl border border-border/40 px-3 py-2 text-sm">
            Manager / HR countersignature required
            <Switch checked={requiresCountersign} onCheckedChange={setRequiresCountersign} />
          </label>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            disabled={!file || !title.trim() || saving}
            onClick={async () => {
              if (!file) return;
              setSaving(true);
              try {
                await uploadDocumentTemplate(token, {
                  file,
                  title: title.trim(),
                  description,
                  category,
                  requiresCountersign,
                  targetAudience,
                });
                toast.success("Template uploaded");
                onUploaded();
              } catch (error) {
                toast.error(userErrorMessage(error, "upload this template"));
              } finally {
                setSaving(false);
              }
            }}
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
            Upload
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}


function CountersignDialog({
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

  React.useEffect(() => {
    if (!assignment) {
      setSignature(null);
      setSignerName("");
      setNote("");
      setManagerFields([]);
      setManagerValues({});
      return;
    }
    let cancelled = false;
    getDocumentAssignment(token, assignment._id)
      .then((detail) => {
        if (cancelled || !detail) return;
        const fields = managerFormFields(detail.template.fields).filter((field) => field.type !== "signature");
        const today = todayUsDate();
        const next: Record<string, string> = {};
        for (const field of fields) {
          const haystack = `${field.name} ${field.label}`.toLowerCase();
          if (/date reviewed|date signed/.test(haystack)) next[field.name] = today;
        }
        setManagerFields(fields);
        setManagerValues(next);
      })
      .catch(() => {
        if (!cancelled) setManagerFields([]);
      });
    return () => {
      cancelled = true;
    };
  }, [assignment, token]);

  return (
    <Dialog open={Boolean(assignment)} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] w-[calc(100%-1.5rem)] max-w-4xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Countersign {assignment?.templateTitle}</DialogTitle>
          <DialogDescription>
            Review {assignment?.employeeName}&apos;s signed packet, complete the employer fields, then apply your manager signature.
          </DialogDescription>
        </DialogHeader>
        {assignment && (
          <div className="grid min-w-0 gap-4 lg:grid-cols-2">
            <div className="h-[50vh] min-w-0 overflow-hidden">
              <PdfFrame token={token} assignmentId={assignment._id} kind="signed" title="Signed PDF" />
            </div>
            <div className="min-w-0 space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="countersign-name">Your name</Label>
                <Input id="countersign-name" value={signerName} onChange={(event) => setSignerName(event.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Manager signature</Label>
                <SignaturePad value={signature} onChange={setSignature} trimMargins />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="countersign-note">Note</Label>
                <Textarea id="countersign-note" value={note} onChange={(event) => setNote(event.target.value)} />
              </div>
              {managerFields.length > 0 && (
                <div className="max-h-[40vh] space-y-3 overflow-y-auto rounded-xl border border-border/40 p-3">
                  <p className="text-sm font-semibold">Employer Fields</p>
                  {groupManagerFields(managerFields).map((group) => (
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
                              value={managerValues[field.name] || ""}
                              onChange={(event) => setManagerValues((current) => ({ ...current, [field.name]: event.target.value }))}
                            />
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
            disabled={!assignment || !signature || saving}
            onClick={async () => {
              if (!assignment || !signature) return;
              setSaving(true);
              try {
                await countersignDocumentAssignment(token, assignment._id, {
                  signatureDataUrl: signature,
                  signerName: signerName || undefined,
                  note: note || undefined,
                  values: Object.keys(managerValues).length ? managerValues : undefined,
                });
                toast.success("Document countersigned");
                onDone();
              } catch (error) {
                toast.error(userErrorMessage(error, "countersign this document"));
              } finally {
                setSaving(false);
              }
            }}
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            Apply countersignature
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
