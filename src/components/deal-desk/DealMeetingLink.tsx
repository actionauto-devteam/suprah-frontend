'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Check, Copy, Link2, Video } from 'lucide-react';
import { Button, Modal } from './ui';
import { toast } from '@/lib/deal-desk/hooks';
import {
  absoluteShareUrl, createDealMeeting, listDealMeetings, revokeDealMeeting, type DealMeetingRecord,
} from '@/lib/deal-meeting';
import { openMeetRoom } from '@/lib/meet-open-room';

/**
 * On an individual deal: create a customer meeting link for the assigned
 * sales or finance team. The share URL is /meet/d/:token.
 */
export function DealMeetingLink({ dealId, dealNumber, customerName }: { dealId: string; dealNumber: number; customerName: string }) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [meetings, setMeetings] = React.useState<DealMeetingRecord[] | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [busy, setBusy] = React.useState<string | null>(null);
  const [copied, setCopied] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setMeetings(await listDealMeetings(dealId));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load meeting links.');
    } finally {
      setLoading(false);
    }
  }, [dealId]);

  React.useEffect(() => {
    if (open) void load();
  }, [open, load]);

  const create = async () => {
    setBusy('create');
    setError(null);
    try {
      const created = await createDealMeeting(dealId);
      setMeetings((current) => [created, ...(current ?? []).filter((item) => item.code !== created.code)]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create the meeting link.');
    } finally {
      setBusy(null);
    }
  };

  const copy = async (meeting: DealMeetingRecord) => {
    const value = absoluteShareUrl(meeting.share);
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopied(meeting.code);
      window.setTimeout(() => setCopied((current) => current === meeting.code ? null : current), 2000);
    } catch {
      toast({ title: 'Couldn’t copy the link', body: value, tone: 'error' });
    }
  };

  const revoke = async (meeting: DealMeetingRecord) => {
    setBusy(meeting.code);
    setError(null);
    try {
      const next = await revokeDealMeeting(dealId, meeting.code);
      setMeetings((current) => (current ?? []).map((item) => item.code === next.code ? next : item));
      toast({ title: 'Meeting link revoked', tone: 'success' }, 3000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not revoke that link.');
    } finally {
      setBusy(null);
    }
  };

  const openLinks = (meetings ?? []).filter((meeting) => meeting.share && meeting.status !== 'ended');

  return (
    <>
      <Button variant="outline" icon={<Video className="size-4" />} onClick={() => setOpen(true)}>
        <span className="hidden sm:inline">Meeting link</span>
        <span className="sm:hidden">Meet</span>
      </Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={`Meet on deal #${dealNumber}`}
        description={`Create a link ${customerName} can open. They join ${customerName === 'the customer' ? 'the team' : 'you'} from any browser — no Suprah account.`}
        footer={
          <>
            <Button variant="outline" onClick={() => setOpen(false)}>Close</Button>
            <Button loading={busy === 'create'} icon={<Link2 className="size-4" />} onClick={() => void create()}>
              New meeting link
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted-foreground">
          The meeting shows deal #{dealNumber}
          {customerName ? ` · ${customerName}` : ''}. Up to 10 open links. Revoking one stops new customers and removes guests already in that call.
        </p>
        {error && <p className="mt-3 text-sm text-rose-600 dark:text-rose-300">{error}</p>}
        {loading && !meetings && <p className="mt-3 text-sm text-muted-foreground">Loading meeting links…</p>}
        {meetings && meetings.length === 0 && !loading && (
          <p className="mt-3 text-sm text-muted-foreground">No meeting links yet.</p>
        )}
        <div className="mt-3 space-y-3">
          {(meetings ?? []).map((meeting) => {
            const url = absoluteShareUrl(meeting.share);
            const revoked = !meeting.share;
            return (
              <div key={meeting.code} className="rounded-xl border border-border p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{meeting.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {meeting.code} · {meeting.status || 'scheduled'}{revoked ? ' · link revoked' : ''}
                    </p>
                  </div>
                  <Button size="sm" variant="outline" onClick={() => openMeetRoom(meeting.code, (href) => router.push(href))}>Open</Button>
                </div>
                {url && (
                  <div className="mt-2 flex items-center gap-2 rounded-lg border border-border bg-muted/40 p-1 pl-3">
                    <span className="min-w-0 flex-1 truncate text-xs">{url}</span>
                    <Button size="sm" variant="secondary" icon={copied === meeting.code ? <Check className="size-3.5 text-emerald-500" /> : <Copy className="size-3.5" />} onClick={() => void copy(meeting)}>
                      {copied === meeting.code ? 'Copied' : 'Copy'}
                    </Button>
                  </div>
                )}
                {!revoked && meeting.status !== 'ended' && (
                  <button type="button" className="mt-2 text-xs text-rose-600 hover:underline dark:text-rose-300" disabled={busy === meeting.code} onClick={() => void revoke(meeting)}>
                    {busy === meeting.code ? 'Revoking…' : 'Revoke customer link'}
                  </button>
                )}
              </div>
            );
          })}
        </div>
        {openLinks.length > 0 && (
          <p className="mt-3 text-xs text-muted-foreground">{openLinks.length} open link{openLinks.length === 1 ? '' : 's'}.</p>
        )}
      </Modal>
    </>
  );
}
