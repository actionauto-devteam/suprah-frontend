'use client';

/**
 * Compact finance-office handoff on a signed Deal Desk deal.
 * Staff create a QR/link, or send email/text only after confirming.
 * A 404 means the backend is not deployed yet, and the panel goes away.
 * canIssue false hides the panel for roles that cannot invite.
 */
import * as React from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Ban, Copy, Link2, Mail, MessageSquareText, QrCode } from 'lucide-react';
import { Button, Card, Kicker, Modal } from './ui';
import { request, DealDeskError } from '@/lib/deal-desk/http';
import { toast } from '@/lib/deal-desk/hooks';
import {
  FINANCE_HANDOFF_PREFIX,
  blockerMessages,
  dealLooksSoldForHandoff,
  existingAccountNote,
  handoffChannelUsed,
  handoffStatusLabel,
  isOpenHandoff,
  parseHandoffStatus,
  parseInviteResult,
  type FinanceHandoffInviteResult,
  type FinanceHandoffStatus,
  type HandoffDelivery,
} from '@/lib/finance-handoff';
import type { DealDetail } from '@/lib/deal-desk/types';

type Confirm = null | { kind: 'email' | 'sms' | 'revoke' };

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

function formatWhen(value: string | null | undefined): string {
  if (!value) return '';
  const at = new Date(value);
  if (Number.isNaN(at.getTime())) return '';
  return at.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

export function FinanceHandoffPanel({
  deal,
  previewStatus,
}: {
  deal: Pick<DealDetail, 'id' | 'stage' | 'followUpFromStatus' | 'dead'>;
  previewStatus?: FinanceHandoffStatus;
}) {
  const sold = dealLooksSoldForHandoff(deal);
  const [hidden, setHidden] = React.useState(!sold && !previewStatus);
  const [status, setStatus] = React.useState<FinanceHandoffStatus | null>(previewStatus ?? null);
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState<HandoffDelivery | 'revoke' | 'load' | null>(previewStatus ? null : sold ? 'load' : null);
  const [confirm, setConfirm] = React.useState<Confirm>(null);
  const [showQr, setShowQr] = React.useState(Boolean(previewStatus?.handoff?.qrPayload));
  const [usedChannels, setUsedChannels] = React.useState<{ email: boolean; sms: boolean }>({
    email: handoffChannelUsed(previewStatus?.handoff, 'email'),
    sms: handoffChannelUsed(previewStatus?.handoff, 'sms'),
  });

  const apply = (next: FinanceHandoffStatus | null) => {
    if (!next || !next.canIssue) {
      setHidden(true);
      setStatus(null);
      return;
    }
    setHidden(false);
    setStatus(next);
    setUsedChannels((prev) => ({
      email: prev.email || handoffChannelUsed(next.handoff, 'email'),
      sms: prev.sms || handoffChannelUsed(next.handoff, 'sms'),
    }));
  };

  const fail = (err: unknown) => {
    if (err instanceof DealDeskError && (err.status === 404 || err.status === 403)) {
      setHidden(true);
      setConfirm(null);
      return;
    }
    const message = err instanceof Error ? err.message : 'Something went wrong. Try again.';
    setError(message);
  };

  const load = React.useCallback(async () => {
    if (previewStatus) {
      apply(previewStatus);
      return;
    }
    if (!sold) {
      setHidden(true);
      return;
    }
    setBusy('load');
    setError(null);
    try {
      const raw = await request<unknown>(`/deals/${encodeURIComponent(deal.id)}`, { prefix: FINANCE_HANDOFF_PREFIX });
      apply(parseHandoffStatus(raw));
    } catch (err) {
      fail(err);
    } finally {
      setBusy(null);
    }
  }, [deal.id, previewStatus, sold]);

  React.useEffect(() => {
    void load();
  }, [load]);

  const post = async (path: string, body: unknown) => {
    if (previewStatus) {
      setError('Preview only. No invite is created and no message is sent.');
      setConfirm(null);
      return null;
    }
    const raw = await request<unknown>(path, { method: 'POST', body, prefix: FINANCE_HANDOFF_PREFIX });
    const next: FinanceHandoffInviteResult | null = parseInviteResult(raw) || parseHandoffStatus(raw);
    apply(next);
    return next;
  };

  const ensureLink = async (): Promise<string | null> => {
    const existing = status?.handoff?.link;
    if (existing && isOpenHandoff(status?.handoff?.status)) return existing;
    setBusy('link');
    setError(null);
    try {
      const next = await post(`/deals/${encodeURIComponent(deal.id)}/invite`, { delivery: 'link' });
      return next?.handoff?.link || next?.delivery?.link || null;
    } catch (err) {
      fail(err);
      return null;
    } finally {
      setBusy(null);
    }
  };

  const copyLink = async () => {
    const link = await ensureLink();
    if (!link) return;
    const ok = await copyText(link);
    toast(ok ? { title: 'Invite link copied', tone: 'success' } : { title: 'Couldn’t copy the link', body: link, tone: 'error' }, 2500);
  };

  const openQr = async () => {
    const link = await ensureLink();
    if (link) setShowQr(true);
  };

  const send = async (delivery: 'email' | 'sms') => {
    setBusy(delivery);
    setError(null);
    try {
      const open = isOpenHandoff(status?.handoff?.status);
      const path = open
        ? `/deals/${encodeURIComponent(deal.id)}/resend`
        : `/deals/${encodeURIComponent(deal.id)}/invite`;
      const next = await post(path, { delivery });
      setConfirm(null);
      if (next?.delivery?.sent) {
        setUsedChannels((prev) => ({ ...prev, [delivery]: true }));
        toast({ title: delivery === 'email' ? 'Invite emailed' : 'Invite texted', tone: 'success' }, 3000);
      } else if (next) {
        toast({ title: 'Invite ready', body: 'The link is ready. Nothing was emailed or texted.', tone: 'success' }, 3000);
      }
    } catch (err) {
      fail(err);
    } finally {
      setBusy(null);
    }
  };

  const revoke = async () => {
    setBusy('revoke');
    setError(null);
    try {
      await post(`/deals/${encodeURIComponent(deal.id)}/revoke`, { reason: 'staff_revoked' });
      setConfirm(null);
      setShowQr(false);
      toast({ title: 'Invite revoked', tone: 'success' }, 3000);
    } catch (err) {
      fail(err);
    } finally {
      setBusy(null);
    }
  };

  if (hidden) return null;
  if (busy === 'load' && !status) {
    return (
      <Card className="mt-4 p-4 sm:p-5">
        <Kicker>Customer app</Kicker>
        <p className="mt-1 text-sm text-muted-foreground">Checking buyer invite…</p>
      </Card>
    );
  }
  if (!status) return null;

  const blockers = blockerMessages(status.blockers);
  const open = isOpenHandoff(status.handoff?.status);
  const completed = status.handoff?.status === 'completed';
  const canAct = status.eligible && status.canIssue && !completed;
  const qr = open ? status.handoff?.qrPayload || status.handoff?.link : null;
  const emailReady = Boolean(status.buyer.email) && !status.blockers.includes('buyer_email_required');
  const smsReady = status.buyer.smsAvailable;
  const emailUsed = usedChannels.email || handoffChannelUsed(status.handoff, 'email');
  const smsUsed = usedChannels.sms || handoffChannelUsed(status.handoff, 'sms');
  const lastSentLabel = status.handoff?.lastSentAt && (status.handoff.lastSentChannel === 'email' || status.handoff.lastSentChannel === 'sms')
    ? `Last sent ${formatWhen(status.handoff.lastSentAt)} by ${status.handoff.lastSentChannel === 'sms' ? 'text' : 'email'}`
    : null;

  return (
    <Card className="mt-4 p-4 sm:p-5">
      <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
        <div className="min-w-0 flex-1">
          <Kicker>Customer app</Kicker>
          <h2 className="text-base font-semibold">Invite buyer to My Garage</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            After this deal is signed, invite the buyer in one step. Nothing is emailed or texted until you confirm.
          </p>
          <p className="mt-3 text-sm">
            <span className="font-medium">{handoffStatusLabel(status.handoff?.status)}</span>
            {status.buyer.name ? <span className="text-muted-foreground"> · {status.buyer.name}</span> : null}
            {status.vehicle.label ? <span className="text-muted-foreground"> · {status.vehicle.label}</span> : null}
          </p>
          {status.buyer.email ? (
            <p className="mt-1 text-sm text-muted-foreground">The invite only works for {status.buyer.email}.</p>
          ) : null}
          <p className="mt-1 text-sm text-muted-foreground">{existingAccountNote(status.existingAccount)}</p>
          {status.handoff?.expiresAt && open ? (
            <p className="mt-1 text-xs text-muted-foreground">Link expires {formatWhen(status.handoff.expiresAt)}</p>
          ) : null}
          {lastSentLabel ? (
            <p className="mt-1 text-xs text-muted-foreground">{lastSentLabel}</p>
          ) : null}
          {blockers.length > 0 && (
            <ul className="mt-3 space-y-1 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-950 dark:text-amber-50">
              {blockers.map((message) => (
                <li key={message}>{message}</li>
              ))}
            </ul>
          )}
          {!smsReady && canAct ? (
            <p className="mt-2 text-sm text-muted-foreground">Add a buyer phone number on the deal to text this invite.</p>
          ) : null}
          {error && (
            <p role="alert" className="mt-3 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-950 dark:text-amber-50">
              {error}
            </p>
          )}
          <div className="mt-4 flex flex-wrap items-center gap-2">
            {canAct && (
              <>
                <Button type="button" onClick={() => void openQr()} loading={busy === 'link'} disabled={busy != null && busy !== 'link'} icon={<QrCode className="size-4" />}>
                  Show QR
                </Button>
                <Button type="button" variant="outline" onClick={() => void copyLink()} loading={busy === 'link'} disabled={busy != null && busy !== 'link'} icon={<Copy className="size-4" />}>
                  Copy link
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => { setError(null); setConfirm({ kind: 'email' }); }}
                  disabled={busy != null || !emailReady}
                  icon={<Mail className="size-4" />}
                >
                  {emailUsed ? 'Resend email' : 'Send email'}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => { setError(null); setConfirm({ kind: 'sms' }); }}
                  disabled={busy != null || !smsReady}
                  icon={<MessageSquareText className="size-4" />}
                >
                  {smsUsed ? 'Resend text' : 'Send text'}
                </Button>
              </>
            )}
            {open && (
              <Button type="button" variant="ghost" onClick={() => { setError(null); setConfirm({ kind: 'revoke' }); }} disabled={busy != null} icon={<Ban className="size-4" />}>
                Revoke invite
              </Button>
            )}
            {!canAct && !open && !completed && status.eligible === false && blockers.length === 0 ? (
              <p className="text-sm text-muted-foreground">This deal is not ready for a buyer invite.</p>
            ) : null}
            {completed ? (
              <p className="inline-flex items-center gap-1.5 text-sm text-emerald-700 dark:text-emerald-300">
                <Link2 className="size-4" /> Vehicle is in My Garage
              </p>
            ) : null}
          </div>
        </div>
        {showQr && qr ? (
          <div className="flex w-full shrink-0 flex-col items-center gap-2 rounded-xl border border-border bg-white p-3 sm:w-auto lg:mt-1">
            <QRCodeSVG value={qr} size={168} bgColor="#ffffff" fgColor="#18181b" level="M" marginSize={1} />
            <p className="text-xs text-zinc-600">Buyer scans this to open the invite</p>
          </div>
        ) : null}
      </div>

      <Modal
        open={confirm?.kind === 'email'}
        onClose={() => busy !== 'email' && setConfirm(null)}
        title={emailUsed ? 'Resend invite email' : 'Send invite email'}
        description="The buyer will get this email only after you confirm."
        dismissable={busy !== 'email'}
        footer={(
          <>
            <Button type="button" variant="outline" onClick={() => setConfirm(null)} disabled={busy === 'email'}>
              Cancel
            </Button>
            <Button type="button" onClick={() => void send('email')} loading={busy === 'email'}>
              Send email
            </Button>
          </>
        )}
      >
        <p className="text-sm text-muted-foreground">
          Send the My Garage invite to <span className="font-medium text-foreground">{status.buyer.email || 'the buyer email on the deal'}</span>.
          The link expires in 7 days and only works for that email.
        </p>
      </Modal>

      <Modal
        open={confirm?.kind === 'sms'}
        onClose={() => busy !== 'sms' && setConfirm(null)}
        title={smsUsed ? 'Resend invite text' : 'Send invite text'}
        description="The buyer will get this text only after you confirm."
        dismissable={busy !== 'sms'}
        footer={(
          <>
            <Button type="button" variant="outline" onClick={() => setConfirm(null)} disabled={busy === 'sms'}>
              Cancel
            </Button>
            <Button type="button" onClick={() => void send('sms')} loading={busy === 'sms'}>
              Send text
            </Button>
          </>
        )}
      >
        <p className="text-sm text-muted-foreground">
          Text the invite to the buyer phone on this deal. If they opted out of texts, the send will stop and nothing else is sent.
        </p>
      </Modal>

      <Modal
        open={confirm?.kind === 'revoke'}
        onClose={() => busy !== 'revoke' && setConfirm(null)}
        title="Revoke invite"
        description="The /join link will stop working."
        dismissable={busy !== 'revoke'}
        footer={(
          <>
            <Button type="button" variant="outline" onClick={() => setConfirm(null)} disabled={busy === 'revoke'}>
              Keep invite
            </Button>
            <Button type="button" variant="warn" onClick={() => void revoke()} loading={busy === 'revoke'}>
              Revoke invite
            </Button>
          </>
        )}
      >
        <p className="text-sm text-muted-foreground">A completed garage transfer stays in place. You can invite the buyer again later.</p>
      </Modal>
    </Card>
  );
}
