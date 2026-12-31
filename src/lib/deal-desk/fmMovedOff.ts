import type { DealEvent, DealMessage } from './types';

export function movedOffReasonLabel(reason?: string | null): string {
  const text = String(reason || '').trim();
  if (!text) return 'Moved off you';
  if (text === 'clock') return 'Clock';
  if (text === 'restore') return 'Restore';
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function restoreThreadLine(event: Pick<DealEvent, 'action' | 'meta' | 'createdAt'>): string | null {
  if (event.action !== 'fm_clock_restored') return null;
  const toName = typeof event.meta?.toName === 'string' ? event.meta.toName.trim() : '';
  const fromName = typeof event.meta?.fromName === 'string' ? event.meta.fromName.trim() : '';
  if (fromName && toName) return `Finance Manager restored from ${fromName} to ${toName}.`;
  if (toName) return `Finance Manager restored to ${toName}.`;
  return 'Finance Manager restored to the previous FM.';
}

/** Historical restores logged an event and no thread message. Add the missing line. */
export function withRestoreThreadMessages(messages: DealMessage[], events: DealEvent[], dealId: string): DealMessage[] {
  const extras: DealMessage[] = [];
  for (const event of events) {
    const body = restoreThreadLine(event);
    if (!body) continue;
    const at = new Date(event.createdAt).getTime();
    const already = messages.some((message) => {
      if (message.kind === 'user') return false;
      if (!/restored/i.test(message.body || '')) return false;
      return Math.abs(new Date(message.createdAt).getTime() - at) < 120000;
    });
    if (already) continue;
    extras.push({
      id: `restore-${event.id}`,
      dealId,
      kind: 'system',
      authorName: 'System',
      body,
      createdAt: event.createdAt,
    });
  }
  if (!extras.length) return messages;
  return [...messages, ...extras].sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
}
