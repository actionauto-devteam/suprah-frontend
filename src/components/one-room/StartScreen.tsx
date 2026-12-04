"use client";

import { ArrowRight, BellRing, Car, MessageSquare, UsersRound, type LucideIcon } from "lucide-react";
import { useRoomAttention, useRoomPrep, useRoomThreads } from "@/lib/one-room";
import { Face } from "./Face";
import { LeadState } from "./LeadState";

const STEPS = [
  ["A customer books an appointment.", "Their chat opens here with the visit and the vehicle."],
  ["A lot tech preps the vehicle.", "One press of Ready for Appointment tells everyone on the visit."],
  ["Deal Desk structures the deal.", "Its progress shows here for people who can see the deal."],
  ["Everyone follows it in one chat.", "Only your team sees these messages. Customers never do."],
];

/** Shown until a chat is chosen. Laid out like "Select a lead to start" in the CRM's leads. */
export function StartScreen({ onOpen, onPrep, onAttention }: { onOpen: (id: string) => void; onPrep: () => void; onAttention: () => void }) {
  const chats = useRoomThreads().data;
  const toPrep = useRoomPrep().data?.filter((item) => item.status === "needed").length;
  const attention = useRoomAttention().data?.count;

  return (
    <div className="h-full overflow-y-auto px-5 py-6 [scrollbar-width:thin] sm:px-8 sm:py-8">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
        <div className="flex items-start gap-4">
          <span className="ss4-empty-icon relative flex size-14 shrink-0 items-center justify-center text-emerald-700 dark:text-emerald-400">
            <MessageSquare className="size-6" aria-hidden />
            <span className="ss4-logo-mark absolute -bottom-1.5 -right-1.5 flex size-6 items-center justify-center">
              <UsersRound className="size-3 text-white" aria-hidden />
            </span>
          </span>
          <div className="min-w-0">
            <h2 className="text-lg font-bold">Select a chat to start</h2>
            <p className="mt-1 max-w-xl text-[15px] leading-relaxed text-muted-foreground">Pick a customer to see their visit, vehicle and deal, and talk about them with Leads &amp; Appointments, Lot Techs and Deal Desk.</p>
          </div>
        </div>

        <div className="grid gap-3 @4xl/room:grid-cols-3">
          <Card icon={BellRing} title="See what needs you" count={attention} onClick={onAttention}>Messages that mention you and customers you handle.</Card>
          <Card icon={Car} title="Prepare vehicles" count={toPrep} onClick={onPrep}>Vehicles to get ready for upcoming visits.</Card>
          <Card icon={UsersRound} title="Open the Team chat" onClick={() => chats && onOpen(chats.team.id)}>Talk with everyone in One Room.</Card>
        </div>

        {chats && chats.threads.length > 0 && (
          <section className="rounded-2xl border border-border bg-card p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-x-3">
              <h3 className="text-base font-semibold">Recent conversations</h3>
              <p className="text-sm text-muted-foreground">Select one to open</p>
            </div>
            <ul className="grid gap-2">
              {chats.threads.slice(0, 3).map((chat) => (
                <li key={chat.id}>
                  <button type="button" onClick={() => onOpen(chat.id)} className="flex w-full items-center gap-3 rounded-xl border border-border px-3 py-2.5 text-left transition hover:bg-emerald-500/[0.06] focus-visible:outline-2 focus-visible:outline-ring">
                    <Face name={chat.name} />
                    <span className="min-w-0 flex-1 text-base font-semibold leading-snug [overflow-wrap:anywhere]">{chat.name}</span>
                    <LeadState closed={chat.closed} />
                    <ArrowRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="rounded-2xl border border-emerald-500/25 bg-emerald-500/10 px-4 py-3">
          <h3 className="text-[15px] font-semibold text-emerald-800 dark:text-emerald-300">How One Room works</h3>
          <ol className="mt-1.5 list-decimal space-y-1 pl-5 text-[15px] leading-relaxed text-muted-foreground">
            {STEPS.map(([title, text]) => (
              <li key={title}>
                <span className="font-semibold text-foreground">{title}</span> {text}
              </li>
            ))}
          </ol>
        </section>
      </div>
    </div>
  );
}

function Card({ icon: Icon, title, count, onClick, children }: { icon: LucideIcon; title: string; count?: number; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="flex flex-col rounded-2xl border border-border bg-card p-4 text-left transition hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-2 focus-visible:outline-ring">
      <span className="mb-3 flex min-h-5 w-full items-center justify-between">
        <Icon className="size-4 text-emerald-700 dark:text-emerald-400" aria-hidden />
        {Boolean(count) && <span className="rounded-full bg-amber-500 px-1.5 text-xs font-bold leading-5 text-black">{count}</span>}
      </span>
      <span className="block text-base font-semibold">{title}</span>
      <span className="mt-1 block text-sm text-muted-foreground">{children}</span>
    </button>
  );
}
