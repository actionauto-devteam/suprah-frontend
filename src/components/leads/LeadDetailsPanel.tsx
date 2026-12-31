"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { Layers, Pencil, Save, ScanBarcode } from "lucide-react";
import { ContactDetailsPanel } from "@/components/conversation-workspace/ContactDetailsPanel";
import { LeadOverview } from "./LeadOverview";
import { resolveCustomerEmail } from "@/components/conversation-workspace/customer-email";
import {
  leadDetailSections,
  leadQuickActions,
  leadToWorkspaceContact,
} from "@/components/conversation-workspace/adapters/lead-inbox-adapter";
import type { WorkspaceActivityItem } from "@/components/conversation-workspace/workspace-types";
import { useCustomerTimeline, type CustomerTimelineItem } from "@/hooks/useCustomerTimeline";
import { LEAD_STATUS_SELECT_OPTIONS, NOT_A_LEAD_STATUS } from "@/lib/leadStatus";
import { apiClient } from "@/lib/api-client";
import { useAuth } from "@/providers/AuthProvider";
import { AiAgentTasksSection } from "./AiAgentTasksSection";
import { VehicleOfInterestCard } from "./VehicleOfInterestCard";
import { DriverLicenseScanDialog, type LicenseAppliedValues } from "./DriverLicenseScanDialog";
import { EditLeadDialog } from "./EditLeadDialog";
import { CustomerRecordLink } from "./CustomerRecordLink";
import { LeadHandlersCard } from "./LeadHandlersCard";
import { StartDealButton } from "./StartDealButton";
import type { PickedLead } from "./LeadSearchPicker";
import { getPossibleDuplicates, type PossibleDuplicateLead } from "@/lib/api/leadIntake";
import { LeadShippingCard } from "@/components/transportation/LeadShippingCard";
import { toast } from "@/lib/readable-toast";
import { userErrorMessage } from "@/lib/user-error";

const TestDriveAgreementCard = dynamic(() => import("./TestDriveAgreementCard"), { ssr: false });

function timelineItemKind(item: CustomerTimelineItem): WorkspaceActivityItem["kind"] {
  if (item.id.endsWith(":created") && item.id.startsWith("lead:")) return "inquiry";
  switch (item.channel) {
    case "note":
      return "note";
    case "call":
      return "call";
    case "sms":
      return "sms";
    case "email":
      return "email";
    case "webchat":
      return "webchat";
    case "appointment":
      return "status";
    default:
      return "communication";
  }
}

function activityActor(item: CustomerTimelineItem): string | undefined {
  if (item.direction === "inbound") {
    const answeredBy = item.metadata?.answeredBy;
    return typeof answeredBy === "string" && answeredBy ? `Answered by ${answeredBy}` : undefined;
  }
  const actor = typeof item.actor === "string" ? item.actor.trim() : "";
  if (!actor || actor === "System") return undefined;
  return `By ${actor}`;
}

const EMAIL_SENDER_WINDOW_MS = 5 * 60_000;

export function toWorkspaceActivities(items: CustomerTimelineItem[]): WorkspaceActivityItem[] {
  const senders = items.filter((item) => item.id.startsWith("handling-email:"));
  const usedSenders = new Set<string>();
  const emailLabels = new Map<string, string | undefined>();
  for (const item of items) {
    if (!item.id.startsWith("central-email:") || item.direction !== "outbound") continue;
    const sentAt = new Date(item.occurredAt).getTime();
    let match: CustomerTimelineItem | null = null;
    let matchGap = Infinity;
    for (const sender of senders) {
      if (usedSenders.has(sender.id)) continue;
      const gap = Math.abs(new Date(sender.occurredAt).getTime() - sentAt);
      if (gap <= EMAIL_SENDER_WINDOW_MS && gap < matchGap) {
        match = sender;
        matchGap = gap;
      }
    }
    if (match) usedSenders.add(match.id);
    emailLabels.set(item.id, match?.actor ? `By ${match.actor}` : undefined);
  }
  return items
    .filter((item) => !usedSenders.has(item.id))
    .map((item) => ({
      id: item.id,
      kind: timelineItemKind(item),
      title: item.title,
      description: item.body,
      createdAt: item.occurredAt,
      actorLabel: emailLabels.has(item.id) ? emailLabels.get(item.id) : activityActor(item),
      metadata: item.metadata as WorkspaceActivityItem["metadata"],
    }));
}

interface LeadDetailsUpdate {
  firstName?: string;
  lastName?: string;
  email?: string;
  phone?: string;
  address?: string;
  tags?: string[];
  source?: string;
  location?: string;
  opportunityValue?: number | null;
  vehicleId?: string;
  vehicle?: {
    year?: string;
    make?: string;
    model?: string;
  };
}

interface LeadDetailsPanelProps {
  lead: any;
  sourceEmail: string;
  onClose: () => void;
  onStatusChange: (status: string) => void;
  onAppointment: () => void;
  onRequestPayment: () => void;
  onOpenDialer?: () => void;
  onCalculateQuote: () => void;
  onAddNote: (note: string) => void | Promise<void>;
  onUpdateDetails: (changes: LeadDetailsUpdate) => void | Promise<void>;
  onAssign?: (userId: string | null) => void | Promise<void>;
  onOnlineRep?: (userId: string | null) => Promise<void>;
  onSplit?: (userId: string | null) => Promise<void>;
  canManageSplit?: boolean;
  composerBeside?: boolean;
  onMerge?: (initialOther?: PickedLead) => void;
  autoOpenTestDriveAgreement?: boolean;
  onAutoOpenTestDriveAgreement?: () => void;
}

const STATUS_OPTIONS = LEAD_STATUS_SELECT_OPTIONS;

const fieldClass =
  "h-9 w-full min-w-0 rounded-md border bg-(--input-bg) px-2.5 text-xs outline-none focus:border-emerald-500/60";

type LeadChangeDates = {
  statusHistory?: Array<{ changedAt?: string | Date | null }> | null;
  lastInquiryAt?: string | Date | null;
  followUp?: { lastCustomerActivityAt?: string | Date | null; lastRepResponseAt?: string | Date | null } | null;
};

function summaryIsStale(lead: LeadChangeDates | null | undefined, generatedAt: unknown): boolean {
  const written = new Date(String(generatedAt || "")).getTime();
  if (!generatedAt || Number.isNaN(written)) return false;
  const changes = [
    ...(Array.isArray(lead?.statusHistory) ? lead.statusHistory.map((entry) => entry?.changedAt) : []),
    lead?.lastInquiryAt,
    lead?.followUp?.lastCustomerActivityAt,
    lead?.followUp?.lastRepResponseAt,
  ];
  return changes.some((value) => {
    const time = new Date(String(value || "")).getTime();
    return !Number.isNaN(time) && time > written + 60_000;
  });
}

export function LeadDetailsPanel({
  lead,
  sourceEmail,
  onClose,
  onStatusChange,
  onAppointment,
  onRequestPayment,
  onOpenDialer,
  onCalculateQuote,
  onAddNote,
  onUpdateDetails,
  onAssign,
  onOnlineRep,
  onSplit,
  canManageSplit,
  composerBeside = false,
  onMerge,
  autoOpenTestDriveAgreement = false,
  onAutoOpenTestDriveAgreement,
}: LeadDetailsPanelProps) {
  const { getToken } = useAuth();
  const [noteIntent, setNoteIntent] = React.useState(0);
  const [editingContact, setEditingContact] = React.useState(false);
  const [editingLead, setEditingLead] = React.useState(false);
  const [vehicleLocations, setVehicleLocations] = React.useState<string[]>([]);

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const token = await getToken();
        const res = await apiClient.get("/api/vehicles/filters", {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = res.data?.data || res.data;
        if (!cancelled && Array.isArray(data?.locations)) {
          setVehicleLocations(data.locations);
        }
      } catch {}
    })();
    return () => {
      cancelled = true;
    };
  }, [getToken]);
  const [savingContact, setSavingContact] = React.useState(false);
  const [savingLead, setSavingLead] = React.useState(false);
  const [summaryLoading, setSummaryLoading] = React.useState(false);
  const [summaryOverride, setSummaryOverride] = React.useState<{
    summary: string;
    generatedAt: string | null;
  } | null>(null);

  React.useEffect(() => {
    setSummaryOverride(null);
  }, [lead?._id]);

  const handleRegenerateSummary = React.useCallback(async () => {
    if (!lead?._id) return;
    setSummaryLoading(true);
    try {
      const t = await getToken();
      const res = await apiClient.post(
        `/api/leads/${lead._id}/ai-summary/regenerate`,
        {},
        { headers: { Authorization: `Bearer ${t}` } },
      );
      const data = res.data?.data || res.data;
      if (data?.summary) {
        setSummaryOverride({ summary: data.summary, generatedAt: data.generatedAt || null });
      }
    } catch (error) {
      console.error("Failed to regenerate AI summary:", error);
      const message = userErrorMessage(error, "make a new AI summary");
      if (message) toast.error(message);
    } finally {
      setSummaryLoading(false);
    }
  }, [lead?._id, getToken]);

  const initialContact = React.useMemo(
    () => ({
      firstName: lead?.firstName || "",
      lastName: lead?.lastName || "",
      email: resolveCustomerEmail(lead),
      phone: lead?.phone || "",
      address: lead?.address || "",
      tags: (lead?.tags || lead?.labels || []).join(", "),
    }),
    [lead],
  );

  const initialLeadInfo = React.useMemo(
    () => ({
      source: lead?.source || sourceEmail || "",
      location: lead?.location || "",
      opportunityValue:
        lead?.opportunityValue === undefined || lead?.opportunityValue === null
          ? ""
          : String(lead.opportunityValue),
      vehicleYear: lead?.vehicle?.year || "",
      vehicleMake: lead?.vehicle?.make || "",
      vehicleModel: lead?.vehicle?.model || "",
    }),
    [lead, sourceEmail],
  );

  const [contactDraft, setContactDraft] = React.useState(initialContact);
  const [leadDraft, setLeadDraft] = React.useState(initialLeadInfo);
  const [scanOpen, setScanOpen] = React.useState(false);
  const [scanApplied, setScanApplied] = React.useState(false);
  const scanLeadRef = React.useRef<string | null>(null);
  const leadId = lead?._id ? String(lead._id) : null;
  const [editLeadId, setEditLeadId] = React.useState<string | null>(null);
  const editOpen = Boolean(leadId) && editLeadId === leadId;
  const editInitial = React.useMemo(() => ({ ...initialContact, ...initialLeadInfo }), [initialContact, initialLeadInfo]);
  const setEditOpen = (open: boolean) => {
    const id = leadId;
    setEditLeadId((current) => (open ? id : current === id ? null : current));
  };
  const [duplicates, setDuplicates] = React.useState<{ leadId: string; matches: PossibleDuplicateLead[] } | null>(null);
  const duplicateCheckKey = leadId && onMerge
    ? [leadId, lead?.updatedAt || "", lead?.phone || "", lead?.email || "", lead?.status || ""].join("|")
    : "";

  React.useEffect(() => {
    if (!duplicateCheckKey || !leadId) return;
    let cancelled = false;
    getPossibleDuplicates(leadId)
      .then((matches) => {
        if (!cancelled) setDuplicates({ leadId, matches });
      })
      .catch(() => {
        if (!cancelled) setDuplicates({ leadId, matches: [] });
      });
    return () => {
      cancelled = true;
    };
  }, [duplicateCheckKey, leadId]);

  const possibleDuplicates = onMerge && duplicates?.leadId === leadId ? duplicates.matches : [];

  React.useEffect(() => {
    setContactDraft(initialContact);
    setLeadDraft(initialLeadInfo);
    setEditingContact(false);
    setEditingLead(false);
    setScanOpen(false);
    setScanApplied(false);
    scanLeadRef.current = null;
  }, [lead?._id, initialContact, initialLeadInfo]);

  const openLicenseScanner = () => {
    if (!leadId) return;
    scanLeadRef.current = leadId;
    setScanOpen(true);
  };

  const applyLicenseScan = (values: LicenseAppliedValues) => {
    if (!scanLeadRef.current || scanLeadRef.current !== leadId) return;
    setContactDraft((current) => ({ ...current, ...values }));
    setScanApplied(true);
  };

  const phone = String(lead?.phone || "").trim();
  const dialablePhone = phone.replace(/[^\d+]/g, "");
  const contact = React.useMemo(() => leadToWorkspaceContact(lead), [lead]);
  const details = React.useMemo(
    () => leadDetailSections(lead, sourceEmail).filter((section) => section.id !== "team"),
    [lead, sourceEmail],
  );
  const pickVehicle = React.useCallback(
    async (vehicleId: string) => {
      await onUpdateDetails({ vehicleId });
    },
    [onUpdateDetails],
  );
  const assignFromOverview = React.useMemo(
    () => (onAssign ? async (userId: string | null) => { await onAssign(userId); } : undefined),
    [onAssign],
  );

  const { items: timelineItems } = useCustomerTimeline(lead?._id);

  const activities = React.useMemo(
    () => toWorkspaceActivities(timelineItems),
    [timelineItems],
  );

  const actions = React.useMemo(
    () =>
      leadQuickActions({
        onCall: () => {
          if (dialablePhone) onOpenDialer?.();
        },
        onPayment: onRequestPayment,
        onAppointment,
        onQuote: onCalculateQuote,
        onNote: () => setNoteIntent((value) => value + 1),
        hasPhone: Boolean(dialablePhone),
      }).filter((action) => !composerBeside || (action.id !== "appointment" && action.id !== "note")),
    [dialablePhone, onOpenDialer, onAppointment, onCalculateQuote, onRequestPayment, composerBeside],
  );

  const saveContact = async () => {
    if (!contactDraft.firstName.trim()) return;
    setSavingContact(true);
    try {
      await onUpdateDetails({
        firstName: contactDraft.firstName.trim(),
        lastName: contactDraft.lastName.trim(),
        email: contactDraft.email.trim(),
        phone: contactDraft.phone.trim(),
        address: contactDraft.address.trim(),
        tags: contactDraft.tags
          .split(",")
          .map((tag: string) => tag.trim())
          .filter(Boolean),
      });
      setEditingContact(false);
      setScanApplied(false);
    } catch {
      setEditingContact(true);
    } finally {
      setSavingContact(false);
    }
  };

  const saveLeadInformation = async () => {
    setSavingLead(true);
    try {
      const rawValue = leadDraft.opportunityValue.trim();
      const parsedValue = rawValue === "" ? null : Number(rawValue);
      if (parsedValue !== null && (!Number.isFinite(parsedValue) || parsedValue < 0)) {
        throw new Error("Opportunity value must be zero or greater");
      }

      await onUpdateDetails({
        source: leadDraft.source.trim(),
        location: leadDraft.location.trim(),
        opportunityValue: parsedValue,
        vehicle: {
          year: leadDraft.vehicleYear.trim(),
          make: leadDraft.vehicleMake.trim(),
          model: leadDraft.vehicleModel.trim(),
        },
      });
      setEditingLead(false);
    } finally {
      setSavingLead(false);
    }
  };

  const editAction = leadId ? (
    <>
      <button
        type="button"
        onClick={() => setEditOpen(true)}
        className="ss4-pill-btn inline-flex h-9 items-center gap-1.5 px-3 text-xs font-semibold max-lg:h-11"
        aria-label="Edit lead"
        title="Edit lead"
        data-testid="lead-edit-button"
      >
        <Pencil className="h-3.5 w-3.5" />
        Edit
      </button>
      <EditLeadDialog
        key={leadId}
        open={editOpen}
        onOpenChange={setEditOpen}
        initial={editInitial}
        locations={vehicleLocations}
        onSave={onUpdateDetails}
      />
    </>
  ) : null;

  return (
    <ContactDetailsPanel
      contact={contact}
      contactTypeLabel=""
      scrollWholePanel
      headerAction={editAction}
      summary={
        summaryOverride?.summary ||
        lead?.aiSummary ||
        `This lead submitted an inquiry about ${[
          lead?.vehicle?.year,
          lead?.vehicle?.make,
          lead?.vehicle?.model,
        ]
          .filter(Boolean)
          .join(" ") || "a vehicle"}. Review the conversation and follow up with the next best action.`
      }
      summaryUpdatedAt={summaryOverride?.generatedAt || lead?.aiSummaryGeneratedAt}
      summaryLoading={summaryLoading}
      summaryStale={summaryIsStale(lead, summaryOverride?.generatedAt || lead?.aiSummaryGeneratedAt)}
      onRegenerateSummary={handleRegenerateSummary}
      belowSummary={<AiAgentTasksSection key={`${lead?._id || ""}:${lead?.status || ""}`} leadId={lead?._id} />}
      summaryInScroll
      overview={
        <>
          <LeadOverview
            key={`overview-${String(lead?._id || "")}`}
            lead={lead}
            statusOptions={STATUS_OPTIONS}
            onStatusChange={onStatusChange}
            onAssign={assignFromOverview}
            onOnlineRep={onOnlineRep}
            onSplit={onSplit}
            canManageSplit={canManageSplit}
            onPickVehicle={pickVehicle}
          />
          {onMerge && possibleDuplicates.length > 0 ? (
            <div className="mt-2 flex flex-wrap gap-1.5" data-testid="possible-duplicate-chips">
              {possibleDuplicates.slice(0, 3).map((match) => (
                <button
                  key={match.id}
                  type="button"
                  onClick={() => onMerge({ _id: match.id, name: match.name, status: match.status })}
                  title={`Merge ${match.name} into this card`}
                  className="inline-flex min-h-8 max-w-full items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-900 transition hover:bg-amber-100 dark:border-amber-500/40 dark:bg-amber-950/30 dark:text-amber-200 max-lg:min-h-10"
                  data-testid="possible-duplicate-chip"
                >
                  <Layers className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">
                    Possible duplicate: {match.name}
                    {match.assignedRepName ? ` · ${match.assignedRepName}` : ""}
                  </span>
                </button>
              ))}
            </div>
          ) : null}
          {lead?._id && lead?.status !== NOT_A_LEAD_STATUS ? (
            <StartDealButton
              key={`start-deal-${String(lead._id)}`}
              leadId={String(lead._id)}
              assignedTo={lead.assignedTo}
              salesRep={lead.salesRep}
              onlineRep={lead.onlineRep}
            />
          ) : null}
        </>
      }
      quickActionColumns={actions.length}
      afterQuickActions={
        lead?._id ? (
          <TestDriveAgreementCard
            key={`test-drive-agreement-${lead._id}`}
            leadId={String(lead._id)}
            autoOpenSend={autoOpenTestDriveAgreement}
            onAutoOpenHandled={onAutoOpenTestDriveAgreement}
            refreshKey={timelineItems
              .filter((item) => /test drive agreement/i.test(`${item.title} ${item.body || ""}`))
              .map((item) => item.id)
              .join("|")}
          />
        ) : null
      }
      detailsTop={
        lead?._id ? (
          <div className="space-y-2">
            <CustomerRecordLink lead={lead} />
            <LeadHandlersCard
              key={`handlers-${lead._id}`}
              leadId={String(lead._id)}
              refreshKey={`${timelineItems[0]?.id || ""}|${lead?.assignedTo || ""}|${lead?.onlineRep || ""}|${lead?.status || ""}`}
            />
            <VehicleOfInterestCard key={lead._id} lead={lead} />
            {/* Transportation's part: shipping quotes for this lead. */}
            <LeadShippingCard key={`shipping-${lead._id}`} lead={lead} />
            {onMerge ? (
              <button
                type="button"
                onClick={() => onMerge()}
                className="flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border text-xs font-semibold transition hover:bg-(--bg-hover) max-lg:h-11"
                style={{ borderColor: "var(--border-1)", color: "var(--text-secondary)" }}
                data-testid="merge-lead-button"
              >
                <Layers className="h-3.5 w-3.5" />
                Merge duplicate
              </button>
            ) : null}
          </div>
        ) : null
      }
      quickActions={actions}
      detailSections={details}
      activities={activities}
      onClose={onClose}
      onAddNote={onAddNote}
      activitySubtitle="Inquiry, notes, and status history"
      openNoteSignal={noteIntent}
      sectionEditors={{
        contact: {
          isEditing: editingContact,
          onEdit: () => setEditingContact(true),
          onCancel: () => {
            setContactDraft(initialContact);
            setEditingContact(false);
            setScanApplied(false);
          },
          content: (
            <div className="space-y-2">
              <button type="button" onClick={openLicenseScanner} className="flex h-9 w-full items-center justify-center gap-1.5 rounded-md border text-xs font-semibold max-lg:h-11" style={{ borderColor: "var(--border-1)" }}>
                <ScanBarcode className="h-3.5 w-3.5" />
                Scan driver&apos;s license
              </button>
              {scanApplied && (
                <p role="status" className="text-[11px] leading-snug text-emerald-700 dark:text-emerald-400">
                  Name and address filled in from the license. Check them, then save.
                </p>
              )}
              <div className="grid grid-cols-2 gap-2">
                <input value={contactDraft.firstName} onChange={(event) => setContactDraft((current) => ({ ...current, firstName: event.target.value }))} placeholder="First name" className={fieldClass} />
                <input value={contactDraft.lastName} onChange={(event) => setContactDraft((current) => ({ ...current, lastName: event.target.value }))} placeholder="Last name" className={fieldClass} />
              </div>
              <input type="email" value={contactDraft.email} onChange={(event) => setContactDraft((current) => ({ ...current, email: event.target.value }))} placeholder="Email" className={fieldClass} />
              <input type="tel" value={contactDraft.phone} onChange={(event) => setContactDraft((current) => ({ ...current, phone: event.target.value }))} placeholder="Phone" className={fieldClass} />
              <input value={contactDraft.address} onChange={(event) => setContactDraft((current) => ({ ...current, address: event.target.value }))} placeholder="Address" className={fieldClass} />
              <input value={contactDraft.tags} onChange={(event) => setContactDraft((current) => ({ ...current, tags: event.target.value }))} placeholder="Tags separated by commas" className={fieldClass} />
              <button type="button" onClick={() => void saveContact()} disabled={savingContact || !contactDraft.firstName.trim()} className="flex h-9 w-full items-center justify-center gap-1.5 rounded-md bg-emerald-600 text-xs font-semibold text-white disabled:opacity-45">
                <Save className="h-3.5 w-3.5" />
                {savingContact ? "Saving…" : "Save contact information"}
              </button>
              <DriverLicenseScanDialog
                open={scanOpen}
                onOpenChange={setScanOpen}
                current={{ firstName: contactDraft.firstName, lastName: contactDraft.lastName, address: contactDraft.address }}
                onApply={applyLicenseScan}
                saveHint="Nothing is saved until you press Save contact information."
              />
            </div>
          ),
        },
        lead: {
          isEditing: editingLead,
          onEdit: () => setEditingLead(true),
          onCancel: () => {
            setLeadDraft(initialLeadInfo);
            setEditingLead(false);
          },
          content: (
            <div className="space-y-2">
              <input value={leadDraft.source} onChange={(event) => setLeadDraft((current) => ({ ...current, source: event.target.value }))} placeholder="Lead source" className={fieldClass} />
              <input value={leadDraft.location} onChange={(event) => setLeadDraft((current) => ({ ...current, location: event.target.value }))} placeholder="Location (vehicle lot)" className={fieldClass} list="lead-location-options" />
              <datalist id="lead-location-options">
                {vehicleLocations.map((loc) => (
                  <option key={loc} value={loc} />
                ))}
              </datalist>
              <input type="number" min="0" step="0.01" value={leadDraft.opportunityValue} onChange={(event) => setLeadDraft((current) => ({ ...current, opportunityValue: event.target.value }))} placeholder="Opportunity value" className={fieldClass} />
              <div className="grid grid-cols-[0.8fr_1fr_1fr] gap-2">
                <input value={leadDraft.vehicleYear} onChange={(event) => setLeadDraft((current) => ({ ...current, vehicleYear: event.target.value }))} placeholder="Year" className={fieldClass} />
                <input value={leadDraft.vehicleMake} onChange={(event) => setLeadDraft((current) => ({ ...current, vehicleMake: event.target.value }))} placeholder="Make" className={fieldClass} />
                <input value={leadDraft.vehicleModel} onChange={(event) => setLeadDraft((current) => ({ ...current, vehicleModel: event.target.value }))} placeholder="Model" className={fieldClass} />
              </div>
              <p className="text-[10px] leading-relaxed text-(--text-tertiary)">Created date is system-managed and cannot be edited.</p>
              <button type="button" onClick={() => void saveLeadInformation()} disabled={savingLead} className="flex h-9 w-full items-center justify-center gap-1.5 rounded-md bg-emerald-600 text-xs font-semibold text-white disabled:opacity-45">
                <Save className="h-3.5 w-3.5" />
                {savingLead ? "Saving…" : "Save lead information"}
              </button>
            </div>
          ),
        },
      }}
    />
  );
}