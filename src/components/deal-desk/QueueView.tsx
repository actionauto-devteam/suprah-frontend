'use client';

/**
 * Deal Desk landing page — the live Deal Queue.
 * Glass surfaces over the app theme (works in light and dark), a KPI strip,
 * the F&I team, a sticky filter bar, and a board that becomes a
 * stage-switcher on phones (one column at a time, no sideways scrolling).
 */
import * as React from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Plus, Search, LayoutGrid, List, Settings2, BarChart3, Inbox, WifiOff, Power, Timer, Hourglass, Rocket, Handshake,
  Flame, Layers, X, AlertTriangle, FileText, ShieldAlert, ChevronRight, Star, SlidersHorizontal, RotateCcw, Rows3, Rows4,
  ChevronsLeftRight, ChevronsRightLeft, CheckCircle2, ArrowRight, Hand, Check, Loader2, Trash2, ClipboardList, Undo2,
} from 'lucide-react';
import { Button, EmptyState, ErrorBanner, Skeleton, Avatar, LiveDot } from './ui';
import { StageBadge, SlaTimer, OfferCountdown, DealSourceBadge, CreditAppReceivedBadge, DealWarningChips, MissingChecklist, ReadinessRing, DcStatusChip, NeedsDcResultBadge, UnclaimedBadge, IncompleteBadge } from './parts';
import { ClaimSalespersonButton, UnassignedBadge } from './ClaimSalesperson';
import { canShowSalespersonClaim, isUnassignedDeal } from '@/lib/deal-desk/salespersonClaim';
import { AccuracyWeekLink } from './AccuracyView';
import { DupStockBadge } from './DuplicateStockWarning';
import { VehicleSoldBadge } from './VehicleSoldBanner';
import { DcContractedBadge } from './DcContractedAlert';
import { DcMismatchBadge } from './DcMismatchWarning';
import { isDcContracted } from '@/lib/deal-desk/dcContractedAlert';
import { isVehicleSold } from '@/lib/deal-desk/vehicleSold';
import { AutoAdvanceChip } from './AutoAdvance';
import { InsightsView } from './InsightsView';
import { FmClockChip } from './FmClockChip';
import { FmScoreboardView } from './FmScoreboardView';
import { useDeals, useMetrics, usePresence, useSocketConnected, useNow, toast, loadBootstrap, useBootstrap } from '@/lib/deal-desk/hooks';
import { queueTradeLabel, readFeatures } from '@/lib/deal-desk/trades';
import { dealDeskApi } from '@/lib/deal-desk/api';
import { OPEN_STAGES, CORE_COLUMNS, STAGE_META, duration, money, cn, slaState, countLateDeals } from '@/lib/deal-desk/format';
import { isDcEntryRequested } from '@/lib/deal-desk/dcHandoff';
import { isOutcomePending } from '@/lib/deal-desk/approvalAccuracy';
import { configuredBotReviewerIds, countUnclaimedDeals, isUnclaimedDeal } from '@/lib/deal-desk/unclaimed';
import { deskOwnerShown } from '@/lib/deal-desk/deskOwner';
import type { DealScope, DealSummary, DealStage, LikelyDuplicateGroup } from '@/lib/deal-desk/types';
import { canMoveToFollowUp, followUpBackLabel, followUpReturnStage, isFollowUpStage } from '@/lib/deal-desk/followUp';
import { movedOffReasonLabel } from '@/lib/deal-desk/fmMovedOff';

type View = 'board' | 'list';

/** Managers can delete anyone's draft; everyone else only their own. */
const ManagerCtx = React.createContext(false);
type Tab = 'queue' | 'insights' | 'scoreboard';

/* glass surface used across the page */
const glass =
  'relative rounded-2xl border border-black/[0.07] bg-card/70 shadow-[0_1px_0_0_rgba(255,255,255,0.5)_inset,0_10px_30px_-14px_rgba(15,23,42,0.25)] backdrop-blur-xl supports-[backdrop-filter]:bg-card/55 dark:border-white/[0.08] dark:shadow-[0_1px_0_0_rgba(255,255,255,0.06)_inset,0_12px_32px_-12px_rgba(0,0,0,0.6)] dark:supports-[backdrop-filter]:bg-card/40';

export function QueueView() {
  const router = useRouter();
  const params = useSearchParams();
  const tab = (params.get('tab') as Tab) || 'queue';
  const [scope, setScope] = React.useState<DealScope>((params.get('scope') as DealScope) || 'open');
  const [view, setView] = React.useState<View>('board');
  const [q, setQ] = React.useState('');
  const [source, setSource] = React.useState('');
  const [stock, setStock] = React.useState('');
  const [dcRequested, setDcRequested] = React.useState(false);
  const [needsDcResult, setNeedsDcResult] = React.useState(false);
  const [vehicleSold, setVehicleSold] = React.useState(false);
  const [unclaimed, setUnclaimed] = React.useState(false);
  const [dcContracted, setDcContracted] = React.useState(false);
  const botReviewerIds = React.useMemo(() => configuredBotReviewerIds(), []);
  // "All members" or one teammate — everyone can look at anyone's deals
  const [member, setMemberState] = React.useState(params.get('member') || '');
  const [people, setPeople] = React.useState<{ id: string; name: string }[]>([]);
  React.useEffect(() => {
    dealDeskApi.people().then((r) => setPeople(r.people.map((p) => ({ id: p.id, name: p.name })))).catch(() => setPeople([]));
  }, []);
  const setMember = (v: string) => {
    setMemberState(v);
    const sp = new URLSearchParams(params.toString());
    if (v) sp.set('member', v);
    else sp.delete('member');
    router.replace(`/crm/deal-desk${sp.toString() ? `?${sp}` : ''}`, { scroll: false });
  };
  const connected = useSocketConnected();
  const searchRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    try {
      const saved = localStorage.getItem('dealdesk:view');
      if (saved === 'list' || saved === 'board') setView(saved);
    } catch {
      /* storage unavailable */
    }
  }, []);
  const changeView = (v: View) => {
    setView(v);
    try {
      localStorage.setItem('dealdesk:view', v);
    } catch {
      /* ignore */
    }
  };

  // "/" focuses search
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === '/' && !(e.target as HTMLElement)?.closest('input,textarea,select,[contenteditable]')) {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const { deals, total, loading, error, reload, flash, boot } = useDeals({ scope, q, source, stock, member, vehicleSold });
  const dcRequestedCount = deals.filter(isDcEntryRequested).length;
  const needsDcResultCount = deals.filter(isOutcomePending).length;
  const vehicleSoldCount = deals.filter(isVehicleSold).length;
  const unclaimedOpts = React.useMemo(() => ({ botReviewerIds }), [botReviewerIds]);
  const unclaimedCount = countUnclaimedDeals(deals, unclaimedOpts);
  const dcContractedCount = deals.filter(isDcContracted).length;
  const shownDeals = deals.filter((deal) => (dcRequested ? isDcEntryRequested(deal) : true) && (needsDcResult ? isOutcomePending(deal) : true) && (vehicleSold ? isVehicleSold(deal) : true) && (unclaimed ? isUnclaimedDeal(deal, unclaimedOpts) : true) && (dcContracted ? isDcContracted(deal) : true));
  const [prefs, updatePrefs] = useBoardPrefs();
  const roles = boot?.roles;
  const sla = boot?.settings.sla;
  const { data: metrics } = useMetrics('today', !!boot);
  const presence = usePresence(!!roles?.isStaff);

  const defaulted = React.useRef(false);
  React.useEffect(() => {
    if (!boot || defaulted.current || params.get('scope')) return;
    defaulted.current = true;
    if (!boot.roles.isStaff) setScope('mine');
  }, [boot, params]);

  const setTab = (t: Tab) => {
    const sp = new URLSearchParams(params.toString());
    if (t === 'queue') sp.delete('tab');
    else sp.set('tab', t);
    router.replace(`/crm/deal-desk${sp.toString() ? `?${sp}` : ''}`, { scroll: false });
  };

  const scopeOptions: { value: DealScope; label: string }[] = roles?.isStaff
    ? [
        { value: 'needs_me', label: 'Needs me' },
        { value: 'open', label: 'All open' },
        { value: 'mine', label: 'My deals' },
        ...(roles?.isFm ? [{ value: 'moved_off' as DealScope, label: 'Moved off me' }] : []),
        { value: 'drafts', label: 'Drafts' },
        { value: 'closed', label: 'Closed' },
        { value: 'follow_up', label: 'Follow Up' },
        { value: 'dead', label: 'Dead deals' },
        ...(roles?.isAdmin ? [{ value: 'duplicates' as DealScope, label: 'Duplicates' }] : []),
      ]
    : [
        { value: 'mine', label: 'My deals' },
        ...(roles?.isFm ? [{ value: 'moved_off' as DealScope, label: 'Moved off me' }] : []),
        { value: 'needs_me', label: 'Needs me' },
        { value: 'open', label: 'All open' },
        { value: 'drafts', label: 'Drafts' },
        { value: 'closed', label: 'Closed' },
        { value: 'follow_up', label: 'Follow Up' },
        { value: 'dead', label: 'Dead deals' },
      ];

  const boardable = scope === 'open' || scope === 'needs_me' || scope === 'mine';
  const followUpCount = metrics?.live.byStage.find((s) => s.stage === 'follow_up')?.count;
  const showBoard = view === 'board' && boardable;

  return (
    <div className="relative isolate mx-auto w-full max-w-[1680px] px-3 pb-[calc(var(--mobile-bottom-nav-offset,6.25rem)+2.75rem)] sm:px-6 md:pb-24">
      <Aurora />

      {/* ── hero ── */}
      <header className={cn(glass, 'mt-4 overflow-hidden p-5 sm:mt-6 sm:p-7')}>
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,color-mix(in_oklab,var(--primary)_9%,transparent)_1px,transparent_1px),linear-gradient(to_bottom,color-mix(in_oklab,var(--primary)_9%,transparent)_1px,transparent_1px)] bg-size-[32px_32px] [mask-image:radial-gradient(ellipse_at_top_right,black_10%,transparent_70%)]" />
        <div aria-hidden className="pointer-events-none absolute -right-24 -top-32 size-96 rounded-full bg-primary/25 blur-3xl" />
        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/30 bg-primary/10 px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-primary">
                AI Deal Builder
              </span>
              <span
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium',
                  connected ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300' : 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300',
                )}
              >
                {connected ? <LiveDot className="text-emerald-500" /> : <WifiOff className="size-3" />}
                {connected ? 'Live' : 'Reconnecting…'}
              </span>
            </div>
            <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">
              Deal Queue
            </h1>
            <p className="mt-1.5 max-w-xl text-sm text-muted-foreground">Every deal from Supra, the website and the CRM — timed at each handoff from submit to signed.</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <TabSwitch tab={tab} setTab={setTab} />
            {roles?.isFm && <AvailabilityToggle />}
            <Link href="/crm/deal-desk/dc-entry">
              <Button variant="outline" className="h-10 border-white/10 bg-background/40 backdrop-blur" icon={<ClipboardList className="size-4" />}>
                <span className="hidden sm:inline">DC entry</span>
              </Button>
            </Link>
            {roles?.isStaff && (
              <Link href="/crm/deal-desk/settings" aria-label="Settings">
                <Button variant="outline" className="h-10 border-white/10 bg-background/40 backdrop-blur" icon={<Settings2 className="size-4" />}>
                  <span className="hidden sm:inline">Settings</span>
                </Button>
              </Link>
            )}
            <Link href="/crm/deal-desk/new" className="max-sm:flex-1">
              <Button className="h-10 w-full px-5 shadow-lg shadow-primary/30" icon={<Plus className="size-4" />}>New deal</Button>
            </Link>
          </div>
        </div>
      </header>

      {tab === 'queue' && <AccuracyWeekLink />}

      {tab === 'insights' ? (
        <div className="mt-5">
          <InsightsView />
        </div>
      ) : tab === 'scoreboard' ? (
        <div className="mt-5">
          <FmScoreboardView />
        </div>
      ) : (
        <>
          <KpiGrid metrics={metrics} />
          {roles?.isStaff && presence.length > 0 && <TeamStrip presence={presence} />}

          {/* ── sticky filter bar ── */}
          <div className="sticky top-2 z-30 mt-5">
            <div className={cn(glass, 'flex flex-col gap-2 p-2 md:flex-row md:items-center')}>
              <div className="-mx-0.5 flex flex-wrap items-center gap-1 px-0.5 md:flex-nowrap md:overflow-x-auto md:[scrollbar-width:thin]">
                {scopeOptions.map((o) => (
                  <button
                    key={o.value}
                    type="button"
                    onClick={() => setScope(o.value)}
                    aria-pressed={scope === o.value}
                    className={cn(
                      'relative h-9 shrink-0 rounded-xl px-3.5 text-sm font-medium transition-all',
                      scope === o.value ? 'bg-primary text-primary-foreground shadow-md shadow-primary/30' : 'text-muted-foreground hover:bg-foreground/5 hover:text-foreground',
                    )}
                  >
                    {o.label}{o.value === 'follow_up' && followUpCount ? ` · ${followUpCount}` : ''}
                  </button>
                ))}
              </div>

              <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                <div className="relative min-w-0 basis-full sm:flex-1 sm:basis-auto">
                  <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <input
                    ref={searchRef}
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                    placeholder="Search customer, VIN or #deal"
                    className="h-9 w-full rounded-xl border border-white/10 bg-background/50 pl-9 pr-16 text-sm outline-none transition placeholder:text-muted-foreground/70 focus:border-primary/50 focus:ring-2 focus:ring-primary/20 dark:border-white/[0.08]"
                  />
                  {q ? (
                    <button type="button" onClick={() => setQ('')} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-muted-foreground hover:text-foreground" aria-label="Clear search">
                      <X className="size-3.5" />
                    </button>
                  ) : (
                    <kbd className="pointer-events-none absolute right-2.5 top-1/2 hidden -translate-y-1/2 rounded border border-border bg-muted/60 px-1.5 font-mono text-[10px] text-muted-foreground sm:block">/</kbd>
                  )}
                </div>

                <div className="hidden shrink-0 items-center gap-1 rounded-xl border border-white/10 bg-background/40 p-0.5 lg:flex dark:border-white/[0.08]">
                  {[
                    { v: '', l: 'All' },
                    { v: 'supra', l: 'Supra' },
                    { v: 'web', l: 'Website' },
                    { v: 'crm', l: 'CRM' },
                  ].map((o) => (
                    <button key={o.v} type="button" onClick={() => setSource(o.v)} className={cn('h-8 rounded-lg px-2.5 text-xs font-medium transition', source === o.v ? 'bg-foreground/10 text-foreground' : 'text-muted-foreground hover:text-foreground')}>
                      {o.l}
                    </button>
                  ))}
                </div>
                <select
                  value={source}
                  onChange={(e) => setSource(e.target.value)}
                  aria-label="Source"
                  className="h-9 min-w-0 flex-1 rounded-xl border border-black/[0.07] bg-background/50 px-2.5 text-sm outline-none sm:flex-none lg:hidden dark:border-white/[0.08]"
                >
                  <option value="">All sources</option>
                  <option value="supra">Supra</option>
                  <option value="web">Website</option>
                  <option value="crm">CRM</option>
                </select>

                <select
                  value={member}
                  onChange={(e) => setMember(e.target.value)}
                  aria-label="Team member"
                  title="Show the deals one team member is on"
                  className={cn('h-9 min-w-0 max-w-[12rem] flex-1 rounded-xl border bg-background/50 px-2.5 text-sm outline-none sm:flex-none', member ? 'border-primary/50 text-foreground ring-2 ring-primary/15' : 'border-black/[0.07] dark:border-white/[0.08]')}
                >
                  <option value="">All members</option>
                  {boot?.actor && <option value={boot.actor.id}>Me ({boot.actor.name})</option>}
                  {people.filter((p) => p.id !== boot?.actor.id).map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>

                <div className="flex shrink-0 items-center gap-1 rounded-xl border border-black/[0.07] bg-background/40 p-0.5 dark:border-white/[0.08]" title="Stock number starts with">
                  <span className="hidden pl-2 pr-0.5 font-mono text-[10px] uppercase tracking-wider text-muted-foreground xl:inline">Stock</span>
                  {[
                    { v: '', l: 'All' },
                    { v: 'L', l: 'L' },
                    { v: 'M', l: 'M' },
                  ].map((o) => (
                    <button key={o.v || 'all'} type="button" onClick={() => setStock(o.v)} aria-pressed={stock === o.v} aria-label={o.v ? `Stock numbers starting with ${o.v}` : 'All stock numbers'} className={cn('h-8 min-w-8 rounded-lg px-2 text-xs font-semibold transition', stock === o.v ? 'bg-foreground/10 text-foreground' : 'text-muted-foreground hover:text-foreground')}>
                      {o.l}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setDcRequested((on) => !on)}
                  aria-pressed={dcRequested}
                  className={cn(
                    'h-9 shrink-0 rounded-xl px-3 text-xs font-semibold transition',
                    dcRequested
                      ? 'bg-amber-500/15 text-amber-800 ring-2 ring-amber-500/30 dark:text-amber-200'
                      : 'border border-black/[0.07] bg-background/50 text-muted-foreground hover:text-foreground dark:border-white/[0.08]',
                  )}
                >
                  DC entry requested{dcRequestedCount > 0 ? ` · ${dcRequestedCount}` : ''}
                </button>
                <button
                  type="button"
                  onClick={() => setNeedsDcResult((on) => !on)}
                  aria-pressed={needsDcResult}
                  className={cn(
                    'h-9 shrink-0 rounded-xl px-3 text-xs font-semibold transition',
                    needsDcResult
                      ? 'bg-orange-500/15 text-orange-800 ring-2 ring-orange-500/30 dark:text-orange-200'
                      : 'border border-black/[0.07] bg-background/50 text-muted-foreground hover:text-foreground dark:border-white/[0.08]',
                  )}
                >
                  Needs DC result{needsDcResultCount > 0 ? ` · ${needsDcResultCount}` : ''}
                </button>
                <button
                  type="button"
                  onClick={() => setVehicleSold((on) => !on)}
                  aria-pressed={vehicleSold}
                  className={cn(
                    'h-9 shrink-0 rounded-xl px-3 text-xs font-semibold transition',
                    vehicleSold
                      ? 'bg-rose-500/15 text-rose-800 ring-2 ring-rose-500/30 dark:text-rose-200'
                      : 'border border-black/[0.07] bg-background/50 text-muted-foreground hover:text-foreground dark:border-white/[0.08]',
                  )}
                >
                  Vehicle sold — reassign{vehicleSoldCount > 0 ? ` · ${vehicleSoldCount}` : ''}
                </button>
                <button
                  type="button"
                  onClick={() => setUnclaimed((on) => !on)}
                  aria-pressed={unclaimed}
                  title="Deals past pickup that no person has claimed"
                  className={cn(
                    'h-9 shrink-0 rounded-xl px-3 text-xs font-semibold transition',
                    unclaimed
                      ? 'bg-amber-500/15 text-amber-800 ring-2 ring-amber-500/30 dark:text-amber-200'
                      : 'border border-black/[0.07] bg-background/50 text-muted-foreground hover:text-foreground dark:border-white/[0.08]',
                  )}
                >
                  Unclaimed · {unclaimedCount}
                </button>
                <button
                  type="button"
                  onClick={() => setDcContracted((on) => !on)}
                  aria-pressed={dcContracted}
                  title="Open deals that DealersCloud already shows as Contracted or Funded"
                  className={cn(
                    'h-9 shrink-0 rounded-xl px-3 text-xs font-semibold transition',
                    dcContracted
                      ? 'bg-amber-500/15 text-amber-800 ring-2 ring-amber-500/30 dark:text-amber-200'
                      : 'border border-black/[0.07] bg-background/50 text-muted-foreground hover:text-foreground dark:border-white/[0.08]',
                  )}
                >
                  DC contracted{dcContractedCount > 0 ? ` · ${dcContractedCount}` : ''}
                </button>
                <CustomizeMenu prefs={prefs} update={updatePrefs} />
                <div className="flex shrink-0 items-center gap-0.5 rounded-xl border border-black/[0.07] bg-background/40 p-0.5 dark:border-white/[0.08]">
                  {([
                    { v: 'board', icon: LayoutGrid, label: 'Board view' },
                    { v: 'list', icon: List, label: 'List view' },
                  ] as const).map(({ v, icon: Icon, label }) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => changeView(v)}
                      aria-label={label}
                      aria-pressed={view === v}
                      disabled={v === 'board' && !boardable}
                      className={cn('grid size-8 place-items-center rounded-lg transition disabled:opacity-40', view === v ? 'bg-foreground/10 text-foreground' : 'text-muted-foreground hover:text-foreground')}
                    >
                      <Icon className="size-4" />
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="mt-4">
            {error && <ErrorBanner message={error} onRetry={() => reload()} />}
            {!loading && total > deals.length && (
              <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
                Showing the newest {deals.length} of {total} deals. Older ones are hidden — close out deals that are finished (sign, fund or cancel them), or search by name, deal # or VIN.
              </p>
            )}

            {loading && !deals.length ? (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {Array.from({ length: 8 }).map((_, i) => (
                  <Skeleton key={i} className="h-40 rounded-2xl" />
                ))}
              </div>
            ) : !shownDeals.length ? (
              <div className={glass}>
                <EmptyState
                  icon={<Inbox className="size-5" />}
                  title={dcContracted ? 'No deals are contracted in DealersCloud' : unclaimed ? 'No unclaimed deals' : vehicleSold ? 'No deals need a vehicle reassigned' : needsDcResult ? 'No deals need a DealersCloud result' : dcRequested ? 'No deals waiting on DealersCloud entry' : q ? `No deals match “${q}”` : scope === 'dead' ? 'No dead deals' : scope === 'moved_off' ? 'No deals moved off you' : scope === 'follow_up' ? 'No Follow Up deals' : member ? `No deals for ${people.find((p) => p.id === member)?.name || 'this person'} here` : scope === 'needs_me' ? 'Nothing needs you right now' : 'No deals here yet'}
                  body={dcContracted ? 'This filter only lists open deals that DealersCloud already shows as Contracted or Funded. Update each deal in Suprah.' : unclaimed ? 'This filter lists deals past pickup that no desk owner or Finance Manager has claimed. Search still applies across every stage in this tab.' : vehicleSold ? 'This filter only lists deals whose stock sold on another deal or left inventory.' : needsDcResult ? 'This filter only lists deals the desk has predicted and the FM has not recorded yet.' : dcRequested ? 'This tab only lists deals whose DealersCloud entry is still requested.' : q ? 'Try a last name, the last 6 of the VIN, or a deal number.' : scope === 'dead' ? 'Deals marked Dead from a deal’s More menu land here, and can be restored any time.' : scope === 'moved_off' ? 'Deals that left you in the last 7 days show here, with who has them now and why.' : scope === 'follow_up' ? 'Deals waiting on the customer sit here, apart from the deals being worked.' : member ? 'Pick “All members” to see everyone’s deals.' : scope === 'needs_me' ? 'New deals, offers and requests for info show up here the moment they happen.' : 'Start a deal from the Supra New Deal channel and it lands in this queue.'}
                  action={
                    dcContracted || unclaimed || vehicleSold || needsDcResult || dcRequested ? (
                      <Button variant="outline" onClick={() => { setDcContracted(false); setUnclaimed(false); setVehicleSold(false); setNeedsDcResult(false); setDcRequested(false); }}>Show all in this tab</Button>
                    ) : (
                      <Link href="/crm/deal-desk/new">
                        <Button icon={<Plus className="size-4" />}>New deal</Button>
                      </Link>
                    )
                  }
                />
              </div>
            ) : scope === 'dead' ? (
              <DeadList deals={shownDeals} onRestored={() => reload()} />
            ) : scope === 'moved_off' ? (
              <MovedOffList deals={shownDeals} meId={boot?.actor.id} onTaken={() => reload()} />
            ) : scope === 'duplicates' ? (
              <DuplicatesAdmin deals={shownDeals} onChanged={() => reload()} />
            ) : scope === 'follow_up' ? (
              <ManagerCtx.Provider value={!!roles?.isManager}><DealList deals={shownDeals} sla={sla} flash={flash} meId={boot?.actor.id} isReviewer={roles?.isReviewer || roles?.isFm} isFm={roles?.isFm || roles?.isManager} prefs={prefs} onClaimed={() => reload()} /></ManagerCtx.Provider>
            ) : showBoard ? (
              <ManagerCtx.Provider value={!!roles?.isManager}><Board deals={shownDeals} sla={sla} flash={flash} meId={boot?.actor.id} isReviewer={roles?.isReviewer || roles?.isFm} isFm={roles?.isFm || roles?.isManager} prefs={prefs} update={updatePrefs} onClaimed={() => reload()} /></ManagerCtx.Provider>
            ) : (
              <ManagerCtx.Provider value={!!roles?.isManager}><DealList deals={shownDeals} sla={sla} flash={flash} meId={boot?.actor.id} isReviewer={roles?.isReviewer || roles?.isFm} isFm={roles?.isFm || roles?.isManager} prefs={prefs} onClaimed={() => reload()} /></ManagerCtx.Provider>
            )}
          </div>
        </>
      )}
    </div>
  );
}

/* ───────────────────────── background ───────────────────────── */

function Aurora() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[620px] overflow-hidden">
      <div className="absolute -left-40 top-10 size-[28rem] rounded-full bg-primary/15 blur-[100px]" />
      <div className="absolute left-1/3 -top-20 size-[22rem] rounded-full bg-sky-500/10 blur-[100px]" />
      <div className="absolute -right-20 top-40 size-[24rem] rounded-full bg-violet-500/10 blur-[110px]" />
    </div>
  );
}

/* ───────────────────────── header bits ───────────────────────── */

function TabSwitch({ tab, setTab }: { tab: Tab; setTab: (t: Tab) => void }) {
  return (
    <div className="flex h-10 items-center gap-0.5 rounded-xl border border-white/10 bg-background/40 p-0.5 backdrop-blur dark:border-white/[0.08]">
      {([
        { v: 'queue', label: 'Queue', icon: Inbox },
        { v: 'insights', label: 'Insights', icon: BarChart3 },
        { v: 'scoreboard', label: 'Scoreboard', icon: BarChart3 },
      ] as const).map(({ v, label, icon: Icon }) => (
        <button
          key={v}
          type="button"
          onClick={() => setTab(v)}
          aria-pressed={tab === v}
          className={cn('inline-flex h-full items-center gap-1.5 rounded-lg px-3 text-sm font-medium transition', tab === v ? 'bg-foreground/10 text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground')}
        >
          <Icon className="size-4" />
          {label}
        </button>
      ))}
    </div>
  );
}

function AvailabilityToggle() {
  const [available, setAvailable] = React.useState<boolean | null>(null);
  const [busy, setBusy] = React.useState(false);
  React.useEffect(() => {
    loadBootstrap().then((b) => setAvailable(!!b.myPresence?.available)).catch(() => {});
  }, []);
  if (available == null) return null;
  return (
    <button
      type="button"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          const r = await dealDeskApi.setAvailability(!available);
          setAvailable(r.available);
          toast({ title: r.available ? 'You’re in the F&I rotation' : 'You’re off the rotation', tone: r.available ? 'success' : 'default' });
          loadBootstrap(true).catch(() => {});
        } catch (e: any) {
          toast({ title: 'Couldn’t change availability', body: e.message, tone: 'error' });
        } finally {
          setBusy(false);
        }
      }}
      className={cn(
        'inline-flex h-10 items-center gap-2 rounded-xl border px-3 text-sm font-medium backdrop-blur transition-all',
        available ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-600 shadow-[0_0_24px_-8px] shadow-emerald-500/70 dark:text-emerald-300' : 'border-white/10 bg-background/40 text-muted-foreground',
      )}
    >
      {available ? <LiveDot className="text-emerald-500" /> : <Power className="size-3.5" />}
      {available ? 'Available for F&I' : 'Off rotation'}
    </button>
  );
}

/* ───────────────────────── KPIs ───────────────────────── */

type Tone = 'default' | 'good' | 'warn' | 'bad';
const TONE: Record<Tone, { text: string; chip: string; bar: string; glow: string }> = {
  default: { text: 'text-foreground', chip: 'bg-primary/12 text-primary', bar: 'bg-primary', glow: 'bg-primary/20' },
  good: { text: 'text-emerald-600 dark:text-emerald-400', chip: 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400', bar: 'bg-emerald-500', glow: 'bg-emerald-500/20' },
  warn: { text: 'text-amber-600 dark:text-amber-400', chip: 'bg-amber-500/12 text-amber-600 dark:text-amber-400', bar: 'bg-amber-500', glow: 'bg-amber-500/20' },
  bad: { text: 'text-rose-600 dark:text-rose-400', chip: 'bg-rose-500/12 text-rose-600 dark:text-rose-400', bar: 'bg-rose-500', glow: 'bg-rose-500/25' },
};

function Kpi({ label, value, sub, icon, tone = 'default', fill, live }: { label: string; value: React.ReactNode; sub: React.ReactNode; icon: React.ReactNode; tone?: Tone; fill?: number; live?: boolean }) {
  const t = TONE[tone];
  return (
    <div className={cn(glass, 'group overflow-hidden p-4 transition-transform hover:-translate-y-0.5')}>
      <div aria-hidden className={cn('pointer-events-none absolute -right-8 -top-8 size-24 rounded-full blur-2xl transition-opacity group-hover:opacity-100', t.glow, tone === 'default' ? 'opacity-40' : 'opacity-70')} />
      <div className="relative flex items-start justify-between gap-2">
        <span className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground">{label}</span>
        <span className={cn('grid size-7 place-items-center rounded-lg [&>svg]:size-3.5', t.chip)}>{live ? <LiveDot className="text-emerald-500" /> : icon}</span>
      </div>
      <div className={cn('relative mt-2 text-2xl font-bold tabular-nums tracking-tight sm:text-3xl', t.text)}>{value}</div>
      <div className="relative mt-0.5 truncate text-xs text-muted-foreground">{sub}</div>
      {fill != null && (
        <div className="relative mt-3 h-1 overflow-hidden rounded-full bg-foreground/10">
          <div className={cn('h-full rounded-full transition-all duration-700', t.bar)} style={{ width: `${Math.max(3, Math.min(100, fill * 100))}%` }} />
        </div>
      )}
    </div>
  );
}

function KpiGrid({ metrics }: { metrics: ReturnType<typeof useMetrics>['data'] }) {
  const open = metrics?.live.open ?? 0;
  const waiting = metrics?.live.byStage.find((s) => s.stage === 'submitted');
  const team = metrics?.presence.length ?? 0;
  const avail = metrics?.presence.filter((p) => p.available).length ?? 0;
  const late = metrics?.live.late ?? 0;
  const dash = (ms?: number | null) => (ms ? duration(ms) : '—');
  return (
    <section aria-label="Queue at a glance" className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
      <Kpi label="Open deals" value={metrics ? open : '—'} sub="in the queue now" icon={<Layers />} live />
      <Kpi
        label="Waiting pickup"
        value={waiting?.count ?? (metrics ? 0 : '—')}
        sub={waiting?.oldestMs ? `oldest ${duration(waiting.oldestMs)}` : 'none waiting'}
        icon={<Hourglass />}
        tone={waiting && waiting.late > 0 ? 'bad' : waiting?.count ? 'warn' : 'good'}
        fill={open ? (waiting?.count || 0) / open : 0}
      />
      <Kpi label="Time to pickup" value={dash(metrics?.timings.firstPickup.avgMs)} sub="average today" icon={<Timer />} />
      <Kpi label="Submit → F&I" value={dash(metrics?.timings.submitToFi.avgMs)} sub="average today" icon={<Rocket />} />
      <Kpi label="FM accept" value={dash(metrics?.timings.fmAccept.avgMs)} sub={`${avail} of ${team} FMs available`} icon={<Handshake />} tone={avail ? 'good' : 'warn'} fill={team ? avail / team : 0} />
      <Kpi label="Over target" value={metrics ? late : '—'} sub={late ? 'deals in the red' : 'all on time'} icon={<Flame />} tone={late ? 'bad' : 'good'} fill={open ? late / open : 0} />
    </section>
  );
}

/* ───────────────────────── team ───────────────────────── */

function TeamStrip({ presence }: { presence: ReturnType<typeof usePresence> }) {
  const sorted = [...presence].sort((a, b) => Number(b.available) - Number(a.available) || a.name.localeCompare(b.name));
  const on = presence.filter((p) => p.available).length;
  return (
    <section className={cn(glass, 'mt-3 flex items-center gap-3 px-3 py-2.5')}>
      <div className="hidden shrink-0 border-r border-white/10 pr-3 sm:block">
        <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">F&I team</div>
        <div className="text-xs font-semibold">
          <span className="text-emerald-500">{on}</span>
          <span className="text-muted-foreground"> / {presence.length} on</span>
        </div>
      </div>
      <div className="flex min-w-0 flex-1 items-center gap-2 overflow-x-auto [scrollbar-width:none]">
        {sorted.map((p) => (
          <span
            key={p.userId}
            title={p.available ? 'In the rotation' : 'Off rotation'}
            className={cn(
              'inline-flex shrink-0 items-center gap-2 rounded-full border py-1 pl-1 pr-3 text-xs transition',
              p.available ? 'border-emerald-500/25 bg-emerald-500/[0.07]' : 'border-white/10 bg-foreground/[0.03] opacity-60',
            )}
          >
            <span className="relative">
              <Avatar name={p.name} size="xs" />
              <span className={cn('absolute -bottom-0.5 -right-0.5 size-2.5 rounded-full ring-2 ring-background', p.available ? 'bg-emerald-500' : 'bg-muted-foreground/50')} />
            </span>
            <span className="font-medium">{p.name || 'Finance Manager'}</span>
            <span className={cn('rounded-full px-1.5 py-px font-mono text-[10px] tabular-nums', p.activeDealCount ? 'bg-primary/15 text-primary' : 'bg-foreground/5 text-muted-foreground')}>{p.activeDealCount}</span>
          </span>
        ))}
      </div>
    </section>
  );
}

/* ───────────────────────── board preferences ───────────────────────── */

type SortKey = 'oldest' | 'late' | 'newest' | 'amount';
interface BoardPrefs {
  density: 'comfortable' | 'compact';
  sort: SortKey;
  show: { amount: boolean; lender: boolean; people: boolean; next: boolean; readiness: boolean };
  hideEmpty: boolean;
  collapsed: DealStage[];
}
const DEFAULT_PREFS: BoardPrefs = {
  density: 'comfortable',
  sort: 'oldest',
  show: { amount: true, lender: true, people: true, next: true, readiness: true },
  hideEmpty: false,
  collapsed: [],
};
const PREFS_KEY = 'dealdesk:board-prefs:v1';

/** Per-person card & column layout, saved in this browser. */
function useBoardPrefs() {
  const [prefs, setPrefs] = React.useState<BoardPrefs>(DEFAULT_PREFS);
  React.useEffect(() => {
    try {
      const raw = localStorage.getItem(PREFS_KEY);
      if (raw) {
        const p = JSON.parse(raw);
        setPrefs({ ...DEFAULT_PREFS, ...p, show: { ...DEFAULT_PREFS.show, ...(p.show || {}) } });
      }
    } catch {
      /* storage unavailable */
    }
  }, []);
  const update = React.useCallback((patch: Partial<BoardPrefs> | ((p: BoardPrefs) => BoardPrefs)) => {
    setPrefs((cur) => {
      const next = typeof patch === 'function' ? patch(cur) : { ...cur, ...patch };
      try {
        localStorage.setItem(PREFS_KEY, JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  }, []);
  return [prefs, update] as const;
}

const SORTS: { value: SortKey; label: string }[] = [
  { value: 'oldest', label: 'Oldest first' },
  { value: 'late', label: 'Late first' },
  { value: 'newest', label: 'Newest first' },
  { value: 'amount', label: 'Largest amount' },
];

function sortDeals(list: DealSummary[], sort: SortKey, sla: Record<string, number> | undefined, now: number) {
  const age = (d: DealSummary) => new Date(d.stageEnteredAt).getTime();
  const rank = { late: 0, warn: 1, ok: 2, none: 3 } as const;
  return [...list].sort((a, b) => {
    if (sort === 'newest') return age(b) - age(a);
    if (sort === 'amount') return (b.amountFinanced || 0) - (a.amountFinanced || 0);
    if (sort === 'late') {
      const d = rank[slaState(a.stage, a.stageEnteredAt, sla, now)] - rank[slaState(b.stage, b.stageEnteredAt, sla, now)];
      if (d) return d;
    }
    return age(a) - age(b);
  });
}

function CustomizeMenu({ prefs, update }: { prefs: BoardPrefs; update: ReturnType<typeof useBoardPrefs>[1] }) {
  const [open, setOpen] = React.useState(false);
  const [pos, setPos] = React.useState<{ top: number; right: number } | null>(null);
  const btn = React.useRef<HTMLButtonElement>(null);
  const panel = React.useRef<HTMLDivElement>(null);
  const place = React.useCallback(() => {
    const r = btn.current?.getBoundingClientRect();
    if (r) setPos({ top: r.bottom + 8, right: Math.max(12, window.innerWidth - r.right) });
  }, []);
  React.useEffect(() => {
    if (!open) return;
    place();
    const onDoc = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!panel.current?.contains(t) && !btn.current?.contains(t)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDoc);
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open, place]);
  const changed = JSON.stringify(prefs) !== JSON.stringify(DEFAULT_PREFS);
  const toggles: { key: keyof BoardPrefs['show']; label: string }[] = [
    { key: 'next', label: 'Next step' },
    { key: 'amount', label: 'Amount financed' },
    { key: 'lender', label: 'Lender & payment' },
    { key: 'readiness', label: 'Readiness score' },
    { key: 'people', label: 'People' },
  ];
  return (
    <div className="relative shrink-0">
      <button
        ref={btn}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label="Customize"
        className={cn(
          'relative inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-sm font-medium transition',
          open ? 'border-primary/40 bg-primary/10 text-foreground' : 'border-black/[0.07] bg-background/40 text-muted-foreground hover:text-foreground dark:border-white/[0.08]',
        )}
      >
        <SlidersHorizontal className="size-4" />
        <span className="hidden sm:inline">Customize</span>
        {changed && <span className="absolute -right-0.5 -top-0.5 size-2 rounded-full bg-primary ring-2 ring-background" />}
      </button>
      {open && pos && typeof document !== 'undefined' && createPortal(
        <>
        {/* phones: dimmed backdrop + bottom sheet; larger screens: dropdown under the button */}
        <div className="fixed inset-0 z-[90] bg-black/40 sm:hidden" aria-hidden />
        <div
          ref={panel}
          role="dialog"
          aria-label="Customize the board"
          style={{ top: pos.top, right: pos.right }}
          className="fixed z-[95] w-80 rounded-2xl border border-black/[0.08] bg-background p-4 shadow-2xl ring-1 ring-black/5 max-sm:!inset-x-3 max-sm:!bottom-3 max-sm:!top-auto max-sm:!right-3 max-sm:max-h-[80dvh] max-sm:w-auto max-sm:overflow-y-auto dark:border-white/[0.1] dark:ring-white/5"
        >
          <div className="mb-3 flex items-center justify-between">
            <div className="text-sm font-semibold">Customize the board</div>
            {changed && (
              <button type="button" onClick={() => update(DEFAULT_PREFS)} className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
                <RotateCcw className="size-3" /> Reset
              </button>
            )}
          </div>

          <MenuLabel>Card size</MenuLabel>
          <div className="mb-4 grid grid-cols-2 gap-1 rounded-xl bg-foreground/5 p-1">
            {(['comfortable', 'compact'] as const).map((d) => (
              <button key={d} type="button" onClick={() => update({ density: d })} className={cn('h-8 rounded-lg text-xs font-medium capitalize transition', prefs.density === d ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground')}>
                {d === 'comfortable' ? <Rows3 className="mr-1 inline size-3.5" /> : <Rows4 className="mr-1 inline size-3.5" />}
                {d}
              </button>
            ))}
          </div>

          <MenuLabel>Order in each column</MenuLabel>
          <div className="mb-4 grid grid-cols-2 gap-1">
            {SORTS.map((s) => (
              <button key={s.value} type="button" onClick={() => update({ sort: s.value })} className={cn('h-8 rounded-lg border text-xs font-medium transition', prefs.sort === s.value ? 'border-primary/50 bg-primary/10 text-foreground' : 'border-transparent bg-foreground/5 text-muted-foreground hover:text-foreground')}>
                {s.label}
              </button>
            ))}
          </div>

          <MenuLabel>Show on cards</MenuLabel>
          <div className="mb-4 space-y-0.5">
            {toggles.map((t) => (
              <label key={t.key} className="flex cursor-pointer items-center justify-between rounded-lg px-1 py-1.5 text-sm hover:bg-foreground/5">
                {t.label}
                <MiniSwitch checked={prefs.show[t.key]} onChange={(v) => update((p) => ({ ...p, show: { ...p.show, [t.key]: v } }))} />
              </label>
            ))}
          </div>

          <MenuLabel>Columns</MenuLabel>
          <label className="flex cursor-pointer items-center justify-between rounded-lg px-1 py-1.5 text-sm hover:bg-foreground/5">
            Hide empty columns
            <MiniSwitch checked={prefs.hideEmpty} onChange={(v) => update({ hideEmpty: v })} />
          </label>
          {prefs.collapsed.length > 0 && (
            <button type="button" onClick={() => update({ collapsed: [] })} className="mt-1 w-full rounded-lg px-1 py-1.5 text-left text-sm text-primary hover:bg-primary/5">
              Expand {prefs.collapsed.length} collapsed column{prefs.collapsed.length === 1 ? '' : 's'}
            </button>
          )}
          <div className="mt-3 flex items-center justify-between">
            <p className="text-[11px] text-muted-foreground">Saved on this device, just for you.</p>
            <button type="button" onClick={() => setOpen(false)} className="rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground sm:hidden">Done</button>
          </div>
        </div>
        </>,
        document.body,
      )}
    </div>
  );
}

function MenuLabel({ children }: { children: React.ReactNode }) {
  return <div className="mb-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground">{children}</div>;
}

function MiniSwitch({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={(e) => {
        e.preventDefault();
        onChange(!checked);
      }}
      className={cn('relative h-5 w-9 shrink-0 rounded-full transition', checked ? 'bg-primary' : 'bg-foreground/20')}
    >
      <span className={cn('absolute top-0.5 size-4 rounded-full bg-white shadow transition-all', checked ? 'left-[1.125rem]' : 'left-0.5')} />
    </button>
  );
}

/* ───────────────────────── board ───────────────────────── */

const STAGE_HELP: Partial<Record<DealStage, string>> = {
  submitted: 'Pick these up — oldest waits longest',
  picked_up: 'Being reviewed by the desk',
  processing: 'Deal Builder is pricing lenders',
  needs_info: 'Waiting on the salesperson',
  structured: 'Choose a lender, then approve',
  ready_for_fi: 'Waiting for a Finance Manager',
  offered: '5-minute offer to a Finance Manager',
  working: 'FM has it — collecting the deposit',
  in_fi: 'With a Finance Manager now',
};

/** Short "what happens next" line for each card. */
function nextStep(d: DealSummary, meId?: string, purchaseContract = false, showDeskOwner = true): string {
  switch (d.stage) {
    case 'submitted':
      return 'Needs pickup';
    case 'picked_up':
      if (!showDeskOwner) {
        const fm = d.financeManager;
        return fm?.id && fm.id === meId ? 'Run the Deal Builder' : `${fm?.name?.split(' ')[0] || 'The desk'} is reviewing`;
      }
      return d.reviewer?.id === meId ? 'Run the Deal Builder' : `${d.reviewer?.name?.split(' ')[0] || 'Desk'} is reviewing`;
    case 'processing':
      return 'AI is pricing lenders…';
    case 'needs_info':
      return `Waiting on ${d.salesperson?.name?.split(' ')[0] || 'salesperson'}`;
    case 'structured':
      return d.blockingFlags ? `Fix ${d.blockingFlags} blocking item${d.blockingFlags === 1 ? '' : 's'}` : d.purchaseType === 'cash' || (purchaseContract && d.purchaseType === 'purchase_contract') || d.selectedLender ? 'Ready to approve' : 'Choose a lender';
    case 'ready_for_fi':
      return 'Ready to claim';
    case 'offered':
      return d.offer?.fmId === meId ? 'Offered to you — accept?' : `Offered to ${d.offer?.fmName?.split(' ')[0] || 'FM'}`;
    case 'working':
      return d.financeManager?.id === meId ? 'Take the deposit, then start F&I' : `Deposit with ${d.financeManager?.name?.split(' ')[0] || 'FM'}`;
    case 'in_fi':
      return `In F&I with ${d.financeManager?.name?.split(' ')[0] || 'FM'}`;
    case 'follow_up':
      return 'Waiting on the customer';
    default:
      return '';
  }
}

interface BoardProps {
  deals: DealSummary[];
  sla?: Record<string, number>;
  flash: Record<string, number>;
  meId?: string;
  isReviewer?: boolean;
  isFm?: boolean;
  prefs: BoardPrefs;
  update: ReturnType<typeof useBoardPrefs>[1];
  onClaimed?: () => void;
}

function Board({ deals, sla, flash, meId, isReviewer, isFm, prefs, update, onClaimed }: BoardProps) {
  const now = useNow();
  const scroller = React.useRef<HTMLDivElement>(null);
  const byStage = React.useMemo(() => {
    const m = new Map<DealStage, DealSummary[]>();
    for (const s of OPEN_STAGES) m.set(s, []);
    for (const d of deals) m.get(d.stage)?.push(d);
    return m;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deals]);
  const columns = OPEN_STAGES.filter((s) => {
    const n = byStage.get(s)?.length ?? 0;
    return prefs.hideEmpty ? n > 0 : n > 0 || CORE_COLUMNS.includes(s);
  });
  const [mobileStage, setMobileStage] = React.useState<DealStage | null>(null);
  const activeMobile = mobileStage && columns.includes(mobileStage) ? mobileStage : columns.find((s) => (byStage.get(s)?.length ?? 0) > 0) || columns[0];

  const info = (stage: DealStage) => {
    const raw = byStage.get(stage) || [];
    const list = sortDeals(raw, prefs.sort, sla, now);
    const late = countLateDeals(raw, sla, now);
    return { list, late };
  };
  const toggleCollapse = (stage: DealStage) =>
    update((p) => ({ ...p, collapsed: p.collapsed.includes(stage) ? p.collapsed.filter((s) => s !== stage) : [...p.collapsed, stage] }));
  const jump = (stage: DealStage) => {
    setMobileStage(stage);
    if (prefs.collapsed.includes(stage)) toggleCollapse(stage);
    const el = scroller.current?.querySelector<HTMLElement>(`[data-stage="${stage}"]`);
    if (el && scroller.current) scroller.current.scrollTo({ left: el.offsetLeft - scroller.current.offsetLeft - 4, behavior: 'smooth' });
  };

  if (!columns.length) return null;

  return (
    <>
      <PipelineNav columns={columns} info={info} active={activeMobile} onJump={jump} />

      {/* phones: one column at a time */}
      <div className="mt-3 md:hidden">
        <Column stage={activeMobile} {...info(activeMobile)} sla={sla} flash={flash} meId={meId} isReviewer={isReviewer} isFm={isFm} prefs={prefs} mobile onClaimed={onClaimed} />
      </div>

      {/* tablet & desktop: full board */}
      <div ref={scroller} className="mt-3 hidden snap-x items-start gap-3 overflow-x-auto pb-4 md:flex [scrollbar-width:thin]">
        {columns.map((stage) =>
          prefs.collapsed.includes(stage) ? (
            <CollapsedColumn key={stage} stage={stage} {...info(stage)} onExpand={() => toggleCollapse(stage)} />
          ) : (
            <Column key={stage} stage={stage} {...info(stage)} sla={sla} flash={flash} meId={meId} isReviewer={isReviewer} isFm={isFm} prefs={prefs} onCollapse={() => toggleCollapse(stage)} onClaimed={onClaimed} />
          ),
        )}
      </div>
    </>
  );
}

/** Stage overview: every column with its count, click to jump. Doubles as the stage picker on phones. */
function PipelineNav({ columns, info, active, onJump }: { columns: DealStage[]; info: (s: DealStage) => { list: DealSummary[]; late: number }; active: DealStage; onJump: (s: DealStage) => void }) {
  const total = columns.reduce((n, s) => n + info(s).list.length, 0) || 1;
  return (
    <nav aria-label="Stages" className={cn(glass, 'p-1.5')}>
      <div className="flex gap-1 overflow-x-auto [scrollbar-width:none]">
        {columns.map((stage, i) => {
          const { list, late } = info(stage);
          const m = STAGE_META[stage];
          const on = stage === active;
          return (
            <button
              key={stage}
              type="button"
              onClick={() => onJump(stage)}
              className={cn(
                'group relative flex min-w-[7.5rem] flex-1 shrink-0 flex-col gap-1.5 rounded-xl px-3 py-2 text-left transition',
                on ? 'max-md:bg-primary/10 max-md:ring-1 max-md:ring-primary/30' : '',
                'hover:bg-foreground/5',
              )}
            >
              <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground group-hover:text-foreground">
                <span className="font-mono text-[10px] opacity-60">{i + 1}</span>
                <span className={cn('size-1.5 rounded-full', m.dot)} />
                <span className="truncate">{m.short}</span>
              </span>
              <span className="flex items-baseline gap-1.5">
                <span className="text-lg font-bold leading-none tabular-nums">{list.length}</span>
                {late > 0 && (
                  <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-rose-500">
                    <Flame className="size-3" />
                    {late}
                  </span>
                )}
              </span>
              <span className="h-1 overflow-hidden rounded-full bg-foreground/10">
                <span className={cn('block h-full rounded-full transition-all duration-500', late ? 'bg-rose-500' : m.dot)} style={{ width: `${list.length ? Math.max(8, (list.length / total) * 100) : 0}%` }} />
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}

function CollapsedColumn({ stage, list, late, onExpand }: { stage: DealStage; list: DealSummary[]; late: number; onExpand: () => void }) {
  const m = STAGE_META[stage];
  return (
    <button
      type="button"
      data-stage={stage}
      onClick={onExpand}
      title={`Show ${m.label}`}
      className={cn(glass, 'flex h-[min(28rem,calc(100dvh-15rem))] w-14 shrink-0 snap-start flex-col items-center gap-3 py-4 transition hover:border-primary/40')}
    >
      <ChevronsLeftRight className="size-4 text-muted-foreground" />
      <span className="rounded-md bg-foreground/10 px-1.5 font-mono text-xs font-semibold tabular-nums">{list.length}</span>
      {late > 0 && <span className="rounded-full bg-rose-500/15 px-1.5 text-[10px] font-semibold text-rose-500">{late}</span>}
      <span className="flex items-center gap-2 text-sm font-semibold [writing-mode:vertical-rl]">
        <span className={cn('size-2 rounded-full', m.dot)} />
        {m.label}
      </span>
    </button>
  );
}

function Column({
  stage, list, late, sla, flash, meId, isReviewer, isFm, prefs, mobile, onCollapse, onClaimed,
}: {
  stage: DealStage; list: DealSummary[]; late: number; sla?: Record<string, number>; flash: Record<string, number>; meId?: string; isReviewer?: boolean; isFm?: boolean; prefs: BoardPrefs; mobile?: boolean; onCollapse?: () => void; onClaimed?: () => void;
}) {
  const m = STAGE_META[stage];
  const [limit, setLimit] = React.useState(25);
  const shown = list.slice(0, limit);
  return (
    <section data-stage={stage} className={cn(glass, 'flex shrink-0 snap-start flex-col overflow-hidden', mobile ? 'w-full' : prefs.density === 'compact' ? 'w-[272px]' : 'w-[300px] xl:w-[316px]')}>
      <div aria-hidden className={cn('absolute inset-x-0 top-0 h-0.5 opacity-80', m.dot)} />
      <header className="sticky top-0 z-10 flex items-start justify-between gap-2 border-b border-black/[0.05] px-4 pb-3 pt-4 dark:border-white/[0.06]">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className={cn('size-2 rounded-full shadow-[0_0_10px] shadow-current', m.dot)} />
            <h2 className="truncate text-sm font-semibold">{m.label}</h2>
            <span className="rounded-md bg-foreground/10 px-1.5 font-mono text-xs font-semibold tabular-nums">{list.length}</span>
          </div>
          <p className="mt-0.5 truncate text-[11px] text-muted-foreground">{STAGE_HELP[stage]}</p>
        </div>
        <div className="flex shrink-0 items-start gap-1">
          <div className="flex flex-col items-end gap-1">
            {late > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2 py-0.5 text-[11px] font-semibold text-rose-500">
                <Flame className="size-3" />
                {late} late
              </span>
            )}
            {sla?.[stage] && <span className="font-mono text-[10px] text-muted-foreground">target {sla[stage]}m</span>}
          </div>
          {onCollapse && (
            <button type="button" onClick={onCollapse} title="Collapse column" aria-label={`Collapse ${m.label}`} className="-mr-1.5 -mt-0.5 rounded-md p-1 text-muted-foreground/70 hover:bg-foreground/5 hover:text-foreground">
              <ChevronsRightLeft className="size-3.5" />
            </button>
          )}
        </div>
      </header>
      <div className={cn('flex min-h-28 flex-col overflow-y-auto p-3 [scrollbar-width:thin]', prefs.density === 'compact' ? 'gap-1.5' : 'gap-2.5', !mobile && 'max-h-[calc(100dvh-17rem)]')}>
        {shown.length ? (
          <>
            {shown.map((d) => <QueueCard key={d.id} deal={d} sla={sla} flashAt={flash[d.id]} meId={meId} isReviewer={isReviewer} isFm={isFm} prefs={prefs} onClaimed={onClaimed} />)}
            {list.length > limit && (
              <button type="button" onClick={() => setLimit((n) => n + 25)} className="rounded-xl border border-dashed border-black/10 py-2 text-xs font-medium text-muted-foreground hover:border-primary/40 hover:text-foreground dark:border-white/10">
                Show {Math.min(25, list.length - limit)} more · {list.length - limit} hidden
              </button>
            )}
          </>
        ) : (
          <div className="grid h-24 place-items-center rounded-xl border border-dashed border-black/10 text-xs text-muted-foreground dark:border-white/10">
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="size-3.5 text-emerald-500" /> All clear
            </span>
          </div>
        )}
      </div>
    </section>
  );
}

/* ───────────────────────── card ───────────────────────── */

const ACCENT: Record<string, string> = {
  ok: 'before:bg-emerald-500',
  warn: 'before:bg-amber-500',
  late: 'before:bg-rose-500',
  none: 'before:bg-foreground/15',
};

function QueueCard({ deal, sla, flashAt, meId, isReviewer, isFm, prefs = DEFAULT_PREFS, onClaimed }: { deal: DealSummary; sla?: Record<string, number>; flashAt?: number; meId?: string; isReviewer?: boolean; isFm?: boolean; prefs?: BoardPrefs; onClaimed?: () => void }) {
  const { boot } = useBootstrap();
  const purchaseContract = readFeatures(boot).purchaseContract;
  const tradeLabel = queueTradeLabel(deal);
  const now = useNow();
  const router = useRouter();
  const [busy, setBusy] = React.useState(false);
  const flashing = !!flashAt && now - flashAt < 2500;
  const state = slaState(deal.stage, deal.stageEnteredAt, sla, now);
  const offeredToMe = deal.stage === 'offered' && deal.offer?.fmId === meId;
  const lender = deal.selectedLender || deal.bestLender;
  const people = [deal.salesperson, ...(deskOwnerShown(boot) ? [deal.reviewer] : []), deal.financeManager].filter(Boolean) as { name: string }[];
  const compact = prefs.density === 'compact';
  const href = `/crm/deal-desk/${deal.id}`;
  const step = nextStep(deal, meId, purchaseContract, deskOwnerShown(boot));
  const isManager = React.useContext(ManagerCtx);
  const canDelete = deal.stage === 'draft' && (isManager || (!!meId && (deal.createdBy?.id === meId || deal.salesperson?.id === meId)));
  const [confirmDelete, setConfirmDelete] = React.useState(false);
  React.useEffect(() => {
    if (!confirmDelete) return;
    const t = setTimeout(() => setConfirmDelete(false), 4000);
    return () => clearTimeout(t);
  }, [confirmDelete]);

  // In a crowded column the flex list squeezes cards (they clip with overflow-hidden) down to
  // their first line. When that hides the customer name, show it beside the deal # instead.
  const cardRef = React.useRef<HTMLElement>(null);
  const nameRef = React.useRef<HTMLDivElement>(null);
  const [nameClipped, setNameClipped] = React.useState(false);
  React.useLayoutEffect(() => {
    const card = cardRef.current;
    const name = nameRef.current;
    if (!card || !name) return;
    const check = () => {
      const c = card.getBoundingClientRect();
      const n = name.getBoundingClientRect();
      setNameClipped(n.height > 0 && n.bottom > c.bottom - 1);
    };
    check();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(check);
    ro.observe(card);
    ro.observe(name);
    return () => ro.disconnect();
  }, [deal.customerName, compact]);
  const showInlineName = nameClipped && !!deal.customerName;
  const doDelete = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!confirmDelete) return setConfirmDelete(true);
    setBusy(true);
    try {
      await dealDeskApi.deleteDraft(deal.id);
      toast({ title: `Draft #${deal.dealNumber} deleted`, tone: 'success' }, 3000);
    } catch (err: any) {
      toast({ title: 'Couldn’t delete the draft', body: err.message, tone: 'error' });
      setBusy(false);
    }
  };

  // one-tap action right on the card where it saves a click
  const quick =
    deal.stage === 'submitted' && isReviewer
      ? { label: 'Pick up', icon: <Hand className="size-3.5" />, run: () => dealDeskApi.pickup(deal.id), ok: `You picked up #${deal.dealNumber}`, go: true }
      : offeredToMe
        ? { label: 'Accept', icon: <Check className="size-3.5" />, run: () => dealDeskApi.acceptOffer(deal.id), ok: `Deal #${deal.dealNumber} is yours — in Working / Deposit`, go: true }
        : deal.stage === 'ready_for_fi' && isFm
          ? { label: 'Claim', icon: <Hand className="size-3.5" />, run: () => dealDeskApi.claim(deal.id), ok: `Deal #${deal.dealNumber} is yours — in Working / Deposit`, go: true }
          : null;
  const doQuick = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!quick) return;
    setBusy(true);
    try {
      await quick.run();
      toast({ title: quick.ok, tone: 'success' }, 3000);
      if (quick.go) router.push(href);
    } catch (err: any) {
      toast({ title: 'That didn’t work', body: err.message, tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <article
      ref={cardRef}
      className={cn(
        'group relative overflow-hidden rounded-xl border border-black/[0.07] bg-background/60 backdrop-blur-md transition-all duration-200 dark:border-white/[0.08]',
        'before:absolute before:inset-y-0 before:left-0 before:w-[3px] before:content-[""]',
        ACCENT[state],
        'hover:-translate-y-0.5 hover:border-primary/40 hover:bg-background/80 hover:shadow-lg hover:shadow-primary/10',
        'focus-within:border-primary/50 focus-within:ring-2 focus-within:ring-primary/30',
        compact ? 'p-2.5 pl-3.5' : 'p-3.5 pl-4',
        state === 'late' && 'border-rose-500/25 dark:border-rose-500/25',
        offeredToMe && 'border-orange-500/60 ring-2 ring-orange-500/30',
        flashing && 'ring-2 ring-primary/60',
      )}
    >
      {/* whole card is the link; buttons sit above it */}
      <Link href={href} className="absolute inset-0 z-0 focus-visible:outline-none" aria-label={`Open deal #${deal.dealNumber}, ${deal.customerName}`} title={showInlineName ? deal.customerName : undefined} />

      <div className="pointer-events-none relative">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="shrink-0 font-mono text-[11px] font-semibold text-muted-foreground">#{deal.dealNumber}</span>
              {showInlineName && (
                <span
                  data-testid="condensed-card-customer-name"
                  title={deal.customerName}
                  className="min-w-0 max-w-[45%] truncate text-xs font-semibold leading-tight text-foreground group-hover:text-primary"
                >
                  {deal.customerName}
                </span>
              )}
              <DealSourceBadge deal={deal} compact />
              <CreditAppReceivedBadge deal={deal} />
              <DealWarningChips deal={deal} />
              <FmClockChip clock={deal.fmClock} />
              <MovedOffChip moved={deal.fmClockMovedOff} />
              <DupStockBadge show={deal.hasDuplicateStock} />
              <VehicleSoldBadge deal={deal} />
              <DcContractedBadge deal={deal} />
              <DcMismatchBadge deal={deal} />
              <DcStatusChip status={deal.dcHandoff?.status} />
              <NeedsDcResultBadge pending={deal.outcomePending} />
              <UnclaimedBadge show={isUnclaimedDeal(deal, { botReviewerIds: configuredBotReviewerIds() })} />
              <IncompleteBadge deal={deal} />
              <UnassignedBadge show={isUnassignedDeal(deal)} />
              {deal.stockNumber && <span className="rounded bg-foreground/[0.06] px-1 font-mono text-[10px] text-muted-foreground">{deal.stockNumber}</span>}
              {deal.purchaseType === 'cash' && <span className="rounded bg-sky-500/15 px-1.5 text-[10px] font-semibold text-sky-600 dark:text-sky-300">CASH</span>}
              {purchaseContract && deal.purchaseType === 'purchase_contract' && <span className="rounded bg-violet-500/15 px-1.5 text-[10px] font-semibold text-violet-700 dark:text-violet-300">CONTRACT</span>}
              {tradeLabel && <span className="rounded bg-violet-500/15 px-1.5 text-[10px] font-semibold text-violet-700 dark:text-violet-300">{tradeLabel}</span>}
              {deal.outOfState && <span className="rounded bg-amber-500/15 px-1.5 text-[10px] font-semibold text-amber-600 dark:text-amber-300" title="Out-of-state buyer">OOS</span>}
              {deal.escalated && <ShieldAlert className="size-3.5 text-rose-500" aria-label="Escalated" />}
              {deal.blockingFlags > 0 && (
                <span className="inline-flex items-center gap-0.5 rounded-full bg-rose-500/15 px-1.5 text-[10px] font-semibold text-rose-500" title="Blocking issues">
                  <AlertTriangle className="size-2.5" />
                  {deal.blockingFlags}
                </span>
              )}
              {compact && <SlaTimer stage={deal.stage} enteredAt={deal.stageEnteredAt} sla={sla} className="ml-auto" />}
            </div>
            <div ref={nameRef} className={cn('truncate font-semibold leading-tight group-hover:text-primary', compact ? 'mt-0.5 text-sm' : 'mt-1 text-[15px]')}>{deal.customerName}</div>
            <div className="mt-0.5 truncate text-xs text-muted-foreground">
              {deal.vehicleLabel || 'Vehicle not set'}
              {compact && prefs.show.amount && deal.amountFinanced != null && <span className="font-semibold text-foreground"> · {money(deal.amountFinanced)}</span>}
            </div>
            <AutoAdvanceChip auto={deal.autoAdvance} hold={deal.autoAdvanceHold} className="mt-1.5" />
            <MissingChecklist deal={deal} className="mt-1.5" />
          </div>
          {!compact && prefs.show.readiness && deal.readiness != null && <ReadinessRing value={deal.readiness} size={38} />}
        </div>

        {!compact && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            {deal.stage === 'offered' ? <OfferCountdown expiresAt={deal.offer?.expiresAt} offeredAt={deal.offer?.offeredAt} /> : <SlaTimer stage={deal.stage} enteredAt={deal.stageEnteredAt} sla={sla} />}
            {prefs.show.amount && deal.amountFinanced != null && <span className="ml-auto text-sm font-bold tabular-nums">{money(deal.amountFinanced)}</span>}
          </div>
        )}

        {!compact && prefs.show.lender && (lender || deal.estPayment != null) && (
          <div className="mt-2.5 flex items-center justify-between gap-2 rounded-lg bg-foreground/[0.04] px-2.5 py-1.5 text-[11px]">
            <span className="flex min-w-0 items-center gap-1 truncate text-muted-foreground">
              {deal.selectedLender && <Star className="size-3 shrink-0 fill-primary text-primary" />}
              <span className="truncate">{lender ? `${lender.name}${lender.rate != null ? ` · ${lender.rate}%` : ''}` : 'Est. payment'}</span>
            </span>
            {(deal.selectedLender?.payment ?? deal.estPayment) != null && <span className="shrink-0 font-semibold tabular-nums">{money(deal.selectedLender?.payment ?? deal.estPayment)}/mo</span>}
          </div>
        )}
      </div>

      {(prefs.show.next || prefs.show.people || quick || canDelete || canShowSalespersonClaim(deal) || canMoveToFollowUp(deal) || isFollowUpStage(deal.stage)) && (
        <div className={cn('relative flex items-center justify-between gap-2', compact ? 'mt-1.5' : 'mt-3 border-t border-dashed border-black/10 pt-2.5 dark:border-white/10')}>
          <div className="pointer-events-none flex min-w-0 items-center gap-2">
            {prefs.show.people && !compact && (
              <div className="flex shrink-0 items-center -space-x-1.5">
                {people.length ? people.map((p, i) => <Avatar key={i} name={p.name} size="xs" ring="ring-2 ring-background" />) : <span className="text-[11px] text-muted-foreground">Unassigned</span>}
              </div>
            )}
            {prefs.show.next && step && (
              <span className={cn('flex min-w-0 items-center gap-1 truncate text-[11px] font-medium', offeredToMe ? 'text-orange-500' : deal.blockingFlags && deal.stage === 'structured' ? 'text-rose-500' : 'text-muted-foreground')}>
                <ArrowRight className="size-3 shrink-0 opacity-60" />
                <span className="truncate">{step}</span>
              </span>
            )}
          </div>
          {canShowSalespersonClaim(deal) ? (
            <ClaimSalespersonButton
              deal={deal}
              size="sm"
              className="relative z-10 h-7 px-2.5 text-xs"
              onClaimed={() => onClaimed?.()}
              onConflict={() => onClaimed?.()}
            />
          ) : null}
          {quick ? (
            <button
              type="button"
              onClick={doQuick}
              disabled={busy}
              className="relative z-10 inline-flex h-7 shrink-0 items-center gap-1 rounded-lg bg-primary px-2.5 text-xs font-semibold text-primary-foreground shadow-sm shadow-primary/30 transition hover:bg-primary/90 disabled:opacity-60"
            >
              {busy ? <Loader2 className="size-3.5 animate-spin" /> : quick.icon}
              {quick.label}
            </button>
          ) : canDelete ? (
            <button
              type="button"
              onClick={doDelete}
              disabled={busy}
              title={confirmDelete ? 'Click again to delete' : 'Delete draft'}
              aria-label={confirmDelete ? `Confirm delete draft #${deal.dealNumber}` : `Delete draft #${deal.dealNumber}`}
              className={cn(
                'relative z-10 inline-flex h-7 shrink-0 items-center gap-1 rounded-lg text-xs font-semibold transition disabled:opacity-60',
                confirmDelete ? 'bg-rose-600 px-2.5 text-white shadow-sm shadow-rose-600/30' : 'px-2 text-muted-foreground hover:bg-rose-500/10 hover:text-rose-600',
              )}
            >
              {busy ? <Loader2 className="size-3.5 animate-spin" /> : <Trash2 className="size-3.5" />}
              {confirmDelete ? 'Delete?' : compact ? null : 'Delete'}
            </button>
          ) : (
            <span className="pointer-events-none flex shrink-0 items-center gap-2 text-[11px] text-muted-foreground">
              <span className="inline-flex items-center gap-0.5">
                <FileText className="size-3" />
                {deal.docCount}
              </span>
              <ChevronRight className="size-3.5 opacity-0 transition group-hover:translate-x-0.5 group-hover:opacity-100" />
            </span>
          )}
          <FollowUpQueueButton deal={deal} onDone={() => onClaimed?.()} />
        </div>
      )}
    </article>
  );
}

function FollowUpQueueButton({ deal, onDone }: { deal: DealSummary; onDone?: () => void }) {
  const [busy, setBusy] = React.useState(false);
  const backTo = followUpReturnStage(deal);
  const movingToFollowUp = canMoveToFollowUp(deal);
  const movingBack = isFollowUpStage(deal.stage) && !!backTo;
  if (!movingToFollowUp && !movingBack) return null;
  const label = movingBack ? followUpBackLabel(deal) : 'Follow Up';
  const onClick = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setBusy(true);
    try {
      await dealDeskApi.changeStage(deal.id, movingBack && backTo ? backTo : 'follow_up');
      toast({ title: movingBack ? label : `Deal #${deal.dealNumber} moved to Follow Up`, tone: 'success' }, 3000);
      onDone?.();
    } catch (err: unknown) {
      toast({ title: 'That didn’t work', body: err instanceof Error ? err.message : 'Couldn’t update the deal.', tone: 'error' }, 8000);
    } finally {
      setBusy(false);
    }
  };
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={busy}
      className="relative z-10 inline-flex h-7 shrink-0 items-center gap-1 rounded-lg border border-slate-500/30 bg-slate-500/10 px-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-500/15 disabled:opacity-60 dark:text-slate-200"
    >
      {busy ? <Loader2 className="size-3.5 animate-spin" /> : movingBack ? <Undo2 className="size-3.5" /> : <Hourglass className="size-3.5" />}
      {label}
    </button>
  );
}

/* ───────────────────────── list ───────────────────────── */

function MovedOffChip({ moved }: { moved?: DealSummary['fmClockMovedOff'] }) {
  if (!moved) return null;
  return (
    <span className="inline-flex items-center rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:text-amber-200">
      Moved to {moved.toFm?.name || 'another FM'}
    </span>
  );
}

function MovedOffList({ deals, meId, onTaken }: { deals: DealSummary[]; meId?: string; onTaken: () => void }) {
  return (
    <ul className="grid gap-2.5 lg:grid-cols-2">
      {deals.map((d) => <MovedOffRow key={d.id} d={d} meId={meId} onTaken={onTaken} />)}
    </ul>
  );
}

function MovedOffRow({ d, meId, onTaken }: { d: DealSummary; meId?: string; onTaken: () => void }) {
  const [busy, setBusy] = React.useState(false);
  const moved = d.fmClockMovedOff;
  const takeBack = async () => {
    if (!meId) return;
    const holder = moved?.toFm?.name || 'the current Finance Manager';
    if (!window.confirm(`Take deal #${d.dealNumber} back from ${holder}?`)) return;
    setBusy(true);
    try {
      await dealDeskApi.assign(d.id, 'fm', meId);
      toast({ title: `Deal #${d.dealNumber} is yours again`, tone: 'success' }, 3000);
      onTaken();
    } catch (e: any) {
      toast({ title: 'Couldn’t take the deal back', body: e.message, tone: 'error' });
      setBusy(false);
    }
  };
  return (
    <li className={cn(glass, 'flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between')}>
      <Link href={`/crm/deal-desk/${d.id}`} className="min-w-0 hover:underline">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-xs text-muted-foreground">#{d.dealNumber}</span>
          <StageBadge stage={d.stage} />
          <MovedOffChip moved={moved} />
        </div>
        <div className="mt-1 truncate font-semibold">{d.customerName || 'Unnamed customer'}</div>
        <div className="mt-1 text-xs text-muted-foreground">
          {movedOffReasonLabel(moved?.reason)}
          {moved?.at ? ` · ${new Date(moved.at).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}` : ''}
        </div>
      </Link>
      <Button size="sm" variant="outline" loading={busy} disabled={!meId} onClick={takeBack}>
        Take back
      </Button>
    </li>
  );
}

/** The Dead deals tab: why each one died, who called it, and a Restore button. */
function DeadList({ deals, onRestored }: { deals: DealSummary[]; onRestored: () => void }) {
  return (
    <ul className="grid gap-2.5 lg:grid-cols-2">
      {deals.map((d) => <DeadRow key={d.id} d={d} onRestored={onRestored} />)}
    </ul>
  );
}

function DeadRow({ d, onRestored }: { d: DealSummary; onRestored: () => void }) {
  const [confirm, setConfirm] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  React.useEffect(() => {
    if (!confirm) return;
    const t = setTimeout(() => setConfirm(false), 4000);
    return () => clearTimeout(t);
  }, [confirm]);
  const restore = async () => {
    if (!confirm) return setConfirm(true);
    setBusy(true);
    try {
      await dealDeskApi.restoreDead(d.id);
      toast({ title: `Deal #${d.dealNumber} restored`, body: `Back in ${STAGE_META[d.stage]?.label || d.stage}.`, tone: 'success' }, 4000);
      onRestored();
    } catch (e: any) {
      toast({ title: 'Couldn’t restore the deal', body: e.message, tone: 'error' });
      setBusy(false);
    }
  };
  return (
    <li className={cn(glass, 'flex flex-col gap-3 p-4')}>
      <div className="flex items-start justify-between gap-3">
        <Link href={`/crm/deal-desk/${d.id}`} className="min-w-0 hover:underline">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs text-muted-foreground">#{d.dealNumber}</span>
            <DealSourceBadge deal={d} compact />
            <CreditAppReceivedBadge deal={d} />
            <DealWarningChips deal={d} />
            <FmClockChip clock={d.fmClock} />
            <DupStockBadge show={d.hasDuplicateStock} />
            <VehicleSoldBadge deal={d} />
            <DcContractedBadge deal={d} />
            <DcMismatchBadge deal={d} />
            <DcStatusChip status={d.dcHandoff?.status} />
            <NeedsDcResultBadge pending={d.outcomePending} />
            <IncompleteBadge deal={d} />
            <span className="rounded-full bg-rose-500/10 px-2 py-0.5 text-[11px] font-semibold text-rose-700 dark:text-rose-300">Dead</span>
            <span className="text-[11px] text-muted-foreground">was {STAGE_META[d.stage]?.label || d.stage}</span>
          </div>
          <div className="mt-1 truncate font-semibold">{d.customerName || 'Unnamed customer'}</div>
          <div className="truncate text-sm text-muted-foreground">{d.vehicleLabel || 'No vehicle yet'}{d.salesperson?.name ? ` · ${d.salesperson.name}` : ''}</div>
          <MissingChecklist deal={d} className="mt-1.5" />
        </Link>
        <Button size="sm" variant={confirm ? 'primary' : 'outline'} loading={busy} onClick={restore}>
          {confirm ? 'Restore?' : 'Restore'}
        </Button>
      </div>
      {d.dead && (
        <div className="rounded-xl bg-foreground/[0.04] px-3 py-2 text-sm">
          <div className="whitespace-pre-wrap break-words">{d.dead.reason}</div>
          <div className="mt-1 text-[11px] text-muted-foreground">
            {d.dead.by?.name || 'Someone'} · {new Date(d.dead.at).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}
          </div>
        </div>
      )}
    </li>
  );
}

function DuplicatesAdmin({ deals, onChanged }: { deals: DealSummary[]; onChanged: () => void }) {
  const [groups, setGroups] = React.useState<LikelyDuplicateGroup[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [preview, setPreview] = React.useState<string | null>(null);
  React.useEffect(() => {
    dealDeskApi.likelyDuplicates().then((r) => setGroups(r.groups || [])).catch((e) => setError(e.message)).finally(() => setLoading(false));
  }, []);
  const dryRun = async (group: LikelyDuplicateGroup) => {
    const keep = group.suggestedKeep;
    const pairs = group.deals.filter((d) => d.dealNumber !== keep).map((d) => ({ dup: d.dealNumber, keep, reason: group.matchWhy.join('; ') }));
    try {
      const res = await dealDeskApi.bulkCloseDuplicates({ pairs, dryRun: true });
      setPreview(res.results.map((row) => row.ok ? `#${row.dup} → keep #${row.keep}` : `#${row.dup} skipped: ${row.skipReason}`).join(' · '));
    } catch (e: any) {
      toast({ title: 'Dry run failed', body: e.message, tone: 'error' });
    }
  };
  return (
    <div className="space-y-6">
      <section>
        <h2 className="mb-2 text-sm font-semibold">Likely duplicates</h2>
        <p className="mb-3 text-xs text-muted-foreground">Read-only. Groups share a customer name, phone or email. Nothing is written until someone closes a deal.</p>
        {loading ? <Skeleton className="h-24" /> : error ? <ErrorBanner message={error} /> : groups.length === 0 ? (
          <p className="text-sm text-muted-foreground">No likely duplicates right now.</p>
        ) : (
          <ul className="space-y-3">
            {groups.map((group) => (
              <li key={group.deals.map((d) => d.dealNumber).join('-')} className={cn(glass, 'p-4')}>
                <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold">Keep #{group.suggestedKeep}</div>
                    <div className="text-xs text-muted-foreground">{group.suggestedKeepWhy}</div>
                    <div className="mt-1 text-xs text-muted-foreground">{group.matchWhy.join(' · ')}</div>
                  </div>
                  <Button size="sm" variant="outline" onClick={() => dryRun(group)}>Dry run close</Button>
                </div>
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full min-w-[32rem] text-left text-xs">
                    <thead className="text-muted-foreground">
                      <tr>
                        <th className="py-1 pr-3 font-medium">Deal</th>
                        <th className="py-1 pr-3 font-medium">Customer</th>
                        <th className="py-1 pr-3 font-medium">Stage</th>
                        <th className="py-1 pr-3 font-medium">FM</th>
                        <th className="py-1 pr-3 font-medium">Created</th>
                        <th className="py-1 font-medium">DC #</th>
                      </tr>
                    </thead>
                    <tbody>
                      {group.deals.map((d) => (
                        <tr key={d.dealNumber} className="border-t border-border/60">
                          <td className="py-1.5 pr-3 font-mono">#{d.dealNumber}{d.dealNumber === group.suggestedKeep ? ' · keep' : ''}</td>
                          <td className="py-1.5 pr-3">{d.customerName}</td>
                          <td className="py-1.5 pr-3">{STAGE_META[d.stage as DealStage]?.label || d.stage}</td>
                          <td className="py-1.5 pr-3">{d.financeManager || '—'}</td>
                          <td className="py-1.5 pr-3">{d.createdAt ? new Date(d.createdAt).toLocaleDateString() : '—'}</td>
                          <td className="py-1.5">{d.dcDealNumber || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </li>
            ))}
          </ul>
        )}
        {preview && <p className="mt-3 text-xs text-muted-foreground" data-testid="duplicate-dry-run">{preview}</p>}
      </section>
      <section>
        <h2 className="mb-2 text-sm font-semibold">Closed duplicates</h2>
        {deals.length === 0 ? <p className="text-sm text-muted-foreground">No deals are closed as duplicates.</p> : (
          <ul className="space-y-3">
            {deals.map((d) => (
              <li key={d.id} className={cn(glass, 'flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between')}>
                <Link href={`/crm/deal-desk/${d.id}`} className="min-w-0 hover:underline">
                  <div className="font-mono text-xs text-muted-foreground">#{d.dealNumber}</div>
                  <div className="truncate font-semibold">{d.customerName}</div>
                  <div className="text-xs text-muted-foreground">Closed as duplicate of #{d.duplicateOf?.keepDealNumber} · was {STAGE_META[d.stage]?.label || d.stage}</div>
                </Link>
                <Button size="sm" variant="outline" onClick={async () => {
                  try {
                    await dealDeskApi.reopenDuplicate(d.id);
                    toast({ title: `Deal #${d.dealNumber} reopened`, tone: 'success' }, 3000);
                    onChanged();
                  } catch (e: any) {
                    toast({ title: 'Couldn’t reopen', body: e.message, tone: 'error' });
                  }
                }}>Reopen</Button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function DealList({ deals, sla, flash, meId, isReviewer, isFm, prefs, onClaimed }: { deals: DealSummary[]; sla?: Record<string, number>; flash: Record<string, number>; meId?: string; isReviewer?: boolean; isFm?: boolean; prefs: BoardPrefs; onClaimed?: () => void }) {
  return (
    <>
      <div className="grid gap-2.5 sm:grid-cols-2 md:hidden">
        {deals.map((d) => (
          <QueueCard key={d.id} deal={d} sla={sla} flashAt={flash[d.id]} meId={meId} isReviewer={isReviewer} isFm={isFm} prefs={prefs} onClaimed={onClaimed} />
        ))}
      </div>
      <div className={cn(glass, 'hidden overflow-hidden md:block')}>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-white/10 text-left font-mono text-[10.5px] uppercase tracking-[0.12em] text-muted-foreground">
                <th className="px-5 py-3 font-medium">Deal</th>
                <th className="px-3 py-3 font-medium">Customer · Vehicle</th>
                <th className="px-3 py-3 font-medium">Stage</th>
                <th className="px-3 py-3 font-medium">Time in stage</th>
                <th className="hidden px-3 py-3 font-medium lg:table-cell">Lender</th>
                <th className="px-3 py-3 font-medium">People</th>
                <th className="px-3 py-3 text-right font-medium">Financed</th>
                <th className="px-5 py-3 text-right font-medium">Ready</th>
              </tr>
            </thead>
            <tbody>
              {deals.map((d) => (
                <ListRow key={d.id} d={d} sla={sla} flashAt={flash[d.id]} onClaimed={onClaimed} />
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

function ListRow({ d, sla, flashAt, onClaimed }: { d: DealSummary; sla?: Record<string, number>; flashAt?: number; onClaimed?: () => void }) {
  const { boot } = useBootstrap();
  const router = useRouter();
  const now = useNow();
  const flashing = !!flashAt && now - flashAt < 2500;
  const lender = d.selectedLender || d.bestLender;
  const open = () => router.push(`/crm/deal-desk/${d.id}`);
  return (
    <tr
      tabIndex={0}
      onClick={open}
      onKeyDown={(e) => e.key === 'Enter' && open()}
      className={cn('cursor-pointer border-b border-white/[0.06] transition-colors last:border-0 hover:bg-primary/[0.06] focus-visible:bg-primary/[0.08] focus-visible:outline-none', flashing && 'bg-primary/10')}
    >
      <td className="px-5 py-3">
        <div className="font-mono text-xs font-semibold">#{d.dealNumber}{d.stockNumber && <span className="ml-1.5 font-normal text-muted-foreground">{d.stockNumber}</span>}</div>
        <div className="mt-1 flex flex-wrap items-center gap-1">
          <DealSourceBadge deal={d} />
          <CreditAppReceivedBadge deal={d} />
          <DealWarningChips deal={d} />
          <FmClockChip clock={d.fmClock} />
          <MovedOffChip moved={d.fmClockMovedOff} />
          <DupStockBadge show={d.hasDuplicateStock} />
          <VehicleSoldBadge deal={d} />
          <DcContractedBadge deal={d} />
          <DcMismatchBadge deal={d} />
          <DcStatusChip status={d.dcHandoff?.status} />
          <NeedsDcResultBadge pending={d.outcomePending} />
          <UnclaimedBadge show={isUnclaimedDeal(d, { botReviewerIds: configuredBotReviewerIds() })} />
          <IncompleteBadge deal={d} />
          <UnassignedBadge show={isUnassignedDeal(d)} />
        </div>
      </td>
      <td className="max-w-[18rem] px-3 py-3">
        <div className="truncate font-medium">{d.customerName}</div>
        <div className="truncate text-xs text-muted-foreground">{d.vehicleLabel || '—'}</div>
        <MissingChecklist deal={d} className="mt-1" />
      </td>
      <td className="px-3 py-3">
        <div className="flex flex-col items-start gap-1">
          <StageBadge stage={d.stage} />
          <AutoAdvanceChip auto={d.autoAdvance} hold={d.autoAdvanceHold} className="max-w-[16rem]" />
        </div>
      </td>
      <td className="px-3 py-3">
        {d.stage === 'offered' ? <OfferCountdown expiresAt={d.offer?.expiresAt} offeredAt={d.offer?.offeredAt} /> : ['signed', 'funded', 'cancelled'].includes(d.stage) ? <span className="text-xs text-muted-foreground">—</span> : <SlaTimer stage={d.stage} enteredAt={d.stageEnteredAt} sla={sla} />}
      </td>
      <td className="hidden max-w-[12rem] px-3 py-3 lg:table-cell">
        {lender ? (
          <div className="truncate text-xs">
            {d.selectedLender && <Star className="mr-1 inline size-3 fill-primary text-primary" />}
            {lender.name}
            {lender.rate != null && <span className="text-muted-foreground"> · {lender.rate}%</span>}
          </div>
        ) : (
          <span className="text-xs text-muted-foreground">—</span>
        )}
      </td>
      <td className="px-3 py-3">
        <div className="flex items-center -space-x-1.5">
          {[d.salesperson, ...(deskOwnerShown(boot) ? [d.reviewer] : []), d.financeManager].filter(Boolean).map((p, i) => (
            <Avatar key={i} name={p!.name} size="xs" ring="ring-2 ring-background" />
          ))}
        </div>
      </td>
      <td className="px-3 py-3 text-right font-semibold tabular-nums">{money(d.amountFinanced)}</td>
      <td className="px-5 py-3">
        <div className="flex items-center justify-end gap-2">
          {canShowSalespersonClaim(d) && (
            <ClaimSalespersonButton
              deal={d}
              size="sm"
              className="h-7 px-2.5 text-xs"
              onClaimed={() => onClaimed?.()}
              onConflict={() => onClaimed?.()}
            />
          )}
          <FollowUpQueueButton deal={d} onDone={() => onClaimed?.()} />
          <ReadinessRing value={d.readiness} size={32} />
        </div>
      </td>
    </tr>
  );
}
