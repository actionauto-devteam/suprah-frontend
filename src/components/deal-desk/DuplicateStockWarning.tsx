'use client';

/**
 * Amber, non-blocking duplicate-stock warning.
 * The form asks /deals/stock-check as the stock number changes. The deal
 * page renders the same sentence from the deal's duplicateStock list.
 * Saving is never gated on this.
 */
import * as React from 'react';
import Link from 'next/link';
import { AlertTriangle } from 'lucide-react';
import { dealDeskApi } from '@/lib/deal-desk/api';
import { cn } from '@/lib/deal-desk/format';
import {
  formatDuplicateStockWarnings,
  type DuplicateStockHit,
  type FormattedDuplicateStockWarning,
} from '@/lib/deal-desk/duplicateStock';

const CHECK_DELAY_MS = 400;

export function DuplicateStockWarning({
  stockNumber,
  hits,
  enabled = true,
  excludeDealId,
  className,
}: {
  stockNumber?: string | null;
  hits?: readonly (DuplicateStockHit | null | undefined)[] | null;
  /** Stock-check `enabled`. Only an explicit false hides a list the server sent. */
  enabled?: boolean | null;
  excludeDealId?: string | null;
  className?: string;
}) {
  const rows = formatDuplicateStockWarnings(stockNumber, hits, enabled, excludeDealId);
  if (!rows.length) return null;
  return (
    <div role="status" data-testid="duplicate-stock-warning" className={cn('space-y-1.5', className)}>
      {rows.map((row) => (
        <DuplicateStockLine key={row.dealId} row={row} />
      ))}
    </div>
  );
}

function DuplicateStockLine({ row }: { row: FormattedDuplicateStockWarning }) {
  return (
    <p className="flex gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm leading-snug text-amber-950 dark:text-amber-50">
      <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-300" aria-hidden />
      <span>
        Stock {row.stockNumber} is already on{' '}
        <Link href={row.href} className="font-semibold underline decoration-amber-700/50 underline-offset-2 hover:decoration-amber-800 dark:hover:decoration-amber-200">
          Deal #{row.dealNumber}
        </Link>{' '}
        ({row.detail})
      </span>
    </p>
  );
}

/** Small queue chip. Absent or false renders nothing. */
export function DupStockBadge({ show, className }: { show?: boolean | null; className?: string }) {
  if (show !== true) return null;
  return (
    <span
      data-testid="dup-stock-badge"
      title="This stock number is already on another deal"
      className={cn(
        'inline-flex items-center rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-amber-700 dark:text-amber-300',
        className,
      )}
    >
      Dup stock
    </span>
  );
}

type CheckState = {
  /** Trimmed stock this result belongs to. Empty means there is no result yet. */
  forStock: string;
  echo: string;
  enabled: boolean;
  hits: DuplicateStockHit[];
};

const EMPTY_CHECK: CheckState = { forStock: '', echo: '', enabled: true, hits: [] };

/**
 * Calls stock-check ~400ms after the stock number changes, and again on blur
 * so leaving the field doesn't wait. `excludeDealId` is sent only while editing.
 * A failed check leaves any server-seeded list in place and never blocks save.
 */
export function useDuplicateStockCheck(
  stockNumber: string,
  excludeDealId?: string | null,
  seedStock?: string | null,
  seedHits?: readonly DuplicateStockHit[] | null,
) {
  const [state, setState] = React.useState<CheckState>(EMPTY_CHECK);
  const requestId = React.useRef(0);
  const abortRef = React.useRef<AbortController | null>(null);
  const latestKey = React.useRef('');

  const run = React.useCallback((raw: string) => {
    const stock = raw.trim();
    const exclude = excludeDealId?.trim() || '';
    const key = `${exclude}\n${stock}`;
    if (!stock) {
      requestId.current += 1;
      abortRef.current?.abort();
      abortRef.current = null;
      latestKey.current = '';
      setState(EMPTY_CHECK);
      return;
    }
    if (latestKey.current === key) return;
    const id = ++requestId.current;
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    latestKey.current = key;
    dealDeskApi
      .stockCheck({ stockNumber: stock, excludeDealId: exclude || undefined }, ctrl.signal)
      .then((res) => {
        if (id !== requestId.current) return;
        const enabled = res?.enabled !== false;
        const hits = Array.isArray(res?.duplicateStock) ? res.duplicateStock : [];
        const echo = typeof res?.stockNumber === 'string' && res.stockNumber.trim() ? res.stockNumber.trim() : stock;
        setState({ forStock: stock, echo, enabled, hits });
      })
      .catch((err: { name?: string }) => {
        if (err?.name === 'AbortError' || id !== requestId.current) return;
        // Allow the next change or blur to try again. A previous result for
        // this stock, or the deal's own duplicateStock, stays on screen.
        latestKey.current = '';
      });
  }, [excludeDealId]);

  React.useEffect(() => {
    const timer = window.setTimeout(() => run(stockNumber), CHECK_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [stockNumber, run]);

  React.useEffect(() => () => {
    requestId.current += 1;
    abortRef.current?.abort();
  }, []);

  const onBlur = React.useCallback(() => run(stockNumber), [run, stockNumber]);

  const trimmed = stockNumber.trim();
  const ready = state.forStock === trimmed && trimmed !== '';
  const seeded = !ready && seedHits != null && (seedStock || '').trim() === trimmed && trimmed !== '';
  return {
    stockNumber: ready ? state.echo || trimmed : trimmed,
    hits: ready ? state.hits : seeded ? seedHits : [],
    enabled: ready ? state.enabled : true,
    onBlur,
  };
}
