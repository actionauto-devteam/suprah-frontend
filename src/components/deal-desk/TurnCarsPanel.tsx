'use client';

/**
 * Cars the customer qualifies for.
 * Desktop rows follow the lender-card pattern. Phone cards stay compact
 * so the list clears the bottom nav.
 */
import * as React from 'react';
import { Car, ChevronDown, Copy, Link2, MessageSquareText, MonitorSmartphone, Share2 } from 'lucide-react';
import { Button, Card, Checkbox, EmptyState, Input, Kicker, Modal, Pill, Select, Switch } from './ui';
import { dealDeskApi } from '@/lib/deal-desk/api';
import { toast, useBootstrap } from '@/lib/deal-desk/hooks';
import { money, cn } from '@/lib/deal-desk/format';
import {
  coSignerLabel,
  customerPickVehicleId,
  formatLtv,
  formatMiles,
  formatPayment,
  formatRate,
  groupTurnCarsByTier,
  lastViewedLabel,
  parseRecalculate,
  parseTurnCarsLink,
  parseTurnCarsList,
  staffTurnCarsQuery,
  turnCarsTextPreview,
  vehicleTitle,
  whatIfBody,
  type RecalculateResult,
  type TurnCarFilters,
  type TurnCarOption,
  type TurnCarSort,
  type TurnCarsList,
} from '@/lib/deal-desk/turnCars';
import type { DealDetail } from '@/lib/deal-desk/types';

async function copyText(value: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      return true;
    }
  } catch {
    /* fall through */
  }
  try {
    const el = document.createElement('textarea');
    el.value = value;
    el.setAttribute('readonly', '');
    el.style.position = 'fixed';
    el.style.left = '-9999px';
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand('copy');
    el.remove();
    return ok;
  } catch {
    return false;
  }
}

export function VehicleThumb({ src, className }: { src?: string | null; className?: string }) {
  const [failed, setFailed] = React.useState(false);
  const show = !!src && !failed;
  return (
    <div className={cn('relative shrink-0 overflow-hidden rounded-lg bg-muted', className)}>
      {show ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" className="size-full object-cover" onError={() => setFailed(true)} />
      ) : (
        <div className="grid size-full place-items-center text-muted-foreground">
          <Car className="size-5" aria-hidden />
        </div>
      )}
    </div>
  );
}

function carSubline(row: { stockNumber?: string; miles?: number | null; price?: number | null }) {
  return [row.stockNumber, row.miles != null ? formatMiles(row.miles) : '', row.price != null ? money(row.price) : ''].filter(Boolean).join(' · ');
}

export function TurnCarsPanel({ deal, onDeal, onCount }: { deal: DealDetail; onDeal: (d?: DealDetail) => void; onCount?: (n: number) => void }) {
  const { boot } = useBootstrap();
  const canCredit = !!(boot?.roles.isFm || boot?.roles.isManager || boot?.roles.isAdmin);
  const [filters, setFilters] = React.useState<TurnCarFilters>({ sort: 'fit', limit: 50 });
  const [list, setList] = React.useState<TurnCarsList | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [switchCar, setSwitchCar] = React.useState<TurnCarOption | null>(null);
  const [switchSource, setSwitchSource] = React.useState<'staff' | 'customer_pick'>('staff');
  const [switching, setSwitching] = React.useState(false);
  const [shareOpen, setShareOpen] = React.useState(false);
  const [showCustomer, setShowCustomer] = React.useState<TurnCarOption | null>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await dealDeskApi.turnCars(deal.id, staffTurnCarsQuery(filters));
      const parsed = parseTurnCarsList(data);
      setList(parsed);
      if (!filters.maxPayment && !filters.maxDown && !filters.noCoSigner && !filters.bodyType) onCount?.(parsed.total);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Couldn’t load cars they qualify for');
    } finally {
      setLoading(false);
    }
  }, [deal.id, filters, onCount]);

  React.useEffect(() => {
    void load();
  }, [load]);

  const pickId = customerPickVehicleId(deal);
  const pickCar = list?.options.find((row) => row.vehicleId === pickId) || list?.top.find((row) => row.vehicleId === pickId) || null;
  const count = list?.total ?? deal.turnCar?.optionsCount ?? 0;
  const lowest = (list?.options || []).reduce<number | null>((min, row) => {
    const pay = row.paymentWithBackend ?? row.payment;
    if (pay == null) return min;
    return min == null || pay < min ? pay : min;
  }, null);

  const confirmSwitch = async () => {
    if (!switchCar) return;
    setSwitching(true);
    try {
      const res = await dealDeskApi.selectTurnCar(deal.id, { vehicleId: switchCar.vehicleId, source: switchSource });
      toast({ title: `Switched to ${vehicleTitle(switchCar)}`, tone: 'success' }, 3000);
      onDeal(res.deal);
      setSwitchCar(null);
      void load();
    } catch (e: unknown) {
      toast({ title: 'Couldn’t switch cars', body: e instanceof Error ? e.message : 'Try again.', tone: 'error' }, 8000);
    } finally {
      setSwitching(false);
    }
  };

  const openSwitch = (row: TurnCarOption, source: 'staff' | 'customer_pick' = 'staff') => {
    setSwitchSource(source);
    setSwitchCar(row);
  };

  return (
    <div className="space-y-4 pb-4" data-testid="turn-cars-panel">
      <Card className="p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <Kicker>Turn cars</Kicker>
            <h2 className="text-base font-semibold">Cars they qualify for ({count})</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {count
                ? `${deal.customer?.firstName || 'This customer'} qualifies on ${count} car${count === 1 ? '' : 's'}${lowest != null ? `, from ${money(lowest)}/mo` : ''}.`
                : 'No other in-stock units fit this file yet. Try a different deal below, or wait for Deal Builder.'}
            </p>
          </div>
          <Button type="button" variant="outline" icon={<Share2 className="size-4" />} onClick={() => setShareOpen(true)}>
            Share with customer
          </Button>
        </div>
        {pickId && (
          <div className="mt-3 flex flex-col gap-2 rounded-xl border border-primary/30 bg-primary/5 px-3 py-2.5 text-sm sm:flex-row sm:items-center sm:justify-between">
            <span>
              Customer likes {pickCar ? vehicleTitle(pickCar) : 'a car on this list'}
              {pickCar?.stockNumber ? ` (${pickCar.stockNumber})` : ''}.
            </span>
            <Button
              type="button"
              size="sm"
              onClick={() => {
                const car = pickCar || ({ vehicleId: pickId, stockNumber: '', year: null, make: '', model: 'this car', trim: '', bodyType: '', color: '', miles: null, price: null, bookValue: null, photoUrl: '', bestLender: null, rate: null, termMonths: null, payment: null, paymentWithBackend: null, paymentWithoutBackend: null, downNeeded: null, coSignerRequired: null, coSignerReason: null, stips: [], ltv: null, backendRoom: null, backendRoomLimited: false, noBackendRoom: false, fitScore: null } as TurnCarOption);
                openSwitch(car, 'customer_pick');
              }}
            >
              Confirm switch
            </Button>
          </div>
        )}
      </Card>

      <WhatIfPanel dealId={deal.id} onApplied={() => { onDeal(); void load(); }} />

      <Card>
        <div className="flex flex-col gap-3 border-b border-border/70 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div>
            <Kicker>Inventory</Kicker>
            <h3 className="text-sm font-semibold">Qualifying cars</h3>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Select
              aria-label="Sort"
              className="h-8 w-[8.5rem] text-xs"
              value={filters.sort || 'fit'}
              onChange={(e) => setFilters((f) => ({ ...f, sort: e.target.value as TurnCarSort }))}
            >
              <option value="fit">Best fit</option>
              <option value="payment">Payment</option>
              <option value="down">Down</option>
              <option value="rate">Rate</option>
            </Select>
            <Input
              className="h-8 w-[7.25rem] text-xs"
              inputMode="decimal"
              placeholder="Max payment"
              value={filters.maxPayment ?? ''}
              onChange={(e) => setFilters((f) => ({ ...f, maxPayment: e.target.value }))}
            />
            <Input
              className="h-8 w-[6.5rem] text-xs"
              inputMode="decimal"
              placeholder="Max down"
              value={filters.maxDown ?? ''}
              onChange={(e) => setFilters((f) => ({ ...f, maxDown: e.target.value }))}
            />
            {(list?.facets.bodyType || []).map((body) => (
              <FilterChip key={body} on={filters.bodyType === body} onClick={() => setFilters((f) => ({ ...f, bodyType: f.bodyType === body ? '' : body }))}>
                {body}
              </FilterChip>
            ))}
            <FilterChip on={!!filters.noCoSigner} onClick={() => setFilters((f) => ({ ...f, noCoSigner: !f.noCoSigner }))}>
              No co-signer
            </FilterChip>
          </div>
        </div>

        {error && <p role="alert" className="px-5 py-4 text-sm text-rose-700 dark:text-rose-300">{error}</p>}
        {loading && !list && <p className="px-5 py-8 text-center text-sm text-muted-foreground">Loading cars…</p>}
        {!loading && list && list.enabled === false && (
          <EmptyState icon={<Car className="size-5" />} title="Turn cars aren’t turned on" body="The desk will show qualifying cars here when that flag is on." />
        )}
        {!loading && list?.enabled !== false && !(list?.options.length) && (
          <EmptyState icon={<Car className="size-5" />} title="No cars match these filters" body="Clear a filter or try a different deal to see more units." />
        )}

        {!!list?.options.length && (
          <>
            <div className="hidden md:block">
              <TurnCarRows options={list.options} onSwitch={(row) => openSwitch(row)} />
            </div>
            <div className="space-y-2 p-3 pb-28 md:hidden" data-testid="turn-cars-phone">
              {groupTurnCarsByTier(list.options).map((group) => (
                <div key={group.tier} className="space-y-2">
                  {group.tier !== 'full' && <TierDivider label={group.label} count={group.options.length} />}
                  {group.options.map((row) => (
                    <PhoneCarCard key={row.vehicleId} row={row} onShow={() => setShowCustomer(row)} onSwitch={() => openSwitch(row)} />
                  ))}
                </div>
              ))}
            </div>
          </>
        )}
      </Card>

      <ShareTurnCarsSheet deal={deal} open={shareOpen} canCredit={canCredit} onClose={() => setShareOpen(false)} onDeal={onDeal} />

      <Modal
        open={!!switchCar}
        onClose={() => !switching && setSwitchCar(null)}
        title="Switch to this car?"
        description={switchCar ? `${vehicleTitle(switchCar)}${switchCar.stockNumber ? ` · stock ${switchCar.stockNumber}` : ''}` : undefined}
        footer={(
          <>
            <Button type="button" variant="outline" onClick={() => setSwitchCar(null)} disabled={switching}>Keep current car</Button>
            <Button type="button" loading={switching} onClick={() => void confirmSwitch()}>Switch to this car</Button>
          </>
        )}
      >
        <p className="text-sm text-muted-foreground">Deal Builder will rerun on the new unit. The customer pick is confirmed when you switch from their choice.</p>
      </Modal>

      <Modal
        open={!!showCustomer}
        onClose={() => setShowCustomer(null)}
        title="Show customer"
        description={showCustomer ? vehicleTitle(showCustomer) : undefined}
        footer={<Button type="button" onClick={() => setShowCustomer(null)}>Done</Button>}
      >
        {showCustomer && (
          <div className="space-y-3">
            <VehicleThumb src={showCustomer.photoUrl} className="h-36 w-full" />
            <div className="text-lg font-semibold">{vehicleTitle(showCustomer)}</div>
            <div className="text-sm text-muted-foreground">{carSubline(showCustomer)}</div>
            <div className="text-base font-semibold">{formatPayment(showCustomer.paymentWithBackend ?? showCustomer.payment)} · {money(showCustomer.downNeeded)} down</div>
            <p className="text-xs text-muted-foreground">Estimates are subject to final lender approval.</p>
          </div>
        )}
      </Modal>
    </div>
  );
}

function FilterChip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        'h-8 rounded-lg px-2.5 text-xs font-medium transition',
        on ? 'bg-foreground/10 text-foreground' : 'border border-border text-muted-foreground hover:text-foreground',
      )}
    >
      {children}
    </button>
  );
}

function TierDivider({ label, count }: { label: string; count: number }) {
  return (
    <div className="flex items-center gap-3 px-1 py-1">
      <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{label}</span>
      <span className="text-[11px] tabular-nums text-muted-foreground">{count}</span>
      <span className="h-px flex-1 bg-border" />
    </div>
  );
}

function TurnCarRows({ options, onSwitch }: { options: TurnCarOption[]; onSwitch: (row: TurnCarOption) => void }) {
  const groups = groupTurnCarsByTier(options);
  return (
    <div className="divide-y divide-border/70">
      {groups.map((group) => (
        <div key={group.tier}>
          {group.tier !== 'full' && (
            <div className="bg-muted/30 px-4 py-2 sm:px-5">
              <TierDivider label={group.label} count={group.options.length} />
            </div>
          )}
          {group.options.map((row) => (
            <article key={row.vehicleId} className="group flex items-center gap-3 px-4 py-3 sm:px-5">
              <VehicleThumb src={row.photoUrl} className="size-16" />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-semibold">{vehicleTitle(row)}</div>
                <div className="truncate text-xs text-muted-foreground">{carSubline(row)}</div>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {row.coSignerRequired === true && <Pill className="border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-200">Co-signer</Pill>}
                  {row.stips.slice(0, 2).map((stip) => (
                    <Pill key={stip} className="border-border text-muted-foreground">{stip}</Pill>
                  ))}
                  {row.ltv != null && <Pill className="border-border text-muted-foreground">LTV {formatLtv(row.ltv)}</Pill>}
                </div>
              </div>
              <div className="hidden shrink-0 text-right sm:block">
                <div className="text-lg font-bold tabular-nums leading-none">{formatPayment(row.paymentWithBackend ?? row.payment)}</div>
                <div className="mt-1 text-xs tabular-nums text-muted-foreground">
                  {formatPayment(row.paymentWithoutBackend)} without · {money(row.downNeeded)} down
                </div>
                <div className="mt-0.5 truncate text-xs text-muted-foreground">
                  {formatRate(row.rate)}
                  {row.termMonths != null ? ` · ${row.termMonths} mo` : ''}
                  {row.bestLender?.name ? ` · ${row.bestLender.name}` : ''}
                </div>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="shrink-0 group-hover:border-primary group-hover:bg-primary group-hover:text-primary-foreground"
                onClick={() => onSwitch(row)}
              >
                Switch to this car
              </Button>
            </article>
          ))}
        </div>
      ))}
    </div>
  );
}

function PhoneCarCard({ row, onShow, onSwitch }: { row: TurnCarOption; onShow: () => void; onSwitch: () => void }) {
  return (
    <article className="rounded-xl border border-border bg-card/80 p-3">
      <div className="flex gap-3">
        <VehicleThumb src={row.photoUrl} className="h-[4.5rem] w-24" />
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-semibold">{vehicleTitle(row)}</div>
          <div className="truncate text-xs text-muted-foreground">{carSubline(row)}</div>
          <div className="mt-1 text-sm font-semibold tabular-nums">
            {formatPayment(row.paymentWithBackend ?? row.payment)}
            <span className="font-medium text-muted-foreground"> · {money(row.downNeeded)} down</span>
          </div>
        </div>
      </div>
      {(row.coSignerRequired === true || row.backendRoomLimited || row.noBackendRoom) && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {row.coSignerRequired === true && <Pill className="border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-200">Co-signer needed</Pill>}
          {row.backendRoomLimited && <Pill className="border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-200">Limited backend room</Pill>}
          {row.noBackendRoom && <Pill className="border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300">No backend room</Pill>}
        </div>
      )}
      <div className="mt-2.5 flex gap-2">
        <Button type="button" className="flex-1" onClick={onShow}>Show customer</Button>
        <Button type="button" variant="outline" className="flex-1" onClick={onSwitch}>Switch car</Button>
      </div>
    </article>
  );
}

function WhatIfPanel({ dealId, onApplied }: { dealId: string; onApplied: () => void }) {
  const [open, setOpen] = React.useState(false);
  const [downPayment, setDownPayment] = React.useState('');
  const [targetPayment, setTargetPayment] = React.useState('');
  const [coSigner, setCoSigner] = React.useState(false);
  const [coIncome, setCoIncome] = React.useState('');
  const [coScore, setCoScore] = React.useState('');
  const [trade, setTrade] = React.useState(false);
  const [allowance, setAllowance] = React.useState('');
  const [payoff, setPayoff] = React.useState('');
  const [busy, setBusy] = React.useState<'preview' | 'apply' | null>(null);
  const [result, setResult] = React.useState<RecalculateResult | null>(null);

  const body = () =>
    whatIfBody({
      downPayment,
      targetPayment,
      coSigner: coSigner ? { income: coIncome, creditScore: coScore } : null,
      tradeIn: trade ? { present: true, allowance, payoff } : null,
    });

  const run = async (preview: boolean) => {
    setBusy(preview ? 'preview' : 'apply');
    try {
      const data = await dealDeskApi.recalculateTurnCars(dealId, body(), preview);
      const parsed = parseRecalculate(data);
      setResult(parsed);
      if (!preview) {
        toast({ title: parsed.diff?.summary || 'Turn cars updated', tone: 'success' }, 4000);
        onApplied();
      }
    } catch (e: unknown) {
      toast({ title: 'Couldn’t recalculate', body: e instanceof Error ? e.message : 'Try again.', tone: 'error' }, 8000);
    } finally {
      setBusy(null);
    }
  };

  const diff = result?.diff;

  return (
    <Card data-testid="what-if-panel">
      <button type="button" onClick={() => setOpen((v) => !v)} className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left sm:px-5">
        <div>
          <Kicker>What if</Kicker>
          <div className="text-sm font-semibold">Try a different deal</div>
        </div>
        <ChevronDown className={cn('size-4 text-muted-foreground transition-transform', open && 'rotate-180')} />
      </button>
      {open && (
        <div className="border-t border-border/70 px-4 py-3 sm:px-5">
          <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
            <Input prefix="$" inputMode="decimal" placeholder="Down payment" value={downPayment} onChange={(e) => setDownPayment(e.target.value)} />
            <Input prefix="$" inputMode="decimal" placeholder="Target payment" value={targetPayment} onChange={(e) => setTargetPayment(e.target.value)} />
            <Input prefix="$" inputMode="decimal" placeholder="Co-signer income" value={coIncome} onChange={(e) => { setCoIncome(e.target.value); setCoSigner(true); }} />
            <Input inputMode="numeric" placeholder="Co-signer score" value={coScore} onChange={(e) => { setCoScore(e.target.value); setCoSigner(true); }} />
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <Checkbox checked={coSigner} onChange={setCoSigner} label="Co-signer" />
            <Checkbox checked={trade} onChange={setTrade} label="Trade" />
            {trade && (
              <>
                <Input className="h-8 w-28" prefix="$" placeholder="Allowance" value={allowance} onChange={(e) => setAllowance(e.target.value)} />
                <Input className="h-8 w-28" prefix="$" placeholder="Payoff" value={payoff} onChange={(e) => setPayoff(e.target.value)} />
              </>
            )}
            <div className="ml-auto flex gap-2">
              <Button type="button" size="sm" variant="outline" loading={busy === 'preview'} onClick={() => void run(true)}>Preview</Button>
              <Button type="button" size="sm" variant={result?.preview ? 'primary' : 'outline'} loading={busy === 'apply'} disabled={!result?.preview} onClick={() => void run(false)}>Apply</Button>
            </div>
          </div>
          {diff && (
            <p data-testid="what-if-diff" className="mt-3 rounded-lg border border-primary/30 bg-primary/5 px-3 py-2 text-sm">
              <span className="font-semibold">{diff.afterCount} cars</span>
              <span className="text-muted-foreground"> (was {diff.beforeCount})</span>
              {diff.lowestPaymentAfter != null && (
                <>
                  {' · '}
                  <span className="font-semibold tabular-nums">{money(diff.lowestPaymentAfter)}/mo</span>
                  {diff.lowestPaymentBefore != null && <span className="text-muted-foreground"> (was {money(diff.lowestPaymentBefore)}/mo)</span>}
                </>
              )}
            </p>
          )}
        </div>
      )}
    </Card>
  );
}

function ShareTurnCarsSheet({
  deal,
  open,
  canCredit,
  onClose,
  onDeal,
}: {
  deal: DealDetail;
  open: boolean;
  canCredit: boolean;
  onClose: () => void;
  onDeal: (d?: DealDetail) => void;
}) {
  const link = deal.turnCarsLink;
  const [showRates, setShowRates] = React.useState(!!link?.showRates);
  const [showCreditDetails, setShowCreditDetails] = React.useState(!!link?.showCreditDetails);
  const [url, setUrl] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [confirmText, setConfirmText] = React.useState<string | null>(null);
  const [inPerson, setInPerson] = React.useState<string | null>(null);

  React.useEffect(() => {
    setShowRates(!!deal.turnCarsLink?.showRates);
    setShowCreditDetails(!!deal.turnCarsLink?.showCreditDetails);
  }, [deal.turnCarsLink?.showRates, deal.turnCarsLink?.showCreditDetails]);

  const ensureLink = async () => {
    const created = parseTurnCarsLink(await dealDeskApi.createTurnCarsLink(deal.id, canCredit ? { showRates, showCreditDetails } : {}));
    if (!created) throw new Error('The cars link didn’t come back. Try again.');
    setUrl(created.url);
    return created;
  };

  const textCustomer = async () => {
    setError(null);
    setBusy('text');
    try {
      const current = url ? { url } : await ensureLink();
      setConfirmText(turnCarsTextPreview({ firstName: deal.customer?.firstName, dealershipName: undefined, url: current.url }));
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Couldn’t prepare the text');
    } finally {
      setBusy(null);
    }
  };

  const sendText = async () => {
    setBusy('text');
    setError(null);
    try {
      const sent = await dealDeskApi.textTurnCars(deal.id);
      const body = typeof sent.body === 'string' ? sent.body : confirmText;
      if (typeof sent.url === 'string') setUrl(sent.url);
      setConfirmText(null);
      toast({ title: 'Cars link texted', body: typeof body === 'string' ? body : undefined, tone: 'success' }, 4000);
      onDeal();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Couldn’t send the text');
      setConfirmText(null);
    } finally {
      setBusy(null);
    }
  };

  const copyLink = async () => {
    setBusy('copy');
    setError(null);
    try {
      const current = await ensureLink();
      const ok = await copyText(current.url);
      await dealDeskApi.recordTurnCarsShare(deal.id, 'copy').catch(() => null);
      toast(ok ? { title: 'Link copied', tone: 'success' } : { title: 'Couldn’t copy the link', body: current.url, tone: 'error' }, 2500);
      onDeal();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Couldn’t copy the link');
    } finally {
      setBusy(null);
    }
  };

  const showInPerson = async () => {
    setBusy('in_person');
    setError(null);
    try {
      const current = await ensureLink();
      await dealDeskApi.recordTurnCarsShare(deal.id, 'in_person').catch(() => null);
      setInPerson(current.url);
      onDeal();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Couldn’t open the customer page');
    } finally {
      setBusy(null);
    }
  };

  const revoke = async () => {
    setBusy('revoke');
    setError(null);
    try {
      await dealDeskApi.revokeTurnCarsLink(deal.id);
      setUrl(null);
      toast({ title: 'Cars link revoked', tone: 'success' }, 3000);
      onDeal();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Couldn’t revoke the link');
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <Modal open={open && !inPerson} onClose={onClose} title="Share with customer" description="Text, copy, or show the pre-qualified cars page. Nothing is sent until you confirm.">
        <div className="space-y-4" data-testid="share-turn-cars">
          {canCredit && (
            <div className="space-y-3 rounded-lg border border-border p-3">
              <Switch checked={showRates} onChange={setShowRates} label="Show rates" description="Lets the customer see rate and term." />
              <Switch checked={showCreditDetails} onChange={setShowCreditDetails} label="Show credit details" description="Lets the customer see lender, LTV, backend room, and stips." />
            </div>
          )}
          <p className="text-sm text-muted-foreground">{lastViewedLabel(link?.lastViewedAt, link?.views)}</p>
          {url && <p className="break-all font-mono text-xs text-muted-foreground">{url}</p>}
          {error && (
            <p role="alert" className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-950 dark:text-amber-50">
              {error}
            </p>
          )}
          <div className="flex flex-col gap-2">
            <Button type="button" onClick={() => void textCustomer()} loading={busy === 'text'} icon={<MessageSquareText className="size-4" />}>Text it</Button>
            <Button type="button" variant="outline" onClick={() => void copyLink()} loading={busy === 'copy'} icon={<Copy className="size-4" />}>Copy link</Button>
            <Button type="button" variant="outline" onClick={() => void showInPerson()} loading={busy === 'in_person'} icon={<MonitorSmartphone className="size-4" />}>Show in person</Button>
            {(link?.active || url) && (
              <Button type="button" variant="ghost" onClick={() => void revoke()} loading={busy === 'revoke'} icon={<Link2 className="size-4" />}>Revoke</Button>
            )}
          </div>
        </div>
      </Modal>

      <Modal
        open={!!confirmText}
        onClose={() => busy !== 'text' && setConfirmText(null)}
        title="Text it"
        description="The customer will get this message."
        footer={(
          <>
            <Button type="button" variant="outline" onClick={() => setConfirmText(null)} disabled={busy === 'text'}>Cancel</Button>
            <Button type="button" onClick={() => void sendText()} loading={busy === 'text'}>Send text</Button>
          </>
        )}
      >
        {confirmText && <p className="whitespace-pre-wrap rounded-lg bg-muted/60 p-3 text-sm leading-relaxed">{confirmText}</p>}
      </Modal>

      {inPerson && (
        <div className="fixed inset-0 z-[120] bg-background" data-testid="in-person-cars">
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <div className="text-sm font-semibold">Customer cars</div>
            <Button type="button" variant="outline" size="sm" onClick={() => setInPerson(null)}>Close</Button>
          </div>
          <iframe title="Customer cars" src={inPerson} className="h-[calc(100dvh-3.25rem)] w-full border-0" />
        </div>
      )}
    </>
  );
}
