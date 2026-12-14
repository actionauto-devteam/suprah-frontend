"use client";

import * as React from "react";
import { arrangePurpose, themeCss, type MeetLayout, type MeetTheme } from "@/lib/meet-purpose";
import { cn } from "@/lib/utils";

export type PurposeVariant = "hero" | "seat" | "thumb" | "grid";

/**
 * Draws the shared layout. `content` is an already-bound screen share.
 * Changing layout does not start, stop, or renegotiate media.
 */
export function MeetPurposeStage({
  layout,
  theme,
  people,
  content,
  renderPerson,
}: {
  layout: MeetLayout;
  theme: MeetTheme;
  people: { id: string; self: boolean; pinned: boolean; speaking: boolean; hasVideo: boolean }[];
  content: React.ReactNode;
  renderPerson: (id: string, variant: PurposeVariant) => React.ReactNode;
}) {
  const arranged = arrangePurpose(layout, people);
  const backdrop = themeCss(theme);
  const person = (id: string | null, variant: PurposeVariant) => (id ? renderPerson(id, variant) : null);
  const light = theme === "daylight";
  const stageBody = content ?? person(arranged.presenterId, "hero") ?? (
    <EmptyNote light={light}>Waiting for a speaker or a shared screen.</EmptyNote>
  );

  if (layout === "together") {
    return (
      <section className="relative z-0 flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-emerald-400/20" style={{ background: backdrop }} data-layout="together">
        <LayoutChip light={light}>Together</LayoutChip>
        {content && (
          <div className="relative z-10 min-h-0 flex-1">
            <Fill>{content}</Fill>
          </div>
        )}
        <div className={cn("relative z-10 flex items-end justify-center gap-2 overflow-x-auto px-3 pb-3 md:gap-3", content ? "h-36 shrink-0 sm:h-44" : "min-h-0 flex-1 pt-12")}>
          <div aria-hidden className="pointer-events-none absolute inset-x-[12%] bottom-6 h-16 rounded-[100%] bg-black/25 blur-md" />
          {arranged.featuredIds.map((id) => (
            <div key={id} className={cn("relative z-10 shrink-0", content ? "h-full w-20 sm:w-28 md:w-32" : "h-[62%] w-24 sm:h-[68%] sm:w-32 md:w-44")}>
              {person(id, "seat")}
            </div>
          ))}
          {arranged.featuredIds.length === 0 && <EmptyNote light={light}>Waiting for people to take a seat.</EmptyNote>}
        </div>
      </section>
    );
  }

  if (layout === "gallery") {
    const count = Math.max(arranged.featuredIds.length, 1);
    const cols = count <= 1 ? "grid-cols-1" : count === 2 ? "grid-cols-1 sm:grid-cols-2" : count <= 4 ? "grid-cols-2" : "grid-cols-2 md:grid-cols-3";
    return (
      <section className={cn("relative grid min-h-0 flex-1 auto-rows-fr gap-2 overflow-y-auto rounded-2xl p-1", cols)} style={{ background: backdrop }} data-layout="gallery">
        <LayoutChip light={light}>Gallery</LayoutChip>
        {content && (
          <div className="relative col-span-full h-64 min-h-48 sm:h-80">
            <Fill>{content}</Fill>
          </div>
        )}
        {arranged.featuredIds.map((id) => <div key={id} className="min-h-28">{person(id, "grid")}</div>)}
        {arranged.featuredIds.length === 0 && <EmptyNote light={light}>Waiting for others…</EmptyNote>}
      </section>
    );
  }

  if (layout === "classroom") {
    return (
      <section className="grid min-h-0 flex-1 grid-rows-[minmax(0,1.25fr)_minmax(7rem,0.8fr)] gap-2" data-layout="classroom">
        <div className="relative min-h-0 overflow-hidden rounded-2xl" style={{ background: backdrop }}>
          <LayoutChip light={light}>Classroom</LayoutChip>
          <Fill>{content ?? person(arranged.presenterId, "hero") ?? <EmptyNote light={light}>Waiting for the presenter.</EmptyNote>}</Fill>
          {content && arranged.presenterId && (
            <div className="absolute bottom-3 right-3 z-10 h-20 w-32 shadow-2xl sm:h-28 sm:w-44">
              {person(arranged.presenterId, "thumb")}
            </div>
          )}
        </div>
        <div className="grid auto-rows-fr grid-cols-3 gap-2 overflow-y-auto md:grid-cols-4">
          {arranged.audienceIds.map((id) => <div key={id} className="min-h-20">{person(id, "grid")}</div>)}
          {arranged.audienceIds.length === 0 && <EmptyNote light={light}>The class grid fills in as people join.</EmptyNote>}
        </div>
      </section>
    );
  }

  if (layout === "presentation") {
    return (
      <section className="relative min-h-0 flex-1 overflow-hidden rounded-2xl" style={{ background: backdrop }} data-layout="presentation">
        <LayoutChip light={light}>Presentation</LayoutChip>
        <Fill>{stageBody}</Fill>
        {content && arranged.presenterId && (
          <div className="absolute bottom-3 right-3 z-10 h-24 w-36 shadow-2xl sm:h-32 sm:w-52">
            {person(arranged.presenterId, "thumb")}
          </div>
        )}
        {!content && arranged.audienceIds.length > 0 && (
          <div className="absolute inset-x-3 bottom-3 z-10 flex h-20 gap-2 overflow-x-auto sm:h-24">
            {arranged.audienceIds.map((id) => <div key={id} className="h-full w-28 shrink-0 sm:w-36">{person(id, "thumb")}</div>)}
          </div>
        )}
      </section>
    );
  }

  if (layout === "speaker") {
    return (
      <section className="relative min-h-0 flex-1 overflow-hidden rounded-2xl" style={{ background: backdrop }} data-layout="speaker">
        <LayoutChip light={light}>Speaker</LayoutChip>
        <Fill>{stageBody}</Fill>
        {(content || arranged.audienceIds.length > 0) && (
          <div className="absolute inset-x-3 bottom-3 z-10 flex h-20 gap-2 overflow-x-auto sm:h-24">
            {content && arranged.presenterId && (
              <div className="h-full w-28 shrink-0 sm:w-36">{person(arranged.presenterId, "thumb")}</div>
            )}
            {arranged.audienceIds.map((id) => <div key={id} className="h-full w-28 shrink-0 sm:w-36">{person(id, "thumb")}</div>)}
          </div>
        )}
      </section>
    );
  }

  if (layout === "sidebar") {
    return (
      <section className="grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)_auto] gap-2 md:grid-cols-[minmax(0,1fr)_220px] md:grid-rows-1" data-layout="sidebar">
        <div className="relative min-h-0 overflow-hidden rounded-2xl" style={{ background: backdrop }}>
          <LayoutChip light={light}>Sidebar</LayoutChip>
          <Fill>{content ?? person(arranged.presenterId, "hero") ?? <EmptyNote light={light}>Waiting for video.</EmptyNote>}</Fill>
        </div>
        <div className="flex gap-2 overflow-x-auto md:flex-col md:overflow-y-auto">
          {arranged.audienceIds.map((id) => (
            <div key={id} className="h-24 w-40 shrink-0 md:h-28 md:w-full">{person(id, "thumb")}</div>
          ))}
        </div>
      </section>
    );
  }

  return (
    <section className="grid min-h-0 flex-1 grid-rows-[auto_minmax(0,1fr)] gap-2" data-layout="conference">
      <div className="relative grid h-36 grid-cols-2 gap-2 overflow-hidden rounded-2xl p-1 sm:h-40 md:h-44 md:grid-cols-4" style={{ background: backdrop }}>
        <LayoutChip light={light}>Conference</LayoutChip>
        {arranged.panelIds.map((id) => <div key={id} className="min-h-0">{person(id, "grid")}</div>)}
        {arranged.panelIds.length === 0 && <EmptyNote light={light}>Waiting for the panel.</EmptyNote>}
      </div>
      <div className="relative min-h-0">
        <Fill>
          {content ?? person(arranged.presenterId, "hero") ?? <EmptyNote light={light}>Waiting for a speaker.</EmptyNote>}
        </Fill>
      </div>
    </section>
  );
}

/** Fills a stretched stage cell. Percentage height on the video itself collapses here. */
function Fill({ children }: { children: React.ReactNode }) {
  return <div className="absolute inset-0 flex min-h-0 flex-col [&>*]:min-h-0 [&>*]:flex-1">{children}</div>;
}

function LayoutChip({ children, light }: { children: React.ReactNode; light?: boolean }) {
  return (
    <div className={cn(
      "pointer-events-none absolute left-3 top-3 z-20 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.16em] backdrop-blur",
      light ? "border-emerald-900/20 bg-white/80 text-emerald-950" : "border-emerald-300/30 bg-[#071410]/75 text-emerald-200",
    )}>
      {children}
    </div>
  );
}

function EmptyNote({ children, light }: { children: React.ReactNode; light?: boolean }) {
  return (
    <div className={cn("grid h-full min-h-24 place-items-center px-4 text-center text-sm", light ? "text-emerald-950/70" : "text-emerald-100/60")}>
      {children}
    </div>
  );
}
