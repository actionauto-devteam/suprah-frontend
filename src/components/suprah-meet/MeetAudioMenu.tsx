"use client";

import * as React from "react";
import { AudioLines } from "lucide-react";
import { cn } from "@/lib/utils";
import type { MicPath, RoomAudioFlags } from "@/lib/meet-audio";

const PATH_LABEL: Record<MicPath, string> = {
  "voice-focus": "Amazon Voice Focus is on for your microphone, with the room compressor after it.",
  browser: "Your browser’s noise suppression and echo cancellation are on, with the room compressor.",
  off: "The host turned noise cancellation off for this room.",
};

export function MeetAudioMenu({
  open,
  onToggle,
  audio,
  noisePath,
  canChange,
  busy,
  onChange,
}: {
  open: boolean;
  onToggle: () => void;
  audio: RoomAudioFlags;
  noisePath: MicPath;
  canChange: boolean;
  busy?: boolean;
  onChange: (patch: { noiseCancellation?: boolean; volumeLeveling?: boolean; echoReduction?: boolean }) => void;
}) {
  return (
    <div className="relative">
      <button
        type="button"
        title="Room audio"
        aria-expanded={open}
        onClick={onToggle}
        className={cn(
          "relative grid h-11 w-12 shrink-0 place-items-center rounded-xl border transition-all hover:scale-105 md:w-13",
          audio.noiseCancellation
            ? "border-emerald-400/15 bg-[#142a21] text-emerald-50 hover:bg-[#1a3529]"
            : "border-amber-400/40 bg-amber-500/15 text-amber-200",
        )}
      >
        <AudioLines className="size-5" />
        <span className="sr-only">Room audio</span>
      </button>
      {open && (
        <div className="absolute bottom-full left-1/2 z-30 mb-2 w-80 -translate-x-1/2 rounded-2xl border border-emerald-400/25 bg-[#142a21] p-3 text-left shadow-xl shadow-emerald-500/10">
          <p className="text-sm font-semibold text-emerald-50">Room audio</p>
          <p className="mt-0.5 text-[11px] leading-snug text-emerald-200/60">
            {canChange
              ? "On for every participant. Changing it does not reconnect the call."
              : "The host sets this for the whole room. It is already applied on your microphone."}
          </p>
          <AudioRow
            label="Noise cancellation"
            detail="Voice Focus when this browser can load it, otherwise the browser’s noise suppression."
            checked={audio.noiseCancellation}
            disabled={!canChange || busy}
            onClick={() => onChange({ noiseCancellation: !audio.noiseCancellation })}
          />
          <AudioRow
            label="Volume leveling"
            detail="Compresses each microphone so everyone is heard at a similar level."
            checked={audio.volumeLeveling}
            disabled={!canChange || busy}
            onClick={() => onChange({ volumeLeveling: !audio.volumeLeveling })}
          />
          <AudioRow
            label="Echo reduction"
            detail={audio.echoReductionTiming === "next-chime-room"
              ? "Saved. It applies the next time the media room is created."
              : "Requested when the media room is created."}
            checked={audio.echoReduction}
            disabled={!canChange || busy}
            onClick={() => onChange({ echoReduction: !audio.echoReduction })}
          />
          <p className="mt-2 border-t border-emerald-400/10 pt-2 text-[11px] leading-snug text-emerald-200/55">
            {PATH_LABEL[noisePath]}
          </p>
        </div>
      )}
    </div>
  );
}

function AudioRow({
  label, detail, checked, disabled, onClick,
}: {
  label: string; detail: string; checked: boolean; disabled?: boolean; onClick: () => void;
}) {
  return (
    <button type="button" disabled={disabled} onClick={onClick} className="mt-2 flex w-full items-start gap-3 rounded-xl border border-emerald-400/15 px-2.5 py-2 text-left hover:border-emerald-400/40 disabled:cursor-default disabled:hover:border-emerald-400/15">
      <span className="min-w-0 flex-1">
        <span className="block text-sm text-emerald-50">{label}</span>
        <span className="mt-0.5 block text-[11px] leading-snug text-emerald-200/55">{detail}</span>
      </span>
      <span
        role="switch"
        aria-checked={checked}
        className={cn("relative mt-0.5 h-5 w-9 shrink-0 rounded-full transition-colors", checked ? "bg-emerald-500" : "bg-emerald-100/20", disabled && "opacity-70")}
      >
        <span className={cn("absolute top-0.5 size-4 rounded-full bg-white transition-all", checked ? "left-[18px]" : "left-0.5")} />
      </span>
    </button>
  );
}
