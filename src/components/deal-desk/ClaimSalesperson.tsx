'use client';

import * as React from 'react';
import { Hand } from 'lucide-react';
import { Button } from './ui';
import { dealDeskApi } from '@/lib/deal-desk/api';
import { toast } from '@/lib/deal-desk/hooks';
import { DealDeskError } from '@/lib/deal-desk/http';
import {
  SALESPERSON_CLAIM_SUCCESS,
  canShowSalespersonClaim,
  salespersonClaimFailure,
  type SalespersonClaimDealInput,
} from '@/lib/deal-desk/salespersonClaim';
import type { DealDetail } from '@/lib/deal-desk/types';
import { cn } from '@/lib/deal-desk/format';

export function UnassignedBadge({ show, className }: { show?: boolean | null; className?: string }) {
  if (show !== true) return null;
  return (
    <span
      className={cn('rounded bg-sky-500/15 px-1.5 text-[10px] font-semibold text-sky-800 dark:text-sky-200', className)}
      title="Unassigned — no salesperson on this deal"
      data-testid="unassigned-salesperson-badge"
    >
      Unassigned
    </span>
  );
}

export async function claimSalespersonDeal(
  dealId: string,
  opts?: { onClaimed?: (deal?: DealDetail) => void; onConflict?: () => void },
) {
  try {
    const res = await dealDeskApi.takeSalesperson(dealId);
    toast({ title: SALESPERSON_CLAIM_SUCCESS, tone: 'success' }, 4000);
    opts?.onClaimed?.(res.deal);
    return res;
  } catch (error) {
    const failure = salespersonClaimFailure(error instanceof DealDeskError ? error : { message: error instanceof Error ? error.message : undefined });
    toast({ title: failure.conflict ? 'Already claimed' : 'Couldn’t claim this deal', body: failure.message, tone: failure.conflict ? 'warn' : 'error' }, 8000);
    if (failure.conflict) opts?.onConflict?.();
    throw error;
  }
}

export function ClaimSalespersonButton({
  deal,
  onClaimed,
  onConflict,
  size = 'lg',
  className,
}: {
  deal: SalespersonClaimDealInput & { id: string };
  onClaimed?: (deal?: DealDetail) => void;
  onConflict?: () => void;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}) {
  const [busy, setBusy] = React.useState(false);
  if (!canShowSalespersonClaim(deal)) return null;
  return (
    <Button
      type="button"
      size={size}
      variant="success"
      loading={busy}
      icon={<Hand className="size-4" />}
      className={className}
      data-testid="claim-salesperson-deal"
      onClick={async (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (busy) return;
        setBusy(true);
        try {
          await claimSalespersonDeal(deal.id, { onClaimed, onConflict });
        } catch {
          /* toast already shown */
        } finally {
          setBusy(false);
        }
      }}
    >
      Claim Deal
    </Button>
  );
}

export function UnassignedSalespersonBanner({
  deal,
  onClaimed,
  onConflict,
}: {
  deal: SalespersonClaimDealInput & { id: string; dealNumber?: number };
  onClaimed?: (deal?: DealDetail) => void;
  onConflict?: () => void;
}) {
  if (!canShowSalespersonClaim(deal)) return null;
  return (
    <div
      className="mt-4 flex flex-col gap-3 rounded-2xl border border-sky-500/30 bg-sky-500/10 p-4 sm:flex-row sm:items-center sm:justify-between"
      data-testid="unassigned-salesperson-banner"
    >
      <div className="min-w-0">
        <div className="text-sm font-semibold text-sky-950 dark:text-sky-50">No salesperson on this deal</div>
        <p className="mt-0.5 text-sm text-sky-900/80 dark:text-sky-100/80">
          Claim it to become the salesperson{deal.dealNumber != null ? ` on deal #${deal.dealNumber}` : ''}.
        </p>
      </div>
      <ClaimSalespersonButton deal={deal} onClaimed={onClaimed} onConflict={onConflict} />
    </div>
  );
}
