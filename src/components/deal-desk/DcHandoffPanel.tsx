'use client';

/**
 * Build a DealersCloud entry sheet (Phase A).
 * The button builds an entry sheet. A person or a browser bot types it into
 * DealersCloud — this screen never calls DealersCloud itself.
 * A 404 means the flag is off, and the whole panel goes away.
 */
import * as React from 'react';
import { Check, ChevronDown, ClipboardCopy, ExternalLink, Send, X } from 'lucide-react';
import { Button, Card, Field, Input, Kicker, Textarea } from './ui';
import { DcStatusChip } from './parts';
import { dealDeskApi } from '@/lib/deal-desk/api';
import { DealDeskError } from '@/lib/deal-desk/http';
import { cn, shortTime } from '@/lib/deal-desk/format';
import { toast } from '@/lib/deal-desk/hooks';
import {
  canSendToDealersCloud,
  dealersCloudDealNumber,
  dealersCloudHref,
  enteredHandoffBody,
  enteredHandoffErrors,
  entrySheetText,
  failedHandoffBody,
  failedHandoffError,
  handoffFailureView,
  isDeadDeal,
  visibleEntrySheet,
  type EnteredHandoffErrors,
  type HandoffFailureView,
} from '@/lib/deal-desk/dcHandoff';
import type { DcHandoff, DealDetail, DealersCloudRef } from '@/lib/deal-desk/types';

function asFailure(err: unknown): HandoffFailureView {
  if (err instanceof DealDeskError) return handoffFailureView({ status: err.status, message: err.message, details: err.details });
  return handoffFailureView({ message: err instanceof Error ? err.message : undefined });
}

function applyResult(
  deal: DealDetail,
  dcHandoff: DcHandoff | null | undefined,
  entrySheet?: string | null,
  dealersCloud?: DealersCloudRef | null,
): DealDetail {
  if (!dcHandoff) return deal;
  const sheet = entrySheetText(dcHandoff, entrySheet);
  const next: DcHandoff = typeof entrySheet === 'string' ? { ...dcHandoff, entrySheet: sheet } : dcHandoff;
  return {
    ...deal,
    dcHandoff: next,
    externalRefs: dealersCloud ? { ...(deal.externalRefs || {}), dealersCloud } : deal.externalRefs,
  };
}

export function FailureNotice({ failure }: { failure: HandoffFailureView | null }) {
  if (!failure || failure.kind === 'hidden') return null;
  if (failure.kind === 'missing') {
    return (
      <div role="alert" className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-950 dark:text-amber-50">
        <p className="font-semibold">Still needed before DealersCloud</p>
        <ul className="mt-1 list-disc space-y-0.5 pl-5">
          {failure.fields.map((field) => (
            <li key={field}>{field}</li>
          ))}
        </ul>
      </div>
    );
  }
  const tone = failure.kind === 'dead' ? 'border-rose-500/40 bg-rose-500/10 text-rose-900 dark:text-rose-100' : 'border-border bg-muted/50 text-foreground';
  return (
    <p role="alert" className={cn('rounded-lg border px-3 py-2 text-sm', tone)}>
      {failure.message}
    </p>
  );
}

async function copyText(value: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      return true;
    }
  } catch {
    /* use the selection fallback */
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

/** Compact next steps after a DC entry sheet is requested or shown. */
export function DcEntryNextSteps({ className }: { className?: string }) {
  return (
    <p className={cn('break-words text-xs leading-relaxed text-muted-foreground', className)}>
      <span className="font-medium text-foreground">Next: </span>
      1) Copy entry sheet, 2) Enter it in DealersCloud and save, 3) Paste the DC deal # and URL below, then Mark entered
    </p>
  );
}

export function EntrySheetBlock({ sheet, className }: { sheet: string; className?: string }) {
  const text = visibleEntrySheet(sheet);
  const [open, setOpen] = React.useState(false);
  const [copied, setCopied] = React.useState(false);
  if (!text) return null;
  const copy = async () => {
    const ok = await copyText(text);
    setCopied(ok);
    toast(ok ? { title: 'Entry sheet copied', tone: 'success' } : { title: 'Couldn’t copy the entry sheet', tone: 'error' }, 2500);
  };
  return (
    <div className={className}>
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant="outline" icon={<ClipboardCopy className="size-3.5" />} onClick={() => void copy()}>
          {copied ? 'Copied' : 'Copy entry sheet'}
        </Button>
        <Button type="button" size="sm" variant="ghost" icon={<ChevronDown className={cn('size-3.5 transition', open && 'rotate-180')} />} onClick={() => setOpen((v) => !v)} aria-expanded={open}>
          {open ? 'Hide entry sheet' : 'Show entry sheet'}
        </Button>
      </div>
      {open && <pre className="mt-2 max-h-80 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-muted/60 p-3 font-mono text-xs leading-relaxed">{text}</pre>}
    </div>
  );
}

export function DcPasteBackForm({
  dealId,
  onUpdated,
  onUnavailable,
}: {
  dealId: string;
  onUpdated?: (result: { dcHandoff: DcHandoff; entrySheet?: string; dealersCloud?: DealersCloudRef }) => void;
  onUnavailable?: () => void;
}) {
  const [dcDealId, setDcDealId] = React.useState('');
  const [dcUrl, setDcUrl] = React.useState('');
  const [note, setNote] = React.useState('');
  const [errors, setErrors] = React.useState<EnteredHandoffErrors>({});
  const [noteError, setNoteError] = React.useState<string | null>(null);
  const [failure, setFailure] = React.useState<HandoffFailureView | null>(null);
  const [busy, setBusy] = React.useState<'entered' | 'failed' | null>(null);

  const markEntered = async () => {
    const problems = enteredHandoffErrors({ dcDealId, dcUrl, note });
    setNoteError(null);
    setFailure(null);
    if (problems) {
      setErrors(problems);
      return;
    }
    setErrors({});
    setBusy('entered');
    try {
      const res = await dealDeskApi.updateDcHandoff(dealId, enteredHandoffBody({ dcDealId, dcUrl, note }));
      toast({ title: 'Marked entered in DealersCloud', tone: 'success' }, 3000);
      onUpdated?.(res);
    } catch (err) {
      const view = asFailure(err);
      if (view.kind === 'hidden') onUnavailable?.();
      else setFailure(view);
    } finally {
      setBusy(null);
    }
  };

  const markFailed = async () => {
    const problem = failedHandoffError(note);
    setErrors({});
    setFailure(null);
    if (problem) {
      setNoteError(problem);
      return;
    }
    setNoteError(null);
    setBusy('failed');
    try {
      const res = await dealDeskApi.updateDcHandoff(dealId, failedHandoffBody(note));
      toast({ title: 'Marked failed', tone: 'success' }, 3000);
      onUpdated?.(res);
    } catch (err) {
      const view = asFailure(err);
      if (view.kind === 'hidden') onUnavailable?.();
      else setFailure(view);
    } finally {
      setBusy(null);
    }
  };

  return (
    <form
      className="grid gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        void markEntered();
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="DC deal #" error={errors.dcDealId} required>
          <Input value={dcDealId} onChange={(event) => setDcDealId(event.target.value)} placeholder="DealersCloud deal number" autoComplete="off" aria-label="DC deal number" />
        </Field>
        <Field label="DC URL" error={errors.dcUrl} hint="https on dealerscloud.com or autodealerscloud.com" required>
          <Input value={dcUrl} onChange={(event) => setDcUrl(event.target.value)} placeholder="https://app.dealerscloud.com/…" inputMode="url" autoComplete="off" aria-label="DC URL" />
        </Field>
      </div>
      <Field label="Note" error={noteError || undefined} hint="Required to mark failed. Optional when marking entered.">
        <Textarea value={note} onChange={(event) => setNote(event.target.value)} rows={2} placeholder="What happened while entering the deal" aria-label="DealersCloud note" />
      </Field>
      <FailureNotice failure={failure} />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" loading={busy === 'entered'} disabled={busy != null && busy !== 'entered'} icon={<Check className="size-3.5" />}>
          Mark entered
        </Button>
        <Button type="button" size="sm" variant="warn" loading={busy === 'failed'} disabled={busy != null && busy !== 'failed'} icon={<X className="size-3.5" />} onClick={() => void markFailed()}>
          Mark failed
        </Button>
      </div>
    </form>
  );
}

export function DcHandoffPanel({ deal, onDeal }: { deal: DealDetail; onDeal: (next?: DealDetail) => void }) {
  const [hidden, setHidden] = React.useState(false);
  const [handoff, setHandoff] = React.useState<DcHandoff | null>(deal.dcHandoff ?? null);
  const [failure, setFailure] = React.useState<HandoffFailureView | null>(null);
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    setHandoff(deal.dcHandoff ?? null);
    setHidden(false);
    setFailure(null);
  }, [deal.id]);

  React.useEffect(() => {
    if (deal.dcHandoff) setHandoff(deal.dcHandoff);
  }, [deal.dcHandoff]);

  const eligible = canSendToDealersCloud(deal);
  const dead = isDeadDeal(deal.dead);
  if (hidden || (!eligible && !handoff)) return null;

  const sheet = entrySheetText(handoff);
  const entered = !!handoff && String(handoff.status).toLowerCase() === 'entered';
  const href = entered ? dealersCloudHref(handoff, deal.externalRefs?.dealersCloud) : null;
  const dcNumber = entered ? dealersCloudDealNumber(handoff, deal.externalRefs?.dealersCloud) : '';
  const requestedBy = handoff?.requestedBy?.name?.trim() || 'Someone';
  const showNextSteps = !entered && (!!handoff || !!sheet);

  const send = async () => {
    setBusy(true);
    setFailure(null);
    try {
      const res = await dealDeskApi.requestDcHandoff(deal.id);
      const next = applyResult(deal, res.dcHandoff, res.entrySheet);
      setHandoff(next.dcHandoff ?? null);
      onDeal(next);
      toast(
        {
          title: handoff ? 'DC entry sheet rebuilt' : 'DC entry sheet built',
          body: 'Copy the sheet, type it into DealersCloud, then paste the DC deal back here.',
          tone: 'success',
        },
        4000,
      );
    } catch (err) {
      const view = asFailure(err);
      if (view.kind === 'hidden') {
        setHidden(true);
        return;
      }
      setFailure(view);
      if (view.kind === 'message') toast({ title: 'Couldn’t build the DC entry sheet', body: view.message, tone: 'error' }, 8000);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="mt-4 p-4 sm:p-5">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0 flex-1">
          <Kicker>DealersCloud</Kicker>
          <h2 className="text-base font-semibold">DealersCloud entry sheet</h2>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            Suprah doesn’t send deals to DealersCloud yet — type this sheet in, then paste the DC deal back here.
          </p>
          {handoff && (
            <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
              <DcStatusChip status={handoff.status} prefix={false} />
              <span className="text-muted-foreground">
                {requestedBy}
                {handoff.requestedAt ? ` · ${shortTime(handoff.requestedAt)}` : ''}
              </span>
              {href && (
                <a href={href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-primary hover:underline">
                  Open in DealersCloud
                  <ExternalLink className="size-3.5" />
                </a>
              )}
              {dcNumber && <span className="font-mono text-xs text-muted-foreground">DC #{dcNumber}</span>}
            </div>
          )}
          {handoff && String(handoff.status).toLowerCase() === 'failed' && handoff.note?.trim() && (
            <p className="mt-2 text-sm text-rose-700 dark:text-rose-300">{handoff.note}</p>
          )}
          {failure && (
            <div className="mt-3">
              <FailureNotice failure={failure} />
            </div>
          )}
          {showNextSteps && <DcEntryNextSteps className="mt-3" />}
          {sheet && <EntrySheetBlock sheet={sheet} className="mt-3" />}
        </div>
        {eligible && (
          <Button className="shrink-0" onClick={() => void send()} loading={busy} icon={<Send className="size-4" />}>
            {handoff ? 'Rebuild sheet' : 'Build DC entry sheet'}
          </Button>
        )}
      </div>
      {dead ? (
        <p className="mt-4 text-sm text-muted-foreground">This deal is dead, so it can’t be updated in DealersCloud from here.</p>
      ) : (
        <div className="mt-4 border-t border-border/70 pt-4">
          <p className="mb-3 text-xs font-medium text-muted-foreground">Paste the deal back from DealersCloud</p>
          <DcPasteBackForm
            dealId={deal.id}
            onUnavailable={() => setHidden(true)}
            onUpdated={(res) => {
              const next = applyResult(deal, res.dcHandoff, res.entrySheet, res.dealersCloud);
              setHandoff(next.dcHandoff ?? null);
              setFailure(null);
              onDeal(next);
            }}
          />
        </div>
      )}
    </Card>
  );
}
