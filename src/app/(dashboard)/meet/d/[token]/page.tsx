"use client";

/**
 * Customer join for a Deal Desk meeting link (/meet/d/:token).
 * GET the public preview, POST a name, then hand the guest pass to /meet/:code
 * which joins with POST /api/crm/meet/guest/:code/join. The pass skips the waiting room.
 */

import * as React from "react";
import { useParams } from "next/navigation";
import { CalendarClock, Hourglass } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SuprahMeetLogo } from "@/components/suprah-meet/SuprahMeetLogo";
import { MeetDealBanner } from "@/components/suprah-meet/MeetDealBanner";
import {
  previewDealLink, rememberDealPass, requestDealLink, type DealLinkPreview,
} from "@/lib/deal-meeting";

export default function DealMeetingLinkPage() {
  const params = useParams<{ token: string }>();
  const token = decodeURIComponent(String(params.token || ""));
  return <DealLinkJoin key={token} token={token} />;
}

function DealLinkJoin({ token }: { token: string }) {
  const [preview, setPreview] = React.useState<DealLinkPreview | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [name, setName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [phase, setPhase] = React.useState<"loading" | "form" | "waiting" | "ended" | "invalid">("loading");

  React.useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const next = await previewDealLink(token);
        if (cancelled) return;
        setPreview(next);
        setError(null);
        setPhase(next.ended ? "ended" : "form");
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "This meeting link is not valid or has been revoked.");
        setPhase("invalid");
      }
    };
    void load();
    return () => { cancelled = true; };
  }, [token]);

  const submit = async () => {
    const trimmed = name.trim();
    if (trimmed.length < 2) {
      setError("Please enter your name.");
      return;
    }
    if (email.trim() && !/^\S+@\S+\.\S+$/.test(email.trim())) {
      setError("That email doesn't look right — fix it or leave it empty.");
      return;
    }
    setError(null);
    setPhase("waiting");
    try {
      const admission = await requestDealLink(token, trimmed, email.trim());
      if (admission.ended) {
        setPreview((current) => current ? { ...current, ended: true, endedReason: admission.endedReason ?? null, title: admission.title } : current);
        setPhase("ended");
        return;
      }
      if (!admission.guestToken || !admission.code) throw new Error("Could not join this meeting.");
      rememberDealPass(admission.code, admission.guestToken, token, trimmed);
      if (admission.deal) setPreview((current) => current ? { ...current, deal: admission.deal, live: admission.live, title: admission.title } : current);
      if (!admission.live) {
        setPhase("waiting");
        return;
      }
      window.location.assign(`/meet/${encodeURIComponent(admission.code)}?from=deal`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not join this meeting.");
      setPhase("form");
    }
  };

  React.useEffect(() => {
    if (phase !== "waiting") return;
    let cancelled = false;
    const poll = async () => {
      try {
        const next = await previewDealLink(token);
        if (cancelled) return;
        setPreview(next);
        if (next.ended) {
          setPhase("ended");
          return;
        }
        if (next.live && next.code) {
          window.location.assign(`/meet/${encodeURIComponent(next.code)}?from=deal`);
        }
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "This meeting link is no longer valid.");
        setPhase("invalid");
      }
    };
    const timer = window.setInterval(() => { void poll(); }, 3000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [phase, token]);

  return (
    <div className="flex min-h-dvh flex-col bg-[#071410] text-emerald-50">
      {preview?.deal && <MeetDealBanner context={preview.deal} />}
      <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
        <SuprahMeetLogo className="size-14" />
        {phase === "loading" && <p className="text-sm text-emerald-200/60">Opening your meeting link…</p>}
        {phase === "invalid" && (
          <>
            <h1 className="text-xl font-semibold">This link isn’t available</h1>
            <p className="max-w-sm text-sm text-emerald-200/60">{error || "This meeting link is not valid or has been revoked."}</p>
          </>
        )}
        {phase === "ended" && (
          <>
            <h1 className="text-xl font-semibold">This meeting has ended</h1>
            <p className="max-w-sm text-sm text-emerald-200/60">{preview?.endedReason || preview?.title || "Thanks for joining."}</p>
          </>
        )}
        {phase === "form" && preview && (
          <>
            <h1 className="text-xl font-semibold">Join your deal meeting</h1>
            <p className="max-w-sm text-sm text-emerald-200/60">
              {preview.hostName} invited you to <span className="font-medium text-emerald-200">{preview.title}</span>.
              No account needed.
            </p>
            <div className="w-full max-w-sm space-y-2.5 text-left">
              <label className="block">
                <span className="mb-1 block text-xs text-emerald-200/60">Your name *</span>
                <input value={name} onChange={(event) => setName(event.target.value)} maxLength={60}
                  onKeyDown={(event) => event.key === "Enter" && void submit()}
                  className="w-full rounded-xl border border-emerald-400/20 bg-[#0f1f19] px-3 py-2.5 text-sm placeholder:text-emerald-200/30 focus:border-emerald-400/50 focus:outline-none" />
              </label>
              <label className="block">
                <span className="mb-1 block text-xs text-emerald-200/60">Email <span className="text-emerald-200/40">(optional)</span></span>
                <input value={email} onChange={(event) => setEmail(event.target.value)} maxLength={120} type="email"
                  className="w-full rounded-xl border border-emerald-400/20 bg-[#0f1f19] px-3 py-2.5 text-sm placeholder:text-emerald-200/30 focus:border-emerald-400/50 focus:outline-none" />
              </label>
              {error && <p className="text-xs text-rose-400">{error}</p>}
              <Button className="w-full bg-emerald-600 hover:bg-emerald-500" onClick={() => void submit()}>Ask to join</Button>
            </div>
          </>
        )}
        {phase === "waiting" && (
          <div className="w-full max-w-lg rounded-3xl border border-emerald-400/20 bg-[#0a1410]/90 p-6">
            <div className="mx-auto grid size-16 place-items-center rounded-2xl bg-emerald-500/10">
              {preview?.live ? <Hourglass className="size-8 animate-pulse text-emerald-400" /> : <CalendarClock className="size-8 text-emerald-400" />}
            </div>
            <h1 className="mt-4 text-xl font-semibold">Waiting for {preview?.hostName || "your sales team"}</h1>
            <p className="mt-1 text-sm text-emerald-100/60">{preview?.title}</p>
            <p className="mt-4 text-xs text-emerald-100/50">You’ll join automatically when they’re in the room. Keep this page open.</p>
            {error && <p className="mt-3 text-xs text-amber-300">{error}</p>}
          </div>
        )}
      </div>
    </div>
  );
}
