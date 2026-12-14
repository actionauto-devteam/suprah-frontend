"use client";

import * as React from "react";
import { Armchair, GalleryHorizontalEnd, LayoutGrid, MonitorPlay, PanelRight, Presentation, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  MEET_LAYOUT_META, MEET_THEMES, type MeetLayout, type MeetTheme,
} from "@/lib/meet-purpose";

const ICONS: Record<MeetLayout, React.ReactNode> = {
  conference: <GalleryHorizontalEnd className="size-4" />,
  together: <Armchair className="size-4" />,
  classroom: <Users className="size-4" />,
  presentation: <Presentation className="size-4" />,
  gallery: <LayoutGrid className="size-4" />,
  speaker: <MonitorPlay className="size-4" />,
  sidebar: <PanelRight className="size-4" />,
};

export function MeetLayoutSwitcher({
  open,
  onToggle,
  layout,
  theme,
  canChange,
  onSelect,
  onTheme,
}: {
  open: boolean;
  onToggle: () => void;
  layout: MeetLayout;
  theme: MeetTheme;
  canChange: boolean;
  onSelect: (layout: MeetLayout) => void;
  onTheme: (theme: MeetTheme) => void;
}) {
  const current = MEET_LAYOUT_META.find((item) => item.id === layout) ?? MEET_LAYOUT_META[0];
  return (
    <div className="relative">
      <button
        type="button"
        title={canChange ? `Layout: ${current.label}` : `Layout: ${current.label}. Only the host can change it.`}
        aria-expanded={open}
        onClick={onToggle}
        className={cn(
          "relative grid h-11 w-12 shrink-0 place-items-center rounded-xl border transition-all hover:scale-105 md:w-13",
          layout === "conference"
            ? "border-emerald-400/15 bg-[#142a21] text-emerald-50 hover:bg-[#1a3529]"
            : "border-emerald-400/40 bg-emerald-400/15 text-emerald-200",
        )}
      >
        {ICONS[layout]}
        <span className="sr-only">Meeting layout</span>
      </button>
      {open && (
        <div className="absolute bottom-full left-1/2 z-30 mb-2 w-[min(24rem,calc(100vw-2rem))] -translate-x-1/2 rounded-2xl border border-emerald-400/25 bg-[#142a21] p-3 text-left shadow-xl shadow-emerald-500/10">
          <p className="text-sm font-semibold text-emerald-50">Meeting layout</p>
          <p className="mt-0.5 text-[11px] leading-snug text-emerald-200/60">
            {canChange
              ? "You are the host. The room follows you, and the call stays connected."
              : "The host chooses the layout and theme for everyone in the room."}
          </p>
          <div className="mt-2 grid grid-cols-2 gap-1.5">
            {MEET_LAYOUT_META.map((item) => {
              const selected = item.id === layout;
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={!canChange}
                  onClick={() => onSelect(item.id)}
                  className={cn(
                    "rounded-xl border p-2 text-left transition-colors disabled:cursor-default",
                    selected ? "border-emerald-400/70 bg-emerald-400/10" : "border-emerald-400/15 hover:border-emerald-400/40 disabled:hover:border-emerald-400/15",
                  )}
                >
                  <span className="flex items-center gap-1.5 text-xs font-medium text-emerald-50">
                    {ICONS[item.id]} {item.label}
                  </span>
                  <span className="mt-0.5 block text-[10px] leading-snug text-emerald-200/55">{item.description}</span>
                </button>
              );
            })}
          </div>
          <div className="mt-2 border-t border-emerald-400/10 pt-2">
            <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-emerald-200/50">Theme</p>
            <div className="grid grid-cols-3 gap-1.5">
              {MEET_THEMES.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  disabled={!canChange}
                  onClick={() => onTheme(item.id)}
                  style={{ background: item.css }}
                  className={cn(
                    "h-10 rounded-lg border text-[10px] font-medium disabled:cursor-default",
                    item.id === "daylight" ? "text-emerald-950" : "text-emerald-50",
                    theme === item.id ? "border-emerald-300" : "border-white/15",
                  )}
                >
                  <span className={cn("rounded px-1 py-px", item.id === "daylight" ? "bg-white/70" : "bg-[#071410]/70")}>{item.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
