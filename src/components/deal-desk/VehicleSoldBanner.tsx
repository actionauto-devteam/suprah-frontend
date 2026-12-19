'use client';

/**
 * Red/amber banner when this deal’s unit sold on another deal or left inventory.
 * Reassign opens a dialog of similar in-stock units; Mark dead uses the existing dead-deal flow.
 */
import * as React from 'react';
import Link from 'next/link';
import { AlertTriangle, Car } from 'lucide-react';
import { Button, Modal, Pill } from './ui';
import { dealDeskApi } from '@/lib/deal-desk/api';
import { toast } from '@/lib/deal-desk/hooks';
import { money, cn } from '@/lib/deal-desk/format';
import {
  alternativeVehicleLine,
  formatPayment,
  formatRate,
  parseReassignOptions,
  reassignDialogRows,
  unresolvedVehicleSold,
  vehicleSoldBannerText,
  type VehicleAlternative,
} from '@/lib/deal-desk/vehicleSold';
import type { DealDetail } from '@/lib/deal-desk/types';

export function VehicleSoldBadge({ deal, className }: { deal: unknown; className?: string }) {
  if (!unresolvedVehicleSold(deal)) return null;
  return (
    <span className={cn('rounded bg-rose-500/15 px-1.5 text-[10px] font-semibold text-rose-700 dark:text-rose-300', className)} title="Vehicle sold — reassign">
      SOLD
    </span>
  );
}

export function VehicleSoldBanner({
  deal,
  onDeal,
  onMarkDead,
  canMarkDead,
}: {
  deal: DealDetail;
  onDeal: (d?: DealDetail) => void;
  onMarkDead?: () => void;
  canMarkDead?: boolean;
}) {
  const flag = unresolvedVehicleSold(deal);
  const [open, setOpen] = React.useState(false);
  if (!flag) return null;
  const title = vehicleSoldBannerText(deal) || 'This vehicle is sold';
  return (
    <>
      <div
        role="alert"
        data-testid="vehicle-sold-banner"
        className="mt-4 flex flex-col gap-3 rounded-2xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-950 dark:text-rose-50 sm:flex-row sm:items-center sm:justify-between"
      >
        <div className="flex min-w-0 items-start gap-2">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-rose-600 dark:text-rose-300" aria-hidden />
          <div className="min-w-0">
            <div className="font-semibold">{title}</div>
            <p className="mt-0.5 text-xs opacity-80">
              Reassign a vehicle or mark this deal Dead before moving to F&I.
              {flag.soldOnDealId && flag.soldOnDealNumber != null && (
                <>
                  {' '}
                  <Link href={`/crm/deal-desk/${flag.soldOnDealId}`} className="font-semibold underline underline-offset-2">
                    Open Deal #{flag.soldOnDealNumber}
                  </Link>
                </>
              )}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <Button type="button" size="sm" onClick={() => setOpen(true)} icon={<Car className="size-4" />}>
            Reassign vehicle
          </Button>
          {canMarkDead && onMarkDead && (
            <Button type="button" size="sm" variant="outline" onClick={onMarkDead}>
              Mark dead
            </Button>
          )}
        </div>
      </div>
      <ReassignVehicleDialog dealId={deal.id} open={open} onClose={() => setOpen(false)} onDeal={onDeal} />
    </>
  );
}

export function ReassignVehicleDialog({
  dealId,
  open,
  onClose,
  onDeal,
}: {
  dealId: string;
  open: boolean;
  onClose: () => void;
  onDeal: (d?: DealDetail) => void;
}) {
  const [loading, setLoading] = React.useState(false);
  const [busy, setBusy] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [showAll, setShowAll] = React.useState(false);
  const [rows, setRows] = React.useState<VehicleAlternative[]>([]);
  const [all, setAll] = React.useState<VehicleAlternative[]>([]);
  const [top, setTop] = React.useState<VehicleAlternative[]>([]);
  const [total, setTotal] = React.useState(0);

  React.useEffect(() => {
    if (!open) return;
    let cancel = false;
    setLoading(true);
    setError(null);
    setShowAll(false);
    dealDeskApi
      .reassignOptions(dealId, { limit: 200 })
      .then((data) => {
        if (cancel) return;
        const parsed = parseReassignOptions(data);
        setTop(parsed.top);
        setAll(parsed.options);
        setTotal(parsed.total);
        setRows(reassignDialogRows(parsed, false));
      })
      .catch((e: { message?: string }) => {
        if (!cancel) setError(e?.message || 'Couldn’t load replacement vehicles');
      })
      .finally(() => {
        if (!cancel) setLoading(false);
      });
    return () => {
      cancel = true;
    };
  }, [open, dealId]);

  const revealAll = () => {
    setShowAll(true);
    setRows(reassignDialogRows({ enabled: true, priceBandPercent: null, total, page: 1, limit: 200, top, options: all }, true));
  };

  const pick = async (row: VehicleAlternative) => {
    const key = row.vehicleId || row.stockNumber;
    setBusy(key);
    try {
      const res = await dealDeskApi.reassignVehicle(dealId, row.vehicleId ? { vehicleId: row.vehicleId } : { stockNumber: row.stockNumber });
      toast({ title: `Switched to stock ${row.stockNumber || row.vehicleId}`, tone: 'success' }, 3000);
      onDeal(res.deal);
      onClose();
    } catch (e: unknown) {
      toast({ title: 'Couldn’t reassign', body: e instanceof Error ? e.message : 'Try again.', tone: 'error' }, 8000);
    } finally {
      setBusy(null);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title="Reassign vehicle"
      description="Similar in-stock units, closest first. The top 3 are shown first."
    >
      {loading && <p className="py-8 text-center text-sm text-muted-foreground">Loading replacement vehicles…</p>}
      {error && <p role="alert" className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-700 dark:text-rose-300">{error}</p>}
      {!loading && !error && !rows.length && (
        <p className="py-8 text-center text-sm text-muted-foreground">No similar in-stock units fit this customer right now.</p>
      )}
      <ul className="space-y-2" data-testid="reassign-options">
        {rows.map((row, index) => {
          const key = row.vehicleId || row.stockNumber;
          return (
            <li key={key} className="flex flex-col gap-3 rounded-xl border border-border bg-card/80 p-3 sm:flex-row sm:items-center">
              {row.photoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={row.photoUrl} alt="" className="h-20 w-full rounded-lg object-cover sm:h-16 sm:w-24" />
              ) : (
                <div className="grid h-20 w-full place-items-center rounded-lg bg-muted text-muted-foreground sm:h-16 sm:w-24">
                  <Car className="size-5" />
                </div>
              )}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  {index < 3 && !showAll && <Pill className="border-primary/30 bg-primary/10 text-primary">Top {index + 1}</Pill>}
                  <span className="font-semibold">{alternativeVehicleLine(row)}</span>
                  {row.stockNumber && <span className="font-mono text-xs text-muted-foreground">{row.stockNumber}</span>}
                </div>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {row.price != null ? money(row.price) : '—'}
                  {row.payment != null ? ` · ${formatPayment(row.payment)}` : ''}
                  {row.rate != null ? ` · ${formatRate(row.rate)}` : ''}
                  {row.bestLender?.name ? ` · ${row.bestLender.name}` : ''}
                </p>
              </div>
              <Button type="button" size="sm" loading={busy === key} disabled={busy != null && busy !== key} onClick={() => void pick(row)}>
                Use this car
              </Button>
            </li>
          );
        })}
      </ul>
      {!showAll && (all.length > rows.length || total > rows.length) && (
        <div className="mt-3 text-center">
          <Button type="button" variant="outline" size="sm" onClick={revealAll}>
            Show all{total ? ` (${total})` : ''}
          </Button>
        </div>
      )}
    </Modal>
  );
}

export function VehicleUnavailableNotice({
  message,
  alternatives,
  canOverride,
  override,
  onOverride,
  onPick,
}: {
  message: string;
  alternatives: VehicleAlternative[];
  canOverride?: boolean;
  override?: boolean;
  onOverride?: (v: boolean) => void;
  onPick?: (row: VehicleAlternative) => void;
}) {
  return (
    <div className="space-y-3">
      <p role="alert" className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-sm text-rose-950 dark:text-rose-50">
        {message}
      </p>
      {alternatives.length > 0 && (
        <ul className="space-y-2">
          {alternatives.map((row) => (
            <li key={row.vehicleId || row.stockNumber} className="flex items-center justify-between gap-2 rounded-lg border border-border px-3 py-2 text-sm">
              <span>
                {alternativeVehicleLine(row)}
                {row.stockNumber ? ` · ${row.stockNumber}` : ''}
                {row.payment != null ? ` · ${formatPayment(row.payment)}` : ''}
              </span>
              {onPick && (
                <Button type="button" size="sm" variant="outline" onClick={() => onPick(row)}>
                  Use this
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      {canOverride && onOverride && (
        <label className="flex cursor-pointer items-start gap-3 text-sm">
          <input type="checkbox" checked={!!override} onChange={(e) => onOverride(e.target.checked)} className="mt-0.5 size-4 accent-[var(--primary)]" />
          <span>I’m a manager and I want to save this sold unit anyway. This is logged.</span>
        </label>
      )}
    </div>
  );
}
