'use client';

import { cn } from '@/lib/deal-desk/format';
import {
  dcContractedAlertOf,
  dcContractedBadgeLabel,
  dcContractedBannerText,
} from '@/lib/deal-desk/dcContractedAlert';

/** Amber badge on Deal Desk cards when DealersCloud shows the deal Contracted or Funded. */
export function DcContractedBadge({ deal, className }: { deal: unknown; className?: string }) {
  const label = dcContractedBadgeLabel(deal);
  if (!label) return null;
  const alert = dcContractedAlertOf(deal);
  return (
    <span
      data-testid="dc-contracted-badge"
      className={cn('rounded bg-amber-500/15 px-1.5 text-[10px] font-semibold text-amber-800 dark:text-amber-200', className)}
      title={alert?.message}
    >
      {label}
    </span>
  );
}

/** Amber banner on the deal workspace. Alert only: the stage is unchanged. */
export function DcContractedBanner({ deal }: { deal: unknown }) {
  const text = dcContractedBannerText(deal);
  if (!text) return null;
  const alert = dcContractedAlertOf(deal);
  return (
    <div
      role="status"
      data-testid="dc-contracted-banner"
      className="mt-3 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-950 dark:text-amber-50"
    >
      <span className="font-semibold">{text}</span>
      {alert?.lender ? <span> Lender: {alert.lender}.</span> : null}
      <span className="text-amber-900/80 dark:text-amber-100/80"> This is an alert only. The deal stage is unchanged.</span>
    </div>
  );
}
