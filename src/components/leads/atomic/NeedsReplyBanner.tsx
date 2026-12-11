import * as React from "react";
import { MessageSquareDot } from "lucide-react";
import { useWaitingClock } from "@/hooks/useWaitingClock";
import { needsReplyBannerLabel, needsReplyHint, needsReplyTime } from "@/lib/needsReply";

function WaitingBanner({
  since,
  onNoReplyNeeded,
  busy,
}: {
  since: unknown;
  onNoReplyNeeded?: () => void;
  busy: boolean;
}) {
  const now = useWaitingClock();

  return (
    <div
      className="flex flex-wrap items-center gap-x-2.5 gap-y-1 border-b border-red-200 bg-red-50 px-4 py-1 text-[12px] text-red-700 sm:flex-nowrap dark:border-red-500/20 dark:bg-red-500/10 dark:text-red-300"
      title={needsReplyHint(since)}
      data-testid="lead-needs-reply-banner"
    >
      <MessageSquareDot className="h-3.5 w-3.5 shrink-0" />
      <span className="min-w-0 flex-1 sm:truncate">
        <strong className="font-semibold">Needs reply.</strong> {needsReplyBannerLabel(since, now || undefined)}
      </span>
      {onNoReplyNeeded && (
        <button
          type="button"
          onClick={onNoReplyNeeded}
          disabled={busy}
          className="min-h-7 shrink-0 rounded-md border border-red-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-red-700 transition hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-60 dark:border-red-400/30 dark:bg-transparent dark:text-red-200 dark:hover:bg-red-500/15"
          title="Use this when the customer's last message does not need an answer, like a thank-you."
          data-testid="lead-no-reply-needed"
        >
          {busy ? "Saving…" : "No reply needed"}
        </button>
      )}
    </div>
  );
}

export function NeedsReplyBanner({
  since,
  onNoReplyNeeded,
  busy = false,
}: {
  since: unknown;
  onNoReplyNeeded?: () => void;
  busy?: boolean;
}) {
  if (!needsReplyTime(since)) return null;
  return <WaitingBanner since={since} onNoReplyNeeded={onNoReplyNeeded} busy={busy} />;
}
