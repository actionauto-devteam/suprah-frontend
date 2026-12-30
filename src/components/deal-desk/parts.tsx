'use client';

import * as React from 'react';
import Link from 'next/link';
import { Timer, AlertTriangle, ShieldAlert, FileText, RotateCw, Flame } from 'lucide-react';
import { Pill, Avatar } from './ui';
import { DupStockBadge } from './DuplicateStockWarning';
import { DcContractedBadge } from './DcContractedAlert';
import { DcMismatchBadge } from './DcMismatchWarning';
import { AutoAdvanceChip } from './AutoAdvance';
import { useNow } from '@/lib/deal-desk/hooks';
import { STAGE_META, SLA_TONE, slaState, clock, money, cn } from '@/lib/deal-desk/format';
import { creditAppMissingVisible, creditAppReceivedVisible, missingDealItems, type DealGapInput, type GapItem } from '@/lib/deal-desk/missing';
import { dealWarnings } from '@/lib/deal-desk/cashWarnings';
import {
  editDealHref,
  missingLine,
  readMissingItems,
  remainingMissing,
  showIncompleteBadge,
  snapshotFromDeal,
  filledKeys,
  type CompletenessDeal,
  type MissingItem,
} from '@/lib/deal-desk/completeness';
import { dcStatusLabel } from '@/lib/deal-desk/dcHandoff';
import { trackRecordLine } from '@/lib/deal-desk/approvalAccuracy';
import type { LenderTrackRecord } from '@/lib/deal-desk/types';
import type { DealStage, DealSummary } from '@/lib/deal-desk/types';
import { readSmsConsentBadge, smsConsentBadgeLabel, smsConsentBadgeTone } from '@/lib/sms-consent';
import { CustomerSourceIcon } from '@/components/customer-source/CustomerSourceIcon';
import { dealCustomerSourceFields } from '@/lib/customerSource';

const DC_TONE: Record<string, string> = {
  requested: 'border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-200',
  entered: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200',
  failed: 'border-rose-500/30 bg-rose-500/10 text-rose-800 dark:text-rose-200',
};

/** Requested / Entered / Failed. Pass `prefix={false}` on the deal itself. */
export function DcStatusChip({ status, className, prefix = 'DC' }: { status?: string | null; className?: string; prefix?: string | false }) {
  const label = dcStatusLabel(status);
  if (!label) return null;
  const key = (status || '').trim().toLowerCase();
  return <Pill className={cn(DC_TONE[key] || 'border-border bg-muted text-muted-foreground', className)}>{prefix ? `${prefix} ${label}` : label}</Pill>;
}

export function StageBadge({ stage, className }: { stage: DealStage; className?: string }) {
  const m = STAGE_META[stage] || { label: String(stage || 'Unknown'), short: String(stage || 'Unknown'), tone: 'bg-muted text-muted-foreground border-border', dot: 'bg-muted-foreground' };
  return (
    <Pill className={cn(m.tone, className)}>
      <span className={cn('size-1.5 rounded-full', m.dot, stage === 'processing' && 'animate-pulse')} />
      {m.label}
    </Pill>
  );
}

export function SourceBadge({
  source,
  leadSource,
  compact,
}: {
  source?: string | null;
  leadSource?: string | null;
  compact?: boolean;
}) {
  return (
    <CustomerSourceIcon
      source={source}
      leadSource={leadSource}
      showLabel={!compact}
      fallbackLabel={source?.trim() || leadSource?.trim() || 'Deal'}
    />
  );
}

export function DealSourceBadge({
  deal,
  compact,
}: {
  deal: { source?: string | null; leadSource?: string | null; worksheet?: { leadSource?: string | null } | null };
  compact?: boolean;
}) {
  const fields = dealCustomerSourceFields(deal);
  return (
    <SourceBadge
      source={typeof fields.source === 'string' ? fields.source : null}
      leadSource={typeof fields.leadSource === 'string' ? fields.leadSource : null}
      compact={compact}
    />
  );
}

/** Queue badge while the FM still owes a DealersCloud result. */
export function NeedsDcResultBadge({ pending }: { pending?: boolean | null }) {
  if (pending !== true) return null;
  return (
    <span className="inline-flex items-center rounded-full bg-orange-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-orange-800 dark:text-orange-200">
      Needs DC result
    </span>
  );
}

/** Amber chip on a past-pickup deal that no person has claimed. */
export function UnclaimedBadge({ show, className }: { show?: boolean | null; className?: string }) {
  if (show !== true) return null;
  return (
    <span className={cn('rounded bg-amber-500/15 px-1.5 text-[10px] font-semibold text-amber-800 dark:text-amber-200', className)} title="Unclaimed — no desk owner or Finance Manager">
      Unclaimed
    </span>
  );
}

/** Ranked-lender line. Hidden when the row has no track record (flag off). */
export function TrackRecordNote({ record }: { record?: LenderTrackRecord | null }) {
  const line = trackRecordLine(record);
  if (!line) return null;
  const thin = line === 'Not enough history yet';
  return <p className={cn('mt-1 text-[11px]', thin ? 'text-muted-foreground' : 'text-foreground/80')}>{line}</p>;
}

const SMS_CONSENT_TONE: Record<'ok' | 'out' | 'none', string> = {
  ok: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  out: 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300',
  none: 'border-border bg-muted text-muted-foreground',
};

/** Automated-text consent. Hidden on older payloads that omit the field. */
export function SmsConsentBadge({ consent, className }: { consent?: DealSummary['smsConsent']; className?: string }) {
  const badge = readSmsConsentBadge(consent);
  if (!badge) return null;
  return (
    <Pill className={cn(SMS_CONSENT_TONE[smsConsentBadgeTone(badge.status)], className)} title={smsConsentBadgeLabel(badge.status)}>
      {smsConsentBadgeLabel(badge.status)}
    </Pill>
  );
}

const AMBER_CHIP =
  'inline-flex shrink-0 items-center whitespace-nowrap rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:text-amber-200';

/** Soft cash-deal warnings. Hidden when the payload has none. */
export function DealWarningChips({ deal }: { deal: { warnings?: unknown; missingItems?: unknown; missing?: unknown } | null | undefined }) {
  const items = dealWarnings(deal);
  if (!items.length) return null;
  return (
    <>
      {items.map((item) => (
        <span key={item.code} data-testid={`deal-warning-${item.code}`} className={AMBER_CHIP} title={item.message}>
          {item.label}
        </span>
      ))}
    </>
  );
}

/** Full sentences for the deal workspace. Hidden when there is nothing to check. */
export function DealWarningNotes({ deal, className }: { deal: { warnings?: unknown; missingItems?: unknown; missing?: unknown } | null | undefined; className?: string }) {
  const items = dealWarnings(deal);
  if (!items.length) return null;
  return (
    <ul data-testid="deal-warning-notes" className={cn('space-y-1', className)}>
      {items.map((item) => (
        <li key={item.code} className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-xs text-amber-900 dark:text-amber-100">
          <span className="font-semibold">{item.label}.</span> {item.message !== item.label ? item.message : null}
        </li>
      ))}
    </ul>
  );
}

/** Shown when a credit application already arrived, or when the server says it is still missing. */
export function CreditAppReceivedBadge({ deal }: { deal: DealGapInput }) {
  if (creditAppReceivedVisible(deal)) {
    return (
      <span data-testid="credit-app-received" className="inline-flex shrink-0 items-center whitespace-nowrap rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
        Credit app received
      </span>
    );
  }
  if (!creditAppMissingVisible(deal)) return null;
  return (
    <span data-testid="credit-app-missing" className={AMBER_CHIP}>
      No credit app yet
    </span>
  );
}

function GapChips({ items }: { items: GapItem[] }) {
  return (
    <>
      {items.map((item) => (
        <span key={item.label} className="rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-800 dark:text-amber-200">
          {item.label}
        </span>
      ))}
    </>
  );
}

/** Small Incomplete chip for deals already past Submitted that still carry the flag. */
export function IncompleteBadge({ deal, className }: { deal: CompletenessDeal; className?: string }) {
  if (!showIncompleteBadge(deal)) return null;
  return (
    <span
      data-testid="incomplete-badge"
      title="This deal is on the desk but still missing required items"
      className={cn(
        'inline-flex max-w-full min-w-0 items-start rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold leading-4 text-amber-800 dark:text-amber-200',
        'whitespace-normal break-words sm:items-center',
        className,
      )}
    >
      Incomplete
    </span>
  );
}

/** Submit-gate checklist. Hidden when the server list is absent or empty. */
export function CompletenessChecklist({
  deal,
  items,
  dealId,
  onJump,
  className,
}: {
  deal?: CompletenessDeal | null;
  items?: MissingItem[] | null;
  dealId?: string;
  onJump?: (key: string) => void;
  className?: string;
}) {
  const source = items ?? (deal ? readMissingItems(deal) : null);
  const live = source && deal
    ? remainingMissing(source, filledKeys(snapshotFromDeal(deal as Parameters<typeof snapshotFromDeal>[0])))
    : source;
  if (!live?.length) return null;
  const line = missingLine(live);
  return (
    <div
      data-testid="completeness-checklist"
      className={cn('rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2', className)}
      role="status"
    >
      <p className="text-sm font-semibold text-amber-800 dark:text-amber-200">{line}</p>
      <ul className="mt-1.5 flex flex-wrap gap-1.5">
        {live.map((item) => {
          const jump = onJump
            ? () => onJump(item.key)
            : undefined;
          const href = !onJump && dealId ? editDealHref(dealId, item.key) : undefined;
          const cls = 'rounded-full bg-background/70 px-2 py-0.5 text-xs font-medium text-amber-900 hover:underline dark:text-amber-100';
          return (
            <li key={item.key}>
              {href ? (
                <Link href={href} className={cls}>{item.label}</Link>
              ) : jump ? (
                <button type="button" onClick={jump} className={cls}>{item.label}</button>
              ) : (
                <span className={cls}>{item.label}</span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Sticky-bar notice after Submit is blocked. Items reuse the top-checklist jump. */
export function SubmitBlockedMissing({
  items,
  onJump,
  highlight,
  innerRef,
}: {
  items: MissingItem[];
  onJump: (key: string) => void;
  highlight?: boolean;
  innerRef?: React.Ref<HTMLDivElement>;
}) {
  if (!items.length) return null;
  const labels = items.map((item) => item.label).join(', ');
  return (
    <div
      ref={innerRef}
      data-testid="submit-blocked-missing"
      role="status"
      className={cn(
        'w-full min-w-0 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 transition-shadow',
        highlight && 'ring-2 ring-amber-500/40',
      )}
    >
      <p className="text-sm font-semibold leading-5 text-amber-800 whitespace-normal break-words dark:text-amber-200">
        Not submitted. Missing: {labels}
      </p>
      <ul className="mt-1.5 flex flex-wrap gap-1.5">
        {items.map((item) => (
          <li key={item.key} className="min-w-0 max-w-full">
            <button
              type="button"
              onClick={() => onJump(item.key)}
              className="max-w-full rounded-full bg-background/70 px-2 py-0.5 text-left text-xs font-medium text-amber-900 whitespace-normal break-words hover:underline dark:text-amber-100"
            >
              {item.label}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Compact list of gaps that still block submit or F&I. */
export function MissingChecklist({ deal, className }: { deal: DealGapInput; className?: string }) {
  const items = missingDealItems(deal);
  if (!items?.length) return null;
  const beforeFi = items.filter((item) => item.blocksFi);
  const other = items.filter((item) => !item.blocksFi);
  const label = [...beforeFi, ...other].map((item) => item.label).join(', ');
  return (
    <div data-testid="missing-checklist" className={cn('flex flex-wrap items-center gap-1', className)} aria-label={`Missing: ${label}`}>
      {beforeFi.length > 0 && (
        <>
          <span className="text-[10px] font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-300">Needed before F&I</span>
          <GapChips items={beforeFi} />
        </>
      )}
      {other.length > 0 && (
        <>
          <span className="text-[10px] font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-300">Missing</span>
          <GapChips items={other} />
        </>
      )}
    </div>
  );
}

/** Live "age in stage" chip, colored by the stage target (green → amber → red). */
export function SlaTimer({ stage, enteredAt, sla, className, showTarget }: { stage: DealStage; enteredAt?: string; sla?: Record<string, number>; className?: string; showTarget?: boolean }) {
  const now = useNow();
  if (!enteredAt) return null;
  const state = slaState(stage, enteredAt, sla, now);
  const ms = now - new Date(enteredAt).getTime();
  return (
    <Pill className={cn('font-mono tabular-nums', SLA_TONE[state], className)} title={sla?.[stage] ? `Target ${sla[stage]} min in this stage` : undefined}>
      {state === 'late' ? <Flame className="size-3" /> : <Timer className="size-3" />}
      {clock(ms)}
      {showTarget && sla?.[stage] ? <span className="opacity-60">/ {sla[stage]}m</span> : null}
    </Pill>
  );
}

/** Finance Manager offer countdown (5:00 → 0:00). */
export function OfferCountdown({ expiresAt, offeredAt, className, big }: { expiresAt?: string; offeredAt?: string; className?: string; big?: boolean }) {
  const now = useNow();
  if (!expiresAt) return null;
  const left = Math.max(0, new Date(expiresAt).getTime() - now);
  const total = offeredAt ? new Date(expiresAt).getTime() - new Date(offeredAt).getTime() : 300000;
  const pctLeft = Math.max(0, Math.min(1, left / total));
  const tone = pctLeft > 0.4 ? 'emerald' : pctLeft > 0.15 ? 'amber' : 'rose';
  if (big) {
    const r = 46;
    const c = 2 * Math.PI * r;
    return (
      <div className={cn('relative grid size-32 place-items-center', className)}>
        <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90">
          <circle cx="50" cy="50" r={r} className="fill-none stroke-muted" strokeWidth="6" />
          <circle
            cx="50"
            cy="50"
            r={r}
            strokeWidth="6"
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={c * (1 - pctLeft)}
            className={cn('fill-none transition-[stroke-dashoffset] duration-1000 ease-linear', tone === 'emerald' ? 'stroke-emerald-500' : tone === 'amber' ? 'stroke-amber-500' : 'stroke-rose-500')}
          />
        </svg>
        <div className="text-center">
          <div className="font-mono text-3xl font-bold tabular-nums">{clock(left)}</div>
          <div className="text-[10px] uppercase tracking-widest text-muted-foreground">to accept</div>
        </div>
      </div>
    );
  }
  return (
    <Pill
      className={cn(
        'font-mono tabular-nums',
        tone === 'emerald' ? SLA_TONE.ok : tone === 'amber' ? SLA_TONE.warn : SLA_TONE.late,
        className,
      )}
    >
      <RotateCw className={cn('size-3', left > 0 && 'animate-spin [animation-duration:3s]')} />
      {clock(left)}
    </Pill>
  );
}

export function ReadinessRing({ value, size = 44 }: { value?: number; size?: number }) {
  if (value == null) return <span className="text-xs text-muted-foreground">—</span>;
  const r = 16;
  const c = 2 * Math.PI * r;
  const tone = value >= 80 ? 'stroke-emerald-500' : value >= 55 ? 'stroke-amber-500' : 'stroke-rose-500';
  return (
    <div className="relative grid place-items-center" style={{ width: size, height: size }} title={`Readiness ${value}/100`}>
      <svg viewBox="0 0 40 40" className="absolute inset-0 -rotate-90">
        <circle cx="20" cy="20" r={r} className="fill-none stroke-muted" strokeWidth="4" />
        <circle cx="20" cy="20" r={r} strokeWidth="4" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - value / 100)} className={cn('fill-none', tone)} />
      </svg>
      <span className="text-[11px] font-bold tabular-nums">{value}</span>
    </div>
  );
}

/** Horizontal gauge with a limit marker (LTV / DTI / PTI). */
export function RatioGauge({ label, value, warnAt, badAt, max, hint }: { label: string; value?: number; warnAt: number; badAt: number; max: number; hint?: string }) {
  const v = value ?? 0;
  const pos = Math.min(100, (v / max) * 100);
  const tone = value == null ? 'bg-muted-foreground/30' : v >= badAt ? 'bg-rose-500' : v >= warnAt ? 'bg-amber-500' : 'bg-emerald-500';
  const text = value == null ? 'text-muted-foreground' : v >= badAt ? 'text-rose-600 dark:text-rose-400' : v >= warnAt ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400';
  return (
    <div>
      <div className="flex items-baseline justify-between">
        <span className="font-mono text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">{label}</span>
        <span className={cn('text-xl font-bold tabular-nums', text)}>{value == null ? '—' : `${value}%`}</span>
      </div>
      <div className="relative mt-2 h-2 overflow-hidden rounded-full bg-muted">
        <div className={cn('h-full rounded-full transition-all duration-700', tone)} style={{ width: `${pos}%` }} />
        <div className="absolute inset-y-0 w-px bg-amber-500/70" style={{ left: `${(warnAt / max) * 100}%` }} />
        <div className="absolute inset-y-0 w-px bg-rose-500/70" style={{ left: `${(badAt / max) * 100}%` }} />
      </div>
      {hint && <div className="mt-1 text-[11px] text-muted-foreground">{hint}</div>}
    </div>
  );
}

export function FitPill({ fit }: { fit: string }) {
  const map: Record<string, string> = {
    strong: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
    good: 'bg-teal-500/10 text-teal-700 dark:text-teal-300 border-teal-500/30',
    stretch: 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30',
    fail: 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/25',
  };
  const label: Record<string, string> = { strong: 'Strong fit', good: 'Good fit', stretch: 'Stretch', fail: 'Doesn’t fit' };
  return <Pill className={map[fit]}>{label[fit] || fit}</Pill>;
}

/** Card used on the board and in mobile lists. */
export function DealCard({ deal, sla, flashAt, meId, compact }: { deal: DealSummary; sla?: Record<string, number>; flashAt?: number; meId?: string; compact?: boolean }) {
  const now = useNow();
  const flashing = !!flashAt && now - flashAt < 2500;
  const state = slaState(deal.stage, deal.stageEnteredAt, sla, now);
  const offeredToMe = deal.stage === 'offered' && deal.offer?.fmId === meId;
  return (
    <Link
      href={`/crm/deal-desk/${deal.id}`}
      className={cn(
        'group relative block rounded-xl border bg-card p-3 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md hover:shadow-primary/5',
        state === 'late' ? 'border-rose-500/40' : 'border-border',
        offeredToMe && 'border-orange-500/60 ring-2 ring-orange-500/30',
        flashing && 'ring-2 ring-primary/50',
      )}
    >
      {state === 'late' && <span aria-hidden className="absolute -inset-px -z-10 rounded-xl bg-rose-500/10 blur-sm" />}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-mono text-[11px] font-semibold text-muted-foreground">#{deal.dealNumber}</span>
            <DealSourceBadge deal={deal} compact />
            <CreditAppReceivedBadge deal={deal} />
            <DealWarningChips deal={deal} />
            <DupStockBadge show={deal.hasDuplicateStock} />
            <DcContractedBadge deal={deal} />
            <DcMismatchBadge deal={deal} />
            <DcStatusChip status={deal.dcHandoff?.status} />
            <IncompleteBadge deal={deal} />
            {deal.escalated && <ShieldAlert className="size-3.5 text-rose-500" aria-label="Escalated" />}
          </div>
          <div className="mt-0.5 truncate text-sm font-semibold group-hover:text-primary">{deal.customerName}</div>
          <div className="truncate text-xs text-muted-foreground">{deal.vehicleLabel || 'Vehicle not set'}</div>
          <AutoAdvanceChip auto={deal.autoAdvance} hold={deal.autoAdvanceHold} className="mt-1.5" />
          <MissingChecklist deal={deal} className="mt-1" />
        </div>
        {deal.readiness != null && <ReadinessRing value={deal.readiness} size={36} />}
      </div>

      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
        {deal.stage === 'offered' ? (
          <OfferCountdown expiresAt={deal.offer?.expiresAt} offeredAt={deal.offer?.offeredAt} />
        ) : (
          <SlaTimer stage={deal.stage} enteredAt={deal.stageEnteredAt} sla={sla} />
        )}
        {compact && <StageBadge stage={deal.stage} />}
        {deal.blockingFlags > 0 && (
          <Pill className="border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300">
            <AlertTriangle className="size-3" />
            {deal.blockingFlags}
          </Pill>
        )}
        {deal.amountFinanced != null && <span className="ml-auto text-xs font-semibold tabular-nums">{money(deal.amountFinanced)}</span>}
      </div>

      <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-dashed border-border pt-2">
        <div className="flex items-center -space-x-1.5">
          {deal.salesperson && <Avatar name={deal.salesperson.name} size="xs" ring="ring-2 ring-card" />}
          {deal.reviewer && <Avatar name={deal.reviewer.name} size="xs" ring="ring-2 ring-card" />}
          {deal.financeManager && <Avatar name={deal.financeManager.name} size="xs" ring="ring-2 ring-card" />}
        </div>
        <div className="flex min-w-0 items-center gap-2 text-[11px] text-muted-foreground">
          {deal.stage === 'offered' && deal.offer?.fmName && <span className="truncate">→ {offeredToMe ? 'You' : deal.offer.fmName}</span>}
          {(deal.selectedLender || deal.bestLender) && deal.stage !== 'offered' && <span className="truncate">{deal.selectedLender ? `Chosen: ${deal.selectedLender.name}` : deal.bestLender!.name}</span>}
          <span className="inline-flex items-center gap-0.5">
            <FileText className="size-3" />
            {deal.docCount}
          </span>
        </div>
      </div>
    </Link>
  );
}
