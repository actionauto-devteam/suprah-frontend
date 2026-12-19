'use client';

import { cn } from '@/lib/utils';
import { GROK_CHANNEL_TOOLTIP } from '@/lib/supraspace-grok';

export function GrokChannelBadge({ className }: { className?: string }) {
  return (
    <span
      title={GROK_CHANNEL_TOOLTIP}
      aria-label={GROK_CHANNEL_TOOLTIP}
      className={cn('inline-flex h-4 shrink-0 items-center gap-0.5 rounded-full px-1', className)}
      style={{ background: 'rgba(52, 201, 125, 0.16)', color: 'var(--accent-text, #16a34a)' }}
    >
      <svg width="10" height="10" viewBox="0 0 16 16" aria-hidden="true">
        <path fill="currentColor" d="M8 1.2 9.4 6.6 14.8 8 9.4 9.4 8 14.8 6.6 9.4 1.2 8 6.6 6.6Z" />
      </svg>
      <span style={{ fontSize: 9, fontWeight: 700, letterSpacing: '0.04em', lineHeight: 1 }}>Grok</span>
    </span>
  );
}
