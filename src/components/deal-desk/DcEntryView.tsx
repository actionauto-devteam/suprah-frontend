'use client';

/**
 * Pickup list for deals someone asked to type into DealersCloud.
 * Open /crm/deal-desk/dc-entry directly while signed in.
 * Oldest handoff first. A 404 hides the queue — the flag is off.
 */
import * as React from 'react';
import Link from 'next/link';
import { ArrowLeft, Inbox } from 'lucide-react';
import { Card, EmptyState, ErrorBanner, PageHeader, Segmented, Skeleton } from './ui';
import { DcStatusChip } from './parts';
import { DcEntryNextSteps, DcPasteBackForm, EntrySheetBlock } from './DcHandoffPanel';
import { dealDeskApi } from '@/lib/deal-desk/api';
import { DealDeskError } from '@/lib/deal-desk/http';
import { shortTime } from '@/lib/deal-desk/format';
import { entrySheetText, handoffFailureView, sortHandoffsOldestFirst } from '@/lib/deal-desk/dcHandoff';
import type { DcHandoffListItem, DcHandoffStatus } from '@/lib/deal-desk/types';

const TABS: { value: DcHandoffStatus; label: string }[] = [
  { value: 'requested', label: 'Requested' },
  { value: 'entered', label: 'Entered' },
  { value: 'failed', label: 'Failed' },
];

function listError(err: unknown): 'hidden' | string {
  if (err instanceof DealDeskError) {
    const view = handoffFailureView({ status: err.status, message: err.message, details: err.details });
    if (view.kind === 'hidden') return 'hidden';
    if (view.kind === 'message' || view.kind === 'dead') return view.message;
    return view.fields.join(', ');
  }
  if ((err as { name?: string })?.name === 'AbortError') return '';
  return err instanceof Error ? err.message : 'Couldn’t load DealersCloud handoffs.';
}

export function DcEntryView() {
  const [status, setStatus] = React.useState<DcHandoffStatus>('requested');
  const [rows, setRows] = React.useState<DcHandoffListItem[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [unavailable, setUnavailable] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [reloadToken, setReloadToken] = React.useState(0);

  React.useEffect(() => {
    if (unavailable) return;
    const ctrl = new AbortController();
    setRows([]);
    setLoading(true);
    setError(null);
    dealDeskApi
      .listDcHandoffs(status, ctrl.signal)
      .then((res) => {
        setRows(sortHandoffsOldestFirst(Array.isArray(res?.handoffs) ? res.handoffs : []));
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (ctrl.signal.aborted) return;
        const message = listError(err);
        if (message === 'hidden') {
          setUnavailable(true);
          setRows([]);
        } else if (message) {
          setError(message);
        }
        setLoading(false);
      });
    return () => ctrl.abort();
  }, [status, unavailable, reloadToken]);

  return (
    <div className="mx-auto w-full max-w-5xl px-3 pb-24 sm:px-6">
      <PageHeader
        kicker="Deal Desk"
        title="DealersCloud entry"
        subtitle="Deals waiting for someone to type them into DealersCloud. Oldest request first. Nothing here is sent to DealersCloud automatically."
        back={
          <Link href="/crm/deal-desk" className="mb-3 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
            <ArrowLeft className="size-3.5" /> Deal Queue
          </Link>
        }
      />

      {unavailable ? (
        <Card>
          <EmptyState
            icon={<Inbox className="size-5" />}
            title="DealersCloud entry isn’t turned on"
            body="This desk doesn’t have DC entry sheets yet."
          />
        </Card>
      ) : (
        <>
          <Segmented value={status} onChange={setStatus} options={TABS} className="mb-4" />
          {error && (
            <div className="mb-4">
              <ErrorBanner message={error} onRetry={() => setReloadToken((n) => n + 1)} />
            </div>
          )}
          {loading && !rows.length ? (
            <div className="space-y-3">
              <Skeleton className="h-28" />
              <Skeleton className="h-28" />
              <Skeleton className="h-28" />
            </div>
          ) : !rows.length && !error ? (
            <Card>
              <EmptyState
                icon={<Inbox className="size-5" />}
                title={status === 'requested' ? 'Nothing waiting to be entered' : status === 'entered' ? 'No entered deals yet' : 'No failed entries'}
                body={status === 'requested' ? 'When someone builds a DC entry sheet, it shows up here.' : 'Switch tabs to see the other handoffs.'}
              />
            </Card>
          ) : (
            <ul className="space-y-3">
              {rows.map((row) => (
                <HandoffRow key={`${row.dealId}-${row.requestedAt || ''}`} row={row} onChanged={() => setReloadToken((n) => n + 1)} onUnavailable={() => setUnavailable(true)} />
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}

function HandoffRow({ row, onChanged, onUnavailable }: { row: DcHandoffListItem; onChanged: () => void; onUnavailable: () => void }) {
  const dealNumber = row.dealNumber == null || row.dealNumber === '' ? '' : String(row.dealNumber);
  const href = row.dealId ? `/crm/deal-desk/${row.dealId}` : '';
  const sheet = entrySheetText(row);
  const buyer = row.buyerName?.trim() || 'Buyer not set';
  const stock = row.stock?.trim();
  const entered = String(row.status || '').toLowerCase() === 'entered';
  return (
    <li>
      <Card className="p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              {href ? (
                <Link href={href} className="font-mono text-sm font-semibold hover:text-primary hover:underline">
                  {dealNumber ? `#${dealNumber}` : 'Open deal'}
                </Link>
              ) : (
                <span className="font-mono text-sm font-semibold">{dealNumber ? `#${dealNumber}` : 'Deal'}</span>
              )}
              <DcStatusChip status={row.status} prefix={false} />
            </div>
            <p className="mt-1 truncate text-sm font-medium">{buyer}</p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {stock ? `Stock ${stock}` : 'No stock number'}
              {row.requestedAt ? ` · requested ${shortTime(row.requestedAt)}` : ''}
            </p>
          </div>
          {href && (
            <Link href={href} className="text-xs font-medium text-primary hover:underline">
              Open deal
            </Link>
          )}
        </div>
        {!entered && (sheet || String(row.status || '').toLowerCase() === 'requested') && <DcEntryNextSteps className="mt-3" />}
        <EntrySheetBlock sheet={sheet} className="mt-3" />
        {row.dealId && (
          <div className="mt-4 border-t border-border/70 pt-4">
            <DcPasteBackForm dealId={row.dealId} onUpdated={onChanged} onUnavailable={onUnavailable} />
          </div>
        )}
      </Card>
    </li>
  );
}
