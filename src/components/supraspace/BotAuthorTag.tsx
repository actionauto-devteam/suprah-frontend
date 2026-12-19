'use client';

import { cn } from '@/lib/utils';

export function BotAuthorTag({ className }: { className?: string }) {
  return (
    <span
      className={cn('inline-flex shrink-0 items-center rounded-full px-1.5 py-px font-semibold uppercase', className)}
      style={{
        fontSize: 9,
        letterSpacing: '0.04em',
        background: 'var(--accent-muted, rgba(52,201,125,0.16))',
        color: 'var(--accent-text, #16a34a)',
      }}
    >
      Bot
    </span>
  );
}
