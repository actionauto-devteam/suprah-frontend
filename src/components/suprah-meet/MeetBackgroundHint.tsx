"use client";

import * as React from "react";
import { mobileBrowserMeetingHint } from "@/lib/meet-background-audio";

/** Gentle reminder for phone browsers, where leaving the page can pause the mic. */
export function MeetBackgroundHint() {
  const [hint, setHint] = React.useState<string | null>(null);
  const [dismissed, setDismissed] = React.useState(false);

  React.useEffect(() => {
    setHint(mobileBrowserMeetingHint());
  }, []);

  if (!hint || dismissed) return null;

  return (
    <div className="flex items-start gap-2 border-b border-amber-400/20 bg-amber-500/10 px-3 py-2 text-left text-[11px] leading-snug text-amber-100 sm:text-xs">
      <p className="min-w-0 flex-1">{hint}</p>
      <button type="button" className="shrink-0 rounded px-1.5 py-0.5 text-amber-50/80 hover:bg-amber-400/10" onClick={() => setDismissed(true)}>
        Dismiss
      </button>
    </div>
  );
}
