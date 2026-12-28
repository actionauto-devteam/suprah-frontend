'use client';

/**
 * Auto-advance chip, pause / resume, the deal panel, alternative structures,
 * and read-only signing text. Every block renders nothing when its fields
 * are missing or the auto-advance routes 404.
 */
import * as React from 'react';
import Link from 'next/link';
import { FastForward, Pause, Play, ScrollText, Shuffle, UserPlus } from 'lucide-react';
import { Button, Card, CardHeader, Kicker, Pill } from './ui';
import { dealDeskApi } from '@/lib/deal-desk/api';
import { cn, shortTime } from '@/lib/deal-desk/format';
import { toast } from '@/lib/deal-desk/hooks';
import {
  alternativeReasons,
  autoAdvanceAction,
  autoAdvanceView,
  autoMoveRows,
  optimisticAutoAdvance,
  optionFacts,
  optionKindLabel,
  parseAutoAdvancePayload,
  readinessCompare,
  readinessNumber,
  signingBody,
  signingHeading,
  vehicleLine,
  visibleAlternatives,
  waitingLabels,
  type AutoAdvanceInput,
} from '@/lib/deal-desk/autoAdvance';
import { holdBadgeView, parseAutoAdvanceHold, type AutoAdvanceHold as HoldInput } from '@/lib/deal-desk/advanceHolds';
import type { AutoAdvanceHold, DealAlternatives, DealDetail, SigningText } from '@/lib/deal-desk/types';

export interface AutoAdvanceController {
  snapshot: AutoAdvanceInput | null;
  hold: HoldInput | null;
  minReadiness: number | null;
  busy: boolean;
  action: 'pause' | 'resume' | null;
  run: () => void;
}

const AutoAdvanceContext = React.createContext<AutoAdvanceController | null>(null);

function statusOf(err: unknown): number | null {
  if (!err || typeof err !== 'object' || !('status' in err)) return null;
  const status = (err as { status?: unknown }).status;
  return typeof status === 'number' ? status : null;
}

export function useDealAutoAdvance(deal: DealDetail, onDeal: (d?: DealDetail) => void): AutoAdvanceController {
  const dealRef = React.useRef(deal);
  dealRef.current = deal;
  const onDealRef = React.useRef(onDeal);
  onDealRef.current = onDeal;
  const [remote, setRemote] = React.useState<AutoAdvanceInput | null>(null);
  const [remoteHold, setRemoteHold] = React.useState<HoldInput | null>(null);
  const [fetchedMin, setFetchedMin] = React.useState<number | null | undefined>(undefined);
  const [pending, setPending] = React.useState<AutoAdvanceInput | null>(null);
  const [busy, setBusy] = React.useState(false);
  const busyRef = React.useRef(false);
  const generation = React.useRef(0);
  const [seenId, setSeenId] = React.useState(deal.id);
  if (seenId !== deal.id) {
    setSeenId(deal.id);
    setRemote(null);
    setRemoteHold(null);
    setFetchedMin(undefined);
    setPending(null);
  }

  React.useEffect(() => {
    const gen = ++generation.current;
    let cancel = false;
    dealDeskApi
      .getAutoAdvance(deal.id)
      .then((res) => {
        if (cancel || gen !== generation.current) return;
        const parsed = parseAutoAdvancePayload(res);
        const hold = parseAutoAdvanceHold(res) || (parsed?.hold as HoldInput | null) || null;
        if (!parsed) {
          setFetchedMin(null);
          setRemoteHold(hold);
          return;
        }
        if (parsed.auto) setRemote(parsed.auto);
        setRemoteHold(hold);
        setFetchedMin(parsed.minReadiness);
      })
      .catch((err: unknown) => {
        if (cancel || gen !== generation.current) return;
        if (statusOf(err) === 404) setFetchedMin(null);
      });
    return () => {
      cancel = true;
    };
  }, [deal.id, deal.updatedAt]);

  const snapshot = pending ?? shownAuto(deal.autoAdvance, remote);
  const hold = shownHold(deal.autoAdvanceHold, deal.autoAdvance?.hold, remoteHold);
  const minReadiness = fetchedMin ?? readinessNumber(snapshot?.minReadiness);
  const action = autoAdvanceAction(snapshot);

  const run = React.useCallback(() => {
    const current = pending ?? shownAuto(dealRef.current.autoAdvance, remote);
    const nextAction = autoAdvanceAction(current);
    if (!current || !nextAction || busyRef.current) return;
    const optimistic = optimisticAutoAdvance(current, nextAction);
    generation.current += 1;
    busyRef.current = true;
    setBusy(true);
    setPending(optimistic);
    const call = nextAction === 'pause' ? dealDeskApi.pauseAutoAdvance(dealRef.current.id) : dealDeskApi.resumeAutoAdvance(dealRef.current.id);
    call
      .then((res) => {
        const parsed = parseAutoAdvancePayload(res);
        const next = parsed?.auto ? { ...optimistic, ...parsed.auto } : optimistic;
        const nextHold = parseAutoAdvanceHold(res) || (parsed?.hold as HoldInput | null) || null;
        setRemote(next);
        setRemoteHold(nextHold);
        if (parsed) setFetchedMin(parsed.minReadiness);
        setPending(null);
        if (parsed?.deal) onDealRef.current(parsed.deal as unknown as DealDetail);
        else onDealRef.current({ ...dealRef.current, autoAdvance: next as DealDetail['autoAdvance'], autoAdvanceHold: asDealHold(nextHold) });
      })
      .catch((err: unknown) => {
        setPending(null);
        const missing = statusOf(err) === 404;
        toast(
          {
            title: missing ? 'Auto-advance isn’t available on this deal' : 'Couldn’t update auto-advance',
            body: missing ? undefined : err instanceof Error ? err.message : undefined,
            tone: missing ? 'warn' : 'error',
          },
          missing ? 4000 : 8000,
        );
      })
      .finally(() => {
        busyRef.current = false;
        setBusy(false);
      });
  }, [pending, remote]);

  return { snapshot, hold, minReadiness, busy, action, run };
}

/** The deal payload wins once it carries auto-advance. The GET result fills the gap when it does not. */
function shownAuto(dealAuto?: AutoAdvanceInput | null, remoteAuto?: AutoAdvanceInput | null): AutoAdvanceInput | null {
  if (dealAuto && (dealAuto.status || dealAuto.label || dealAuto.enabled != null || dealAuto.paused != null || dealAuto.waitingOn)) return dealAuto;
  return remoteAuto ?? dealAuto ?? null;
}

/** Deal hold wins when the field is present, including an explicit null. GET fills older payloads. */
function shownHold(
  dealHold?: HoldInput | DealDetail['autoAdvanceHold'] | null,
  nestedHold?: HoldInput | AutoAdvanceHold | null,
  remoteHold?: HoldInput | null,
): HoldInput | null {
  if (dealHold !== undefined) return parseAutoAdvanceHold({ autoAdvanceHold: dealHold });
  if (nestedHold !== undefined && nestedHold !== null) return parseAutoAdvanceHold({ hold: nestedHold });
  return parseAutoAdvanceHold(remoteHold ? { hold: remoteHold } : null);
}

function asDealHold(hold: HoldInput | null): AutoAdvanceHold | null {
  if (!hold || !Array.isArray(hold.reasons) || !hold.reasons.length) return null;
  const reasons = hold.reasons
    .filter((row): row is NonNullable<typeof row> => !!row)
    .map((row) => ({ code: String(row.code || ''), label: String(row.label || row.code || '') }))
    .filter((row) => row.code || row.label);
  if (!reasons.length) return null;
  const at = hold.at instanceof Date ? hold.at.toISOString() : typeof hold.at === 'string' ? hold.at : '';
  return { reasons, at };
}

export function AutoAdvanceScope({ deal, onDeal, children }: { deal: DealDetail; onDeal: (d?: DealDetail) => void; children: React.ReactNode }) {
  const value = useDealAutoAdvance(deal, onDeal);
  return <AutoAdvanceContext.Provider value={value}>{children}</AutoAdvanceContext.Provider>;
}

function useAuto(): AutoAdvanceController | null {
  return React.useContext(AutoAdvanceContext);
}

/** Hold badge. Lists every reason in a tooltip and a hover popover. */
export function AutoAdvanceHoldBadge({ hold, className }: { hold?: HoldInput | null; className?: string }) {
  const view = holdBadgeView(hold);
  if (!view) return null;
  return (
    <span className={cn('group/hold relative inline-flex max-w-full min-w-0', className)} data-testid="auto-advance-hold">
      <span
        tabIndex={0}
        title={view.tooltip}
        aria-label={view.label}
        className="inline-flex max-w-full min-w-0 items-start gap-1.5 rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium leading-5 text-amber-800 outline-none focus-visible:ring-2 focus-visible:ring-amber-500/40 sm:items-center sm:overflow-hidden dark:text-amber-200"
      >
        <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-amber-500 sm:mt-0" />
        {/* Full hold reason on phones; desktop keeps the single-line chip. */}
        <span className="min-w-0 whitespace-normal break-words sm:truncate">{view.label}</span>
      </span>
      <span
        role="tooltip"
        className="pointer-events-none absolute left-0 top-full z-30 mt-1 hidden min-w-[12rem] max-w-[18rem] rounded-lg border border-border bg-background px-2.5 py-2 text-left text-[11px] leading-4 text-foreground shadow-lg group-hover/hold:block group-focus-within/hold:block"
      >
        <span className="mb-1 block font-semibold text-amber-800 dark:text-amber-200">Auto-advance held</span>
        <ul className="space-y-0.5">
          {view.reasons.map((reason) => (
            <li key={reason}>{reason}</li>
          ))}
        </ul>
      </span>
    </span>
  );
}

/** Status chip. When a hold is set, the hold replaces the usual auto-advance status. */
export function AutoAdvanceChip({ auto, hold, className }: { auto?: AutoAdvanceInput | null; hold?: HoldInput | DealDetail['autoAdvanceHold'] | null; className?: string }) {
  if (holdBadgeView(hold)) return <AutoAdvanceHoldBadge hold={hold} className={className} />;
  const view = autoAdvanceView(auto);
  if (!view) return null;
  return (
    <span
      data-testid="auto-advance-chip"
      title={view.label}
      className={cn(
        'inline-flex max-w-full min-w-0 items-center gap-1.5 overflow-hidden rounded-md border px-2 py-0.5 text-[11px] font-medium leading-5',
        view.className,
        className,
      )}
    >
      <span className={cn('size-1.5 shrink-0 rounded-full', view.dotClassName, view.color === 'blue' && 'animate-pulse')} />
      <span className="min-w-0 truncate">{view.label}</span>
    </span>
  );
}

export function AutoAdvanceToggle({ action, busy, onToggle, className }: { action: 'pause' | 'resume' | null; busy?: boolean; onToggle: () => void; className?: string }) {
  if (!action) return null;
  const resume = action === 'resume';
  return (
    <Button
      type="button"
      size="sm"
      variant={resume ? 'primary' : 'outline'}
      loading={busy}
      icon={resume ? <Play className="size-3.5" /> : <Pause className="size-3.5" />}
      onClick={onToggle}
      className={className}
      data-testid="auto-advance-toggle"
    >
      {resume ? 'Resume' : 'Pause'}
    </Button>
  );
}

/** Chip and pause/resume for the deal header. Quiet when auto-advance is absent. */
export function AutoAdvanceHeaderControls() {
  const auto = useAuto();
  if (!auto) return null;
  if (!holdBadgeView(auto.hold) && !autoAdvanceView(auto.snapshot) && !auto.action) return null;
  return (
    <>
      <AutoAdvanceChip auto={auto.snapshot} hold={auto.hold} />
      <AutoAdvanceToggle action={auto.action} busy={auto.busy} onToggle={auto.run} />
    </>
  );
}

export function DealAutoSections({ deal }: { deal: DealDetail }) {
  const auto = useAuto();
  const snapshot = auto?.snapshot ?? deal.autoAdvance ?? null;
  const hold = auto?.hold ?? parseAutoAdvanceHold(deal);
  const showAuto = Boolean(
    holdBadgeView(hold)
    || autoAdvanceView(snapshot)
    || waitingLabels(deal.blockers, snapshot?.waitingOn).length
    || readinessCompare(readinessNumber(deal.readiness) ?? readinessNumber(deal.analysis?.readiness), auto?.minReadiness ?? snapshot?.minReadiness)
    || autoMoveRows(deal.history).length,
  );
  const showAlt = visibleAlternatives(deal.alternatives).length > 0;
  const showSign = Boolean(signingHeading(deal.signingText));
  if (!showAuto && !showAlt && !showSign) return null;
  return (
    <div className="mb-4 space-y-4">
      {showAuto && <AutoAdvancePanel deal={deal} auto={auto} />}
      {showAlt && <AlternativesCard alternatives={deal.alternatives} />}
      {showSign && <SigningTextCard signing={deal.signingText} />}
    </div>
  );
}

function AutoAdvancePanel({ deal, auto }: { deal: DealDetail; auto: AutoAdvanceController | null }) {
  const snapshot = auto?.snapshot ?? deal.autoAdvance ?? null;
  const hold = auto?.hold ?? parseAutoAdvanceHold(deal);
  const holdView = holdBadgeView(hold);
  const waiting = holdView ? holdView.reasons : waitingLabels(deal.blockers, snapshot?.waitingOn);
  const compare = readinessCompare(readinessNumber(deal.readiness) ?? readinessNumber(deal.analysis?.readiness), auto?.minReadiness ?? snapshot?.minReadiness);
  const moves = autoMoveRows(deal.history);
  const view = autoAdvanceView(snapshot);
  if (!holdView && !view && !waiting.length && !compare && !moves.length) return null;

  return (
    <Card data-testid="auto-advance-panel">
      <CardHeader
        icon={<FastForward className="size-4" />}
        kicker="Deal desk"
        title="Auto-advance"
        actions={auto ? <AutoAdvanceToggle action={auto.action} busy={auto.busy} onToggle={auto.run} /> : undefined}
      />
      <div className="space-y-4 px-4 py-4 sm:px-5">
        {(holdView || view) && <AutoAdvanceChip auto={snapshot} hold={hold} />}
        {waiting.length > 0 && (
          <section>
            <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{holdView ? 'Held on' : 'Waiting on'}</div>
            <ul className="mt-1.5 space-y-1">
              {waiting.map((label) => (
                <li key={label} className="text-sm">{label}</li>
              ))}
            </ul>
          </section>
        )}
        {compare && (
          <section>
            <div className="flex items-baseline justify-between gap-3">
              <span className="font-mono text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">Readiness</span>
              <span className={cn('text-sm font-semibold tabular-nums', compare.met ? 'text-emerald-700 dark:text-emerald-300' : 'text-amber-700 dark:text-amber-300')}>
                {compare.readiness}
                <span className="font-medium text-muted-foreground"> / {compare.minReadiness} minimum</span>
              </span>
            </div>
            <div className="relative mt-1.5 h-2 overflow-hidden rounded-full bg-muted">
              <div className={cn('h-full rounded-full transition-all duration-700', compare.met ? 'bg-emerald-500' : 'bg-amber-500')} style={{ width: `${Math.max(0, Math.min(100, compare.readiness))}%` }} />
              <div className="absolute inset-y-0 w-0.5 bg-foreground/50" style={{ left: `${Math.max(0, Math.min(100, compare.minReadiness))}%` }} title={`Minimum ${compare.minReadiness}`} />
            </div>
          </section>
        )}
        {moves.length > 0 && (
          <section>
            <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Auto moves</div>
            <ol className="mt-2 space-y-3 border-l border-border pl-4">
              {moves.map((move, i) => (
                <li key={`${move.at || 'move'}-${i}`} className="relative">
                  <span className="absolute -left-[1.28rem] top-1.5 size-2 rounded-full bg-primary" />
                  {move.caption && <div className="text-sm font-medium">{move.caption}</div>}
                  <div className="text-[11px] text-muted-foreground">
                    Auto
                    {move.at ? ` · ${shortTime(move.at)}` : ''}
                    {move.readiness != null ? ` · readiness ${move.readiness}` : ''}
                    {move.lenderId ? <span className="font-mono"> · {move.lenderId}</span> : ''}
                  </div>
                  {move.reasons.length > 0 && (
                    <div className="mt-1 flex flex-wrap gap-1">
                      {move.reasons.map((reason) => (
                        <Pill key={reason} className="border-border bg-muted/70 text-foreground">{reason}</Pill>
                      ))}
                    </div>
                  )}
                </li>
              ))}
            </ol>
          </section>
        )}
      </div>
    </Card>
  );
}

export function AlternativesCard({ alternatives }: { alternatives?: DealAlternatives | null }) {
  const options = visibleAlternatives(alternatives);
  if (!options.length) return null;
  const reasons = alternativeReasons(alternatives);
  const generated = alternatives?.generatedAt ? shortTime(alternatives.generatedAt) : '';
  return (
    <Card data-testid="deal-alternatives">
      <CardHeader icon={<Shuffle className="size-4" />} kicker={generated ? `As of ${generated}` : 'Structures'} title="Other ways to get this deal done" />
      <div className="space-y-3 px-4 py-4 sm:px-5">
        {reasons.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {reasons.map((reason) => (
              <Pill key={reason} className="border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-200">{reason}</Pill>
            ))}
          </div>
        )}
        <div className="grid gap-3">
          {options.map((option, i) => (
            <AlternativeOptionCard key={`${option.rank ?? 'opt'}-${i}`} option={option} />
          ))}
        </div>
      </div>
    </Card>
  );
}

function AlternativeOptionCard({ option }: { option: ReturnType<typeof visibleAlternatives>[number] }) {
  const kind = optionKindLabel(option.kind);
  const facts = optionFacts(option);
  const changed = option.changed?.trim();
  const vehicle = option.kind === 'inventory' || option.vehicle ? vehicleLine(option.vehicle) : null;
  return (
    <article className="rounded-xl border border-border bg-background/40 p-3">
      <div className="flex items-center gap-2">
        {kind && <Kicker>{kind}</Kicker>}
        {option.rank != null && <span className="ml-auto font-mono text-[10px] text-muted-foreground">#{option.rank}</span>}
      </div>
      {changed && <p className="mt-1 text-sm font-medium leading-snug">{changed}</p>}
      {facts.length > 0 && (
        <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 sm:grid-cols-3">
          {facts.map((fact) => (
            <div key={fact.k} className="min-w-0">
              <dt className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{fact.k}</dt>
              <dd className="truncate text-sm tabular-nums">{fact.v}</dd>
            </div>
          ))}
        </dl>
      )}
      {option.needsCoSigner === true && (
        <Pill className="mt-2 border-violet-500/30 bg-violet-500/10 text-violet-800 dark:text-violet-200">
          <UserPlus className="size-3" />
          Co-signer
        </Pill>
      )}
      {vehicle && <VehicleLineView vehicle={vehicle} />}
    </article>
  );
}

function VehicleLineView({ vehicle }: { vehicle: NonNullable<ReturnType<typeof vehicleLine>> }) {
  const bits = [vehicle.title, vehicle.bodyStyle, vehicle.price].filter(Boolean);
  return (
    <p className="mt-2 text-sm text-muted-foreground">
      {bits.join(' · ')}
      {vehicle.stockNumber && vehicle.href && (
        <>
          {bits.length > 0 ? ' · ' : ''}
          <Link href={vehicle.href} className="font-medium text-primary hover:underline">
            Stock {vehicle.stockNumber}
          </Link>
        </>
      )}
      {vehicle.stockNumber && !vehicle.href && <span> · Stock {vehicle.stockNumber}</span>}
    </p>
  );
}

export function SigningTextCard({ signing }: { signing?: SigningText | null }) {
  const title = signingHeading(signing, (iso) => shortTime(iso) || iso);
  if (!title) return null;
  const body = signingBody(signing);
  return (
    <Card data-testid="signing-text">
      <CardHeader icon={<ScrollText className="size-4" />} kicker="Read only" title={title} />
      {body && <p className="whitespace-pre-wrap px-4 py-4 text-sm leading-relaxed sm:px-5">{body}</p>}
    </Card>
  );
}
