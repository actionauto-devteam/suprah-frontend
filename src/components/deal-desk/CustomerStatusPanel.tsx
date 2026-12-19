'use client';

/**
 * Desk controls for the customer status link.
 * A 404 from any of these calls means the flag is off, and the panel goes away.
 * A 400 (no phone, opted out) stays on screen in the server's own words.
 */
import * as React from 'react';
import { Ban, Link2, MessageSquareText } from 'lucide-react';
import { Button, Card, Kicker, Modal } from './ui';
import { request } from '@/lib/deal-desk/http';
import { toast } from '@/lib/deal-desk/hooks';
import {
  confirmTextPreview,
  createCustomerStatusLink,
  customerStatusTextPreview,
  lastSentLabel,
  linkExpiresLabel,
  readStoredCustomerStatus,
  revokeCustomerStatusLink,
  sendCustomerStatusText,
  type CustomerStatusTransport,
  type StatusLink,
} from '@/lib/deal-desk/customerStatus';
import type { DealDetail } from '@/lib/deal-desk/types';

const transport = request as CustomerStatusTransport;

type Confirm = null | { kind: 'text'; preview: string } | { kind: 'revoke' };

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

export function CustomerStatusPanel({ deal }: { deal: DealDetail }) {
  const stored = readStoredCustomerStatus(deal.customerStatus);
  const [hidden, setHidden] = React.useState(false);
  const [link, setLink] = React.useState<StatusLink | null>(stored.link);
  const [lastSentAt, setLastSentAt] = React.useState<string | null>(stored.lastSentAt);
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState<'link' | 'text' | 'revoke' | null>(null);
  const [confirm, setConfirm] = React.useState<Confirm>(null);

  const fail = (result: { hidden: boolean; message?: string }) => {
    if (result.hidden) {
      setHidden(true);
      setConfirm(null);
      return;
    }
    setError(result.message || 'Something went wrong. Try again.');
  };

  const remember = (next: StatusLink) => {
    setLink(next);
    if (next.lastSentAt) setLastSentAt(next.lastSentAt);
  };

  const ensureLink = async (): Promise<StatusLink | null> => {
    if (link?.url) return link;
    const created = await createCustomerStatusLink(deal.id, transport);
    if (!created.ok) {
      fail(created);
      return null;
    }
    remember(created.data);
    return created.data;
  };

  const openText = async () => {
    setError(null);
    setBusy('text');
    try {
      const current = await ensureLink();
      if (!current) return;
      const preview = confirmTextPreview(current.preview, {
        firstName: deal.customer?.firstName,
        vehicle: deal.vehicle,
        url: current.url,
        dealershipName: undefined,
      }) || customerStatusTextPreview({
        firstName: deal.customer?.firstName,
        vehicle: deal.vehicle,
        url: current.url,
      });
      setConfirm({ kind: 'text', preview });
    } finally {
      setBusy(null);
    }
  };

  const sendText = async () => {
    setBusy('text');
    setError(null);
    try {
      const result = await sendCustomerStatusText(deal.id, transport);
      if (!result.ok) {
        fail(result);
        setConfirm(null);
        return;
      }
      const sentAt = result.data.lastSentAt || new Date().toISOString();
      setLastSentAt(sentAt);
      if (result.data.url) {
        setLink((prev) => ({
          url: result.data.url || prev?.url || '',
          expiresAt: result.data.expiresAt || prev?.expiresAt || null,
          lastSentAt: sentAt,
          preview: prev?.preview ?? null,
        }));
      }
      setConfirm(null);
      toast({ title: 'Status text sent', tone: 'success' }, 3000);
    } finally {
      setBusy(null);
    }
  };

  const copyLink = async () => {
    setError(null);
    setBusy('link');
    try {
      const current = await ensureLink();
      if (!current) return;
      const ok = await copyText(current.url);
      toast(ok ? { title: 'Link copied', tone: 'success' } : { title: 'Couldn’t copy the link', body: current.url, tone: 'error' }, 2500);
    } finally {
      setBusy(null);
    }
  };

  const revoke = async () => {
    setBusy('revoke');
    setError(null);
    try {
      const result = await revokeCustomerStatusLink(deal.id, transport);
      if (!result.ok) {
        fail(result);
        return;
      }
      setLink(null);
      setConfirm(null);
      toast({ title: 'Status link revoked', tone: 'success' }, 3000);
    } finally {
      setBusy(null);
    }
  };

  if (hidden) return null;

  const sent = lastSentLabel(lastSentAt);
  const expires = linkExpiresLabel(link?.expiresAt);

  return (
    <Card className="mt-4 p-4 sm:p-5">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <Kicker>Customer</Kicker>
          <h2 className="text-base font-semibold">Customer status</h2>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            Text the buyer a page that shows where their deal stands. It does not include numbers from the desk.
          </p>
          <p className="mt-2 text-sm text-muted-foreground">{sent || 'Not texted yet'}</p>
          {link?.url ? (
            <p className="mt-1 break-all font-mono text-xs text-muted-foreground">{link.url}</p>
          ) : (
            <p className="mt-1 text-sm text-muted-foreground">No active link</p>
          )}
          {expires && <p className="mt-1 text-xs text-muted-foreground">{expires}</p>}
          {error && (
            <p role="alert" className="mt-3 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-950 dark:text-amber-50">
              {error}
            </p>
          )}
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <Button type="button" onClick={() => void openText()} loading={busy === 'text'} disabled={busy != null && busy !== 'text'} icon={<MessageSquareText className="size-4" />}>
            Text customer status
          </Button>
          <Button type="button" variant="outline" onClick={() => void copyLink()} loading={busy === 'link'} disabled={busy != null && busy !== 'link'} icon={<Link2 className="size-4" />}>
            Copy link
          </Button>
          <Button type="button" variant="warn" onClick={() => { setError(null); setConfirm({ kind: 'revoke' }); }} disabled={busy != null} icon={<Ban className="size-4" />}>
            Revoke link
          </Button>
        </div>
      </div>

      <Modal
        open={confirm?.kind === 'text'}
        onClose={() => busy !== 'text' && setConfirm(null)}
        title="Text customer status"
        description="The customer will get this message."
        dismissable={busy !== 'text'}
        footer={(
          <>
            <Button type="button" variant="outline" onClick={() => setConfirm(null)} disabled={busy === 'text'}>
              Cancel
            </Button>
            <Button type="button" onClick={() => void sendText()} loading={busy === 'text'} disabled={!confirm || confirm.kind !== 'text' || !confirm.preview}>
              Send text
            </Button>
          </>
        )}
      >
        {confirm?.kind === 'text' && (
          <p className="whitespace-pre-wrap rounded-lg bg-muted/60 p-3 text-sm leading-relaxed">{confirm.preview}</p>
        )}
      </Modal>

      <Modal
        open={confirm?.kind === 'revoke'}
        onClose={() => busy !== 'revoke' && setConfirm(null)}
        title="Revoke link"
        description="The customer’s status page will stop working."
        dismissable={busy !== 'revoke'}
        footer={(
          <>
            <Button type="button" variant="outline" onClick={() => setConfirm(null)} disabled={busy === 'revoke'}>
              Keep link
            </Button>
            <Button type="button" variant="warn" onClick={() => void revoke()} loading={busy === 'revoke'}>
              Revoke link
            </Button>
          </>
        )}
      >
        <p className="text-sm text-muted-foreground">You can copy a new link later. This does not change the deal.</p>
      </Modal>
    </Card>
  );
}
