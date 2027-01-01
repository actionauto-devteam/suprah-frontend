"use client";

import * as React from "react";
import { Check, Copy, Loader2, Mail, MessageSquare } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
import { apiClient } from "@/lib/api-client";
import { DEPARTMENTS, deptLabel } from "@/lib/departments";
import { userErrorMessage } from "@/lib/user-error";
import {
  canAssignApprovingManager,
  documentsAuthConfig,
  formatPhoneInput,
  isValidMobilePhone,
  mailtoSigningLink,
  previewOnboardingSms,
  toSmsPhone,
  type DocumentTemplate,
  type SmsSendResult,
} from "@/lib/employee-documents";
import { createDocumentAssignments } from "@/lib/api/employee-documents";
import { listApprovingManagers, type ApprovingManagerOption } from "@/lib/api/onboarding-packet-v2";

interface EmployeeOption {
  _id: string;
  fullName: string;
  email: string;
  phone?: string;
  department?: string;
  role?: string;
}

type AssignTab = "new_hire" | "employee";

export function AssignDocumentDialog({
  open,
  token,
  templates,
  templateId,
  initialTab,
  viewerRole,
  viewerDepartment,
  viewerPayrollAccess,
  onTemplateIdChange,
  onOpenChange,
  onAssigned,
}: {
  open: boolean;
  token: string;
  templates: DocumentTemplate[];
  templateId: string;
  initialTab: AssignTab;
  viewerRole?: string;
  viewerDepartment?: string;
  viewerPayrollAccess?: boolean;
  onTemplateIdChange: (id: string) => void;
  onOpenChange: (open: boolean) => void;
  onAssigned: () => void;
}) {
  const [tab, setTab] = React.useState<AssignTab>(initialTab);
  const [mode, setMode] = React.useState<"employees" | "department" | "location">("employees");
  const [employees, setEmployees] = React.useState<EmployeeOption[]>([]);
  const [selected, setSelected] = React.useState<string[]>([]);
  const [department, setDepartment] = React.useState("");
  const [payrollLocation, setPayrollLocation] = React.useState("Utah");
  const [dueDate, setDueDate] = React.useState("");
  const [note, setNote] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const [query, setQuery] = React.useState("");

  const [recipientName, setRecipientName] = React.useState("");
  const [recipientPhone, setRecipientPhone] = React.useState("");
  const [recipientEmail, setRecipientEmail] = React.useState("");
  const [selectedTemplates, setSelectedTemplates] = React.useState<string[]>([]);
  const [requireCountersign, setRequireCountersign] = React.useState(false);
  const [approvingManagerId, setApprovingManagerId] = React.useState("");
  const [approvingManagers, setApprovingManagers] = React.useState<ApprovingManagerOption[]>([]);
  const canPickManager = canAssignApprovingManager(viewerRole, viewerDepartment, viewerPayrollAccess);
  const [customSmsMessage, setCustomSmsMessage] = React.useState("");
  const [sendSms, setSendSms] = React.useState(true);
  const [sendEmail, setSendEmail] = React.useState(false);
  const [expiresInDays, setExpiresInDays] = React.useState("14");

  const [alsoTextEmployee, setAlsoTextEmployee] = React.useState(false);
  const [employeePhone, setEmployeePhone] = React.useState("");
  const [employeeSmsMessage, setEmployeeSmsMessage] = React.useState("");

  const [result, setResult] = React.useState<{
    signingUrl?: string;
    smsResult: SmsSendResult;
    emailResult?: { sent: boolean; status: string; error?: string; toEmail?: string };
    recipientLabel: string;
    recipientEmail?: string;
  } | null>(null);
  const [copied, setCopied] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    setTab(initialTab);
    setResult(null);
    setCopied(false);
    const initialIds = templateId ? [templateId] : templates[0]?._id ? [templates[0]._id] : [];
    setSelectedTemplates(initialIds);
    setRequireCountersign(
      templates.some(
        (template) =>
          initialIds.includes(template._id) &&
          (template.requiresCountersign || template.fields.some((field) => field.role === "manager")),
      ),
    );
    apiClient
      .get("/api/crm/users?limit=200&status=active", documentsAuthConfig(token))
      .then((res) => {
        const data = res.data?.data || res.data;
        setEmployees(data?.users || []);
      })
      .catch(() => setEmployees([]));
    if (canPickManager) {
      listApprovingManagers(token)
        .then(setApprovingManagers)
        .catch(() => setApprovingManagers([]));
    } else {
      setApprovingManagers([]);
    }
  }, [open, token, initialTab, templateId, templates, canPickManager]);

  React.useEffect(() => {
    if (open) return;
    setMode("employees");
    setSelected([]);
    setDepartment("");
    setPayrollLocation("Utah");
    setDueDate("");
    setNote("");
    setQuery("");
    setRecipientName("");
    setRecipientPhone("");
    setRecipientEmail("");
    setRequireCountersign(false);
    setApprovingManagerId("");
    setCustomSmsMessage("");
    setSendSms(true);
    setSendEmail(false);
    setExpiresInDays("14");
    setAlsoTextEmployee(false);
    setEmployeePhone("");
    setEmployeeSmsMessage("");
    setResult(null);
    setCopied(false);
  }, [open]);

  const filtered = employees.filter((employee) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return employee.fullName.toLowerCase().includes(q) || employee.email.toLowerCase().includes(q);
  });

  const smsPreview = previewOnboardingSms({
    recipientName: tab === "new_hire" ? recipientName : employees.find((item) => item._id === selected[0])?.fullName,
    customMessage: tab === "new_hire" ? customSmsMessage : employeeSmsMessage,
  });

  const copyLink = async (url?: string) => {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      toast.success("Signing link copied");
    } catch {
      toast.error("Could not copy the signing link");
    }
  };

  const submitNewHire = async () => {
    if (!recipientName.trim()) {
      toast.error("Enter the new hire's full name");
      return;
    }
    if (sendSms && !isValidMobilePhone(recipientPhone)) {
      toast.error("Enter a valid mobile phone number");
      return;
    }
    if (!sendSms && recipientPhone.trim() && !isValidMobilePhone(recipientPhone)) {
      toast.error("Enter a valid mobile phone number, or leave it blank");
      return;
    }
    if (!sendSms && !sendEmail && !recipientPhone.trim() && !recipientEmail.trim()) {
      toast.error("Add a mobile phone or an email address");
      return;
    }
    if (selectedTemplates.length === 0) {
      toast.error("Choose at least one onboarding document");
      return;
    }
    if (canPickManager && requireCountersign && !approvingManagerId) {
      toast.error("Choose the manager who will approve this packet");
      return;
    }
    if (sendEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipientEmail.trim())) {
      toast.error("Enter a valid email address before sending");
      return;
    }
    setSaving(true);
    try {
      const created = await createDocumentAssignments(token, {
        recipientType: "external_new_hire",
        recipientName: recipientName.trim(),
        recipientPhone: recipientPhone.trim() ? toSmsPhone(recipientPhone) : "",
        recipientEmail: recipientEmail.trim() || undefined,
        templateIds: selectedTemplates,
        dueDate: dueDate || undefined,
        requireCountersign,
        requiresCountersign: requireCountersign,
        approvingManagerId: canPickManager && approvingManagerId ? approvingManagerId : undefined,
        sendSms,
        sendEmail,
        customSmsMessage: customSmsMessage.trim() || undefined,
        expiresInDays: expiresInDays ? Number(expiresInDays) : undefined,
      });
      setResult({
        signingUrl: created.signingUrl,
        smsResult: created.smsResult,
        emailResult: created.emailResult,
        recipientLabel: recipientName.trim(),
        recipientEmail: recipientEmail.trim() || undefined,
      });
      if (created.smsResult.status === "sent") toast.success("Onboarding text sent");
      else if (created.smsResult.status === "failed") toast.error(created.smsResult.error || "SMS failed to send");
      if (sendEmail && created.emailResult?.status === "sent") toast.success("Onboarding email sent");
      else if (sendEmail && created.emailResult?.status === "failed") toast.error(created.emailResult.error || "Email failed to send");
      else if (!sendSms && !sendEmail) toast.success("Signing link created");
      onAssigned();
    } catch (error) {
      toast.error(userErrorMessage(error, "text these onboarding documents"));
    } finally {
      setSaving(false);
    }
  };

  const submitEmployee = async () => {
    if (!templateId) return;
    if (alsoTextEmployee && selected.length === 1 && !isValidMobilePhone(employeePhone)) {
      toast.error("Enter a valid mobile phone number to send the text");
      return;
    }
    if (canPickManager && requireCountersign && !approvingManagerId) {
      toast.error("Choose the manager who will approve this packet");
      return;
    }
    setSaving(true);
    try {
      const created = await createDocumentAssignments(token, {
        templateId,
        employeeIds: mode === "employees" ? selected : undefined,
        department: mode === "department" ? department : undefined,
        payrollLocation: mode === "location" ? payrollLocation : undefined,
        dueDate: dueDate || undefined,
        note: note || undefined,
        sendSms: alsoTextEmployee || undefined,
        recipientPhone: alsoTextEmployee && employeePhone ? toSmsPhone(employeePhone) : undefined,
        customSmsMessage: alsoTextEmployee ? employeeSmsMessage.trim() || undefined : undefined,
        requireCountersign,
        requiresCountersign: requireCountersign,
        approvingManagerId: canPickManager && approvingManagerId ? approvingManagerId : undefined,
      });
      if (alsoTextEmployee) {
        setResult({
          signingUrl: created.signingUrl,
          smsResult: created.smsResult,
          recipientLabel: employees.find((item) => item._id === selected[0])?.fullName || "Employee",
          recipientEmail: employees.find((item) => item._id === selected[0])?.email,
        });
        if (created.smsResult.status === "sent") toast.success("Signing link texted");
        else if (created.smsResult.status === "failed") toast.error(created.smsResult.error || "SMS failed to send");
        else toast.success(`Assigned to ${created.createdCount} employee${created.createdCount === 1 ? "" : "s"}`);
        onAssigned();
      } else {
        toast.success(`Assigned to ${created.createdCount} employee${created.createdCount === 1 ? "" : "s"}`);
        onAssigned();
        onOpenChange(false);
      }
    } catch (error) {
      toast.error(userErrorMessage(error, "assign this document"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{tab === "new_hire" ? "Send Onboarding Docs" : "Assign Document"}</DialogTitle>
          <DialogDescription>
            {tab === "new_hire"
              ? "Create a signing link for a new hire. You can text it, email it from Suprah, or copy it."
              : "Send a packet to specific people or a whole group."}
          </DialogDescription>
        </DialogHeader>

        {result ? (
          <div className="space-y-3">
            <div
              className={`rounded-xl border px-3 py-3 text-sm ${
                result.smsResult.status === "failed"
                  ? "border-rose-500/30 bg-rose-500/10 text-rose-700"
                  : result.smsResult.status === "sent"
                    ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700"
                    : "border-border/40 bg-muted/20"
              }`}
            >
              {result.smsResult.status === "sent" && (
                <p>
                  Text sent to {result.recipientLabel}
                  {result.smsResult.toPhone ? ` at ${formatPhoneInput(result.smsResult.toPhone)}` : ""}.
                </p>
              )}
              {result.smsResult.status === "failed" && (
                <p>SMS failed{result.smsResult.error ? `: ${result.smsResult.error}` : "."} You can still copy the signing link.</p>
              )}
              {result.smsResult.status === "not_sent" && (
                <p>Signing link created for {result.recipientLabel}. SMS was not sent.</p>
              )}
              {result.emailResult?.status === "sent" && (
                <p>Email sent{result.emailResult.toEmail ? ` to ${result.emailResult.toEmail}` : ""}.</p>
              )}
              {result.emailResult?.status === "failed" && (
                <p>Email failed{result.emailResult.error ? `: ${result.emailResult.error}` : "."} You can still copy the signing link or open it in your mail app.</p>
              )}
            </div>
            {result.signingUrl && (
              <div className="space-y-1.5">
                <Label>Signing link</Label>
                <div className="flex gap-2">
                  <Input readOnly value={result.signingUrl} className="text-xs" />
                  <Button type="button" variant="outline" className="shrink-0 gap-1.5" onClick={() => copyLink(result.signingUrl)}>
                    {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                    Copy Signing Link
                  </Button>
                </div>
                <Button type="button" variant="outline" className="w-full gap-1.5" asChild>
                  <a
                    href={mailtoSigningLink({
                      email: result.recipientEmail,
                      recipientName: result.recipientLabel,
                      signingUrl: result.signingUrl,
                    })}
                  >
                    <Mail className="h-4 w-4" />
                    Email Signing Link
                  </a>
                </Button>
              </div>
            )}
            <DialogFooter>
              <Button onClick={() => onOpenChange(false)}>Done</Button>
            </DialogFooter>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-1 rounded-xl bg-muted/40 p-1">
              <button
                type="button"
                onClick={() => setTab("new_hire")}
                className={`h-9 rounded-lg text-xs font-semibold ${
                  tab === "new_hire" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground"
                }`}
              >
                New Hire Link
              </button>
              <button
                type="button"
                onClick={() => setTab("employee")}
                className={`h-9 rounded-lg text-xs font-semibold ${
                  tab === "employee" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground"
                }`}
              >
                Existing Employee
              </button>
            </div>

            {tab === "new_hire" ? (
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <Label htmlFor="new-hire-name">New hire full name</Label>
                  <Input
                    id="new-hire-name"
                    value={recipientName}
                    onChange={(event) => setRecipientName(event.target.value)}
                    placeholder="Jane Doe"
                  />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="new-hire-phone">{sendSms ? "Mobile phone" : "Mobile phone (optional)"}</Label>
                    <Input
                      id="new-hire-phone"
                      inputMode="tel"
                      value={recipientPhone}
                      onChange={(event) => setRecipientPhone(formatPhoneInput(event.target.value))}
                      placeholder="(801) 555-0100"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="new-hire-email">{sendEmail ? "Email" : "Email (optional)"}</Label>
                    <Input
                      id="new-hire-email"
                      type="email"
                      value={recipientEmail}
                      onChange={(event) => setRecipientEmail(event.target.value)}
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label>Onboarding documents</Label>
                  <div className="max-h-40 space-y-1 overflow-y-auto rounded-xl border border-border/40 p-2">
                    {templates.map((template) => {
                      const checked = selectedTemplates.includes(template._id);
                      return (
                        <label key={template._id} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-muted/40">
                          <Checkbox
                            checked={checked}
                            onCheckedChange={(value) => {
                              setSelectedTemplates((current) => {
                                const next = value ? [...current, template._id] : current.filter((id) => id !== template._id);
                                setRequireCountersign(
                                  templates.some(
                                    (item) =>
                                      next.includes(item._id) &&
                                      (item.requiresCountersign || item.fields.some((field) => field.role === "manager")),
                                  ),
                                );
                                return next;
                              });
                            }}
                          />
                          <span className="min-w-0 truncate">{template.title}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="new-hire-due">Due date (optional)</Label>
                    <Input id="new-hire-due" type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="new-hire-expires">Link expires in (days)</Label>
                    <Input
                      id="new-hire-expires"
                      type="number"
                      min={1}
                      value={expiresInDays}
                      onChange={(event) => setExpiresInDays(event.target.value)}
                    />
                  </div>
                </div>
                <label className="flex items-center justify-between rounded-xl border border-border/40 px-3 py-2 text-sm">
                  Require Manager Approval
                  <Switch checked={requireCountersign} onCheckedChange={setRequireCountersign} />
                </label>
                {canPickManager && requireCountersign && (
                  <div className="space-y-1.5">
                    <Label htmlFor="approving-manager">Manager who will approve</Label>
                    <select
                      id="approving-manager"
                      value={approvingManagerId}
                      onChange={(event) => setApprovingManagerId(event.target.value)}
                      className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
                    >
                      <option value="">Choose a manager</option>
                      {(approvingManagers.length > 0
                        ? approvingManagers
                        : employees
                            .filter((employee) => !employee.role || ["admin", "manager"].includes(employee.role))
                            .map((employee) => ({ id: employee._id, name: employee.fullName, hasPhone: Boolean(employee.phone) }))
                      ).map((manager) => (
                          <option key={manager.id} value={manager.id}>
                            {manager.name}
                            {manager.hasPhone ? "" : " (no phone on file)"}
                          </option>
                        ))}
                    </select>
                  </div>
                )}
                <div className="space-y-1.5">
                  <Label htmlFor="new-hire-sms">Custom SMS message (optional)</Label>
                  <Textarea
                    id="new-hire-sms"
                    value={customSmsMessage}
                    onChange={(event) => setCustomSmsMessage(event.target.value)}
                    placeholder="Leave blank to use the default onboarding text"
                  />
                  <p className="rounded-lg bg-muted/30 px-3 py-2 text-[11px] text-muted-foreground">Preview: {smsPreview}</p>
                </div>
                <label className="flex items-center justify-between rounded-xl border border-border/40 px-3 py-2 text-sm">
                  Send SMS immediately
                  <Switch checked={sendSms} onCheckedChange={setSendSms} />
                </label>
                <label className="flex items-center justify-between rounded-xl border border-border/40 px-3 py-2 text-sm">
                  Send email from Suprah
                  <Switch checked={sendEmail} onCheckedChange={setSendEmail} />
                </label>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <Label htmlFor="assign-template">Template</Label>
                  <select
                    id="assign-template"
                    value={templateId}
                    onChange={(event) => onTemplateIdChange(event.target.value)}
                    className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
                  >
                    <option value="">Choose a template</option>
                    {templates.map((template) => (
                      <option key={template._id} value={template._id}>
                        {template.title}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex gap-1">
                  {(["employees", "department", "location"] as const).map((item) => (
                    <button
                      key={item}
                      type="button"
                      onClick={() => setMode(item)}
                      className={`h-8 rounded-full px-3 text-[11px] font-semibold capitalize ${
                        mode === item ? "bg-emerald-500/10 text-emerald-600" : "text-muted-foreground hover:bg-muted/50"
                      }`}
                    >
                      {item}
                    </button>
                  ))}
                </div>
                {mode === "employees" && (
                  <div className="space-y-2">
                    <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search employees" />
                    <div className="max-h-48 space-y-1 overflow-y-auto rounded-xl border border-border/40 p-2">
                      {filtered.map((employee) => {
                        const checked = selected.includes(employee._id);
                        return (
                          <label key={employee._id} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-muted/40">
                            <Checkbox
                              checked={checked}
                              onCheckedChange={(value) => {
                                setSelected((current) =>
                                  value ? [...current, employee._id] : current.filter((id) => id !== employee._id),
                                );
                                if (value && employee.phone && !employeePhone) setEmployeePhone(formatPhoneInput(employee.phone));
                              }}
                            />
                            <span className="min-w-0 truncate">
                              {employee.fullName}
                              <span className="text-muted-foreground"> · {employee.email}</span>
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}
                {mode === "department" && (
                  <select
                    value={department}
                    onChange={(event) => setDepartment(event.target.value)}
                    className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
                  >
                    <option value="">Choose a department</option>
                    {DEPARTMENTS.map((item) => (
                      <option key={item.key} value={item.key}>
                        {deptLabel(item.key)}
                      </option>
                    ))}
                  </select>
                )}
                {mode === "location" && (
                  <select
                    value={payrollLocation}
                    onChange={(event) => setPayrollLocation(event.target.value)}
                    className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
                  >
                    <option value="Utah">Utah</option>
                    <option value="Philippines">Philippines</option>
                  </select>
                )}
                <label className="flex items-center justify-between rounded-xl border border-border/40 px-3 py-2 text-sm">
                  Require Manager Approval
                  <Switch checked={requireCountersign} onCheckedChange={setRequireCountersign} />
                </label>
                {canPickManager && requireCountersign && (
                  <div className="space-y-1.5">
                    <Label htmlFor="assign-approving-manager">Manager who will approve</Label>
                    <select
                      id="assign-approving-manager"
                      value={approvingManagerId}
                      onChange={(event) => setApprovingManagerId(event.target.value)}
                      className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
                    >
                      <option value="">Choose a manager</option>
                      {(approvingManagers.length > 0
                        ? approvingManagers
                        : employees
                            .filter((employee) => !employee.role || ["admin", "manager"].includes(employee.role))
                            .map((employee) => ({ id: employee._id, name: employee.fullName, hasPhone: Boolean(employee.phone) }))
                      ).map((manager) => (
                          <option key={manager.id} value={manager.id}>
                            {manager.name}
                            {manager.hasPhone ? "" : " (no phone on file)"}
                          </option>
                        ))}
                    </select>
                  </div>
                )}
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="assign-due">Due date</Label>
                    <Input id="assign-due" type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="assign-note">Note</Label>
                    <Input id="assign-note" value={note} onChange={(event) => setNote(event.target.value)} placeholder="Optional" />
                  </div>
                </div>
                <label className="flex items-center justify-between rounded-xl border border-border/40 px-3 py-2 text-sm">
                  Also text them the signing link via SMS
                  <Switch
                    checked={alsoTextEmployee}
                    onCheckedChange={(value) => {
                      setAlsoTextEmployee(value);
                      if (value && selected.length === 1) {
                        const employee = employees.find((item) => item._id === selected[0]);
                        if (employee?.phone) setEmployeePhone(formatPhoneInput(employee.phone));
                      }
                    }}
                  />
                </label>
                {alsoTextEmployee && (
                  <div className="space-y-3">
                    {selected.length !== 1 || mode !== "employees" ? (
                      <p className="text-xs text-muted-foreground">Select one employee to text a signing link.</p>
                    ) : (
                      <>
                        <div className="space-y-1.5">
                          <Label htmlFor="employee-sms-phone">Mobile phone</Label>
                          <Input
                            id="employee-sms-phone"
                            inputMode="tel"
                            value={employeePhone}
                            onChange={(event) => setEmployeePhone(formatPhoneInput(event.target.value))}
                            placeholder="(801) 555-0100"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor="employee-sms-message">Custom SMS message (optional)</Label>
                          <Textarea
                            id="employee-sms-message"
                            value={employeeSmsMessage}
                            onChange={(event) => setEmployeeSmsMessage(event.target.value)}
                          />
                          <p className="rounded-lg bg-muted/30 px-3 py-2 text-[11px] text-muted-foreground">Preview: {smsPreview}</p>
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>
            )}

            <DialogFooter>
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              {tab === "new_hire" ? (
                <Button disabled={saving} onClick={submitNewHire}>
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <MessageSquare className="h-4 w-4" />}
                  {sendEmail && sendSms ? "Send Text and Email" : sendEmail ? "Send Email" : sendSms ? "Send Text" : "Create Link"}
                </Button>
              ) : (
                <Button
                  disabled={
                    !templateId ||
                    saving ||
                    (mode === "employees" && selected.length === 0) ||
                    (mode === "department" && !department) ||
                    (alsoTextEmployee && (mode !== "employees" || selected.length !== 1))
                  }
                  onClick={submitEmployee}
                >
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  Assign
                </Button>
              )}
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
