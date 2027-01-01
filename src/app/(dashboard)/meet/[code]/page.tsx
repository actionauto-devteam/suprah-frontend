"use client";
import { MeetCaptionsButton, MeetCaptionsPanel } from '@/components/suprah-meet/MeetCaptions';

/**
 * Suprah Meet — external GUEST room (public page, no Suprah account).
 *
 * Reached via the shareable link /meet/<code> (hosts copy it from the room's
 * Info panel). This page is in the dashboard layout's PUBLIC_PATHS bypass, so
 * it renders bare: it owns its own useSuprahMeet() instance and its own hidden
 * <audio> element (guests don't have the CRM's MeetSessionProvider).
 *
 * Flow: name/email form → guest pass (JWT in sessionStorage, refresh-safe) →
 * waiting room if the meeting is private / not started → compact meeting UI.
 */

import * as React from "react";
import { useParams } from "next/navigation";
import {
  BellRing, CalendarClock, Check, Expand, Hand, Hourglass, MessageSquare, Mic, MicOff, MonitorUp, MoreHorizontal, PhoneOff,
  ScreenShareOff, Send, Shrink, SmilePlus, SwitchCamera, Users, Video, VideoOff, X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn, resolveImageUrl } from "@/lib/utils";
import { apiClient } from "@/lib/api-client";
import { useSuprahMeet, type RosterEntry, type TileInfo } from "@/hooks/useSuprahMeet";
import { SuprahMeetLogo } from "@/components/suprah-meet/SuprahMeetLogo";
import { MeetPreJoin, type MeetJoinChoices } from "@/components/suprah-meet/MeetPreJoin";
import { MeetChatPeek } from "@/components/suprah-meet/MeetChatPeek";
import { MeetSharedScreen } from "@/components/suprah-meet/MeetSharedScreen";
import { orderMeetPeople } from "@/lib/meet-layout";
import { takeGuestHandoff } from "@/lib/meet-deal-desk";
import { previewDealLink, readDealPass } from "@/lib/deal-meeting";
import { MeetPurposeStage } from "@/components/suprah-meet/MeetPurposeStage";
import { MeetLayoutSwitcher } from "@/components/suprah-meet/MeetLayoutSwitcher";
import { MeetAudioMenu } from "@/components/suprah-meet/MeetAudioMenu";
import { MeetDealBanner } from "@/components/suprah-meet/MeetDealBanner";
import { useMeetingFullscreen } from "@/components/suprah-meet/useMeetingFullscreen";
import { MeetBackgroundHint } from "@/components/suprah-meet/MeetBackgroundHint";
import { themeCss } from "@/lib/meet-purpose";

/** Name/email inside a guest pass (JWT payload). Display only — the server verifies the pass. */
function readPassIdentity(token: string): { name: string; email: string } | null {
  try {
    const part = token.split(".")[1] ?? "";
    const binary = atob(part.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(part.length / 4) * 4, "="));
    const json = JSON.parse(new TextDecoder().decode(Uint8Array.from(binary, (ch) => ch.charCodeAt(0))));
    return typeof json?.name === "string" ? { name: json.name, email: typeof json.email === "string" ? json.email : "" } : null;
  } catch { return null; }
}

type Gate = "form" | "checking" | "waiting" | "notlive" | "ready" | "denied" | "over" | "in" | "dealdesk";

export default function SuprahMeetGuestPage() {
  const params = useParams<{ code: string }>();
  const code = decodeURIComponent(String(params.code || "")).toUpperCase();
  return <SuprahMeetGuestRoom key={code} code={code} />;
}

function SuprahMeetGuestRoom({ code }: { code: string }) {
  const meet = useSuprahMeet({ probeBackgrounds: true });
  const joinMeeting = meet.join;

  const [gate, setGate] = React.useState<Gate>("form");
  const [name, setName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [title, setTitle] = React.useState<string | null>(null);
  const [scheduledAt, setScheduledAt] = React.useState<string | null>(null);
  const [formError, setFormError] = React.useState<string | null>(null);
  const [panel, setPanel] = React.useState<"none" | "chat" | "people">("none");
  const [showReactions, setShowReactions] = React.useState(false);
  const [showLayouts, setShowLayouts] = React.useState(false);
  const [showAudio, setShowAudio] = React.useState(false);
  const [showMore, setShowMore] = React.useState(false);
  const [shellEl, setShellEl] = React.useState<HTMLDivElement | null>(null);
  const [fromDealLink, setFromDealLink] = React.useState(false);
  const [dealBoot, setDealBoot] = React.useState<"pending" | "yes" | "no">("pending");
  const fullscreen = useMeetingFullscreen(shellEl);
  const guestReactions = ["👍", "🎉", "❤️", "😂", "👏", "🤔"];
  const [chatDraft, setChatDraft] = React.useState("");
  const [toast, setToast] = React.useState<string | null>(null);
  const [preJoinParticipants, setPreJoinParticipants] = React.useState<{ fullName: string; avatar?: string | null; isGuest?: boolean }[]>([]);
  const chatEndRef = React.useRef<HTMLDivElement>(null);
  const joinedRef = React.useRef(false);
  const requestPendingRef = React.useRef(false);
  const [prepared, setPrepared] = React.useState(false);
  const [joinChoices, setJoinChoices] = React.useState<MeetJoinChoices>({ mic: false, camera: false });
  const [endedReason, setEndedReason] = React.useState<string | null>(null);

  const tokenKey = `meet-guest-${code}`;
  const [dealDeskUrl, setDealDeskUrl] = React.useState<string | null>(null);
  const [fromDealDesk, setFromDealDesk] = React.useState(false);

  // Ask (or re-ask) the backend for access; keeps polling while waiting or
  // while the meeting hasn't started. Refresh-safe: the guest pass is kept in
  // sessionStorage and re-sent, so the same waiting-room spot is reused.
  const request = React.useCallback(async (guestName: string, guestEmail: string) => {
    if (requestPendingRef.current || joinedRef.current) return;
    requestPendingRef.current = true;
    try {
      const stored = sessionStorage.getItem(tokenKey);
      const res = await apiClient.post(
        `/api/crm/meet/guest/${code}/request`,
        { name: guestName, email: guestEmail },
        stored ? { headers: { Authorization: `Bearer ${stored}` } } : undefined
      );
      const d = res.data?.data ?? {};
      if (d.guestToken) sessionStorage.setItem(tokenKey, d.guestToken);
      setFormError(null);
      if (d.title) setTitle(d.title);
      if (d.scheduledAt) setScheduledAt(d.scheduledAt);
      if (d.ended) { setEndedReason(d.endedReason ?? null); setGate("over"); return; }
      if (d.denied) { setGate("denied"); return; }
      if (d.admitted && d.live) {
        setGate("ready");
        return;
      }
      // Admitted but not started yet, or still in the waiting room → keep polling.
      setGate(d.admitted ? "notlive" : "waiting");
    } catch (error: unknown) {
      const err = error as { response?: { status?: number; data?: { message?: string; data?: { passwordRequired?: boolean; dealDeskUrl?: string | null } } } };
      // Deal Desk room without a verified pass: the password is entered on the Deal Desk page.
      if (err.response?.status === 403 && err.response.data?.data?.passwordRequired) {
        sessionStorage.removeItem(tokenKey);
        setDealDeskUrl(err.response.data.data.dealDeskUrl ?? null);
        setGate("dealdesk");
        return;
      }
      setFormError(err?.response?.data?.message || "Could not reach the meeting. Check the link and try again.");
      // A transient failure must not throw a waiting guest back to the name form.
      if ([400, 401, 403, 404, 409].includes(err.response?.status ?? 0)) setGate("form");
    } finally { requestPendingRef.current = false; }
  }, [code, tokenKey]);

  // Coming from the Deal Desk page (password entered, admitted by the rep):
  // adopt its guest pass and go straight on — no second name form.
  React.useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const pass = readDealPass(code);
    setFromDealLink(params.get("from") === "deal" || Boolean(pass));
    if (!pass) {
      setDealBoot("no");
      return;
    }
    setDealBoot("yes");
    setName(pass.name);
    let cancelled = false;
    const poll = async () => {
      try {
        const preview = await previewDealLink(pass.shareToken);
        if (cancelled) return;
        if (preview.title) setTitle(preview.title);
        if (preview.ended) {
          setEndedReason(preview.endedReason);
          setGate("over");
          return;
        }
        setGate(preview.live ? "ready" : "notlive");
      } catch (error) {
        if (cancelled) return;
        setFormError(error instanceof Error ? error.message : "This meeting link is no longer valid.");
        setGate("over");
      }
    };
    void poll();
    const timer = window.setInterval(() => { void poll(); }, 3000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [code]);

  React.useEffect(() => {
    const handoff = takeGuestHandoff(code);
    if (!handoff) return;
    sessionStorage.setItem(tokenKey, handoff);
    const who = readPassIdentity(handoff);
    const n = who?.name?.trim() || "Guest";
    const e = who?.email?.trim() || "";
    setName(n); setEmail(e);
    setFromDealDesk(true);
    setGate("checking");
    void request(n, e);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Send people who open the plain link of a Deal Desk room to the Deal Desk page.
  React.useEffect(() => {
    if (gate !== "dealdesk" || !dealDeskUrl) return;
    const t = setTimeout(() => window.location.assign(dealDeskUrl), 1500);
    return () => clearTimeout(t);
  }, [gate, dealDeskUrl]);

  React.useEffect(() => {
    if (dealBoot !== "no") return;
    if (!["waiting", "notlive", "ready", "checking"].includes(gate) || joinedRef.current) return;
    const check = () => { if (document.visibilityState === "visible") void request(name, email); };
    const t = setInterval(check, 3000);
    const untilStart = scheduledAt ? new Date(scheduledAt).getTime() - Date.now() : 0;
    const startTimer = untilStart > 0 && untilStart <= 2_147_483_647 ? setTimeout(check, untilStart) : null;
    document.addEventListener("visibilitychange", check);
    window.addEventListener("online", check);
    return () => {
      clearInterval(t);
      if (startTimer) clearTimeout(startTimer);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("online", check);
    };
  }, [gate, request, name, email, scheduledAt, dealBoot]);

  React.useEffect(() => {
    if (gate !== "ready" || !prepared || joinedRef.current) return;
    joinedRef.current = true;
    setGate("in");
    void joinMeeting(code, { token: sessionStorage.getItem(tokenKey) || "", startMic: joinChoices.mic, startCam: joinChoices.camera });
  }, [gate, prepared, joinChoices, code, tokenKey, joinMeeting]);

  // Guest passes can read the public roster before the media connection is
  // created. Keep this optional so a roster failure never delays joining.
  React.useEffect(() => {
    if (!["ready", "waiting", "notlive"].includes(gate)) return;
    const token = sessionStorage.getItem(tokenKey);
    if (!token) return;
    let cancelled = false;
    const loadRoster = () => void apiClient.get(`/api/crm/meet/guest/${code}/roster`, { headers: { Authorization: `Bearer ${token}` } }).then((res) => {
      if (cancelled) return;
      const participants: Array<{ leftAt?: string | null; fullName: string; avatar?: string | null; isGuest?: boolean }> = res.data?.data?.participants ?? [];
      setPreJoinParticipants(participants.filter((person) => !person.leftAt).map((person) => ({
        fullName: person.fullName,
        avatar: person.avatar ?? null,
        isGuest: Boolean(person.isGuest),
      })));
    }).catch(() => { /* joining remains available without this enhancement */ });
    loadRoster();
    const timer = window.setInterval(loadRoster, 5000);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, [code, gate, tokenKey]);

  React.useEffect(() => {
    if (panel === "chat") { meet.markChatRead(); chatEndRef.current?.scrollIntoView({ behavior: "smooth" }); }
  }, [panel, meet.chatMessages.length, meet]);
  React.useEffect(() => {
    if (meet.notice) { setToast(meet.notice); meet.clearNotice(); }
  }, [meet.notice, meet]);
  React.useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), toast.length > 28 ? 6000 : 4000);
    return () => clearTimeout(t);
  }, [toast]);

  const submit = () => {
    const n = name.trim();
    if (n.length < 2) { setFormError("Please enter your name."); return; }
    if (email.trim() && !/^\S+@\S+\.\S+$/.test(email.trim())) {
      setFormError("That email doesn't look right — fix it or leave it empty.");
      return;
    }
    setFormError(null);
    setGate("checking");
    void request(n, email.trim());
  };

  const sendChat = () => { meet.sendChat(chatDraft); setChatDraft(""); };

  const isShareTile = (tile: { isContent: boolean; attendeeId: string }) =>
    tile.isContent || tile.attendeeId.includes("#content");
  const contentTile = meet.tiles.find(isShareTile);
  const cameraTiles = meet.tiles.filter((tile) => !isShareTile(tile));
  const tilesByAttendee = new Map(cameraTiles.map((t) => [t.attendeeId, t]));
  const people = orderMeetPeople({
    people: Object.values(meet.roster), selfId: meet.selfAttendeeId || null,
    activeSpeakerId: meet.activeSpeakerId || null,
    hasVideo: (person) => tilesByAttendee.has(person.attendeeId),
  });
  const latestChat = meet.chatMessages.at(-1) ?? null;
  const gridCls = (n: number) =>
    n <= 1 ? "grid-cols-1" : n === 2 ? "grid-cols-1 sm:grid-cols-2"
    : n <= 4 ? "grid-cols-2" : n <= 9 ? "grid-cols-2 md:grid-cols-3"
    : "grid-cols-3 md:grid-cols-4";

  /* ── Pre-meeting screens ────────────────────────────────────────────── */
  if (gate === "dealdesk") {
    return (
      <Shell>
        <SuprahMeetLogo className="size-14" />
        <h1 className="text-xl font-semibold">This room is password-protected</h1>
        <p className="max-w-sm text-sm text-emerald-200/60">
          {code} is a Deal Desk room. Enter its password on the Deal Desk page to join the line —
          {dealDeskUrl ? " taking you there now…" : " ask your representative for the Deal Desk link."}
        </p>
        {dealDeskUrl && (
          <Button className="bg-emerald-600 hover:bg-emerald-500" onClick={() => window.location.assign(dealDeskUrl)}>
            Go to the Deal Desk page
          </Button>
        )}
      </Shell>
    );
  }

  if (gate === "checking" && fromDealDesk && !formError) {
    return (
      <Shell>
        <SuprahMeetLogo className="size-14 animate-pulse" />
        <p className="text-sm text-emerald-200/60">Connecting you to {title ?? code}…</p>
      </Shell>
    );
  }

  if (gate === "form" || gate === "checking") {
    return (
      <Shell>
        <SuprahMeetLogo className="size-14" />
        <h1 className="text-xl font-semibold">{fromDealLink ? "Join your deal meeting" : "Join the meeting"}</h1>
        <p className="max-w-sm text-sm text-emerald-200/60">
          {fromDealLink ? (
            <>You&apos;re meeting the sales or finance team about <span className="font-medium text-emerald-200">{title ?? "your deal"}</span>. No account needed.</>
          ) : (
            <>You&apos;ve been invited to <span className="font-medium text-emerald-200">{title ?? code}</span> on
            Suprah Meet. No account needed — just tell us who you are.</>
          )}
        </p>
        <div className="w-full max-w-sm space-y-2.5 text-left">
          <div>
            <label className="mb-1 block text-xs text-emerald-200/60">Your name *</label>
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60}
              onKeyDown={(e) => e.key === "Enter" && submit()}
              placeholder="e.g. Alex Carter"
              className="w-full rounded-xl border border-emerald-400/20 bg-[#0f1f19] px-3 py-2.5 text-sm text-emerald-50 placeholder:text-emerald-200/30 focus:border-emerald-400/50 focus:outline-none" />
          </div>
          <div>
            <label className="mb-1 block text-xs text-emerald-200/60">
              Email <span className="text-emerald-200/40">(optional — for the recording & summary afterwards)</span>
            </label>
            <input value={email} onChange={(e) => setEmail(e.target.value)} maxLength={120} type="email"
              onKeyDown={(e) => e.key === "Enter" && submit()}
              placeholder="you@company.com"
              className="w-full rounded-xl border border-emerald-400/20 bg-[#0f1f19] px-3 py-2.5 text-sm text-emerald-50 placeholder:text-emerald-200/30 focus:border-emerald-400/50 focus:outline-none" />
          </div>
          {formError && <p className="text-xs text-rose-400">{formError}</p>}
          <Button className="w-full bg-emerald-600 hover:bg-emerald-500" disabled={gate === "checking"}
            onClick={submit}>
            {gate === "checking" ? "Checking…" : "Ask to join"}
          </Button>
          <p className="text-center text-[11px] text-emerald-200/40">
            You&apos;ll join as a <span className="text-sky-300">guest</span> — the host can see you&apos;re external.
          </p>
        </div>
      </Shell>
    );
  }

  if (!prepared && (gate === "ready" || gate === "waiting" || gate === "notlive")) {
    return <MeetPreJoin title={title ?? "Suprah Meet"} code={code}
      onJoin={(choices) => { setJoinChoices(choices); setPrepared(true); }}
      joinLabel={gate === "ready" ? "Join meeting" : "Continue to waiting room"}
      participants={preJoinParticipants} />;
  }

  if (gate === "waiting" || gate === "notlive") {
    const when = scheduledAt
      ? new Date(scheduledAt).toLocaleString("en-US", {
          timeZone: "America/Denver", weekday: "long", month: "short", day: "numeric",
          hour: "numeric", minute: "2-digit", timeZoneName: "short",
        })
      : null;
    return (
      <Shell>
        <div className="w-full max-w-lg rounded-3xl border border-emerald-400/20 bg-[#0a1410]/90 p-5 text-center shadow-2xl md:p-7">
          <div className="mx-auto grid size-16 place-items-center rounded-2xl bg-emerald-500/10">
            {gate === "waiting"
              ? <Hourglass className="size-8 animate-pulse text-emerald-400" />
              : <CalendarClock className="size-8 text-emerald-400" />}
          </div>
          <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-emerald-400/25 bg-emerald-400/10 px-3 py-1 text-xs font-medium text-emerald-200">
            <span className="size-1.5 animate-pulse rounded-full bg-emerald-400" /> Waiting automatically
          </div>
          <h1 className="mt-3 text-xl font-semibold">
            {gate === "waiting" ? "Waiting for the host to admit you" : (scheduledAt ? "Waiting for the scheduled start" : "Waiting for the host")}
          </h1>
          <p className="mt-1 text-sm text-emerald-100/60">{title ?? "Suprah Meet"} · {code}</p>
          {when && (
            <div className="mt-5 rounded-2xl border border-emerald-400/15 bg-emerald-400/[.06] p-4">
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-emerald-200/50">Scheduled time</p>
              <p className="mt-1 text-sm font-semibold text-emerald-300">{when}</p>
            </div>
          )}
          <div className="mt-5 grid gap-2 text-left text-sm sm:grid-cols-2">
            <div className="rounded-xl border border-emerald-400/15 bg-[#071410]/70 p-3">
              <BellRing className="mb-2 size-4 text-emerald-300" />
              <p className="font-medium">Automatic checks</p>
              <p className="mt-1 text-xs text-emerald-100/50">No refreshing needed. We check the room every few seconds.</p>
            </div>
            <div className="rounded-xl border border-emerald-400/15 bg-[#071410]/70 p-3">
              <Check className="mb-2 size-4 text-emerald-300" />
              <p className="font-medium">You won’t miss the start</p>
              <p className="mt-1 text-xs text-emerald-100/50">Your device choices are saved. You will join automatically when access is ready.</p>
            </div>
          </div>
          {formError && <p role="status" className="mt-3 text-xs text-amber-300">Connection interrupted. Retrying automatically...</p>}
          <p className="mt-4 text-xs text-emerald-100/40">Keep this page open. Refreshing is safe and keeps the same guest pass.</p>
        </div>
      </Shell>
    );
  }

  if (gate === "denied") {
    return (
      <Shell>
        <SuprahMeetLogo className="size-12" />
        <p className="text-lg font-medium">The host didn&apos;t admit you</p>
        <p className="max-w-md text-sm text-emerald-200/60">
          Your request to join was declined. If you think this is a mistake, contact the person who invited you.
        </p>
      </Shell>
    );
  }

  if (gate === "over" || meet.phase === "ended") {
    const endedForEveryone = gate === 'over' || meet.meeting?.status === 'ended';
    return (
      <Shell>
        <SuprahMeetLogo className="size-12" />
        <p className="text-lg font-medium">{endedForEveryone ? 'This meeting has ended' : meet.endedReason ? 'Connection interrupted' : 'You left the meeting'}</p>
        {(endedReason || meet.endedReason) && <p className="max-w-md text-sm text-emerald-200/60">{endedReason || meet.endedReason}</p>}
        <p className="text-sm text-emerald-200/60">Thanks for joining{name ? `, ${name.split(" ")[0]}` : ""}. You can close this tab.</p>
        {!endedForEveryone && <Button onClick={() => {
          setPrepared(false); joinedRef.current = false; setEndedReason(null); setGate('checking');
          void meet.reset().then(() => request(name, email));
        }}>Rejoin meeting</Button>}
      </Shell>
    );
  }

  if (meet.phase === "error") {
    return (
      <Shell>
        <SuprahMeetLogo className="size-12" />
        <p className="text-lg font-medium">Couldn&apos;t join this meeting</p>
        <p className="max-w-md text-sm text-emerald-200/60">{meet.error}</p>
        <Button onClick={() => {
          setPrepared(false); joinedRef.current = false;
          void meet.reset().then(() => setGate('form'));
        }}>Try again</Button>
      </Shell>
    );
  }

  /* ── In-meeting (compact room) ──────────────────────────────────────── */
  return (
    <div ref={setShellEl} data-meet-theme={meet.theme} style={{ background: themeCss(meet.theme) }} className="meet-room-shell relative flex h-dvh flex-col overflow-hidden text-emerald-50">
      {/* Remote audio — this page owns its own element (no provider here). */}
      <audio ref={meet.bindAudio} autoPlay playsInline className="pointer-events-none absolute h-px w-px opacity-0" />
      <MeetBackgroundHint />

      <header className="flex items-center gap-2 border-b border-emerald-400/15 bg-[#0a1410]/80 px-3 py-2.5 backdrop-blur">
        <SuprahMeetLogo className="size-7 shrink-0" />
        <span className="min-w-0 flex-1 truncate text-sm font-medium">{meet.meeting?.title ?? title ?? "Suprah Meet"}</span>
        <span className="shrink-0 rounded bg-sky-400/15 px-1.5 py-px text-[10px] font-medium text-sky-300">GUEST</span>
        <button
          type="button"
          title={fullscreen.active ? "Exit full screen" : "Full screen"}
          aria-label={fullscreen.active ? "Exit full screen" : "Full screen"}
          onClick={() => {
            void fullscreen.toggle().then((ok) => {
              if (!ok) setToast("Full screen isn’t available in this browser. The meeting already fills the page.");
            });
          }}
          className="grid size-8 shrink-0 place-items-center rounded-md border border-emerald-400/20 text-emerald-200/70 hover:border-emerald-400/50 hover:text-emerald-200">
          {fullscreen.active ? <Shrink className="size-4" /> : <Expand className="size-4" />}
        </button>
        <span className="shrink-0 text-xs text-emerald-200/50">{code}</span>
      </header>
      <MeetDealBanner context={meet.dealContext} />

      <main className="flex min-h-0 flex-1 flex-col gap-2 p-2 md:p-3">
        {meet.layout ? (
          <MeetPurposeStage
            layout={meet.layout}
            theme={meet.theme}
            people={people.map((p) => ({
              id: p.attendeeId,
              self: p.attendeeId === meet.selfAttendeeId,
              pinned: false,
              speaking: p.attendeeId === meet.activeSpeakerId,
              hasVideo: tilesByAttendee.has(p.attendeeId),
            }))}
            content={contentTile ? (
              <MeetSharedScreen tileId={contentTile.tileId} bind={meet.bindVideoTile} filmstrip={false} portalContainer={shellEl}>
                {null}
              </MeetSharedScreen>
            ) : null}
            renderPerson={(id) => {
              const person = people.find((p) => p.attendeeId === id);
              if (!person) return null;
              return (
                <GuestTile person={person} tile={tilesByAttendee.get(person.attendeeId)}
                  bind={meet.bindVideoTile} speaking={meet.activeSpeakerId === person.attendeeId}
                  isSelf={person.attendeeId === meet.selfAttendeeId} mirror={!meet.isBackCamera}
                  className="h-full min-h-0" />
              );
            }}
          />
        ) : contentTile ? (
          <MeetSharedScreen tileId={contentTile.tileId} bind={meet.bindVideoTile} portalContainer={shellEl}>
            {people.map((p) => (
              <GuestTile key={p.attendeeId} person={p} tile={tilesByAttendee.get(p.attendeeId)}
                bind={meet.bindVideoTile} speaking={meet.activeSpeakerId === p.attendeeId}
                isSelf={p.attendeeId === meet.selfAttendeeId} mirror={!meet.isBackCamera}
                className="h-24 w-40 shrink-0 md:h-auto md:w-full md:shrink" />
            ))}
          </MeetSharedScreen>
        ) : (
          <div className={cn("grid min-h-0 flex-1 auto-rows-fr gap-2 overflow-y-auto", gridCls(people.length))}>
            {people.map((p) => (
              <GuestTile key={p.attendeeId} person={p} tile={tilesByAttendee.get(p.attendeeId)}
                bind={meet.bindVideoTile} speaking={meet.activeSpeakerId === p.attendeeId}
                isSelf={p.attendeeId === meet.selfAttendeeId} mirror={!meet.isBackCamera} />
            ))}
            {people.length === 0 && (
              <div className="grid place-items-center text-sm text-emerald-200/60">
                {meet.phase === "joining" ? "Connecting…" : "Waiting for others…"}
              </div>
            )}
          </div>
        )}

        <MeetChatPeek message={latestChat} onOpen={() => { setPanel("chat"); meet.markChatRead(); }} />
        <div className="relative z-30 shrink-0">
        <MeetCaptionsPanel meet={meet} />
        <footer className="flex shrink-0 flex-wrap items-center justify-center gap-1.5 overflow-visible rounded-2xl border border-emerald-400/15 bg-[#0a1410]/80 p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur">
          <GuestCtl on={meet.micOn} onClick={() => void meet.toggleMic()}
            label={meet.micOn ? "Mute" : "Unmute"}
            iconOn={<Mic className="size-5" />} iconOff={<MicOff className="size-5" />} />
          <GuestCtl on={meet.camOn} onClick={() => void meet.toggleCam()} label="Camera"
            iconOn={<Video className="size-5" />} iconOff={<VideoOff className="size-5" />} />
          {meet.camOn && meet.videoDeviceCount > 1 && (
            <GuestCtl on onClick={() => void meet.switchCamera()} label="Flip camera"
              iconOn={<SwitchCamera className="size-5" />} iconOff={<SwitchCamera className="size-5" />} />
          )}
          <GuestCtl on={!meet.sharing} accent onClick={() => void meet.toggleShare()}
            label={meet.sharing ? "Stop share" : meet.shareSupported ? "Share screen" : "Present camera"}
            iconOn={<MonitorUp className="size-5" />} iconOff={<ScreenShareOff className="size-5" />} />
          <GuestCtl on={panel !== "chat"} accent onClick={() => setPanel(panel === "chat" ? "none" : "chat")}
            label="Chat" badge={panel !== "chat" && meet.chatUnread > 0 ? meet.chatUnread : undefined}
            iconOn={<MessageSquare className="size-5" />} iconOff={<MessageSquare className="size-5" />} />
          <GuestCtl on={panel !== "people"} accent onClick={() => setPanel(panel === "people" ? "none" : "people")}
            label="People" badge={people.length}
            iconOn={<Users className="size-5" />} iconOff={<Users className="size-5" />} />
          <div className="md:hidden">
            <GuestCtl on={!showMore} accent onClick={() => setShowMore((open) => !open)}
              label={showMore ? "Fewer controls" : "More controls"}
              iconOn={<MoreHorizontal className="size-5" />} iconOff={<MoreHorizontal className="size-5" />} />
          </div>
          <div className={cn(showMore ? "contents" : "hidden", "md:contents")}>
          <GuestCtl on={!meet.handRaised} accent onClick={meet.toggleHand}
            label={meet.handRaised ? "Lower hand" : "Raise hand"}
            iconOn={<Hand className="size-5" />} iconOff={<Hand className="size-5" />} />
          <div className="relative">
            <GuestCtl on onClick={() => { setShowReactions((open) => !open); setShowLayouts(false); setShowAudio(false); }}
              label="React" iconOn={<SmilePlus className="size-5" />} iconOff={<SmilePlus className="size-5" />} />
            {showReactions && (
              <div className="absolute bottom-full left-1/2 z-30 mb-2 flex -translate-x-1/2 gap-1 rounded-full border border-emerald-400/25 bg-[#142a21] p-1.5 shadow-xl">
                {guestReactions.map((emoji) => (
                  <button key={emoji} type="button" className="rounded-full p-1.5 text-xl transition-transform hover:scale-125"
                    onClick={() => { meet.sendReaction(emoji); setShowReactions(false); }}>{emoji}</button>
                ))}
              </div>
            )}
          </div>
          <MeetLayoutSwitcher
            open={showLayouts}
            layout={meet.layout}
            theme={meet.theme}
            onToggle={() => { setShowLayouts((open) => !open); setShowAudio(false); setShowReactions(false); }}
            onSelect={(layout) => { void meet.setRoomLayout(layout); setShowLayouts(false); }}
            onTheme={(theme) => { void meet.setRoomTheme(theme); }}
          />
          <MeetAudioMenu
            open={showAudio}
            audio={meet.roomAudio}
            noisePath={meet.noisePath}
            busy={meet.audioBusy}
            onToggle={() => { setShowAudio((open) => !open); setShowLayouts(false); setShowReactions(false); }}
            onChange={(patch) => { void meet.updateRoomAudio(patch); }}
          />
          <MeetCaptionsButton meet={meet} />
          </div>
          <Button variant="destructive" className="ml-1 h-11 shrink-0 rounded-xl px-4"
            onClick={() => void meet.leave()}>
            <PhoneOff className="mr-1.5 size-4" /> Leave
          </Button>
        </footer>
        </div>
      </main>

      {/* Chat / People overlay */}
      {panel !== "none" && (
        <div className="absolute inset-0 z-30 flex flex-col bg-[#0f1f19]/95 backdrop-blur md:left-auto md:w-80 md:border-l md:border-emerald-400/15">
          <div className="flex items-center border-b border-emerald-400/15 text-sm">
            <span className="flex-1 px-4 py-3 font-semibold capitalize text-emerald-300">
              {panel === "people" ? `People (${people.length})` : "Chat"}
            </span>
            <button onClick={() => setPanel("none")} className="grid w-12 place-items-center self-stretch text-emerald-200/60 hover:text-emerald-200">
              <X className="size-4" />
            </button>
          </div>
          <div className="flex-1 space-y-2 overflow-y-auto p-3">
            {panel === "chat" ? (
              <>
                {meet.chatMessages.length === 0 && (
                  <p className="pt-8 text-center text-xs text-emerald-200/50">Messages are visible to everyone in the call.</p>
                )}
                {meet.chatMessages.map((msg) => (
                  <div key={msg.id} className={cn("max-w-[85%] rounded-xl border px-3 py-2 text-sm",
                    msg.isSelf ? "ml-auto rounded-br-sm border-emerald-400/30 bg-emerald-400/10"
                               : "rounded-bl-sm border-emerald-400/15 bg-[#142a21]")}>
                    <p className="mb-0.5 text-[10px] text-emerald-200/60">{msg.isSelf ? "You" : msg.name}</p>
                    {msg.text}
                  </div>
                ))}
                <div ref={chatEndRef} />
              </>
            ) : (
              people.map((p) => (
                <div key={p.attendeeId} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm">
                  <GuestBubble name={p.name} avatar={p.avatar} />
                  <span className="min-w-0 flex-1 truncate">
                    {p.name}{p.attendeeId === meet.selfAttendeeId ? " (you)" : ""}
                  </span>
                  {p.isGuest && <span className="rounded bg-sky-400/15 px-1.5 py-px text-[9px] text-sky-300">Guest</span>}
                  {p.muted ? <MicOff className="size-3.5 text-rose-400" /> : <Mic className="size-3.5 text-emerald-400" />}
                </div>
              ))
            )}
          </div>
          {panel === "chat" && (
            <div className="flex gap-2 border-t border-emerald-400/15 p-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))]">
              <input value={chatDraft} onChange={(e) => setChatDraft(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && sendChat()} placeholder="Message everyone"
                className="min-w-0 flex-1 rounded-lg border border-emerald-400/15 bg-[#0a1410] px-3 py-2 text-sm text-emerald-50 placeholder:text-emerald-200/40 focus:border-emerald-400/40 focus:outline-none" />
              <Button size="icon" className="bg-emerald-600 hover:bg-emerald-500" onClick={sendChat} disabled={!chatDraft.trim()}>
                <Send className="size-4" />
              </Button>
            </div>
          )}
        </div>
      )}

      {toast && (
        <div role="status" aria-live="assertive" className="absolute bottom-24 left-1/2 z-40 w-max max-w-[90%] -translate-x-1/2 rounded-xl border border-emerald-400/30 bg-[#142a21] px-4 py-2 text-center text-sm">
          {toast}
        </div>
      )}
      <style jsx global>{`
        .meet-room-shell:fullscreen,
        .meet-room-shell:-webkit-full-screen {
          width: 100%;
          height: 100%;
          max-height: none;
          background: #071410;
        }
      `}</style>
    </div>
  );
}

/* ── Guest building blocks ──────────────────────────────────────────────── */
/** Centered full-page wrapper for the pre-meeting screens. Lives at module
 *  scope: defining it inside the page component gave it a NEW identity every
 *  render, so React remounted the whole form on each keystroke and the name
 *  input lost focus after every character. */
function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-[#071410] p-6 text-center text-emerald-50">
      {children}
    </div>
  );
}

function guestInitials(name: string) {
  return name.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase() || "?";
}

function GuestBubble({ name, avatar, size = "sm" }: { name: string; avatar?: string | null; size?: "sm" | "lg" }) {
  const [broken, setBroken] = React.useState(false);
  const cls = size === "lg"
    ? "size-[42%] max-h-28 max-w-28 min-h-12 min-w-12 text-lg ring-2 ring-emerald-400/30"
    : "size-9 text-xs ring-1 ring-emerald-400/20";
  const url = avatar ? resolveImageUrl(avatar) : "";
  return url && !broken ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt={name} onError={() => setBroken(true)} className={cn("rounded-full object-cover", cls)} />
  ) : (
    <span className={cn("grid place-items-center rounded-full bg-emerald-400/10 font-semibold text-emerald-300", cls)}>
      {guestInitials(name)}
    </span>
  );
}

function GuestTile({ person, tile, bind, speaking, isSelf, mirror, className }: {
  person: RosterEntry; tile?: TileInfo;
  bind: (tileId: number, el: HTMLVideoElement | null) => void;
  speaking: boolean; isSelf: boolean; mirror: boolean; className?: string;
}) {
  return (
    <div className={cn("relative min-h-24 overflow-hidden rounded-2xl border bg-[#0f1f19]",
      speaking ? "border-emerald-400 shadow-[0_0_20px_rgba(52,211,153,0.35)]" : "border-emerald-400/15", className)}>
      {tile ? (
        <video ref={(el) => bind(tile.tileId, el)} autoPlay playsInline muted={isSelf}
          className={cn("absolute inset-0 h-full w-full object-cover", isSelf && mirror && "-scale-x-100")} />
      ) : (
        <div className="absolute inset-0 grid place-items-center">
          <GuestBubble name={person.name} avatar={person.avatar} size="lg" />
        </div>
      )}
      {person.handRaised && (
        <span className="absolute right-2 top-2 grid size-7 place-items-center rounded-full border border-amber-400/40 bg-amber-500/20">
          <Hand className="size-3.5 text-amber-300" />
        </span>
      )}
      <div className="absolute bottom-1.5 left-1.5 z-20 flex max-w-[calc(100%-0.75rem)] items-center gap-1 rounded-full border border-white/20 bg-[#071410]/90 px-2 py-0.5 text-[11px] text-emerald-50 shadow-md backdrop-blur sm:bottom-2 sm:left-2 sm:px-2.5 sm:py-1 sm:text-xs">
        {person.muted ? <MicOff className="size-3 shrink-0 text-rose-400" /> : <Mic className="size-3 shrink-0 text-emerald-400" />}
        <span className="truncate">{person.name}{isSelf ? " (you)" : ""}</span>
        {person.isGuest && <span className="rounded bg-sky-400/20 px-1 text-[9px] font-medium text-sky-200">GUEST</span>}
      </div>
    </div>
  );
}

function GuestCtl({ on, onClick, label, iconOn, iconOff, accent, badge }: {
  on: boolean; onClick: () => void; label: string;
  iconOn: React.ReactNode; iconOff: React.ReactNode; accent?: boolean; badge?: number;
}) {
  return (
    <button onClick={onClick} title={label} aria-pressed={on}
      className={cn("relative grid h-11 w-12 shrink-0 place-items-center rounded-xl border transition-all hover:scale-105",
        on ? "border-emerald-400/15 bg-[#142a21] hover:bg-[#1a3529]"
           : accent ? "border-emerald-400/40 bg-emerald-400/15 text-emerald-300"
                    : "border-rose-400/40 bg-rose-500/15 text-rose-300")}>
      {on ? iconOn : iconOff}
      {badge !== undefined && badge > 0 && (
        <span className="absolute -right-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-emerald-500 px-1 text-[9px] font-bold text-[#071410]">
          {badge > 99 ? "99+" : badge}
        </span>
      )}
      <span className="sr-only">{label}</span>
    </button>
  );
}