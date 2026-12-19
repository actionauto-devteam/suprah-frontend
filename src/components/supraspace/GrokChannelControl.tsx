'use client';

import { cn } from '@/lib/utils';
import { grokReadOnlyNotice, shouldShowGrokToggle } from '@/lib/supraspace-grok';

export function GrokChannelControl({
  grokEnabled,
  canToggleGrok,
  disabled,
  onToggle,
  className,
}: {
  grokEnabled?: boolean | null;
  canToggleGrok?: boolean | null;
  disabled?: boolean;
  onToggle?: (enabled: boolean) => void;
  className?: string;
}) {
  const flags = { grokEnabled, canToggleGrok };
  if (shouldShowGrokToggle(flags)) {
    const on = grokEnabled === true;
    return (
      <div className={cn('flex items-center justify-between gap-3', className)} onMouseDown={(event) => event.stopPropagation()}>
        <span className="min-w-0 text-[13px] font-semibold" style={{ color: 'var(--text-primary, var(--popover-foreground))' }}>
          Add Grok to this channel
        </span>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-label="Add Grok to this channel"
          disabled={disabled}
          onClick={(event) => {
            event.stopPropagation();
            onToggle?.(!on);
          }}
          className="relative h-6 w-10 shrink-0 rounded-full transition-colors disabled:opacity-50"
          style={{ background: on ? 'var(--accent, #16a34a)' : 'var(--border-2, rgba(127,127,127,0.45))' }}
        >
          <span className="absolute top-0.5 h-5 w-5 rounded-full bg-white shadow" style={{ left: on ? 18 : 2 }} />
        </button>
      </div>
    );
  }

  const notice = grokReadOnlyNotice(flags);
  if (!notice) return null;
  return (
    <p className={cn('text-[12px] leading-snug', className)} style={{ color: 'var(--text-secondary, var(--muted-foreground))' }}>
      {notice}
    </p>
  );
}
