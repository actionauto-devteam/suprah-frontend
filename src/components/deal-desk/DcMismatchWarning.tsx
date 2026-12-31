'use client';

import * as React from 'react';
import { cn } from '@/lib/deal-desk/format';
import { dealDeskApi } from '@/lib/deal-desk/api';
import {
  canReleaseHeldCar,
  dcMismatchBadgeLabel,
  dcMismatchBannerText,
  dcMismatchWarningOf,
} from '@/lib/deal-desk/dcMismatchWarning';
import type { DealDetail } from '@/lib/deal-desk/types';

export function DcMismatchBadge({ deal, className }: { deal: unknown; className?: string }) {
  const label = dcMismatchBadgeLabel(deal);
  if (!label) return null;
  const warning = dcMismatchWarningOf(deal);
  return (
    <span
      data-testid="dc-mismatch-badge"
      className={cn('rounded bg-amber-500/15 px-1.5 text-[10px] font-semibold text-amber-800 dark:text-amber-200', className)}
      title={warning?.message}
    >
      {label}
    </span>
  );
}

export function DcMismatchBanner({
  deal,
  canRelease,
  onDeal,
}: {
  deal: DealDetail;
  canRelease?: boolean;
  onDeal?: (deal: DealDetail) => void;
}) {
  const text = dcMismatchBannerText(deal);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  if (!text) return null;
  const warning = dcMismatchWarningOf(deal);
  const showRelease = !!canRelease && canReleaseHeldCar(deal);
  return (
    <div
      role="status"
      data-testid="dc-mismatch-banner"
      className="mt-3 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-950 dark:text-amber-50"
    >
      <div className="font-semibold">DealersCloud mismatch</div>
      <p className="mt-0.5">{text}</p>
      {warning?.heldCarReleased ? (
        <p className="mt-1 text-amber-900/80 dark:text-amber-100/80">The hold on {deal.stockNumber || deal.vehicle?.stockNumber || 'this car'} was released. The deal stage is unchanged.</p>
      ) : (
        <p className="mt-1 text-amber-900/80 dark:text-amber-100/80">This is a warning only. The deal stage is unchanged.</p>
      )}
      {showRelease ? (
        <button
          type="button"
          data-testid="release-held-car"
          disabled={busy}
          className="mt-2 rounded-md border border-amber-600/40 bg-amber-500/20 px-2.5 py-1 text-xs font-semibold text-amber-950 hover:bg-amber-500/30 disabled:opacity-60 dark:text-amber-50"
          onClick={async () => {
            const stock = deal.stockNumber || deal.vehicle?.stockNumber || 'this car';
            const ok = window.confirm(
              `Release the hold on ${stock}? DealersCloud shows this customer bought a different car. Other deals can use ${stock} after this. The deal stage stays the same.`,
            );
            if (!ok) return;
            setBusy(true);
            setError(null);
            try {
              const res = await dealDeskApi.releaseHeldCar(deal.id);
              onDeal?.(res.deal);
            } catch (err: unknown) {
              setError(err instanceof Error ? err.message : 'Couldn’t release the held car.');
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy ? 'Releasing…' : 'Release held car'}
        </button>
      ) : null}
      {error ? <p className="mt-1 text-xs text-rose-700 dark:text-rose-300">{error}</p> : null}
    </div>
  );
}
