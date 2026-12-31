'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';

export interface FmClockView {
  remainingMinutes?: number;
  tone?: 'green' | 'yellow' | 'red';
  paused?: boolean;
  overdue?: boolean;
  jasonFlag?: boolean;
  label?: string;
}

export function FmClockChip({ clock, className }: { clock?: FmClockView | null; className?: string }) {
  const [, setTick] = React.useState(0);
  React.useEffect(() => {
    if (!clock || clock.paused || clock.overdue) return;
    const id = window.setInterval(() => setTick((n) => n + 1), 30000);
    return () => window.clearInterval(id);
  }, [clock]);
  if (!clock) return null;
  const tone = clock.jasonFlag || clock.tone === 'red' || clock.overdue ? 'red' : clock.tone === 'yellow' ? 'yellow' : 'green';
  const text = clock.jasonFlag ? 'Needs Jason' : clock.paused ? 'Paused' : clock.overdue ? 'Overdue' : `${clock.remainingMinutes ?? 0}m`;
  return (
    <span
      data-testid="fm-clock-chip"
      title={clock.paused ? 'FM clock paused outside business hours' : 'Finance Manager response clock'}
      className={cn(
        'inline-flex items-center rounded-full border px-1.5 py-0.5 text-[10px] font-semibold tabular-nums',
        tone === 'red' && 'border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300',
        tone === 'yellow' && 'border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-200',
        tone === 'green' && 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
        className,
      )}
    >
      {text}
    </span>
  );
}
