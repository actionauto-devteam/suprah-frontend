'use client';

/**
 * Eligibility line, verification, and finance-manager notes under a lender.
 * Every field is optional so an older deal payload still renders.
 */
import * as React from 'react';
import { Button, Pill, Textarea } from './ui';
import { dealDeskApi } from '@/lib/deal-desk/api';
import { DealDeskError } from '@/lib/deal-desk/http';
import { useBootstrap, toast } from '@/lib/deal-desk/hooks';
import { shortTime } from '@/lib/deal-desk/format';
import {
  eligibilityStatus,
  fmNotesOf,
  isLenderId,
  lenderReasonLine,
  lenderRuleErrorMessage,
  verificationView,
  type FmNoteView,
} from '@/lib/deal-desk/lenderRules';

let notesEndpointMissing = false;

export function UnknownChip() {
  return <Pill className="border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-200">Unknown — confirm</Pill>;
}

export function StaleBadge() {
  return <Pill className="border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-200" title="Not verified in the last 90 days">Stale</Pill>;
}

export function LenderEligibilityBlock({
  match,
  notesLimit = 4,
  showChip = true,
}: {
  match: unknown;
  notesLimit?: number;
  showChip?: boolean;
}) {
  const { boot } = useBootstrap();
  const line = lenderReasonLine(match);
  const unknown = eligibilityStatus(match) === 'unknown';
  const verified = verificationView((match as { appliedRules?: unknown } | null)?.appliedRules);
  const lenderId = (match as { lenderId?: unknown } | null)?.lenderId;
  const canNote = isLenderId(lenderId) && !notesEndpointMissing;
  const [notes, setNotes] = React.useState<FmNoteView[]>(() => fmNotesOf(match));
  const [open, setOpen] = React.useState(false);
  const [adding, setAdding] = React.useState(false);
  const [text, setText] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [gone, setGone] = React.useState(notesEndpointMissing);

  React.useEffect(() => {
    setNotes(fmNotesOf(match));
  }, [match]);

  const shown = open ? notes : notes.slice(0, notesLimit);
  const extra = notes.length - shown.length;
  const actorId = boot?.actor.id;
  const isAdmin = !!boot?.roles.isAdmin;

  const save = async () => {
    const body = text.trim();
    if (!body || !isLenderId(lenderId)) return;
    setBusy(true);
    try {
      const res = await dealDeskApi.createLenderNote({ lenderId, text: body });
      const saved = fmNotesOf({ fmNotes: res?.note ? [res.note] : [] });
      const added = saved[0] || { author: boot?.actor.name || '', authorId: actorId, text: body, tags: [] as string[] };
      setNotes((list) => [added, ...list]);
      setText('');
      setAdding(false);
      toast({ title: 'Note saved', tone: 'success' }, 2500);
    } catch (e) {
      const status = e instanceof DealDeskError ? e.status : undefined;
      if (status === 404 && !/lender not found|note not found/i.test(e instanceof Error ? e.message : '')) {
        notesEndpointMissing = true;
        setGone(true);
      }
      toast({ title: 'Couldn’t save the note', body: lenderRuleErrorMessage(status, e instanceof Error ? e.message : ''), tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const remove = async (note: FmNoteView) => {
    if (!note.id) return;
    setBusy(true);
    try {
      await dealDeskApi.deleteLenderNote(note.id);
      setNotes((list) => list.filter((n) => n.id !== note.id));
      toast({ title: 'Note removed', tone: 'success' }, 2000);
    } catch (e) {
      const status = e instanceof DealDeskError ? e.status : undefined;
      toast({ title: 'Couldn’t remove the note', body: lenderRuleErrorMessage(status, e instanceof Error ? e.message : ''), tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  if (!line && !unknown && !verified && !notes.length && (!canNote || gone)) return null;

  return (
    <div className="mt-2">
      {showChip && unknown && (
        <div className="mb-1">
          <UnknownChip />
        </div>
      )}
      {line && <p className="text-xs text-muted-foreground">{line}</p>}
      {verified && (
        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
          <span>{verified.label}</span>
          {verified.stale && <StaleBadge />}
        </div>
      )}
      {(notes.length > 0 || (canNote && !gone)) && (
        <div className="mt-2 space-y-1.5">
          {shown.map((note) => (
            <div key={note.id || note.text} className="rounded-lg bg-muted/50 px-2.5 py-1.5 text-xs">
              <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                <span className="truncate">{note.author || 'Finance'}{note.createdAt ? ` · ${shortTime(note.createdAt)}` : ''}</span>
                {note.id && (isAdmin || (actorId && note.authorId === actorId)) && (
                  <button type="button" className="shrink-0 hover:text-rose-600" onClick={() => remove(note)} disabled={busy}>Remove</button>
                )}
              </div>
              <p className="mt-0.5 whitespace-pre-wrap text-foreground">{note.text}</p>
              {note.tags.length > 0 && <div className="mt-1 text-[10px] text-muted-foreground">{note.tags.join(' · ')}</div>}
            </div>
          ))}
          {extra > 0 && (
            <button type="button" className="text-[11px] font-medium text-muted-foreground hover:text-foreground" onClick={() => setOpen(true)}>
              {extra} more note{extra === 1 ? '' : 's'}
            </button>
          )}
          {canNote && !gone && (
            adding ? (
              <div>
                <Textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder="What should the desk remember about this lender?" aria-label="Lender note" autoFocus />
                <div className="mt-1.5 flex gap-2">
                  <Button size="sm" loading={busy} disabled={!text.trim()} onClick={save}>Save note</Button>
                  <Button size="sm" variant="ghost" onClick={() => { setAdding(false); setText(''); }}>Cancel</Button>
                </div>
              </div>
            ) : (
              <button type="button" className="text-xs font-medium text-primary hover:underline" onClick={() => setAdding(true)}>Add note</button>
            )
          )}
        </div>
      )}
    </div>
  );
}
