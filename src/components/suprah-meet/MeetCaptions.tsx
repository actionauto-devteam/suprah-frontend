"use client";

import { Captions, Loader2, X } from 'lucide-react';
import type { CaptionLine } from '@/lib/meet-captions';
import type { useSuprahMeet } from '@/hooks/useSuprahMeet';
import { cn } from '@/lib/utils';

type Meet = ReturnType<typeof useSuprahMeet>;

function speakerLabel(meet: Meet, line: CaptionLine) {
  const person = Object.values(meet.roster).find((entry) => entry.attendeeId === line.attendeeId || (line.speakerId && entry.crmUserId === line.speakerId));
  const fallback = meet.meeting?.participants.find((entry) => entry.crmUserId === line.speakerId)?.fullName;
  return person?.name || line.speakerName || fallback || 'Speaker';
}

function blockerCopy(meet: Meet) {
  if (meet.captionBlocker === 'unsupported') return 'This browser can’t caption your microphone. Captions from other people will appear here.';
  if (meet.captionBlocker === 'denied') return 'Allow microphone access to include your voice in live captions.';
  if (meet.captionBlocker === 'unavailable') return 'Live captions paused. Retry when your microphone and connection are ready.';
  return null;
}

export function MeetCaptionsButton({ meet, compact = false }: { meet: Meet; compact?: boolean }) {
  return (
    <button type="button" onClick={meet.toggleCaptions} disabled={meet.phase !== 'in'} aria-pressed={meet.captionsVisible}
      data-mini-control={compact ? '' : undefined}
      aria-label={meet.captionsVisible ? 'Hide captions' : 'Show captions'}
      title={meet.captionsVisible ? 'Hide captions' : 'Show captions'}
      className={cn('shrink-0 border transition-colors',
        compact ? 'grid h-9 w-10 place-items-center rounded-lg' : 'flex size-11 items-center justify-center rounded-xl',
        meet.captionsVisible
          ? 'border-emerald-400/50 bg-emerald-400/20 text-emerald-100'
          : compact
            ? 'border-emerald-400/25 bg-[#142a21] text-emerald-100 hover:bg-[#1a3529]'
            : 'border-emerald-400/20 text-emerald-200 hover:bg-emerald-400/10')}>
      {meet.captionBusy && meet.captionsVisible ? <Loader2 className={cn(compact ? 'size-4' : 'size-5', 'animate-spin')} aria-hidden="true" /> : <Captions className={compact ? 'size-4' : 'size-5'} aria-hidden="true" />}
    </button>
  );
}

export function MeetCaptionsPanel({ meet }: { meet: Meet }) {
  if (!meet.captionsVisible) return null;
  const active = ['starting', 'on', 'interrupted', 'stopping'].includes(meet.captionStatus);
  const lines = meet.captionLines.slice(-2);
  const blocked = blockerCopy(meet);
  const statusText = blocked
    ?? (meet.captionStatus === 'failed'
      ? 'Live captions are unavailable. Try again.'
      : meet.captionStatus === 'interrupted' ? 'Captions interrupted. Reconnecting…'
      : meet.captionStatus === 'starting' ? 'Starting live captions…'
      : active ? 'Listening… captions appear when someone speaks.'
      : 'Starting live captions…');
  return (
    <section aria-label="Live captions" className="pointer-events-none absolute inset-x-0 bottom-full z-30 mb-2 flex justify-center px-2">
      <div className="pointer-events-auto w-full max-w-3xl rounded-xl border border-emerald-400/25 bg-black/85 p-3 text-white shadow-lg">
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <p className="text-xs font-medium text-emerald-200">Live captions · English (US) <span className="font-normal text-white/50">· May contain errors</span></p>
          <button type="button" onClick={meet.toggleCaptions} aria-label="Hide captions" className="-my-1 grid min-h-11 min-w-11 place-items-center rounded-lg text-white/70 hover:bg-white/10">
            <X className="size-4" />
          </button>
        </div>
        <div role="log" aria-live="polite" aria-relevant="additions text" className="max-h-[22dvh] overflow-y-auto break-words text-sm leading-relaxed sm:text-base">
          {lines.length ? lines.map((line) => (
            <p key={line.id} className={cn('mb-1 last:mb-0', line.partial && 'text-white/80')}>
              <span className="mr-1.5 font-semibold text-emerald-300">{speakerLabel(meet, line)}:</span>{line.text}
            </p>
          )) : <p className="py-1 text-sm text-white/65">{statusText}</p>}
        </div>
        {lines.length > 0 && blocked && <p className="mt-1 text-xs text-white/60">{blocked}</p>}
        {meet.micOn === false && !meet.captionBlocker && (
          <p className="mt-1 text-xs text-white/60">Unmute your microphone to include your voice.</p>
        )}
        {(meet.captionStatus === 'failed' || meet.captionStatus === 'off') && (
          <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-white/10 pt-2">
            <button type="button" disabled={meet.captionBusy} onClick={() => void meet.retryCaptions()}
              className="flex min-h-11 items-center gap-1.5 rounded-lg border border-emerald-400/40 px-3 text-xs font-medium text-emerald-200 hover:bg-emerald-400/10 disabled:opacity-50">
              {meet.captionBusy && <Loader2 className="size-3.5 animate-spin" />}
              Retry captions
            </button>
          </div>
        )}
      </div>
    </section>
  );
}

/** One line over Mini Meet while the full meeting is in another Suprah Space page. */
export function MeetCaptionsStrip({ meet }: { meet: Meet }) {
  if (!meet.captionsVisible) return null;
  const line = meet.captionLines.at(-1);
  return (
    <div className="pointer-events-none absolute inset-x-1.5 bottom-7 z-10" aria-live="polite">
      <p className="line-clamp-3 rounded-md bg-black/80 px-2 py-1 text-center text-[11px] leading-snug text-white">
        {line ? <><span className="font-semibold text-emerald-300">{speakerLabel(meet, line)}: </span>{line.text}</> : 'Live captions on'}
      </p>
    </div>
  );
}
