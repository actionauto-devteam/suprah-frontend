'use client';

/**
 * Deal workspace — one page per deal.
 *   • "Next step" card: plain-language what-to-do-now with the one or two
 *     actions that matter; everything else lives under "More".
 *   • Numbers & lenders: the full computation, ratios explained, every
 *     lender priced from its rate sheet, "Use this lender".
 *   • Assign (FM / desk / salesperson), back a step, summary PDF.
 */
import * as React from 'react';
import Link from 'next/link';
import {
  ArrowLeft, Bot, Hand, Undo2, MessageCircleQuestion, Rocket, Check, X, PenLine, BadgeDollarSign, LogOut, Ban, Pencil,
  ShieldAlert, Sparkles, AlertTriangle, Info, CircleAlert, Eye, Lock, User, Users, Car, ClipboardList,
  FileStack, History, MessagesSquare, BarChart3, Repeat, CheckCircle2, Loader2, FileDown, MoreHorizontal, UserPlus,
  ChevronDown, Landmark, Search, StepBack, Star, Tag, Wallet, CalendarClock, LayoutGrid, ArrowRight, Trash2, Truck,
  Archive, ArchiveRestore, ScrollText, PiggyBank, Hourglass,
} from 'lucide-react';
import { Button, Card, CardHeader, Kicker, Modal, Textarea, Tabs, Avatar, Pill, Skeleton, ErrorBanner, Checkbox, Menu, Input, Segmented, Select, Field } from './ui';
import { DealMeetingLink } from './DealMeetingLink';
import { DcHandoffPanel } from './DcHandoffPanel';
import { OutcomeCard } from './OutcomeCard';
import { CustomerStatusPanel } from './CustomerStatusPanel';
import { Linkify } from './Linkify';
import { StageBadge, DealSourceBadge, CreditAppReceivedBadge, DealWarningChips, DealWarningNotes, SmsConsentBadge, MissingChecklist, CompletenessChecklist, IncompleteBadge, SlaTimer, OfferCountdown, ReadinessRing, FitPill, TrackRecordNote } from './parts';
import { afcuDtiFallbackNotice, cyprusFallbackVisible, rankUnverifiedLendersForDisplay, ratesUnverifiedVisible, signedResponseWarnings, RATES_UNVERIFIED_LABEL } from '@/lib/deal-desk/cashWarnings';
import { canEditDeal, isEditableIncompleteStage } from '@/lib/deal-desk/completeness';
import { deskOwnerShown } from '@/lib/deal-desk/deskOwner';
import { confirmingFm, signedConfirmBody, signedConfirmLabel, signedConfirmationText, signedEventConfirmationText } from '@/lib/deal-desk/signedConfirm';
import { ClaimSalespersonButton, UnassignedBadge, UnassignedSalespersonBanner } from './ClaimSalesperson';
import { canShowSalespersonClaim, isUnassignedDeal } from '@/lib/deal-desk/salespersonClaim';
import { DuplicateStockWarning } from './DuplicateStockWarning';
import { VehicleSoldBanner } from './VehicleSoldBanner';
import { DcContractedBanner } from './DcContractedAlert';
import { FmClockChip } from './FmClockChip';
import { DcMismatchBanner } from './DcMismatchWarning';
import { TurnCarsPanel } from './TurnCarsPanel';
import { parseVehicleUnavailable, isFiBlockedBySoldVehicle } from '@/lib/deal-desk/vehicleSold';
import { parseTurnCarsList, shouldOpenTurnCarsTab, turnCarsTabCount } from '@/lib/deal-desk/turnCars';
import { AutoAdvanceHeaderControls, AutoAdvanceScope, DealAutoSections } from './AutoAdvance';
import { DocumentsPanel } from './DocumentsPanel';
import { DealConversationPanel, DealCrmChatButton, DealCrmConversationDrawer } from './DealCrmConversation';
import { dealLinkedLeadId } from '@/lib/deal-desk/crmConversation';
import { useSearchParams } from 'next/navigation';
import { useDeal, useBootstrap, toast } from '@/lib/deal-desk/hooks';
import { dealDeskApi } from '@/lib/deal-desk/api';
import { STEPPER, STAGE_META, money, duration, shortTime, cn } from '@/lib/deal-desk/format';
import { stageGateFailure } from '@/lib/deal-desk/missing';
import { canMoveToFollowUp, followUpBackLabel, followUpInMoreMenu, followUpPickerStages, followUpReturnStage, isFollowUpStage } from '@/lib/deal-desk/followUp';
import { doesntQualifyList, eligibilityStatus, lenderReasonLine, membershipPathLabel, membershipUseAnyway } from '@/lib/deal-desk/lenderRules';
import { LenderEligibilityBlock, UnknownChip } from './LenderEligibility';
import { readFeatures, summaryTradeLines, type TradeLine, type TradeTotals } from '@/lib/deal-desk/trades';
import { participantPeople } from '@/lib/deal-desk/mentions';
import {
  canShowMarkSigned,
  canShowMoveBack,
  DC_DEAL_ID_HELPER,
  DC_DEAL_ID_LABEL,
  dcDealNumberError,
  dcDealNumberFormatWarning,
  dcDealNumberPrefill,
  earlierMoveBackStages,
  markSignedBody,
  stripDcDealNumberInput,
  moveBackBody,
  previousMoveBackStage,
  stageDisplayLabel,
} from '@/lib/deal-desk/advanceHolds';
import type { DealDetail, DealEvent, DealPermissions, DealStage, LenderMatch, Person } from '@/lib/deal-desk/types';
import { restoreThreadLine, withRestoreThreadMessages } from '@/lib/deal-desk/fmMovedOff';

type Tab = 'overview' | 'numbers' | 'turn-cars' | 'documents' | 'timeline' | 'log' | 'thread';
type ModalKind = null | 'info' | 'cancel' | 'delete' | 'undoFunded' | 'dead' | 'duplicate' | 'deposit' | 'release' | 'approve' | 'ssn' | 'assign' | 'back' | 'moveBack' | 'signed';
type AssignRole = 'fm' | 'reviewer' | 'salesperson';

const STAGE_NAME: Record<string, string> = {
  submitted: 'Waiting pickup', picked_up: 'In review', structured: 'Structured', ready_for_fi: 'Ready for F&I', in_fi: 'In F&I', follow_up: 'Follow Up', signed: 'Signed',
};

export function DealWorkspace({ id }: { id: string }) {
  const { boot } = useBootstrap();
  const searchParams = useSearchParams();
  const { bundle, error, loading, reload, setDeal, addMessage, progress, typing } = useDeal(id);
  const [tab, setTab] = React.useState<Tab>('overview');
  const [modal, setModal] = React.useState<ModalKind>(null);
  const [assignRole, setAssignRole] = React.useState<AssignRole>('fm');
  const tabInit = React.useRef(false);
  const [turnCarsTotal, setTurnCarsTotal] = React.useState<number | null>(null);
  const [crmChatOpen, setCrmChatOpen] = React.useState(false);

  React.useEffect(() => {
    if (!bundle || tabInit.current) return;
    tabInit.current = true;
    if (shouldOpenTurnCarsTab(bundle.deal, searchParams.get('tab'))) {
      setTab('turn-cars');
      return;
    }
    if (bundle.deal.analysis && ['structured', 'ready_for_fi', 'offered', 'in_fi', 'signed'].includes(bundle.deal.stage)) setTab('numbers');
  }, [bundle, searchParams]);

  React.useEffect(() => {
    if (!bundle?.deal.id) return;
    let cancel = false;
    dealDeskApi.turnCars(bundle.deal.id, { limit: 1 }).then((data) => {
      if (!cancel) setTurnCarsTotal(parseTurnCarsList(data).total);
    }).catch(() => {
      if (!cancel) setTurnCarsTotal(null);
    });
    return () => {
      cancel = true;
    };
  }, [bundle?.deal.id, bundle?.deal.updatedAt, bundle?.deal.turnCar?.optionsCount]);

  if (error && !bundle) {
    return (
      <div className="mx-auto max-w-4xl space-y-4 p-6">
        <ErrorBanner message={error} onRetry={reload} />
        <div className="rounded-2xl border border-sky-500/30 bg-sky-500/10 p-4">
          <div className="text-sm font-semibold">This deal may be unassigned</div>
          <p className="mt-0.5 text-sm text-muted-foreground">Claim it to become the salesperson, then the deal will open.</p>
          <div className="mt-3">
            <ClaimSalespersonButton deal={{ id }} onClaimed={() => reload()} onConflict={() => reload()} />
          </div>
        </div>
      </div>
    );
  }
  if (loading || !bundle)
    return (
      <div className="mx-auto max-w-[1500px] space-y-4 p-6">
        <Skeleton className="h-24" />
        <Skeleton className="h-28" />
        <div className="grid gap-4 lg:grid-cols-[1fr_380px]"><Skeleton className="h-[60vh]" /><Skeleton className="h-[60vh]" /></div>
      </div>
    );

  const { deal, permissions, messages, events } = bundle;
  const threadMessages = withRestoreThreadMessages(messages, events, deal.id);
  const restoreNotice = events.map(restoreThreadLine).find(Boolean) || null;
  const threadPeople = participantPeople(deal);
  const sla = boot?.settings.sla;
  const openAssign = (role: AssignRole) => {
    setAssignRole(role);
    setModal('assign');
  };
  const refresh = (d?: DealDetail) => {
    if (d) setDeal(d);
    reload();
  };
  const features = readFeatures(boot);
  const contractMode = features.purchaseContract && (deal.fourSquare?.purchaseType || deal.purchaseType) === 'purchase_contract';
  const leadId = dealLinkedLeadId(deal);
  const openCrmChat = () => {
    if (leadId) setCrmChatOpen(true);
  };

  return (
    <AutoAdvanceScope deal={deal} onDeal={refresh}>
    <div data-deal-workspace="" className="mx-auto w-full max-w-[1500px] px-3 pb-[calc(var(--mobile-bottom-nav-offset,6.25rem)+2.75rem)] sm:px-6 md:pb-24">
      <Header deal={deal} sla={sla} perms={permissions} onDeal={refresh} leadId={leadId} onOpenCrmChat={openCrmChat} />
      <UnassignedSalespersonBanner deal={deal} onClaimed={refresh} onConflict={() => reload()} />
      {restoreNotice && (
        <div className="mt-3 rounded-xl border border-border bg-muted/40 px-4 py-2 text-xs text-muted-foreground" data-testid="fm-restore-line">
          {restoreNotice}
        </div>
      )}
      <NextStep
        deal={deal}
        perms={permissions}
        meId={boot?.actor.id}
        progress={progress}
        onDeal={refresh}
        openModal={setModal}
        openAssign={openAssign}
        goNumbers={() => setTab('numbers')}
        isManager={!!boot?.roles.isManager}
        manual={(boot?.settings.assignmentMode || 'manual') === 'manual'}
      />
      <DcHandoffPanel deal={deal} onDeal={refresh} />
      <OutcomeCard deal={deal} onDeal={refresh} />
      <CustomerStatusPanel deal={deal} />
      {deal.duplicateOf && (
        <div className="mb-4 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-900 dark:text-amber-100" data-testid="duplicate-banner">
          <div className="font-semibold">Closed as duplicate of #{deal.duplicateOf.keepDealNumber}</div>
          <div className="mt-0.5 text-xs opacity-80">
            {deal.duplicateOf.by?.name || 'Someone'} closed it{deal.duplicateOf.reason ? ` · ${deal.duplicateOf.reason}` : ''}.{' '}
            <Link href={`/crm/deal-desk/n/${deal.duplicateOf.keepDealNumber}`} className="underline">Open #{deal.duplicateOf.keepDealNumber}</Link>
          </div>
        </div>
      )}
      {!!deal.closedDuplicates?.length && (
        <div className="mb-4 rounded-xl border border-border bg-muted/40 px-4 py-2 text-xs text-muted-foreground" data-testid="kept-duplicate-note">
          {deal.closedDuplicates.map((row) => (
            <div key={row.dealNumber}>
              #{row.dealNumber} was closed as a duplicate of this deal
              {row.by?.name ? ` by ${row.by.name}` : ''}.{' '}
              <Link href={`/crm/deal-desk/n/${row.dealNumber}`} className="underline">Open #{row.dealNumber}</Link>
            </div>
          ))}
        </div>
      )}
      <VehicleSoldBanner deal={deal} onDeal={refresh} canMarkDead={!!permissions.markDead} onMarkDead={() => setModal('dead')} />
      <DcContractedBanner deal={deal} />
      <DcMismatchBanner deal={deal} canRelease={!!permissions.releaseHeldCar} onDeal={refresh} />

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0">
          <DealAutoSections deal={deal} />
          <Tabs
            value={tab}
            onChange={setTab}
            tabs={[
              { value: 'overview', label: 'Deal', icon: <User className="size-4" /> },
              { value: 'numbers', label: deal.fourSquare?.purchaseType === 'cash' || contractMode ? 'Numbers' : 'Numbers & lenders', icon: <BarChart3 className="size-4" />, badge: contractMode || deal.fourSquare?.purchaseType === 'cash' ? undefined : deal.lenderMatches.filter((m) => m.fit !== 'fail').length || undefined },
              { value: 'turn-cars', label: `Cars they qualify for (${turnCarsTotal ?? turnCarsTabCount(deal)})`, icon: <Car className="size-4" /> },
              { value: 'documents', label: 'Documents', icon: <FileStack className="size-4" />, badge: deal.documents.length },
              { value: 'timeline', label: 'Timeline', icon: <History className="size-4" /> },
              { value: 'log', label: 'Log', icon: <ScrollText className="size-4" />, badge: events.filter((e) => e.action === 'edited').length || undefined },
              { value: 'thread', label: 'Thread', icon: <MessagesSquare className="size-4" />, hideOn: 'lg', badge: messages.filter((m) => m.kind === 'user').length },
            ]}
            className="mb-4"
          />
          {tab === 'overview' && <Overview deal={deal} perms={permissions} openAssign={openAssign} />}
          {tab === 'numbers' && <Numbers deal={deal} perms={permissions} onDeal={refresh} />}
          {tab === 'turn-cars' && <TurnCarsPanel deal={deal} onDeal={refresh} onCount={setTurnCarsTotal} />}
          {tab === 'documents' && (
            <Card className="p-4 sm:p-5">
              <DocumentsPanel dealId={deal.id} documents={deal.documents} canUpload={permissions.uploadDocs || canEditDeal({ permissions, deal, meId: boot?.actor.id })} canDelete={canEditDeal({ permissions, deal, meId: boot?.actor.id })} onChange={setDeal} cash={deal.fourSquare?.purchaseType === 'cash'} requiredKinds={contractMode ? features.purchaseContractDocuments : undefined} />
            </Card>
          )}
          {tab === 'timeline' && <Timeline deal={deal} events={events} sla={sla} />}
          {tab === 'log' && <ChangeLog events={events} />}
          {tab === 'thread' && (
            <Card className="flex h-[70dvh] flex-col overflow-hidden lg:hidden">
              <DealConversationPanel dealId={deal.id} leadId={leadId} messages={threadMessages} meId={boot?.actor.id} onSent={addMessage} typing={typing} participants={threadPeople} className="h-full" onExpandCrm={openCrmChat} />
            </Card>
          )}
        </div>
        <Card className="hidden h-[calc(100dvh-8rem)] min-h-[520px] flex-col overflow-hidden lg:sticky lg:top-4 lg:flex">
          <DealConversationPanel dealId={deal.id} leadId={leadId} messages={threadMessages} meId={boot?.actor.id} onSent={addMessage} typing={typing} participants={threadPeople} className="min-h-0 flex-1" onExpandCrm={openCrmChat} />
        </Card>
      </div>

      <DealCrmConversationDrawer leadId={leadId} open={crmChatOpen} onOpenChange={setCrmChatOpen} />
      <DealModals deal={deal} perms={permissions} modal={modal} setModal={setModal} assignRole={assignRole} setAssignRole={setAssignRole} onDeal={refresh} />
    </div>
    </AutoAdvanceScope>
  );
}

/* ───────────────────────── header & progress ───────────────────────── */

function Header({ deal, sla, perms, onDeal, leadId, onOpenCrmChat }: { deal: DealDetail; sla?: Record<string, number>; perms: DealPermissions; onDeal: (d?: DealDetail) => void; leadId: string | null; onOpenCrmChat: () => void }) {
  const { boot } = useBootstrap();
  const contractMode = readFeatures(boot).purchaseContract && (deal.fourSquare?.purchaseType || deal.purchaseType) === 'purchase_contract';
  const reached = new Set(deal.stageHistory.map((h) => h.stage));
  // position of each stage on the progress bar (follows STEPPER in format.ts)
  const map: Record<string, number> = { submitted: 0, picked_up: 1, processing: 1, needs_info: 1, structured: 2, ready_for_fi: 3, offered: 3, working: 4, in_fi: 5, signed: 6, funded: 7 };
  const currentIdx = deal.stage === 'draft' ? -1 : deal.stage === 'cancelled' ? Math.max(...deal.stageHistory.map((h) => map[h.stage] ?? -1)) : map[deal.stage] ?? -1;
  const [pdfBusy, setPdfBusy] = React.useState(false);
  const pdf = async () => {
    setPdfBusy(true);
    try {
      await dealDeskApi.downloadSummary(deal.id, deal.dealNumber);
    } catch (e: any) {
      toast({ title: 'Couldn’t build the PDF', body: e.message, tone: 'error' });
    } finally {
      setPdfBusy(false);
    }
  };
  const lender = deal.selectedLender || rankUnverifiedLendersForDisplay(deal.lenderMatches).find((m) => m.fit !== 'fail');

  return (
    <div className="relative isolate pt-4 sm:pt-5">
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-48 bg-[radial-gradient(ellipse_at_top_right,color-mix(in_oklab,var(--primary)_14%,transparent),transparent_60%)]" />
      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        {deal.customer.leadId && (
          <Link href={`/crm/leads?leadId=${encodeURIComponent(deal.customer.leadId)}`} data-testid="deal-back-to-crm" className="inline-flex h-11 items-center justify-center gap-2 rounded-lg border-2 border-emerald-600 bg-emerald-50 px-4 text-sm font-semibold text-emerald-700 shadow-sm transition hover:bg-emerald-100 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 focus-visible:ring-offset-background dark:border-emerald-500 dark:bg-emerald-500/15 dark:text-emerald-300 dark:hover:bg-emerald-500/25 max-sm:w-full">
            <ArrowLeft className="size-4" /> Back to the lead
          </Link>
        )}
        <Link href="/crm/deal-desk" className="inline-flex items-center gap-1 py-1 text-xs text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-3.5" /> Deal Queue
        </Link>
      </div>
      <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-sm font-semibold text-muted-foreground">#{deal.dealNumber}</span>
            <DealSourceBadge deal={deal} />
            <CreditAppReceivedBadge deal={deal} />
            <DealWarningChips deal={deal} />
            <FmClockChip clock={deal.fmClock} />
            <SmsConsentBadge consent={deal.smsConsent} className="max-sm:hidden" />
            {deal.dead && <span className="inline-flex items-center gap-1 rounded-full border border-rose-500/30 bg-rose-500/10 px-2 py-0.5 text-[11px] font-semibold text-rose-700 dark:text-rose-300"><Archive className="size-3" />Dead</span>}
            {deal.duplicateOf && <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:text-amber-200">Duplicate of #{deal.duplicateOf.keepDealNumber}</span>}
            <StageBadge stage={deal.stage} />
            {['signed', 'funded'].includes(deal.stage) && signedConfirmationText(deal.signedConfirmation) && (
              <Pill className="border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" title={deal.signedConfirmation?.confirmedAt ? shortTime(deal.signedConfirmation.confirmedAt) : undefined}>
                <CheckCircle2 className="size-3" />{signedConfirmationText(deal.signedConfirmation)}
                {deal.signedConfirmation?.confirmedAt ? <span className="font-normal opacity-80"> · {shortTime(deal.signedConfirmation.confirmedAt)}</span> : null}
              </Pill>
            )}
            <IncompleteBadge deal={deal} />
            <UnassignedBadge show={isUnassignedDeal(deal)} />
            {deal.stage === 'offered' ? <OfferCountdown expiresAt={deal.offer?.expiresAt} offeredAt={deal.offer?.offeredAt} /> : !deal.dead && !['signed', 'funded', 'cancelled', 'draft'].includes(deal.stage) && <SlaTimer stage={deal.stage} enteredAt={deal.stageEnteredAt} sla={sla} showTarget />}
            {deal.escalated && <Pill className="border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300"><ShieldAlert className="size-3" />Escalated</Pill>}
            {deal.depositRequested && <Pill className="border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300"><BadgeDollarSign className="size-3" />Wants deposit</Pill>}
            {deal.fourSquare?.purchaseType === 'cash' && <Pill className="border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300"><Wallet className="size-3" />Cash deal</Pill>}
            {contractMode && <Pill className="border-violet-500/30 bg-violet-500/10 text-violet-700 dark:text-violet-300"><ScrollText className="size-3" />Purchase contract</Pill>}
            {deal.worksheet?.outOfState && <Pill className="border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300">Out of state{deal.customer.address?.state ? ` · ${deal.customer.address.state}` : ''}</Pill>}
            {deal.worksheet?.deliveryToday && <Pill className="border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"><Check className="size-3" />Delivery today</Pill>}
            <AutoAdvanceHeaderControls />
          </div>
          <h1 className="mt-1.5 truncate text-2xl font-bold tracking-tight sm:text-3xl">{deal.customerName}</h1>
          <p className="truncate text-sm text-muted-foreground">
            {deal.vehicleLabel || 'Vehicle not set'}
            {deal.vehicle.color && ` · ${deal.vehicle.color}`}
            {deal.vehicle.vin && <span className="ml-2 font-mono text-xs">{deal.vehicle.vin}</span>}
          </p>
          {isEditableIncompleteStage(deal.stage) && (
            <CompletenessChecklist deal={deal} dealId={deal.id} className="mt-2 max-w-3xl" />
          )}
          <MissingChecklist deal={deal} className="mt-2" />
          <DealWarningNotes deal={deal} className="mt-2 max-w-3xl" />
          <DuplicateStockWarning className="mt-2 max-w-3xl" stockNumber={deal.vehicle?.stockNumber || deal.stockNumber} hits={deal.duplicateStock} excludeDealId={deal.id} />
        </div>
        <div className="flex items-center gap-3 sm:gap-4">
          {deal.fourSquare?.purchaseType === 'cash' ? (
            <div className="text-right">
              <Kicker>Balance due</Kicker>
              <div className="text-2xl font-bold tabular-nums">{deal.analysis ? money(deal.analysis.amountFinanced) : '—'}</div>
              <div className="text-xs text-muted-foreground">Cash deal{deal.fourSquare.downPaymentMethod ? ` · ${deal.fourSquare.downPaymentMethod.replace(/_/g, ' ')}` : ''}</div>
            </div>
          ) : contractMode ? (
            <div className="text-right">
              <Kicker>Contract payment</Kicker>
              <div className="text-2xl font-bold tabular-nums">{deal.contract?.monthlyPayment != null ? money(deal.contract.monthlyPayment) : deal.analysis?.estPayment != null ? money(deal.analysis.estPayment) : '—'}<span className="text-xs font-medium text-muted-foreground">/mo</span></div>
              <div className="max-w-[14rem] truncate text-xs text-muted-foreground">{deal.contract?.rate != null ? `${deal.contract.rate}%` : 'Rate —'} · {deal.contract?.term != null ? `${deal.contract.term} mo` : 'Term —'} · {money(deal.contract?.amountFinanced ?? deal.analysis?.amountFinanced)} financed</div>
            </div>
          ) : (
          <div className="text-right">
            <Kicker>{deal.selectedLender ? 'Payment' : 'Est. payment'}</Kicker>
            <div className="text-2xl font-bold tabular-nums">{lender?.payment != null ? money(lender.payment) : deal.analysis?.estPayment != null ? money(deal.analysis.estPayment) : '—'}<span className="text-xs font-medium text-muted-foreground">/mo</span></div>
            <div className="max-w-[14rem] truncate text-xs text-muted-foreground">{lender ? `${lender.rate}% · ${lender.term} mo · ${lender.name}` : `${money(deal.analysis?.amountFinanced)} financed`}</div>
          </div>
          )}
          <ReadinessRing value={deal.readiness} size={56} />
          <DealMeetingLink dealId={deal.id} dealNumber={deal.dealNumber} customerName={deal.customerName} />
          <DealCrmChatButton leadId={leadId} onOpen={onOpenCrmChat} />
          {canShowSalespersonClaim(deal) && (
            <ClaimSalespersonButton deal={deal} onClaimed={onDeal} size="md" />
          )}
          {perms.downloadSummary && (
            <Button variant="outline" onClick={pdf} loading={pdfBusy} icon={<FileDown className="size-4" />} title="Summary PDF with the full computation">
              <span className="hidden sm:inline">Summary PDF</span>
            </Button>
          )}
        </div>
      </div>

      <div className="-mx-3 mt-4 overflow-x-auto px-3 pb-1 [scrollbar-width:none] sm:mx-0 sm:px-0">
        <ol className="flex min-w-max items-center">
          {STEPPER.map((s, i) => {
            const done = i < currentIdx || (i === currentIdx && deal.stage === 'funded');
            const active = i === currentIdx && deal.stage !== 'cancelled' && deal.stage !== 'funded';
            const entry = [...deal.stageHistory].reverse().find((h) => h.stage === s.stage);
            return (
              <li key={s.stage} className="flex items-center">
                <div className="flex flex-col items-center gap-1 px-1">
                  <span className={cn('grid size-7 place-items-center rounded-full border text-[11px] font-bold transition-all', done ? 'border-primary bg-primary text-primary-foreground' : active ? 'border-primary bg-primary/15 text-primary shadow-[0_0_0_4px] shadow-primary/15' : 'border-border bg-background text-muted-foreground')}>
                    {done ? <Check className="size-3.5" /> : i + 1}
                  </span>
                  <span className={cn('whitespace-nowrap text-[11px] font-medium', active ? 'text-foreground' : 'text-muted-foreground')}>{s.label}</span>
                  <span className="h-3 font-mono text-[9.5px] text-muted-foreground">{entry?.durationMs != null ? duration(entry.durationMs) : reached.has(s.stage) && active ? 'now' : ''}</span>
                </div>
                {i < STEPPER.length - 1 && <span className={cn('mb-7 h-0.5 w-8 rounded sm:w-14', i < currentIdx ? 'bg-primary' : 'bg-border')} />}
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}

/* ───────────────────────── next step (guidance + actions) ───────────────────────── */

type Act = { key: string; label: string; icon: React.ReactNode; variant?: 'primary' | 'success' | 'outline' | 'warn'; gate?: boolean; run?: () => Promise<{ deal: DealDetail }>; ok?: string; onClick?: () => void; href?: string };

function NextStep({
  deal, perms, meId, progress, onDeal, openModal, openAssign, goNumbers, isManager, manual,
}: {
  deal: DealDetail; perms: DealPermissions; meId?: string; progress: string | null;
  onDeal: (d?: DealDetail) => void; openModal: (m: ModalKind) => void; openAssign: (r: AssignRole) => void; goNumbers: () => void; isManager?: boolean; manual: boolean;
}) {
  const { boot } = useBootstrap();
  const cash = deal.fourSquare?.purchaseType === 'cash';
  const contractMode = readFeatures(boot).purchaseContract && (deal.fourSquare?.purchaseType || deal.purchaseType) === 'purchase_contract';
  const [busy, setBusy] = React.useState<string | null>(null);
  const [blocked, setBlocked] = React.useState<{ title: string; body?: string } | null>(null);
  const [soldBlock, setSoldBlock] = React.useState<ReturnType<typeof parseVehicleUnavailable>>(null);
  const [soldOverride, setSoldOverride] = React.useState(false);
  const [followUpPick, setFollowUpPick] = React.useState('');
  const blocking = (deal.analysis?.flags || []).filter((f) => f.level === 'block');
  React.useEffect(() => { setBlocked(null); setSoldBlock(null); setSoldOverride(false); }, [deal.id, deal.stage]);
  const run = async (a: Act) => {
    if (a.onClick) return a.onClick();
    if (!a.run) return;
    setBusy(a.key);
    try {
      const res = await a.run();
      onDeal(res.deal);
      setBlocked(null);
      setSoldBlock(null);
      if (a.ok) toast({ title: a.ok, tone: 'success' }, 3000);
    } catch (e: any) {
      const sold = parseVehicleUnavailable(e, { isManager });
      if (sold && (isFiBlockedBySoldVehicle(e) || sold.code === 'VEHICLE_UNAVAILABLE' || e?.status === 409)) {
        setSoldBlock(sold);
        toast({ title: sold.message, tone: 'warn' }, 12000);
      } else {
        const gate = a.gate ? stageGateFailure(a.key, e) : null;
        if (gate) {
          setBlocked(gate);
          toast({ title: gate.title, body: gate.body, tone: 'warn' }, 12000);
        } else if (!/ai sharing was not allowed/i.test(String(e?.message || ''))) {
          toast({ title: 'That didn’t work', body: e.message, tone: 'error' }, 8000);
        }
      }
    } finally {
      setBusy(null);
    }
  };

  /* what to do now — in plain words */
  let tone: 'primary' | 'amber' | 'violet' | 'emerald' | 'orange' | 'rose' | 'muted' = 'primary';
  let icon: React.ReactNode = <Info className="size-5" />;
  let title = '';
  let body: React.ReactNode = null;
  const main: Act[] = [];

  if (deal.duplicateOf) {
    tone = 'amber';
    icon = <Archive className="size-5" />;
    title = `Closed as duplicate of #${deal.duplicateOf.keepDealNumber}`;
    body = (
      <>
        <span>This deal is off the board and out of every count. It is still here by direct link.</span>
        {deal.duplicateOf.reason && <span className="mt-1 block whitespace-pre-wrap">{deal.duplicateOf.reason}</span>}
      </>
    );
    if (perms.reopenDuplicate) main.push({ key: 'reopenDup', label: 'Reopen', icon: <ArchiveRestore className="size-4" />, run: () => dealDeskApi.reopenDuplicate(deal.id), ok: `Reopened to ${STAGE_META[deal.stage]?.label || deal.stage}` });
  } else if (deal.dead) {
    tone = 'rose';
    icon = <Archive className="size-5" />;
    title = 'Dead deal';
    body = (
      <>
        <span className="whitespace-pre-wrap">{deal.dead.reason}</span>
        <span className="block text-xs opacity-80">
          Marked dead by {deal.dead.by?.name || 'someone'} on {new Date(deal.dead.at).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}. Restoring puts it back in {STAGE_META[deal.stage]?.label || deal.stage}.
        </span>
      </>
    );
    if (perms.restoreDead) main.push({ key: 'restore', label: 'Restore deal', icon: <ArchiveRestore className="size-4" />, run: () => dealDeskApi.restoreDead(deal.id), ok: `Restored to ${STAGE_META[deal.stage]?.label || deal.stage}` });
  } else switch (deal.stage) {
    case 'draft':
      title = 'Finish the deal sheet and submit it';
      body = 'Once it’s submitted the online sales team picks it up and prices it with every lender.';
      if (perms.submit) main.push({ key: 'submit', label: 'Finish & submit', icon: <Rocket className="size-4" />, href: `/crm/deal-desk/new?edit=${deal.id}` });
      break;
    case 'needs_info':
      tone = 'amber';
      icon = <MessageCircleQuestion className="size-5" />;
      title = `${(deskOwnerShown(boot) ? deal.reviewer?.name : deal.financeManager?.name || deal.reviewer?.name) || 'The desk'} needs more info`;
      body = <Linkify text={deal.needsInfoNote} className="whitespace-pre-wrap" />;
      if (perms.submit) main.push({ key: 'fix', label: 'Fix & resubmit', icon: <Pencil className="size-4" />, href: `/crm/deal-desk/new?edit=${deal.id}` });
      break;
    case 'submitted':
      title = perms.pickup ? 'New deal — pick it up' : 'Waiting for the online sales team';
      body = perms.pickup ? 'Picking it up tells everyone you’re working it. Or assign it to whoever already has the customer.' : 'Someone will pick it up shortly. You’ll get a notification.';
      if (perms.pickup) main.push({ key: 'pickup', label: 'Pick up', icon: <Hand className="size-4" />, run: () => dealDeskApi.pickup(deal.id), ok: 'You picked up the deal' });
      if (perms.assignReviewer && deskOwnerShown(boot)) main.push({ key: 'assign', label: 'Assign…', icon: <UserPlus className="size-4" />, variant: 'outline', onClick: () => openAssign('reviewer') });
      break;
    case 'picked_up':
      title = perms.analyze ? 'Run the Deal Builder' : `${(deskOwnerShown(boot) ? deal.reviewer?.name : deal.financeManager?.name || deal.reviewer?.name) || 'The desk'} is reviewing the deal`;
      body = perms.analyze ? 'It reads the documents, works out LTV / DTI / PTI and prices every partner lender from its rate sheet. Takes a few seconds.' : 'Next it gets priced with every lender.';
      if (perms.analyze) main.push({ key: 'analyze', label: deal.analysis ? 'Re-run Deal Builder' : 'Run Deal Builder', icon: <Bot className="size-4" />, gate: true, run: () => dealDeskApi.analyze(deal.id) });
      break;
    case 'processing': {
      tone = 'violet';
      icon = <Sparkles className="size-5" />;
      title = 'Deal Builder is working…';
      const steps = [
        { key: 'extract', label: 'Reading documents' },
        { key: 'analyze', label: 'Pricing every lender' },
        { key: 'summarize', label: 'Writing F&I summary' },
      ];
      const at = Math.max(0, steps.findIndex((s) => s.key === progress));
      body = (
        <div className="mt-1 flex flex-wrap gap-2">
          {steps.map((s, i) => (
            <span key={s.key} className={cn('inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs', i < at ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' : i === at ? 'border-violet-500/40 bg-background text-violet-700 dark:text-violet-200' : 'border-border text-muted-foreground')}>
              {i < at ? <CheckCircle2 className="size-3.5" /> : i === at ? <Loader2 className="size-3.5 animate-spin" /> : <span className="size-3.5 rounded-full border border-current opacity-40" />}
              {s.label}
            </span>
          ))}
        </div>
      );
      break;
    }
    case 'structured': {
      tone = 'emerald';
      icon = <Landmark className="size-5" />;
      const fits = deal.lenderMatches.filter((m) => m.fit !== 'fail').length;
      if (cash) {
        title = 'Cash deal — ready to approve';
        body = `Balance due ${money(deal.analysis?.amountFinanced)}. No lender needed.${blocking.length ? ` ${blocking.length} blocking item${blocking.length === 1 ? '' : 's'} to clear first.` : ''}`;
      } else if (contractMode) {
        const recorded = deal.contract;
        title = 'Purchase contract — ready to approve';
        body = `${recorded?.rate != null ? `${recorded.rate}%` : 'Rate not set'} for ${recorded?.term != null ? `${recorded.term} months` : 'an open term'} — ${recorded?.monthlyPayment != null ? `${money(recorded.monthlyPayment)}/mo` : 'payment not set'}. Amount financed ${money(recorded?.amountFinanced ?? deal.analysis?.amountFinanced)}. No outside lender.`;
      } else if (!deal.selectedLender) {
        title = fits ? `${fits} lender${fits === 1 ? '' : 's'} fit — choose one` : 'No lender fits as structured';
        body = fits ? 'Compare them in Numbers & lenders, pick the best, then approve for F&I.' : 'Change the structure (down payment, term, products) or request info from the salesperson.';
        if (fits) main.push({ key: 'choose', label: 'Compare lenders', icon: <BarChart3 className="size-4" />, onClick: goNumbers });
      } else {
        title = `Ready to approve with ${deal.selectedLender.name}`;
        body = `${deal.selectedLender.rate}% for ${deal.selectedLender.term} months — about ${money(deal.selectedLender.payment)}/mo.${blocking.length ? ` ${blocking.length} blocking item${blocking.length === 1 ? '' : 's'} to clear first.` : ''}`;
      }
      if (perms.approve)
        main.push({
          key: 'approve', label: 'Approve for F&I', icon: <Rocket className="size-4" />, variant: deal.selectedLender || cash || contractMode ? 'success' : 'outline', gate: true,
          onClick: blocking.length ? () => openModal('approve') : undefined,
          run: blocking.length ? undefined : () => dealDeskApi.approve(deal.id, soldOverride), ok: 'Approved — finding a Finance Manager',
        });
      break;
    }
    case 'working': {
      // a Finance Manager has the deal and is collecting the deposit before F&I
      tone = 'primary';
      icon = <PiggyBank className="size-5" />;
      const dep = deal.deposit;
      const got = !!dep?.receivedAt;
      const mineFi = deal.financeManager?.id === meId;
      const fm = deal.financeManager?.name || 'the Finance Manager';
      title = got
        ? mineFi ? 'Deposit received — start F&I' : `Deposit received — ${fm} can start F&I`
        : mineFi ? (dep?.amount ? 'Collect the deposit' : 'Working the deal — take the deposit') : `With ${fm} — collecting the deposit`;
      body = dep?.amount
        ? `${money(dep.amount)} deposit${dep.method ? ` by ${DEPOSIT_METHOD[dep.method] || dep.method}` : ''}${got ? ` · received${dep.receivedBy?.name ? ` by ${dep.receivedBy.name}` : ''}` : ' · not received yet'}.${dep.note ? ` ${dep.note}` : ''}`
        : mineFi ? 'Work the deal with the customer and record the deposit. Start F&I when it’s in.' : 'No deposit recorded yet.';
      if (canEditDeal({ permissions: perms, deal, meId: boot?.actor.id })) main.push({ key: 'deposit', label: dep?.amount ? 'Update deposit' : 'Record deposit', icon: <Wallet className="size-4" />, variant: got ? 'outline' : 'primary', onClick: () => openModal('deposit') });
      if (perms.startFi) main.push({ key: 'startFi', label: 'Start F&I', icon: <ArrowRight className="size-4" />, variant: got ? 'success' : 'outline', gate: true, run: () => dealDeskApi.startFi(deal.id, soldOverride), ok: 'In F&I' });
      break;
    }
    case 'ready_for_fi':
      tone = 'emerald';
      icon = manual ? <Hand className="size-5" /> : <Loader2 className="size-5 animate-spin" />;
      title = manual ? 'Ready for F&I — waiting to be claimed' : 'Finding a Finance Manager';
      body = manual
        ? perms.claim
          ? 'Claim it to take it into F&I, or assign it to whoever already has the customer.'
          : 'A Finance Manager will claim it. If someone already has the customer, assign it to them.'
        : 'It’s offered automatically to the next available FM. If someone already has the customer, assign it to them directly.';
      if (perms.claim) main.push({ key: 'claim', label: 'Claim deal', icon: <Hand className="size-4" />, variant: 'success', run: () => dealDeskApi.claim(deal.id), ok: 'Deal claimed — it’s in Working / Deposit' });
      if (perms.assignFm) main.push({ key: 'assign', label: 'Assign FM…', icon: <UserPlus className="size-4" />, variant: 'outline', onClick: () => openAssign('fm') });
      break;
    case 'offered':
      tone = 'orange';
      icon = <Repeat className="size-5" />;
      if (perms.acceptOffer) {
        title = 'This deal is offered to you';
        body = 'Accept to take it into F&I, or pass and it goes to the next Finance Manager.';
        main.push({ key: 'accept', label: 'Accept deal', icon: <Check className="size-4" />, variant: 'success', run: () => dealDeskApi.acceptOffer(deal.id), ok: 'Deal accepted — it’s in Working / Deposit' });
        main.push({ key: 'decline', label: 'Pass', icon: <X className="size-4" />, variant: 'outline', run: () => dealDeskApi.declineOffer(deal.id), ok: 'Passed to the next Finance Manager' });
      } else {
        title = `Offered to ${deal.offer?.fmId === meId ? 'you' : deal.offer?.fmName || 'a Finance Manager'}`;
        body = `Round ${deal.offer?.round || 1}${deal.rotations ? ` · ${deal.rotations} passed so far` : ''}. Already with someone? Assign it to them.`;
        if (perms.claim) main.push({ key: 'claim', label: 'Claim instead', icon: <Hand className="size-4" />, variant: 'outline', run: () => dealDeskApi.claim(deal.id), ok: 'Deal claimed — it’s in Working / Deposit' });
        if (perms.assignFm) main.push({ key: 'assign', label: 'Assign FM…', icon: <UserPlus className="size-4" />, variant: 'outline', onClick: () => openAssign('fm') });
      }
      break;
    case 'in_fi':
      tone = 'emerald';
      icon = <PenLine className="size-5" />;
      title = deal.financeManager?.id === meId ? 'You’re working this deal' : `${deal.financeManager?.name || 'A Finance Manager'} is working this deal`;
      body = deal.selectedLender ? `Going with ${deal.selectedLender.name} at ${deal.selectedLender.rate}%. Print the summary for the customer, then mark it signed.` : 'Pick the lender in Numbers & lenders, print the summary, then mark it signed.';
      if (canShowMarkSigned({ markSigned: perms.markSigned, stage: deal.stage, dead: deal.dead })) {
        main.push({ key: 'signed', label: 'Mark signed', icon: <PenLine className="size-4" />, variant: 'success', onClick: () => openModal('signed') });
      }
      break;
    case 'signed':
      tone = 'emerald';
      icon = <CheckCircle2 className="size-5" />;
      title = 'Signed — waiting for funding';
      body = deal.dcDealNumber
        ? `${DC_DEAL_ID_LABEL} ${deal.dcDealNumber}. Mark it funded when the lender pays.`
        : 'Mark it funded when the lender pays.';
      if (perms.markFunded) main.push({ key: 'funded', label: 'Mark funded', icon: <BadgeDollarSign className="size-4" />, variant: 'success', run: () => dealDeskApi.changeStage(deal.id, 'funded'), ok: 'Marked funded' });
      break;
    case 'funded':
      tone = 'emerald';
      icon = <BadgeDollarSign className="size-5" />;
      title = 'Funded';
      body = deal.dcDealNumber
        ? `${DC_DEAL_ID_LABEL} ${deal.dcDealNumber}. ${perms.undoFunded ? 'This deal is complete. Marked funded by mistake? Use More → Undo Funded.' : 'This deal is complete.'}`
        : perms.undoFunded ? 'This deal is complete. Marked funded by mistake? Use More → Undo Funded.' : 'This deal is complete.';
      break;
    case 'cancelled':
      tone = 'rose';
      icon = <Ban className="size-5" />;
      title = 'Cancelled';
      body = deal.cancelReason || '';
      break;
    case 'follow_up': {
      tone = 'muted';
      icon = <Hourglass className="size-5" />;
      title = 'Follow Up — waiting on the customer';
      const backTo = followUpReturnStage(deal);
      body = backTo
        ? `Parked here until the customer responds. One click puts it back in ${STAGE_META[backTo]?.label || backTo}.`
        : 'Parked here until the customer responds. Pick the status to return to.';
      if (backTo) {
        main.push({
          key: backTo === 'structured' || backTo === 'ready_for_fi' || backTo === 'in_fi' ? (backTo === 'in_fi' ? 'startFi' : backTo === 'ready_for_fi' ? 'approve' : 'analyze') : 'followUpBack',
          label: followUpBackLabel(deal),
          icon: <Undo2 className="size-4" />,
          variant: 'success',
          gate: backTo === 'structured' || backTo === 'ready_for_fi' || backTo === 'in_fi',
          run: () => dealDeskApi.changeStage(deal.id, backTo),
          ok: `Back to ${STAGE_META[backTo]?.label || backTo}`,
        });
      }
      break;
    }
  }
  if (canShowMarkSigned({ markSigned: perms.markSigned, stage: deal.stage, dead: deal.dead }) && !main.some((a) => a.key === 'signed')) {
    main.push({ key: 'signed', label: 'Mark signed', icon: <PenLine className="size-4" />, variant: deal.stage === 'in_fi' ? 'success' : 'outline', onClick: () => openModal('signed') });
  }
  if (canMoveToFollowUp(deal) && !main.some((a) => a.key === 'followUp')) {
    main.push({
      key: 'followUp',
      label: 'Move to Follow Up',
      icon: <Hourglass className="size-4" />,
      variant: 'outline',
      run: () => dealDeskApi.changeStage(deal.id, 'follow_up'),
      ok: 'Moved to Follow Up',
    });
  }
  if (!title) return null;

  /* everything else → More */
  const more: Parameters<typeof Menu>[0]['items'] = [];
  if (canEditDeal({ permissions: perms, deal, meId: boot?.actor.id }) && !main.some((m) => m.href)) more.push({ label: 'Edit deal', icon: <Pencil />, hint: 'Opens the worksheet steps', onClick: () => (window.location.href = `/crm/deal-desk/new?edit=${deal.id}`) });
  if (perms.analyze && deal.stage === 'structured') more.push({ label: 'Re-run Deal Builder', icon: <Bot />, onClick: () => run({ key: 'analyze', label: '', icon: null, gate: true, run: () => dealDeskApi.analyze(deal.id) }) });
  if (perms.requestInfo) more.push({ label: 'Request info', icon: <MessageCircleQuestion />, hint: 'Sends it back to the salesperson', onClick: () => openModal('info') });
  if (perms.back && perms.backTo) more.push({ label: `Back a step`, icon: <StepBack />, hint: `Return to “${STAGE_NAME[perms.backTo] || perms.backTo}” to fix something`, onClick: () => openModal('back') });
  if (canShowMoveBack({ moveBack: perms.moveBack, stage: deal.stage, stageHistory: deal.stageHistory })) {
    more.push({ label: 'Move back', icon: <StepBack />, hint: 'Pick an earlier stage. Auto-advance stays held until someone moves it forward.', onClick: () => openModal('moveBack') });
  }
  if (perms.assignFm || perms.assignReviewer || perms.assignSalesperson) more.push('divider');
  if (perms.assignFm) more.push({ label: deal.financeManager ? 'Reassign Finance Manager' : 'Assign Finance Manager', icon: <UserPlus />, hint: 'Skip the rotation', onClick: () => openAssign('fm') });
  if (perms.assignReviewer && deskOwnerShown(boot)) more.push({ label: deal.reviewer ? 'Hand desk work to…' : 'Assign desk owner', icon: <Users />, onClick: () => openAssign('reviewer') });
  if (perms.assignSalesperson) more.push({ label: 'Change salesperson', icon: <User />, onClick: () => openAssign('salesperson') });
  if (perms.returnToQueue || perms.release || perms.revealSsn || perms.downloadSummary) more.push('divider');
  if (deal.vehicle?.stockNumber || deal.vehicle?.vin)
    more.push({
      label: 'Request vehicle transfer',
      icon: <Truck />,
      hint: 'Puts this car in line for a lot tech',
      onClick: () => {
        const ref = deal.vehicle?.stockNumber || (deal.vehicle?.vin || '').slice(-6);
        const label = [deal.vehicle?.year, deal.vehicle?.make, deal.vehicle?.model, deal.vehicle?.color].filter(Boolean).join(' ');
        window.location.href = `/crm/transfers?request=1&ref=${encodeURIComponent(ref)}&label=${encodeURIComponent(label)}&deal=${deal.id}`;
      },
    });
  if (perms.downloadSummary) more.push({ label: 'Open summary PDF', icon: <FileDown />, hint: 'Opens in a new tab to print', onClick: () => dealDeskApi.downloadSummary(deal.id, deal.dealNumber, true).catch((e) => toast({ title: 'Couldn’t build the PDF', body: e.message, tone: 'error' })) });
  if (followUpInMoreMenu(deal)) {
    more.push({
      label: 'Move to Follow Up',
      icon: <Hourglass />,
      hint: 'Park it until the customer responds',
      onClick: () => run({ key: 'followUp', label: 'Move to Follow Up', icon: null, run: () => dealDeskApi.changeStage(deal.id, 'follow_up'), ok: 'Moved to Follow Up' }),
    });
  }
  if (perms.returnToQueue) more.push({ label: 'Put back in queue', icon: <Undo2 />, onClick: () => run({ key: 'return', label: '', icon: null, run: () => dealDeskApi.returnToQueue(deal.id), ok: 'Back in the queue' }) });
  if (perms.release) more.push({ label: 'Release to F&I queue', icon: <LogOut />, onClick: () => openModal('release') });
  if (perms.revealSsn) more.push({ label: 'View SSN', icon: <Eye />, hint: 'Logged', onClick: () => openModal('ssn') });
  if (perms.closeAsDuplicate) more.push('divider', { label: 'Close as duplicate of #N', icon: <Archive />, hint: 'Same customer twice — leaves every count, can be reopened', onClick: () => openModal('duplicate') });
  if (perms.reopenDuplicate) more.push('divider', { label: 'Reopen', icon: <ArchiveRestore />, hint: `Back to ${STAGE_META[deal.stage]?.label || deal.stage}`, onClick: () => run({ key: 'reopenDup', label: 'Reopen', icon: null, run: () => dealDeskApi.reopenDuplicate(deal.id), ok: 'Deal reopened' }) });
  if (perms.markDead) more.push('divider', { label: 'Dead Deal', icon: <Archive />, tone: 'danger', hint: 'Archive it with a reason — can be restored', onClick: () => openModal('dead') });
  if (perms.restoreDead) more.push('divider', { label: 'Restore deal', icon: <ArchiveRestore />, hint: `Back to ${STAGE_META[deal.stage]?.label || deal.stage}`, onClick: () => run({ key: 'restore', label: 'Restore', icon: null, run: () => dealDeskApi.restoreDead(deal.id), ok: 'Deal restored' }) });
  if (perms.undoFunded) more.push('divider', { label: 'Undo Funded (admin)', icon: <Undo2 />, tone: 'danger', hint: 'Back to Signed — for a mistake', onClick: () => openModal('undoFunded') });
  if (perms.deleteDraft) more.push('divider', { label: 'Delete draft', icon: <Trash2 />, tone: 'danger', hint: 'Removes it and its documents', onClick: () => openModal('delete') });
  else if (perms.cancel) more.push('divider', { label: 'Cancel deal', icon: <Ban />, tone: 'danger', onClick: () => openModal('cancel') });
  while (more.length && more[0] === 'divider') more.shift();

  const toneCls = {
    primary: 'border-primary/30 bg-primary/5 [--ic:var(--primary)]',
    amber: 'border-amber-500/40 bg-amber-500/10',
    violet: 'border-violet-500/30 bg-violet-500/10',
    emerald: 'border-emerald-500/30 bg-emerald-500/5',
    orange: 'border-orange-500/40 bg-orange-500/10',
    rose: 'border-rose-500/30 bg-rose-500/10',
    muted: 'border-border bg-muted/40',
  }[tone];
  const iconCls = {
    primary: 'bg-primary text-primary-foreground', amber: 'bg-amber-500 text-white', violet: 'bg-violet-500 text-white', emerald: 'bg-emerald-600 text-white',
    orange: 'bg-orange-500 text-white', rose: 'bg-rose-500 text-white', muted: 'bg-muted text-muted-foreground',
  }[tone];

  return (
    <div className={cn('relative z-20 mt-4 rounded-2xl border p-4 sm:p-5', deal.stage === 'processing' && 'overflow-hidden', toneCls)}>
      {deal.stage === 'processing' && (
        <>
          <div aria-hidden className="absolute inset-y-0 -left-1/3 w-1/3 animate-[dd-scan_2.2s_linear_infinite] bg-linear-to-r from-transparent via-violet-400/20 to-transparent" />
          <style>{`@keyframes dd-scan{to{transform:translateX(400%)}}`}</style>
        </>
      )}
      <div className="flex flex-col gap-4 md:flex-row md:items-center">
        <div className="flex min-w-0 flex-1 gap-3">
          <span className={cn('grid size-10 shrink-0 place-items-center rounded-xl shadow-sm', iconCls)}>{icon}</span>
          <div className="min-w-0">
            <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">Next step</div>
            <div className="text-base font-semibold sm:text-lg">{title}</div>
            {body && <div className="mt-0.5 text-sm text-muted-foreground">{body}</div>}
            {blocked && (
              <div role="alert" className="mt-2 rounded-lg border border-amber-500/40 bg-amber-500/15 px-3 py-2 text-sm text-amber-950 dark:text-amber-50">
                <div className="font-semibold">{blocked.title}</div>
                {blocked.body && <div className="mt-0.5 text-xs opacity-80">{blocked.body}</div>}
              </div>
            )}
            {soldBlock && (
              <div role="alert" className="mt-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-sm text-rose-950 dark:text-rose-50">
                <div className="font-semibold">{soldBlock.message}</div>
                {soldBlock.alternatives.length > 0 && (
                  <ul className="mt-2 space-y-1 text-xs">
                    {soldBlock.alternatives.map((row) => (
                      <li key={row.vehicleId || row.stockNumber}>
                        {[row.year, row.make, row.model].filter(Boolean).join(' ')}
                        {row.stockNumber ? ` · ${row.stockNumber}` : ''}
                        {row.payment != null ? ` · ${row.payment}/mo` : ''}
                      </li>
                    ))}
                  </ul>
                )}
                {soldBlock.canOverride && (
                  <label className="mt-2 flex cursor-pointer items-start gap-2 text-xs">
                    <input type="checkbox" checked={soldOverride} onChange={(e) => setSoldOverride(e.target.checked)} className="mt-0.5 size-4 accent-[var(--primary)]" />
                    <span>I’m a manager and I want to continue with this sold unit anyway. This is logged.</span>
                  </label>
                )}
              </div>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {deal.stage === 'offered' && <OfferCountdown expiresAt={deal.offer?.expiresAt} offeredAt={deal.offer?.offeredAt} big={perms.acceptOffer} />}
          {isFollowUpStage(deal.stage) && !followUpReturnStage(deal) && (
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <Select value={followUpPick} onChange={(e) => setFollowUpPick(e.target.value)} aria-label="Status to return to" className="h-11 min-w-[12rem]">
                <option value="">Pick a status</option>
                {followUpPickerStages().map((option) => (
                  <option key={option.stage} value={option.stage}>{option.label}</option>
                ))}
              </Select>
              <Button
                size="lg"
                variant="success"
                disabled={!followUpPick}
                loading={busy === 'followUpBack'}
                icon={<Undo2 className="size-4" />}
                onClick={() => run({
                  key: followUpPick === 'structured' || followUpPick === 'ready_for_fi' || followUpPick === 'in_fi' ? (followUpPick === 'in_fi' ? 'startFi' : followUpPick === 'ready_for_fi' ? 'approve' : 'analyze') : 'followUpBack',
                  label: 'Back',
                  icon: null,
                  gate: followUpPick === 'structured' || followUpPick === 'ready_for_fi' || followUpPick === 'in_fi',
                  run: () => dealDeskApi.changeStage(deal.id, followUpPick),
                  ok: `Back to ${STAGE_META[followUpPick as keyof typeof STAGE_META]?.label || followUpPick}`,
                })}
              >
                Back
              </Button>
            </div>
          )}
          {main.map((a) =>
            a.href ? (
              <Link key={a.key} href={a.href}><Button size="lg" icon={a.icon}>{a.label}</Button></Link>
            ) : (
              <Button key={a.key} size="lg" variant={a.variant || 'primary'} loading={busy === a.key} icon={a.icon} onClick={() => run(a)}>{a.label}</Button>
            ),
          )}
          {more.length > 0 && (
            <Menu
              trigger={<Button size="lg" variant="outline" icon={<MoreHorizontal className="size-4" />} loading={!!busy && !main.some((m) => m.key === busy)}>More</Button>}
              items={more}
            />
          )}
        </div>
      </div>
    </div>
  );
}

/* ───────────────────────── modals ───────────────────────── */

function DealModals({
  deal, perms, modal, setModal, assignRole, setAssignRole, onDeal,
}: {
  deal: DealDetail; perms: DealPermissions; modal: ModalKind; setModal: (m: ModalKind) => void;
  assignRole: AssignRole; setAssignRole: (r: AssignRole) => void; onDeal: (d?: DealDetail) => void;
}) {
  const [busy, setBusy] = React.useState<string | null>(null);
  const [note, setNote] = React.useState('');
  const [override, setOverride] = React.useState(false);
  const [ssn, setSsn] = React.useState<string | null>(null);
  const [moveTo, setMoveTo] = React.useState('');
  const [moveError, setMoveError] = React.useState<string | null>(null);
  const [dcNumber, setDcNumber] = React.useState('');
  const [signedError, setSignedError] = React.useState<string | null>(null);
  const { boot: signedBoot } = useBootstrap();
  const [fmConfirmed, setFmConfirmed] = React.useState(true);
  const close = () => {
    setModal(null);
    setNote('');
    setOverride(false);
    setSsn(null);
    setMoveTo('');
    setMoveError(null);
    setDcNumber('');
    setSignedError(null);
    setFmConfirmed(true);
  };
  React.useEffect(() => {
    if (modal === 'signed') {
      setDcNumber(dcDealNumberPrefill(deal.dcDealNumber));
      setSignedError(null);
      // Pre-checked so confirming stays one click on "Mark signed".
      setFmConfirmed(true);
    }
    if (modal === 'moveBack') {
      setMoveTo(previousMoveBackStage(deal) || '');
      setNote('');
      setMoveError(null);
    }
    // Prefill only when a dialog opens, so typing is not overwritten by a refresh.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modal]);
  const earlierStages = earlierMoveBackStages(deal);
  const signedFormatWarning = dcDealNumberFormatWarning(dcNumber);
  const run = async (key: string, fn: () => Promise<{ deal: DealDetail }>, success?: string) => {
    setBusy(key);
    try {
      const res = await fn();
      onDeal(res.deal);
      if (success) toast({ title: success, tone: 'success' }, 3000);
      close();
    } catch (e: any) {
      const gate = stageGateFailure(key, e);
      if (gate) toast({ title: gate.title, body: gate.body, tone: 'warn' }, 12000);
      else toast({ title: 'That didn’t work', body: e.message, tone: 'error' }, 8000);
    } finally {
      setBusy(null);
    }
  };
  const blocking = (deal.analysis?.flags || []).filter((f) => f.level === 'block');

  return (
    <>
      <Modal open={modal === 'info'} onClose={close} title="What’s missing?" description="The salesperson gets this right away and the deal moves to “Needs info”." footer={<><Button variant="outline" onClick={close}>Cancel</Button><Button variant="warn" loading={busy === 'info'} disabled={note.trim().length < 3} onClick={() => run('info', () => dealDeskApi.requestInfo(deal.id, note.trim()), 'Sent back to the salesperson')}>Send request</Button></>}>
        <div className="mb-3 flex flex-wrap gap-1.5">
          {['Upload proof of income', 'Need a clear photo of the driver’s license', 'Confirm trade payoff amount', 'Book value is missing', 'Customer needs to sign the credit authorization', 'First-time buyer — need paystubs'].map((s) => (
            <button key={s} onClick={() => setNote((n) => (n ? `${n}\n${s}` : s))} className="rounded-full border border-border px-2.5 py-1 text-xs hover:border-primary/40 hover:bg-primary/5">{s}</button>
          ))}
        </div>
        <Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Be specific so they can fix it in one go" rows={4} autoFocus />
      </Modal>

      <Modal open={modal === 'back'} onClose={close} title={`Move back to “${STAGE_NAME[perms.backTo || ''] || perms.backTo}”?`} description="Use this when something earlier was entered wrong. Everyone on the deal sees why." footer={<><Button variant="outline" onClick={close}>Cancel</Button><Button loading={busy === 'back'} disabled={note.trim().length < 3} icon={<StepBack className="size-4" />} onClick={() => run('back', () => dealDeskApi.backStep(deal.id, note.trim()), 'Moved back a step')}>Move back</Button></>}>
        {deal.stage === 'in_fi' && <p className="mb-3 rounded-lg bg-amber-500/10 px-3 py-2 text-sm text-amber-800 dark:text-amber-200">The Finance Manager is taken off the deal. After it’s fixed and approved again it goes back into the rotation.</p>}
        {deal.stage === 'offered' && <p className="mb-3 rounded-lg bg-amber-500/10 px-3 py-2 text-sm text-amber-800 dark:text-amber-200">The current offer to {deal.offer?.fmName || 'the Finance Manager'} is withdrawn.</p>}
        <div className="mb-3 flex flex-wrap gap-1.5">
          {['Wrong sale price', 'Wrong trade payoff', 'Credit score changed', 'Wrong vehicle / VIN', 'Down payment changed', 'Customer changed vehicles'].map((s) => (
            <button key={s} onClick={() => setNote(s)} className="rounded-full border border-border px-2.5 py-1 text-xs hover:border-primary/40 hover:bg-primary/5">{s}</button>
          ))}
        </div>
        <Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="What needs fixing?" rows={3} autoFocus />
      </Modal>

      <Modal
        open={modal === 'moveBack'}
        onClose={close}
        title="Move this deal back?"
        description="Pick an earlier stage and say why. Auto-advance will not move it forward again until a person advances it or something material changes."
        footer={
          <>
            <Button variant="outline" onClick={close}>Cancel</Button>
            <Button
              loading={busy === 'moveBack'}
              disabled={note.trim().length < 3 || !moveTo}
              icon={<StepBack className="size-4" />}
              onClick={async () => {
                const body = moveBackBody(note, moveTo);
                if (!body) {
                  setMoveError('Add a reason for moving this deal back.');
                  return;
                }
                setBusy('moveBack');
                setMoveError(null);
                try {
                  const res = await dealDeskApi.moveStageBack(deal.id, body);
                  onDeal(res.deal);
                  toast({ title: `Moved back to ${stageDisplayLabel(body.to || res.deal.stage) || 'an earlier stage'}`, tone: 'success' }, 3000);
                  close();
                } catch (e: unknown) {
                  const message = e instanceof Error ? e.message : 'Couldn’t move the deal back.';
                  setMoveError(message);
                  toast({ title: 'Couldn’t move the deal back', body: message, tone: 'error' }, 8000);
                } finally {
                  setBusy(null);
                }
              }}
            >
              Move back
            </Button>
          </>
        }
      >
        {deal.stage === 'in_fi' && <p className="mb-3 rounded-lg bg-amber-500/10 px-3 py-2 text-sm text-amber-800 dark:text-amber-200">The Finance Manager is taken off the deal unless you move it back to Working / Deposit or In F&I.</p>}
        {deal.stage === 'offered' && <p className="mb-3 rounded-lg bg-amber-500/10 px-3 py-2 text-sm text-amber-800 dark:text-amber-200">The current offer to {deal.offer?.fmName || 'the Finance Manager'} is withdrawn.</p>}
        <Field label="Earlier stage" required className="mb-3">
          <Select value={moveTo} onChange={(e) => setMoveTo(e.target.value)} aria-label="Earlier stage">
            {earlierStages.map((option) => (
              <option key={option.stage} value={option.stage}>{option.label}</option>
            ))}
          </Select>
        </Field>
        <div className="mb-3 flex flex-wrap gap-1.5">
          {['Customer still shopping', 'Wrong sale price', 'Missing documents', 'Wrong vehicle / VIN', 'Needs more info'].map((s) => (
            <button key={s} type="button" onClick={() => setNote(s)} className="rounded-full border border-border px-2.5 py-1 text-xs hover:border-primary/40 hover:bg-primary/5">{s}</button>
          ))}
        </div>
        <Field label="Reason" required error={moveError || undefined}>
          <Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Why is this deal moving back?" rows={3} autoFocus />
        </Field>
      </Modal>

      <Modal
        open={modal === 'signed'}
        onClose={close}
        title={`Mark deal #${deal.dealNumber} signed?`}
        description="Enter the DealersCloud Deal ID from the signed deal. Numbers only."
        footer={
          <>
            <Button variant="outline" onClick={close}>Cancel</Button>
            <Button
              variant="success"
              loading={busy === 'signed'}
              disabled={!dcNumber.trim() || !fmConfirmed}
              icon={<PenLine className="size-4" />}
              onClick={async () => {
                const body = markSignedBody(dcNumber);
                if (!body) {
                  setSignedError(dcDealNumberError(dcNumber));
                  return;
                }
                setBusy('signed');
                setSignedError(null);
                try {
                  const res = await dealDeskApi.changeStage(
                  deal.id,
                  'signed',
                  undefined,
                  body.dcDealNumber,
                  signedConfirmBody({ confirmed: fmConfirmed }),
                );
                  onDeal(res.deal);
                  const notices = signedResponseWarnings(res);
                  if (notices.length) toast({ title: 'Marked signed', body: notices.join(' '), tone: 'warn' }, 10000);
                  else toast({ title: 'Marked signed', tone: 'success' }, 3000);
                  close();
                } catch (e: unknown) {
                  const message = e instanceof Error ? e.message : 'Couldn’t mark the deal signed.';
                  setSignedError(message);
                  toast({ title: 'Couldn’t mark signed', body: message, tone: 'error' }, 8000);
                } finally {
                  setBusy(null);
                }
              }}
            >
              Mark signed
            </Button>
          </>
        }
      >
        <Field
          label={DC_DEAL_ID_LABEL}
          required
          error={signedError || undefined}
        >
          <Input
            value={dcNumber}
            onChange={(e) => {
              setDcNumber(stripDcDealNumberInput(e.target.value));
              setSignedError(null);
            }}
            inputMode="numeric"
            pattern="[0-9]*"
            autoComplete="off"
            placeholder="919674"
            aria-label={DC_DEAL_ID_LABEL}
            autoFocus
          />
        </Field>
        <p className="mt-1.5 text-xs text-muted-foreground">{DC_DEAL_ID_HELPER}</p>
        {signedFormatWarning && !signedError && (
          <p className="mt-1.5 text-xs text-amber-700 dark:text-amber-300" role="status">{signedFormatWarning}</p>
        )}
        <div className="mt-4" data-testid="signed-fm-confirm">
          <Checkbox
            checked={fmConfirmed}
            onChange={setFmConfirmed}
            label={<span className="font-medium">{signedConfirmLabel(confirmingFm({ assignedFm: deal.financeManager, me: signedBoot?.actor }))}</span>}
          />
        </div>
      </Modal>

      <Modal open={modal === 'cancel'} onClose={close} title={`Cancel deal #${deal.dealNumber}?`} description="This closes the deal for everyone. It stays in history." footer={<><Button variant="outline" onClick={close}>Keep deal</Button><Button variant="danger" loading={busy === 'cancel'} disabled={note.trim().length < 3} onClick={() => run('cancel', () => dealDeskApi.changeStage(deal.id, 'cancelled', note.trim()), 'Deal cancelled')}>Cancel deal</Button></>}>
        <Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Reason (e.g. customer bought elsewhere)" rows={3} autoFocus />
      </Modal>

      <Modal
        open={modal === 'dead'}
        onClose={close}
        size="sm"
        title="Why are you marking this deal dead?"
        description={`Deal #${deal.dealNumber} moves to the Dead deals tab. Anyone can restore it later, and your reason is saved in its log.`}
        footer={<><Button variant="outline" onClick={close}>Keep it</Button><Button variant="danger" icon={<Archive className="size-4" />} loading={busy === 'dead'} disabled={note.trim().length < 3} onClick={() => run('dead', () => dealDeskApi.markDead(deal.id, note.trim()), 'Marked Dead')}>Mark as dead</Button></>}
      >
        <div className="mb-3 flex flex-wrap gap-1.5">
          {['Customer bought elsewhere', 'Couldn’t get approved', 'Customer stopped responding', 'Changed their mind', 'Duplicate deal', 'Vehicle sold to someone else'].map((r) => (
            <button key={r} type="button" onClick={() => setNote(r)} className={cn('rounded-full border px-2.5 py-1 text-xs', note === r ? 'border-primary bg-primary/10 text-primary' : 'border-border hover:border-primary/40 hover:bg-primary/5')}>{r}</button>
          ))}
        </div>
        <Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Explain why this deal is dead…" rows={3} autoFocus aria-label="Reason" />
      </Modal>

      <DuplicateCloseModal open={modal === 'duplicate'} deal={deal} onClose={close} onDeal={onDeal} busy={busy} setBusy={setBusy} />

      <DepositModal open={modal === 'deposit'} deal={deal} onClose={close} onDeal={onDeal} />

      <Modal
        open={modal === 'undoFunded'}
        onClose={close}
        size="sm"
        title={`Undo Funded on #${deal.dealNumber}?`}
        description="The deal goes back to Signed, so it can be fixed and marked funded again. Your name and reason are saved in its history."
        footer={<><Button variant="outline" onClick={close}>Keep it funded</Button><Button variant="danger" icon={<Undo2 className="size-4" />} loading={busy === 'undoFunded'} disabled={note.trim().length < 3} onClick={() => run('undoFunded', () => dealDeskApi.undoFunded(deal.id, note.trim()), 'Back to Signed')}>Undo Funded</Button></>}
      >
        <Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Why? (e.g. marked funded on the wrong deal)" rows={3} autoFocus />
      </Modal>

      <Modal
        open={modal === 'delete'}
        onClose={close}
        title={`Delete draft #${deal.dealNumber}?`}
        description="The draft, its uploaded documents and its messages are removed for good. This can’t be undone."
        size="sm"
        footer={<><Button variant="outline" onClick={close}>Keep draft</Button><Button variant="danger" loading={busy === 'delete'} icon={<Trash2 className="size-4" />} onClick={async () => { setBusy('delete'); try { await dealDeskApi.deleteDraft(deal.id); toast({ title: `Draft #${deal.dealNumber} deleted`, tone: 'success' }, 3000); window.location.href = '/crm/deal-desk'; } catch (e: any) { toast({ title: 'Couldn’t delete the draft', body: e.message, tone: 'error' }); setBusy(null); } }}>Delete draft</Button></>}
      >
        <p className="text-sm text-muted-foreground">{deal.customer?.firstName || deal.customer?.lastName ? `${deal.customer?.firstName || ''} ${deal.customer?.lastName || ''}`.trim() : 'This customer'} won’t appear in Drafts anymore.</p>
      </Modal>

      <Modal open={modal === 'release'} onClose={close} title="Release back to the F&I queue?" description="It goes back into the 5-minute rotation for the next Finance Manager." footer={<><Button variant="outline" onClick={close}>Keep it</Button><Button loading={busy === 'release'} onClick={() => run('release', () => dealDeskApi.release(deal.id, note.trim() || undefined), 'Released to the F&I queue')}>Release</Button></>}>
        <Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional note for the next Finance Manager" rows={3} />
      </Modal>

      <Modal open={modal === 'approve'} onClose={close} title="This deal has blocking issues" footer={<><Button variant="outline" onClick={close}>Fix first</Button>{perms.approveOverride && <Button variant="danger" disabled={!override} loading={busy === 'approve'} onClick={() => run('approve', () => dealDeskApi.approve(deal.id, true), 'Approved with manager override')}>Approve anyway</Button>}</>}>
        <ul className="space-y-2">
          {blocking.map((f) => <li key={f.code} className="flex items-center gap-2 text-sm text-rose-700 dark:text-rose-300"><CircleAlert className="size-4" />{f.message}</li>)}
        </ul>
        {perms.approveOverride ? (
          <Checkbox className="mt-4" checked={override} onChange={setOverride} label="I’m a manager and I approve this deal for F&I anyway. This is logged." />
        ) : (
          <p className="mt-4 text-sm text-muted-foreground">Fix these, re-run the Deal Builder, or ask a manager to approve with override.</p>
        )}
      </Modal>

      <Modal open={modal === 'ssn'} onClose={close} title="Social Security number" description="Viewing the full number is logged to the deal’s audit trail." size="sm" footer={!ssn && <Button loading={busy === 'ssn'} icon={<Lock className="size-4" />} onClick={async () => { setBusy('ssn'); try { const r = await dealDeskApi.revealSsn(deal.id); setSsn(r.ssn); } catch (e: any) { toast({ title: 'Can’t reveal', body: e.message, tone: 'error' }); } finally { setBusy(null); } }}>Reveal</Button>}>
        <div className="rounded-xl border border-border bg-muted/40 py-4 text-center font-mono text-2xl tracking-widest">{ssn || deal.creditApp.ssnMasked || '—'}</div>
      </Modal>

      <AssignModal open={modal === 'assign'} onClose={close} deal={deal} perms={perms} role={assignRole} setRole={setAssignRole} onDeal={onDeal} />
    </>
  );
}

let peopleCache: Person[] | null = null;

function AssignModal({ open, onClose, deal, perms, role, setRole, onDeal }: { open: boolean; onClose: () => void; deal: DealDetail; perms: DealPermissions; role: AssignRole; setRole: (r: AssignRole) => void; onDeal: (d?: DealDetail) => void }) {
  const { boot } = useBootstrap();
  const [people, setPeople] = React.useState<Person[] | null>(peopleCache);
  const [q, setQ] = React.useState('');
  const [pick, setPick] = React.useState<string | null>(null);
  const [note, setNote] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!open) return;
    setPick(null);
    setNote('');
    setQ('');
    setErr(null);
    if (!peopleCache) dealDeskApi.people().then((r) => { peopleCache = r.people; setPeople(r.people); }).catch((e) => setErr(e.message));
  }, [open]);

  const roles: { value: AssignRole; label: string }[] = [];
  if (perms.assignFm) roles.push({ value: 'fm', label: 'Finance Manager' });
  if (perms.assignReviewer && deskOwnerShown(boot)) roles.push({ value: 'reviewer', label: 'Desk owner' });
  if (perms.assignSalesperson) roles.push({ value: 'salesperson', label: 'Salesperson' });
  const current = role === 'fm' ? deal.financeManager || (deal.stage === 'offered' ? { id: deal.offer?.fmId, name: deal.offer?.fmName || '' } : null) : role === 'reviewer' ? deal.reviewer : deal.salesperson;
  const filtered = (people || []).filter((p) => !q || `${p.name} ${p.email || ''} ${p.role || ''} ${p.department || ''}`.toLowerCase().includes(q.toLowerCase())).slice(0, 60);
  const effect =
    role === 'fm'
      ? 'Changes only the Finance Manager. The stage stays the same.'
      : role === 'reviewer'
        ? deal.stage === 'submitted'
          ? 'Picks the deal up for this person.'
          : 'This person becomes the desk owner and can run the Deal Builder, request info and approve.'
        : 'Changes who gets credit and notifications as the salesperson.';

  const save = async () => {
    if (!pick) return;
    setBusy(true);
    setErr(null);
    try {
      const r = await dealDeskApi.assign(deal.id, role, pick, note.trim() || undefined);
      onDeal(r.deal);
      toast({ title: `Assigned to ${(people || []).find((p) => p.id === pick)?.name || 'them'}`, tone: 'success' }, 3000);
      onClose();
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Assign this deal"
      description="For when someone is already working it — they’re notified right away."
      size="md"
      footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button loading={busy} disabled={!pick} icon={<UserPlus className="size-4" />} onClick={save}>Assign</Button></>}
    >
      {roles.length > 1 && <Segmented value={role} onChange={setRole} options={roles} className="mb-3 w-full" />}
      <div className="mb-3 rounded-lg bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
        <b className="text-foreground">{current?.name ? `Now: ${current.name}. ` : 'Nobody yet. '}</b>
        {effect}
      </div>
      <div className="relative mb-2">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search people" className="pl-9" autoFocus />
      </div>
      <div className="max-h-64 overflow-y-auto rounded-xl border border-border">
        {!people && !err ? (
          <div className="space-y-2 p-3"><Skeleton className="h-9" /><Skeleton className="h-9" /></div>
        ) : filtered.length ? (
          filtered.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setPick(p.id)}
              className={cn('flex w-full items-center gap-3 border-b border-border/60 px-3 py-2 text-left last:border-0 hover:bg-muted', pick === p.id && 'bg-primary/10')}
            >
              <Avatar name={p.name} size="sm" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{p.name}{current?.id === p.id && <span className="ml-1.5 text-xs text-muted-foreground">(current)</span>}</span>
                <span className="block truncate text-xs text-muted-foreground">{[p.role, p.department, p.email].filter(Boolean).join(' · ')}</span>
              </span>
              {pick === p.id && <CheckCircle2 className="size-4 text-primary" />}
            </button>
          ))
        ) : (
          <div className="p-4 text-sm text-muted-foreground">No one matches.</div>
        )}
      </div>
      <Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note (optional) — e.g. “Already with the customer in his office”" rows={2} className="mt-3" />
      {role === 'fm' && perms.assignFm && deal.financeManager && (
        <Button
          className="mt-3 w-full"
          variant="outline"
          loading={busy}
          onClick={async () => {
            setBusy(true);
            setErr(null);
            try {
              const r = await dealDeskApi.clearFm(deal.id, note.trim() || undefined);
              onDeal(r.deal);
              toast({ title: 'Finance Manager cleared', body: 'The deal is unclaimed.', tone: 'success' }, 3000);
              onClose();
            } catch (e: any) {
              setErr(e.message);
            } finally {
              setBusy(false);
            }
          }}
        >
          Clear FM (back to unclaimed)
        </Button>
      )}
      {err && <p className="mt-2 text-sm text-rose-600">{err}</p>}
    </Modal>
  );
}

/* ───────────────────────── deal (overview) ───────────────────────── */

function KV({ k, v, mono }: { k: string; v: React.ReactNode; mono?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-dashed border-border/70 py-1.5 last:border-0">
      <dt className="shrink-0 text-xs text-muted-foreground">{k}</dt>
      <dd className={cn('min-w-0 truncate text-right text-sm font-medium', mono && 'font-mono text-xs')}>{v ?? '—'}</dd>
    </div>
  );
}
const yn = (v?: boolean) => (v === true ? 'Yes' : v === false ? 'No' : '—');
const METHOD: Record<string, string> = { cash: 'Cash', personal_check: 'Personal check', cashiers_check: 'Cashier’s check', card: 'Card (4% fee)' };

function Overview({ deal, perms, openAssign }: { deal: DealDetail; perms: DealPermissions; openAssign: (r: AssignRole) => void }) {
  const { boot } = useBootstrap();
  const c = deal.customer;
  const v = deal.vehicle;
  const t = deal.tradeIn;
  const fs = deal.fourSquare;
  const ca = deal.creditApp;
  const ws = deal.worksheet || {};
  const price = fs.salePrice ?? v.price;
  const lender = deal.selectedLender || rankUnverifiedLendersForDisplay(deal.lenderMatches).find((m) => m.fit !== 'fail');
  const contractMode = readFeatures(boot).purchaseContract && (fs.purchaseType || deal.purchaseType) === 'purchase_contract';
  const tradeList = summaryTradeLines(deal);
  return (
    <div className="space-y-4">
      {/* four square at a glance */}
      <Card className="overflow-hidden">
        <CardHeader icon={<LayoutGrid className="size-4" />} title="Four Square" actions={canEditDeal({ permissions: perms, deal, meId: boot?.actor.id }) && <Link href={`/crm/deal-desk/new?edit=${deal.id}`} className="text-xs font-medium text-primary hover:underline">Edit</Link>} />
        <div className="relative grid grid-cols-2">
          <div aria-hidden className="pointer-events-none absolute left-1/2 top-1/2 z-10 grid size-9 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-4 border-card bg-primary text-primary-foreground"><LayoutGrid className="size-4" /></div>
          <Sq icon={<Tag className="size-3.5" />} label="Price" big={money(price)} lines={[fs.firstTimeBuyer ? '1st-time buyer · get paystubs' : '', fs.preApproval?.has ? `Pre-approved${fs.preApproval.where ? ` at ${fs.preApproval.where}` : ''}` : '', fs.priceComments || '']} className="border-b border-r" />
          {tradeList ? (
            <TradeSquare lines={tradeList.lines} totals={tradeList.totals} />
          ) : (
            <Sq icon={<Repeat className="size-3.5" />} label="Trade-in" big={t.present ? money(t.allowance) : 'No trade'} lines={t.present ? [`Wants ${money(t.desiredValue)}`, `Payoff ${money(t.payoff)}${t.payoffPerDiem ? ` · ${money(t.payoffPerDiem, true)}/day` : ''}`] : []} className="border-b" />
          )}
          <Sq icon={<Wallet className="size-3.5" />} label={`Down · ${fs.purchaseType === 'cash' ? 'Cash deal' : contractMode ? 'Purchase contract' : 'Finance'}`} big={money(fs.downPayment ?? 0)} lines={[fs.downPaymentMethod ? METHOD[fs.downPaymentMethod] : '', fs.downPaymentWhen ? `Available ${fs.downPaymentWhen}` : '']} className="border-r" />
          {fs.purchaseType === 'cash' ? (
            <Sq icon={<Wallet className="size-3.5" />} label="Balance due" big={money(deal.analysis?.amountFinanced)} lines={['No financing']} />
          ) : contractMode ? (
            <Sq icon={<CalendarClock className="size-3.5" />} label="Contract payment" big={deal.contract?.monthlyPayment != null ? `${money(deal.contract.monthlyPayment)}/mo` : '—'} lines={[deal.contract?.rate != null ? `${deal.contract.rate}% APR` : 'Rate not set', deal.contract?.term != null ? `${deal.contract.term} months` : '', deal.contract?.amountFinanced != null ? `${money(deal.contract.amountFinanced)} financed` : '']} />
          ) : (
            <Sq icon={<CalendarClock className="size-3.5" />} label="Monthly payment" big={lender?.payment != null ? `${money(lender.payment)}/mo` : '—'} lines={[fs.desiredPayment ? `Wants ${money(fs.desiredPayment)}/mo` : '', `${lender?.term ?? fs.desiredTerm ?? '—'} months${lender?.rate ? ` at ${lender.rate}%` : ''}`]} />
          )}
        </div>
        {ws.deliveryToday && <div className="border-t border-border bg-emerald-500/5 px-4 py-2 text-xs font-medium text-emerald-700 dark:text-emerald-300">Customer will take delivery today if terms are agreeable</div>}
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader icon={<User className="size-4" />} title="Buyer" actions={canEditDeal({ permissions: perms, deal, meId: boot?.actor.id }) && <Link href={`/crm/deal-desk/new?edit=${deal.id}&focus=customer_name`} className="text-xs font-medium text-primary hover:underline">Edit</Link>} />
          <dl className="px-4 py-2 sm:px-5">
            <KV k="Name" v={deal.customerName} />
            <KV k="Phone" v={c.phone ? <span className="inline-flex flex-wrap items-center gap-2"><a className="text-primary hover:underline" href={`tel:${c.phone}`}>{c.phone}</a><SmsConsentBadge consent={deal.smsConsent} /></span> : '—'} />
            <KV k="Email" v={c.email ? <a className="text-primary hover:underline" href={`mailto:${c.email}`}>{c.email}</a> : '—'} />
            <KV k="Address" v={[c.address?.street, c.address?.city, c.address?.state, c.address?.zip].filter(Boolean).join(', ') || '—'} />
            <KV k="Co-signer" v={deal.coBuyer.present ? `${deal.coBuyer.firstName || ''} ${deal.coBuyer.lastName || ''}${deal.coBuyer.relationship ? ` (${deal.coBuyer.relationship})` : ''}` : 'None'} />
            {deal.coBuyer.present && <KV k="Co-signer contact" v={[deal.coBuyer.phone, deal.coBuyer.email].filter(Boolean).join(' · ') || '—'} />}
            {deal.coBuyer.present && (deal.coBuyer.employer || deal.coBuyer.grossMonthlyIncome) && (
              <KV k="Co-signer job · income" v={`${deal.coBuyer.employer || '—'}${deal.coBuyer.employmentMonths != null ? ` (${Math.floor(deal.coBuyer.employmentMonths / 12)}y ${deal.coBuyer.employmentMonths % 12}m)` : ''} · ${money(deal.coBuyer.grossMonthlyIncome)}/mo`} />
            )}
            <KV k="Lead source" v={ws.leadSource || '—'} />
            <KV k="Appt set · video sent" v={`${yn(ws.appointmentSet)} · ${yn(ws.walkaroundVideoSent)}`} />
          </dl>
        </Card>
        <Card>
          <CardHeader icon={<Car className="size-4" />} title="Vehicles" actions={canEditDeal({ permissions: perms, deal, meId: boot?.actor.id }) && <Link href={`/crm/deal-desk/new?edit=${deal.id}&focus=vehicle_id`} className="text-xs font-medium text-primary hover:underline">Edit</Link>} />
          <dl className="px-4 py-2 sm:px-5">
            <KV k="Buying" v={[deal.vehicleLabel, v.color].filter(Boolean).join(' · ') || '—'} />
            <KV k="VIN · stock · VTR" v={[v.vin, v.stockNumber, v.vtrNumber].filter(Boolean).join(' · ') || '—'} mono />
            {deal.dcDealNumber != null && deal.dcDealNumber > 0 && (deal.stage === 'signed' || deal.stage === 'funded' || deal.stage === 'in_fi') && (
              <KV k={DC_DEAL_ID_LABEL} v={String(deal.dcDealNumber)} mono />
            )}
            <KV k="Miles · condition" v={`${v.mileage != null ? `${v.mileage.toLocaleString()} mi` : '—'} · ${v.condition || '—'}`} />
            <KV k="Book value" v={v.bookValue ? `${money(v.bookValue)}${v.bookSource ? ` (${v.bookSource})` : ''}` : '—'} />
            {tradeList ? (
              <>
                {tradeList.lines.map((line) => (
                  <KV key={line.key} k={line.label} v={`${money(line.value)} value${line.acv != null ? ` · ACV ${money(line.acv)}` : ''} · payoff ${money(line.payoff ?? 0)}`} />
                ))}
                <KV k="Trade totals" v={`${money(tradeList.totals.tradeValue)} value · ${money(tradeList.totals.tradePayoff)} payoff · ${money(tradeList.totals.netTradeEquity)} equity`} />
              </>
            ) : (
              <>
                <KV k="Trade" v={t.present ? [[t.year, t.make, t.model, t.trim].filter(Boolean).join(' '), t.color].filter(Boolean).join(' · ') : 'None'} />
                {t.present && <KV k="Trade miles · lien" v={`${t.mileage != null ? `${t.mileage.toLocaleString()} mi` : '—'} · ${t.lienholder || 'none'}`} />}
              </>
            )}
          </dl>
        </Card>
        {fs.purchaseType !== 'cash' && (
        <Card className="md:col-span-2">
          <CardHeader icon={<ClipboardList className="size-4" />} title={contractMode ? 'Income' : 'Credit application'} actions={contractMode ? undefined : <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground"><Lock className="size-3" />Encrypted</span>} />
          <dl className="grid gap-x-8 px-4 py-2 sm:grid-cols-2 sm:px-5">
            <KV k="Employer" v={[ca.employer, ca.jobTitle].filter(Boolean).join(' · ') || '—'} />
            <KV k="Time at job" v={ca.employmentMonths != null ? `${Math.floor(ca.employmentMonths / 12)}y ${ca.employmentMonths % 12}m` : '—'} />
            <KV k="Gross income" v={`${money(ca.grossMonthlyIncome)}/mo${ca.otherMonthlyIncome ? ` + ${money(ca.otherMonthlyIncome)}` : ''}`} />
            <KV k="Housing" v={`${ca.housingStatus || '—'} · ${money(ca.housingPayment)}/mo`} />
            <KV k="Other debt" v={`${money(ca.monthlyDebt)}/mo`} />
            {!contractMode && <KV k="Credit score" v={ca.creditScore ? `${ca.creditScore} (${(ca.creditScoreSource || '').replace('_', ' ')})` : '—'} />}
            {!contractMode && <KV k="SSN" v={ca.ssnMasked || '—'} mono />}
            {!contractMode && <KV k="Credit authorization" v={ca.consent?.granted ? <span className="text-emerald-600">Granted {shortTime(ca.consent.at)}</span> : <span className="text-rose-600">Not captured</span>} />}
          </dl>
        </Card>
        )}
        <Card className="md:col-span-2">
          <CardHeader icon={<Users className="size-4" />} title="People on this deal" />
          <div className="grid gap-3 p-4 sm:grid-cols-3 sm:p-5">
            {([
              { role: 'Salesperson', p: deal.salesperson, assign: perms.assignSalesperson ? 'salesperson' : null },
              ...(deskOwnerShown(boot) ? [{ role: 'Desk owner', p: deal.reviewer, assign: perms.assignReviewer ? 'reviewer' : null }] : []),
              { role: 'Finance Manager', p: deal.financeManager || (deal.stage === 'offered' && deal.offer?.fmName ? { name: `${deal.offer.fmName} (offered)` } : null), assign: perms.assignFm ? 'fm' : null },
            ] as { role: string; p: { name: string } | null; assign: AssignRole | null }[]).map(({ role, p, assign }) => (
              <div key={role} className="flex items-center gap-3 rounded-xl border border-border p-3">
                <Avatar name={p?.name || '?'} size="md" />
                <div className="min-w-0 flex-1">
                  <Kicker>{role}</Kicker>
                  <div className="truncate text-sm font-medium">{p?.name || (deal.source === 'web' && role === 'Salesperson' ? 'Website' : 'Not assigned')}</div>
                </div>
                {assign && (
                  <Button size="sm" variant="ghost" onClick={() => openAssign(assign)} title={`Assign ${role}`}>{p ? 'Change' : 'Assign'}</Button>
                )}
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}

function TradeSquare({ lines, totals }: { lines: TradeLine[]; totals: TradeTotals }) {
  return (
    <div className="min-w-0 border-b border-border p-4">
      <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground"><Repeat className="size-3.5" />{lines.length > 1 ? `Trades · ${lines.length}` : 'Trade-in'}</div>
      <div className="mt-1 truncate text-xl font-bold tabular-nums sm:text-2xl">{lines.length ? money(totals.tradeValue) : 'No trade'}</div>
      <div className="mt-2 space-y-1">
        {lines.map((line) => (
          <div key={line.key} className="text-xs text-muted-foreground">
            <span className="font-medium text-foreground">{line.label}</span>
            {' · '}
            {money(line.value)} value
            {line.acv != null ? ` · ACV ${money(line.acv)}` : ''}
            {` · payoff ${money(line.payoff ?? 0)}`}
          </div>
        ))}
      </div>
      {lines.length > 0 && (
        <div className="mt-2 text-xs font-medium">
          Total value {money(totals.tradeValue)} · payoff {money(totals.tradePayoff)} · net equity {money(totals.netTradeEquity)}
        </div>
      )}
    </div>
  );
}

function Sq({ icon, label, big, lines, className }: { icon: React.ReactNode; label: string; big: string; lines: string[]; className?: string }) {
  return (
    <div className={cn('min-w-0 border-border p-4', className)}>
      <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{icon}{label}</div>
      <div className="mt-1 truncate text-xl font-bold tabular-nums sm:text-2xl">{big}</div>
      {lines.filter(Boolean).map((l, i) => <div key={i} className="truncate text-xs text-muted-foreground">{l}</div>)}
    </div>
  );
}

/* ───────────────────────── numbers & lenders ───────────────────────── */

function Numbers({ deal, perms, onDeal }: { deal: DealDetail; perms: DealPermissions; onDeal: (d?: DealDetail) => void }) {
  const { boot } = useBootstrap();
  const a = deal.analysis;
  const contractMode = readFeatures(boot).purchaseContract && (deal.fourSquare?.purchaseType || deal.purchaseType) === 'purchase_contract';
  const tradeList = summaryTradeLines(deal);
  const [showFails, setShowFails] = React.useState(false);
  const [showBlocked, setShowBlocked] = React.useState(false);
  if (!a)
    return (
      <Card className="p-8 text-center">
        <div className="mx-auto mb-3 grid size-12 place-items-center rounded-2xl bg-violet-500/10 text-violet-600"><Bot className="size-6" /></div>
        <div className="font-semibold">Not priced yet</div>
        <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">When the online sales team runs the Deal Builder, the full computation and every lender’s rate show up here.</p>
      </Card>
    );
  const cash = deal.fourSquare?.purchaseType === 'cash';
  const matches = rankUnverifiedLendersForDisplay(Array.isArray(deal.lenderMatches) ? deal.lenderMatches : []);
  const fits = contractMode ? [] : matches.filter((m) => m.fit !== 'fail');
  const fails = matches.filter((m) => m.fit === 'fail');
  const blocked = contractMode ? [] : doesntQualifyList(deal);
  const sel = deal.selectedLender;
  const shown = sel || fits[0];
  const fs = deal.fourSquare;
  const t = deal.tradeIn;
  const price = fs.salePrice ?? deal.vehicle.price ?? 0;
  const docFee = fs.docFee ?? 0;
  const tradeCredit = tradeList ? tradeList.totals.tradeValue : t.present ? t.allowance || 0 : 0;
  const taxable = Math.max(0, price + docFee - tradeCredit);
  const income = (deal.creditApp.grossMonthlyIncome || 0) + (deal.creditApp.otherMonthlyIncome || 0) + (deal.coBuyer.present ? deal.coBuyer.grossMonthlyIncome || 0 : 0);
  const pay = shown?.payment ?? a.estPayment;
  const debts = (deal.creditApp.monthlyDebt || 0) + (deal.creditApp.housingPayment || 0);
  const ltv = a.ltv;
  const dti = income && pay != null ? Math.round(((debts + pay) / income) * 1000) / 10 : a.dti;
  const pti = income && pay != null ? Math.round((pay / income) * 1000) / 10 : a.pti;
  const flagIcon = { block: CircleAlert, warn: AlertTriangle, info: Info };
  const flagTone = { block: 'text-rose-600 dark:text-rose-400', warn: 'text-amber-600 dark:text-amber-400', info: 'text-muted-foreground' };

  return (
    <div className="space-y-4">
      {a.aiSummary && (
        <Card className="overflow-hidden">
          <div className="relative p-4 sm:p-5">
            <div aria-hidden className="absolute -right-8 -top-8 size-32 rounded-full bg-violet-500/15 blur-2xl" />
            <div className="flex items-center gap-2"><Sparkles className="size-4 text-violet-500" /><Kicker className="text-violet-600 dark:text-violet-300">F&I summary</Kicker></div>
            <p className="mt-2 text-[15px] leading-relaxed">{a.aiSummary}</p>
          </div>
        </Card>
      )}

      {/* chosen lender */}
      {cash || contractMode ? null : sel ? (
        <LenderCard m={sel} chosen deal={deal} perms={perms} onDeal={onDeal} />
      ) : fits.length ? (
        <div className="flex items-center gap-3 rounded-xl border border-dashed border-primary/40 bg-primary/5 px-4 py-3 text-sm">
          <Star className="size-4 shrink-0 text-primary" />
          <span>No lender chosen yet. The best match is <b>{fits[0].name}</b> at <b>{fits[0].rate}%</b>{membershipPathLabel(fits[0]) ? <> · {membershipPathLabel(fits[0])}</> : null} — pick one below with <b>Use this lender</b>.</span>
        </div>
      ) : null}

      <div className="grid gap-4 xl:grid-cols-5">
        {/* computation */}
        <Card className={cash || contractMode ? 'xl:col-span-5' : 'xl:col-span-3'}>
          <CardHeader title={cash ? 'How the balance due is worked out' : 'How the amount financed is worked out'} kicker={cash ? 'Cash deal · line by line' : 'Line by line'} />
          <div className="px-4 pb-4 sm:px-5">
            <Line k="Selling price" v={money(price, true)} />
            <Line k="+ Doc fee" v={money(docFee, true)} />
            {!!fs.otherFees && <Line k="+ Other fees" v={money(fs.otherFees, true)} />}
            {tradeList ? tradeList.lines.map((line) => (
              <Line key={line.key} k={line.label} hint={`${money(line.value, true)} value${line.acv != null ? ` · ACV ${money(line.acv, true)}` : ''} · payoff ${money(line.payoff ?? 0, true)}`} v={money(line.value, true)} muted />
            )) : t.present && !!t.allowance && <Line k="− Trade allowance" hint="tax credit" v={money(-(t.allowance || 0), true)} muted />}
            {tradeList && <Line k="− Total trade value" v={money(-tradeList.totals.tradeValue, true)} />}
            <Line k="= Taxable amount" v={money(taxable, true)} strong />
            <Line k="+ Sales tax" hint={`${money(taxable, true)} × ${fs.taxRate ?? '—'}%`} v={money(a.taxAmount, true)} />
            {!!fs.backendProducts && <Line k="+ Products" hint="warranty, GAP" v={money(fs.backendProducts, true)} />}
            {!!fs.downPayment && <Line k="− Down payment" v={money(-(fs.downPayment || 0), true)} />}
            {tradeList ? (
              <Line k={tradeList.totals.netTradeEquity < 0 ? '+ Negative equity' : '− Net trade equity'} hint={`${money(tradeList.totals.tradeValue)} value − ${money(tradeList.totals.tradePayoff)} payoff`} v={money(-tradeList.totals.netTradeEquity, true)} />
            ) : t.present && <Line k={a.netTrade < 0 ? '+ Negative equity' : '− Trade equity'} hint={`${money(t.allowance)} allowance − ${money(t.payoff)} payoff`} v={money(-a.netTrade, true)} />}
            <div className="mt-2 flex items-center justify-between rounded-xl bg-primary/10 px-3 py-2.5">
              <span className="font-semibold">{cash ? '= Balance due at signing' : '= Amount financed'}</span>
              <span className="text-lg font-bold tabular-nums">{money(a.amountFinanced, true)}</span>
            </div>
            {contractMode && (
              <div className="mt-3 rounded-xl border border-border bg-muted/30 p-3 text-sm">
                <div className="text-xs font-semibold text-muted-foreground">Purchase contract</div>
                <div className="mt-1 tabular-nums">
                  {deal.contract?.rate != null ? `${deal.contract.rate}%` : 'Rate —'} for {deal.contract?.term != null ? `${deal.contract.term} mo` : '—'} = <b className="text-base">{money(deal.contract?.monthlyPayment ?? a.estPayment, true)}/mo</b>
                </div>
                <div className="text-xs text-muted-foreground">Down {money(deal.contract?.downPayment ?? fs.downPayment)} · financed {money(deal.contract?.amountFinanced ?? a.amountFinanced)}</div>
              </div>
            )}
            {!cash && !contractMode && shown?.rate != null && pay != null && (
              <div className="mt-3 rounded-xl border border-border bg-muted/30 p-3 text-sm">
                <div className="text-xs font-semibold text-muted-foreground">Payment</div>
                <div className="mt-1 font-mono text-[12px] text-muted-foreground">P × r ÷ (1 − (1 + r)<sup>−n</sup>), r = APR ÷ 12</div>
                <div className="mt-1 tabular-nums">
                  {money(a.amountFinanced, true)} at <b>{shown.rate}%</b> for <b>{shown.term} mo</b> = <b className="text-base">{money(pay, true)}/mo</b>
                </div>
                <div className="text-xs text-muted-foreground">Total of payments {money(pay * (shown.term || 0))} · finance charge {money(pay * (shown.term || 0) - a.amountFinanced)}</div>
              </div>
            )}
          </div>
        </Card>

        {/* ratios, explained */}
        {!cash && !contractMode && <Card className="xl:col-span-2">
          <CardHeader title="What lenders look at" kicker="Ratios" actions={<ReadinessRing value={a.readiness} size={36} />} />
          <div className="space-y-4 px-4 pb-4 sm:px-5">
            <Ratio label="LTV" value={ltv} limit={shown?.maxLtv} warn={115} bad={130} explain={ltv != null ? `The loan is ${ltv}% of what the car is worth (${money(a.bookValueUsed)} book).` : 'Add the book value to see LTV.'} />
            <Ratio label="DTI" value={dti} warn={42} bad={50} explain={dti != null ? `${dti}% of monthly income goes to debts, housing and this payment.` : 'Needs monthly income.'} />
            <Ratio label="PTI" value={pti} warn={15} bad={20} explain={pti != null ? `The car payment alone is ${pti}% of monthly income.` : 'Needs monthly income.'} />
          </div>
        </Card>}
      </div>

      {a.flags.length > 0 && (
        <Card>
          <CardHeader title="Things to check" kicker={`${a.flags.length} item${a.flags.length === 1 ? '' : 's'}`} />
          <ul className="divide-y divide-border/60">
            {[...a.flags].sort((x, y) => ['block', 'warn', 'info'].indexOf(x.level) - ['block', 'warn', 'info'].indexOf(y.level)).map((f, i) => {
              const Icon = flagIcon[f.level];
              return (
                <li key={i} className="flex items-center gap-3 px-4 py-2.5 text-sm sm:px-5">
                  <Icon className={cn('size-4 shrink-0', flagTone[f.level])} />
                  <span className="flex-1">{f.message}</span>
                  <span className={cn('font-mono text-[10px] uppercase', flagTone[f.level])}>{f.level === 'block' ? 'must fix' : f.level === 'warn' ? 'check' : 'fyi'}</span>
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      {!cash && !contractMode && (
      <div>
        <div className="mb-2 flex items-end justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold">Lenders that fit</h3>
            <p className="text-xs text-muted-foreground">{fits.length} ranked{blocked.length ? ` · ${blocked.length} don’t qualify` : ''} · best fit first · unverified lenders after the core credit unions · priced from each lender’s rate sheet</p>
          </div>
        </div>
        {afcuDtiFallbackNotice(deal) && (
          <p data-testid="afcu-dti-fallback" className="mb-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-900 dark:text-amber-100">
            {afcuDtiFallbackNotice(deal)}
          </p>
        )}
        {fits.length ? (
          <div className="grid gap-3 md:grid-cols-2">
            {fits.map((m, i) => (
              <LenderCard key={m.lenderId || m.name} m={m} best={i === 0} deal={deal} perms={perms} onDeal={onDeal} isSelected={!!sel && (sel.lenderId === m.lenderId || sel.name === m.name)} />
            ))}
          </div>
        ) : (
          <Card className="p-5 text-sm text-muted-foreground">No lender takes this deal as structured. The reasons are below — a bigger down payment, a shorter term or fewer products usually fixes it.</Card>
        )}
        {blocked.length > 0 && (
          <div className="mt-3">
            <button type="button" onClick={() => setShowBlocked((v) => !v)} className="inline-flex items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground">
              <ChevronDown className={cn('size-4 transition-transform', showBlocked && 'rotate-180')} /> Doesn’t qualify · {blocked.length}
            </button>
            {showBlocked && (
              <Card className="mt-2 divide-y divide-border/60">
                {blocked.map((m) => (
                  <div key={m.lenderId || m.name} className="px-4 py-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-sm font-medium">{m.name}</div>
                      {membershipUseAnyway(m) && perms.selectLender && (
                        <Button size="sm" variant="ghost" onClick={async () => {
                          try {
                            const r = await dealDeskApi.selectLender(deal.id, { lenderId: m.lenderId, name: m.name, useAnyway: true });
                            onDeal(r.deal);
                            toast({ title: `${m.name} selected`, body: 'Used anyway — membership is still unconfirmed with the lender.', tone: 'success' }, 3000);
                          } catch (e: any) {
                            toast({ title: 'Couldn’t choose that lender', body: e.message, tone: 'error' });
                          }
                        }}>Use anyway</Button>
                      )}
                    </div>
                    {membershipPathLabel(m) && <p className="text-xs text-muted-foreground">{m.membership?.soft ? 'Soft miss · ' : ''}{membershipPathLabel(m)}</p>}
                    {!lenderReasonLine(m) && <p className="text-xs text-muted-foreground">{(m.reasons || []).filter(Boolean).join(' · ') || 'Doesn’t meet this lender’s program rules'}</p>}
                    <LenderEligibilityBlock match={m} />
                  </div>
                ))}
              </Card>
            )}
          </div>
        )}
        {fails.length > 0 && (
          <div className="mt-3">
            <button type="button" onClick={() => setShowFails((v) => !v)} className="inline-flex items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground">
              <ChevronDown className={cn('size-4 transition-transform', showFails && 'rotate-180')} /> {fails.length} lender{fails.length === 1 ? '' : 's'} don’t fit — see why
            </button>
            {showFails && (
              <Card className="mt-2 divide-y divide-border/60">
                {fails.map((m) => {
                  const line = lenderReasonLine(m);
                  return (
                    <div key={m.lenderId || m.name} className="flex flex-col gap-0.5 px-4 py-2.5 sm:flex-row sm:items-center sm:gap-3">
                      <span className="w-56 shrink-0 truncate text-sm font-medium">{m.name}</span>
                      <span className="text-xs text-muted-foreground">{[...(m.reasons || []), line].filter(Boolean).join(' · ')}</span>
                    </div>
                  );
                })}
              </Card>
            )}
          </div>
        )}
      </div>
      )}
    </div>
  );
}

function Line({ k, v, hint, strong, muted }: { k: string; v: string; hint?: string; strong?: boolean; muted?: boolean }) {
  return (
    <div className={cn('flex items-baseline justify-between gap-3 border-b border-dashed border-border/70 py-1.5 text-sm', strong && 'font-semibold', muted && 'text-muted-foreground')}>
      <span>
        {k}
        {hint && <span className="ml-2 text-xs font-normal text-muted-foreground">{hint}</span>}
      </span>
      <span className="tabular-nums">{v}</span>
    </div>
  );
}

function Ratio({ label, value, limit, warn, bad, explain }: { label: string; value?: number; limit?: number; warn: number; bad: number; explain: string }) {
  const w = limit ?? warn;
  const b = limit ?? bad;
  const state = value == null ? 'none' : value > b ? 'bad' : value > w * 0.95 ? 'warn' : 'good';
  const color = { none: 'text-muted-foreground', good: 'text-emerald-600 dark:text-emerald-400', warn: 'text-amber-600 dark:text-amber-400', bad: 'text-rose-600 dark:text-rose-400' }[state];
  const bar = { none: 'bg-muted-foreground/30', good: 'bg-emerald-500', warn: 'bg-amber-500', bad: 'bg-rose-500' }[state];
  const max = Math.max(b * 1.3, (value || 0) * 1.05, 1);
  return (
    <div>
      <div className="flex items-baseline justify-between">
        <span className="font-mono text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">{label}</span>
        <span className={cn('text-xl font-bold tabular-nums', color)}>
          {value == null ? '—' : `${value}%`}
          {limit != null && <span className="ml-1 text-xs font-medium text-muted-foreground">/ {limit}% max</span>}
        </span>
      </div>
      <div className="relative mt-1.5 h-2 overflow-hidden rounded-full bg-muted">
        <div className={cn('h-full rounded-full transition-all duration-700', bar)} style={{ width: `${Math.min(100, ((value || 0) / max) * 100)}%` }} />
        <div className="absolute inset-y-0 w-0.5 bg-foreground/40" style={{ left: `${(b / max) * 100}%` }} title={`Limit ${b}%`} />
      </div>
      <p className="mt-1 text-xs text-muted-foreground">{explain}</p>
    </div>
  );
}

function LenderCard({ m, deal, perms, onDeal, best, chosen, isSelected }: { m: LenderMatch & { selectedBy?: { name: string } | null; selectedAt?: string; current?: boolean; note?: string }; deal: DealDetail; perms: DealPermissions; onDeal: (d?: DealDetail) => void; best?: boolean; chosen?: boolean; isSelected?: boolean }) {
  const [open, setOpen] = React.useState(!!chosen);
  const [busy, setBusy] = React.useState(false);
  const use = async (clear = false) => {
    setBusy(true);
    try {
      const r = await dealDeskApi.selectLender(deal.id, clear ? { clear: true } : { lenderId: m.lenderId, name: m.name });
      onDeal(r.deal);
      toast({ title: clear ? 'Lender choice cleared' : `${m.name} selected`, tone: 'success' }, 2500);
    } catch (e: any) {
      toast({ title: 'Couldn’t choose that lender', body: e.message, tone: 'error' });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card className={cn('overflow-hidden transition-all', chosen ? 'border-primary ring-2 ring-primary/20' : cyprusFallbackVisible(m) ? 'border-amber-500/50 ring-2 ring-amber-500/25' : isSelected ? 'border-primary/50' : best ? 'border-emerald-500/40' : '')}>
      <div className={cn('p-4', chosen && 'bg-primary/5')}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              {chosen && <Pill className="border-primary/30 bg-primary text-primary-foreground"><Star className="size-3" />Chosen lender</Pill>}
              {!chosen && best && <Pill className="border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">Best fit</Pill>}
              {!chosen && isSelected && <Pill className="border-primary/30 bg-primary/10 text-primary">Selected</Pill>}
              <FitPill fit={m.fit} />
              {eligibilityStatus(m) === 'unknown' && <UnknownChip />}
              {membershipPathLabel(m) === 'Membership: confirm' && <Pill className="border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-200">Membership: confirm</Pill>}
              {m.estimateOnly && <Pill className="border-border text-muted-foreground">“As low as”</Pill>}
              {ratesUnverifiedVisible(m) && <Pill className="border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-200">{RATES_UNVERIFIED_LABEL}</Pill>}
              {cyprusFallbackVisible(m) && <Pill className="border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-200">AFCU DTI fallback</Pill>}
            </div>
            <div className="mt-1.5 truncate text-base font-semibold">{m.name}</div>
            <div className="truncate text-xs text-muted-foreground">{m.tierLabel || (m.type || '').replace('_', ' ')}</div>
            {membershipPathLabel(m) && membershipPathLabel(m) !== 'Membership: confirm' && <div className="mt-0.5 text-xs text-muted-foreground">{membershipPathLabel(m)}</div>}
          </div>
          <div className="text-right">
            <div className="text-2xl font-bold tabular-nums">{m.rate != null ? `${m.rate}%` : '—'}</div>
            <div className="text-xs text-muted-foreground tabular-nums">{m.term} mo · {money(m.payment)}/mo</div>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
          <Mini k="Max LTV" v={m.maxLtv != null ? `${m.maxLtv}%` : '—'} />
          <Mini k="Dealer flat" v={m.flat != null ? (m.flat ? money(m.flat) : 'None') : '—'} />
          <Mini k="Fee" v={m.processingFee ? money(m.processingFee) : '—'} />
        </div>

        <LenderEligibilityBlock match={m} showChip={false} />
        <TrackRecordNote record={m.trackRecord} />

        {chosen && m.selectedBy && (
          <div className="mt-2 text-[11px] text-muted-foreground">
            Chosen by {m.selectedBy.name} · {shortTime(m.selectedAt)}
            {m.current === false && <span className="ml-1 text-amber-600"> · numbers changed since — re-check</span>}
          </div>
        )}

        <div className="mt-3 flex items-center justify-between gap-2">
          <button type="button" onClick={() => setOpen((v) => !v)} className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground">
            <ChevronDown className={cn('size-3.5 transition-transform', open && 'rotate-180')} /> How this rate is built
          </button>
          {perms.selectLender &&
            (chosen ? (
              <Button size="sm" variant="ghost" loading={busy} onClick={() => use(true)}>Clear choice</Button>
            ) : isSelected ? (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-primary"><CheckCircle2 className="size-3.5" />In use</span>
            ) : (
              <Button size="sm" loading={busy} icon={<ArrowRight className="size-3.5" />} onClick={() => use()}>Use this lender</Button>
            ))}
        </div>
      </div>
      {open && (
        <div className="border-t border-border bg-muted/30 px-4 py-3 text-sm">
          {(m.rateSteps?.length ? m.rateSteps : [{ label: 'Rate', value: m.rate || 0 }]).map((s, i) => (
            <div key={i} className="flex items-baseline justify-between gap-3 py-0.5">
              <span className={cn('min-w-0', i > 0 && 'text-muted-foreground')}>{i > 0 && (s.value >= 0 ? '+ ' : '')}{s.label}</span>
              <span className="tabular-nums">{i === 0 ? `${s.value}%` : `${s.value >= 0 ? '+' : ''}${s.value.toFixed(2)}%`}</span>
            </div>
          ))}
          <div className="mt-1 flex items-baseline justify-between border-t border-border pt-1 font-semibold">
            <span>= Buy rate</span>
            <span className="tabular-nums">{m.rate}%</span>
          </div>
          {m.rateMax != null && <div className="text-xs text-muted-foreground">Dealer may quote up to {m.rateMax}%</div>}
          {(m.reasons || []).length > 0 && <ul className="mt-2 space-y-0.5 text-xs text-muted-foreground">{m.reasons.map((r) => <li key={r}>• {r}</li>)}</ul>}
          {m.notes && m.notes.length > 0 && (
            <div className="mt-2 rounded-lg bg-background/70 p-2 text-xs text-muted-foreground">
              <div className="mb-0.5 font-medium text-foreground">Lender rules</div>
              {m.notes.map((n) => <div key={n}>• {n}</div>)}
            </div>
          )}
        </div>
      )}
    </Card>
  );
}

function Mini({ k, v }: { k: string; v: string }) {
  return (
    <div className="rounded-lg bg-muted/60 px-2 py-1.5">
      <div className="text-[10px] text-muted-foreground">{k}</div>
      <div className="font-semibold tabular-nums">{v}</div>
    </div>
  );
}

/* ───────────────────────── timeline ───────────────────────── */

const DEPOSIT_METHOD: Record<string, string> = { cash: 'cash', personal_check: 'personal check', cashiers_check: 'cashier’s check', card: 'card', ach: 'bank transfer', other: 'other' };

function DuplicateCloseModal({
  open, deal, onClose, onDeal, busy, setBusy,
}: {
  open: boolean; deal: DealDetail; onClose: () => void; onDeal: (d?: DealDetail) => void;
  busy: string | null; setBusy: (v: string | null) => void;
}) {
  const [keep, setKeep] = React.useState('');
  const [reason, setReason] = React.useState('');
  const [mergeThread, setMergeThread] = React.useState(false);
  const [hits, setHits] = React.useState<{ id: string; dealNumber: number; stage: string; customerName: string }[]>([]);
  React.useEffect(() => {
    if (!open) return;
    setKeep('');
    setReason('');
    setMergeThread(false);
    setHits([]);
  }, [open]);
  React.useEffect(() => {
    if (!open || keep.trim().length < 1) { setHits([]); return; }
    const handle = window.setTimeout(() => {
      dealDeskApi.lookupDeals({ q: keep.trim(), excludeDealId: deal.id }).then((r) => setHits(r.deals || [])).catch(() => setHits([]));
    }, 200);
    return () => window.clearTimeout(handle);
  }, [open, keep, deal.id]);
  const keepNumber = Number(String(keep).replace(/^#/, ''));
  const canClose = Number.isInteger(keepNumber) && keepNumber > 0 && keepNumber !== deal.dealNumber;
  return (
    <Modal
      open={open}
      onClose={onClose}
      size="sm"
      title={`Close #${deal.dealNumber} as a duplicate`}
      description="The kept deal stays as it is. This deal leaves the board and every count, and can be reopened."
      footer={<><Button variant="outline" onClick={onClose}>Keep both</Button><Button loading={busy === 'duplicate'} disabled={!canClose} onClick={async () => {
        setBusy('duplicate');
        try {
          const res = await dealDeskApi.closeAsDuplicate(deal.id, { keepDealNumber: keepNumber, reason: reason.trim() || undefined, mergeThread });
          onDeal(res.deal);
          toast({ title: `Closed as duplicate of #${keepNumber}`, tone: 'success' }, 3000);
          onClose();
        } catch (e: any) {
          toast({ title: 'Couldn’t close as duplicate', body: e.message, tone: 'error' });
        } finally {
          setBusy(null);
        }
      }}>Close as duplicate</Button></>}
    >
      <Field label="Keep deal #" required className="mb-3">
        <Input value={keep} onChange={(e) => setKeep(e.target.value)} placeholder="11" inputMode="numeric" autoFocus aria-label="Keep deal number" />
      </Field>
      {hits.length > 0 && (
        <ul className="mb-3 max-h-40 overflow-y-auto rounded-lg border border-border">
          {hits.map((hit) => (
            <li key={hit.id}>
              <button type="button" className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-muted" onClick={() => setKeep(String(hit.dealNumber))}>
                <span className="font-medium">#{hit.dealNumber}</span>
                <span className="min-w-0 truncate text-muted-foreground">{hit.customerName}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <Field label="Reason" className="mb-3">
        <Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Optional — same customer as the kept deal" rows={2} />
      </Field>
      <Checkbox checked={mergeThread} onChange={setMergeThread} label="Merge the thread and notes into the kept deal" />
    </Modal>
  );
}

function DepositModal({ open, deal, onClose, onDeal }: { open: boolean; deal: DealDetail; onClose: () => void; onDeal: (d?: DealDetail) => void }) {
  const [amount, setAmount] = React.useState('');
  const [method, setMethod] = React.useState<string>('');
  const [received, setReceived] = React.useState(false);
  const [note, setNote] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  React.useEffect(() => {
    if (!open) return;
    setAmount(deal.deposit?.amount != null ? String(deal.deposit.amount) : '');
    setMethod(deal.deposit?.method || '');
    setReceived(!!deal.deposit?.receivedAt);
    setNote(deal.deposit?.note || '');
  }, [open, deal.deposit]);
  const save = async () => {
    setBusy(true);
    try {
      const wasReceived = !!deal.deposit?.receivedAt;
      const res = await dealDeskApi.updateDeal(deal.id, {
        deposit: {
          amount: amount ? Number(amount) : '',
          method: method || undefined,
          note,
          ...(received !== wasReceived ? { received } : {}),
        },
      });
      onDeal(res.deal);
      toast({ title: received && !wasReceived ? 'Deposit marked received' : 'Deposit saved', tone: 'success' }, 3000);
      onClose();
    } catch (e: any) {
      toast({ title: 'Couldn’t save the deposit', body: e.message, tone: 'error' });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open={open} onClose={onClose} size="sm" title="Deposit" description="Amount, how they paid, and whether it’s in. Every change shows in the deal’s log." footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button loading={busy} onClick={save} icon={<Wallet className="size-4" />}>Save deposit</Button></>}>
      <div className="space-y-4">
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">Amount</span>
          <Input prefix="$" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ''))} placeholder="1000" autoFocus />
        </label>
        <div>
          <span className="mb-1.5 block text-sm font-medium">Paid by</span>
          <div className="flex flex-wrap gap-1.5">
            {Object.entries(DEPOSIT_METHOD).map(([v, l]) => (
              <button key={v} type="button" onClick={() => setMethod(method === v ? '' : v)} aria-pressed={method === v} className={cn('rounded-full border px-3 py-1.5 text-xs font-medium capitalize', method === v ? 'border-primary bg-primary/10 text-primary' : 'border-border hover:border-primary/40')}>{l}</button>
            ))}
          </div>
        </div>
        <Checkbox checked={received} onChange={setReceived} label={<b>Deposit received</b>} />
        <Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} placeholder="Note (optional) — receipt #, who took it…" aria-label="Note" />
      </div>
    </Modal>
  );
}

/** Every change anyone made to the deal: who, when, and what changed (before → after). */
function ChangeLog({ events }: { events: DealEvent[] }) {
  const [only, setOnly] = React.useState<'all' | 'edits'>('all');
  const shown = only === 'edits' ? events.filter((e) => e.action === 'edited') : events;
  return (
    <Card>
      <CardHeader
        title="Log"
        kicker={`${shown.length} ${only === 'edits' ? 'edits' : 'entries'}`}
        actions={<Segmented size="sm" value={only} onChange={setOnly} options={[{ value: 'all', label: 'Everything' }, { value: 'edits', label: 'Edits only' }]} />}
      />
      {shown.length ? (
        <ol className="max-h-[640px] divide-y divide-border/50 overflow-y-auto">
          {shown.map((e) => {
            const changes = (e.meta?.changes as { label: string; from: string | null; to: string | null }[] | undefined) || [];
            const fieldsOnly = !changes.length && Array.isArray(e.meta?.fields) ? (e.meta!.fields as string[]) : [];
            return (
              <li key={e.id} className="px-4 py-3 sm:px-5">
                <div className="flex items-center gap-2.5 text-sm">
                  <Avatar name={e.actorName} size="xs" />
                  <span className="min-w-0 flex-1">
                    <b className="font-medium">{e.actorName || 'System'}</b>
                    <span className="text-muted-foreground"> · {EVENT_LABEL[e.action] || e.action.replace(/_/g, ' ')}</span>
                    {(e.action === 'marked_dead' || e.action === 'funded_undone') && e.meta?.reason ? <span className="text-muted-foreground"> · {String(e.meta.reason)}</span> : null}
                    {e.from && e.to ? <span className="text-muted-foreground"> · {STAGE_META[e.from as DealStage]?.label || e.from} → {STAGE_META[e.to as DealStage]?.label || e.to}</span> : null}
                  </span>
                  <time dateTime={e.createdAt} className="shrink-0 font-mono text-[11px] text-muted-foreground" title={new Date(e.createdAt).toLocaleString()}>
                    {new Date(e.createdAt).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}
                  </time>
                </div>
                {changes.length > 0 && (
                  <ul className="mt-2 grid gap-1 pl-8 text-xs">
                    {changes.map((c, i) => (
                      <li key={i} className="grid grid-cols-[minmax(0,11rem)_1fr] gap-2 sm:grid-cols-[minmax(0,14rem)_1fr]">
                        <span className="truncate text-muted-foreground" title={c.label}>{c.label}</span>
                        <span className="min-w-0 break-words">
                          <span className="text-muted-foreground line-through decoration-muted-foreground/40">{c.from ?? 'empty'}</span>
                          <span className="px-1.5 text-muted-foreground">→</span>
                          <b className="font-medium">{c.to ?? 'empty'}</b>
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
                {fieldsOnly.length > 0 && <div className="mt-1.5 pl-8 text-xs text-muted-foreground">Changed: {fieldsOnly.join(', ')}</div>}
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="px-5 py-8 text-center text-sm text-muted-foreground">No edits yet.</p>
      )}
    </Card>
  );
}

const EVENT_LABEL: Record<string, string> = {
  created: 'Deal created',
  fi_started: 'Started F&I',
  marked_dead: 'Marked Dead',
  restored: 'Restored',
  closed_as_duplicate: 'Closed as duplicate',
  duplicate_closed_into_this_deal: 'Duplicate closed into this deal',
  reopened_duplicate: 'Reopened duplicate',
  funded_undone: 'Undid Funded',
  analysis_timed_out: 'Deal Builder timed out',
  edited: 'Deal edited',
  submitted: 'Submitted',
  resubmitted: 'Resubmitted',
  web_submitted: 'Submitted from the website',
  picked_up: 'Picked up',
  returned_to_queue: 'Put back in queue',
  analysis_started: 'Deal Builder started',
  analysis_completed: 'Deal structured',
  analysis_failed: 'Deal Builder failed',
  needs_info: 'Requested more info',
  approved: 'Approved for F&I',
  offered: 'Offered to Finance Manager',
  offer_accepted: 'Offer accepted',
  offer_declined: 'Offer passed',
  offer_expired: 'Offer expired',
  escalated: 'Escalated to managers',
  released: 'Released by F&I',
  signed: 'Signed',
  funded: 'Funded',
  cancelled: 'Cancelled',
  structured: 'Pulled back from F&I',
  document_uploaded: 'Document uploaded',
  document_viewed: 'Document viewed',
  document_deleted: 'Document removed',
  ssn_revealed: 'SSN viewed',
  assigned_fm: 'Assigned to Finance Manager',
  assigned_reviewer: 'Assigned desk owner',
  reassigned_fm: 'Finance Manager changed',
  fm_cleared: 'Finance Manager cleared',
  fm_clock_reassigned: 'FM clock moved the deal',
  fm_clock_restored: 'Finance Manager restored',
  fm_clock_retake: 'Finance Manager took the deal back',
  fm_signed_override: 'Signing FM updated',
  finance_manager_auto_assigned: 'Finance Manager auto-assigned',
  reassigned_reviewer: 'Desk owner changed',
  reassigned_salesperson: 'Salesperson changed',
  lender_selected: 'Lender chosen',
  lender_cleared: 'Lender choice cleared',
  stepped_back: 'Moved back a step',
  held_car_released: 'Released held car',
  summary_downloaded: 'Summary PDF downloaded',
};

function Timeline({ deal, events, sla }: { deal: DealDetail; events: { id: string; action: string; actorName?: string; meta?: Record<string, unknown>; createdAt: string }[]; sla?: Record<string, number> }) {
  const totalMs = deal.stageHistory.reduce((s, h) => s + (h.durationMs || 0), 0) || 1;
  return (
    <div className="space-y-4">
      <Card className="p-4 sm:p-5">
        <Kicker className="mb-3">Time in each stage</Kicker>
        <div className="flex h-3 overflow-hidden rounded-full bg-muted">
          {deal.stageHistory.filter((h) => h.durationMs).map((h, i) => (
            <div key={i} title={`${h.label}: ${duration(h.durationMs)}`} className={cn(STAGE_META[h.stage]?.dot || 'bg-muted-foreground', i > 0 && 'border-l-2 border-card')} style={{ width: `${((h.durationMs || 0) / totalMs) * 100}%` }} />
          ))}
        </div>
        <ul className="mt-4 space-y-2">
          {deal.stageHistory.map((h, i) => {
            const target = sla?.[h.stage];
            const over = target && h.durationMs != null && h.durationMs > target * 60000;
            const live = !h.exitedAt && i === deal.stageHistory.length - 1;
            return (
              <li key={i} className="grid grid-cols-[auto_1fr_auto] items-center gap-3 text-sm">
                <span className={cn('size-2.5 rounded-full', STAGE_META[h.stage]?.dot || 'bg-muted-foreground', live && 'animate-pulse')} />
                <span className="min-w-0 truncate">
                  <b className="font-medium">{h.label}</b>
                  <span className="text-muted-foreground"> · {h.actorName || 'System'} · {shortTime(h.enteredAt)}</span>
                </span>
                <span className={cn('font-mono text-xs tabular-nums', over ? 'text-rose-600 dark:text-rose-400' : 'text-muted-foreground')}>
                  {live ? 'now' : duration(h.durationMs)}
                  {target ? <span className="opacity-60"> / {target}m</span> : null}
                </span>
              </li>
            );
          })}
        </ul>
      </Card>
      <Card>
        <CardHeader title="Audit trail" kicker={`${events.length} events`} />
        <ul className="max-h-[480px] divide-y divide-border/50 overflow-y-auto">
          {events.map((e) => (
            <li key={e.id} className="flex items-center gap-3 px-4 py-2.5 text-sm sm:px-5">
              <Avatar name={e.actorName} size="xs" />
              <span className="min-w-0 flex-1 truncate">
                <b className="font-medium">{EVENT_LABEL[e.action] || e.action.replace(/_/g, ' ')}</b>
                <span className="text-muted-foreground"> · {e.actorName || 'System'}</span>
                {e.action === 'offered' && e.meta?.fmName ? <span className="text-muted-foreground"> → {String(e.meta.fmName)}</span> : null}
                {e.action === 'offer_accepted' && e.meta?.acceptSeconds != null ? <span className="text-muted-foreground"> in {duration(Number(e.meta.acceptSeconds) * 1000)}</span> : null}
                {e.action === 'assigned_fm' && e.meta?.fmName ? <span className="text-muted-foreground"> → {String(e.meta.fmName)}</span> : null}
                {(e.action.startsWith('reassigned') && e.meta?.toName) ? <span className="text-muted-foreground"> → {String(e.meta.toName)}</span> : null}
                {e.action === 'fm_clock_restored' && restoreThreadLine(e) ? <span className="text-muted-foreground"> · {restoreThreadLine(e)}</span> : null}
                {e.action === 'lender_selected' && e.meta?.lender ? <span className="text-muted-foreground"> · {String(e.meta.lender)} {String(e.meta.rate ?? '')}%</span> : null}
                {e.action === 'stepped_back' && e.meta?.reason ? <span className="text-muted-foreground"> · {String(e.meta.reason)}</span> : null}
                {(e.action === 'signed' || e.action === 'follow_up_returned') && signedEventConfirmationText(e.meta) ? <span className="text-muted-foreground"> · {signedEventConfirmationText(e.meta)}</span> : null}
              </span>
              <span className="shrink-0 font-mono text-[11px] text-muted-foreground">{shortTime(e.createdAt)}</span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
