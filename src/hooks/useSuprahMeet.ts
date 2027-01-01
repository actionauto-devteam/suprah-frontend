"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  BackgroundBlurVideoFrameProcessor, BackgroundReplacementVideoFrameProcessor,
  ConsoleLogger, DefaultActiveSpeakerPolicy, DefaultDeviceController,
  DefaultEventController, DefaultMeetingSession, DefaultVideoTransformDevice,
  LogLevel, MeetingSessionConfiguration, MeetingSessionStatusCode,
  NoOpEventReporter,
  type DataMessage, type MeetingSessionStatus, type VideoTileState, type TranscriptEvent,
} from "amazon-chime-sdk-js";
import { apiClient } from "@/lib/api-client";
import {
  DEFAULT_ROOM_AUDIO, meetingAudioGraphNeedsRebuild, openRoomMicrophone, parseRoomAudio,
  type ClientAudioPolicy, type MicPath, type RoomAudioFlags,
} from "@/lib/meet-audio";
import { parseDealContext, type PublicDealContext, type TeamDealContext } from "@/lib/deal-meeting-context";
import {
  changeStamp, isMeetLayout, isMeetTheme, readUpdatedBy, roomChangeNotice, shouldApplyRoomRevision,
  type MeetLayout, type MeetTheme, type RoomSnapshot,
} from "@/lib/meet-purpose";
import { postMeetAudio, postMeetHand, postMeetLayout, postMeetReaction, watchMeeting } from "@/lib/meet-sync";
import { forgetRecentMeet, rememberRecentMeet } from "@/lib/meet-recent";
import { meetSounds } from "@/lib/meet-sounds";
import {
  applySharedCaption, createSpeechCaptionController, parseCaptionSignal, speechRecognitionConstructor,
  updateCaptionLines, type CaptionBlocker, type CaptionLine, type CaptionStatus, type SpeechCaptionController,
} from '@/lib/meet-captions';
import {
  recoverMeetingPlayback, restoreUnmutedLocalAudio, startMeetingBackgroundAudio, stopMeetingBackgroundAudio,
} from "@/lib/meet-background-audio";

export interface MeetParticipantInfo {
  crmUserId: string;               // "guest:<id>" for external guests
  fullName: string;
  avatar?: string | null;
  role: "host" | "participant";
  isGuest?: boolean;
}
export interface RosterEntry {
  attendeeId: string;
  crmUserId: string;               // "guest:<id>" for external guests
  name: string;
  avatar?: string | null;
  muted: boolean;
  handRaised: boolean;
  isGuest?: boolean;
  /** Local first-seen time, used only for stable client-side tile ordering. */
  joinedAt?: number;
}
export interface TileInfo { tileId: number; attendeeId: string; isLocal: boolean; isContent: boolean; }
export interface ReactionEvent { id: string; emoji: string; name: string; }
export interface ChatMessage { id: string; name: string; text: string; at: number; isSelf: boolean; }
export interface MeetingInfo {
  _id: string; code: string; title: string;
  status: "scheduled" | "live" | "ended";
  endedReason?: string | null;
  startedAt?: string | null;       // first moment host + another attendee were present
  timer?: { elapsedMs: number; running: boolean; activeSince?: string | null; hostPresent?: boolean; scheduledOpen?: boolean };
  participants: MeetParticipantInfo[];
  recording: { status: string };
  captionsEnabled?: boolean;
  captionLanguage?: string;
}

export interface MeetJoinOptions {
  /** Guest passes use the public meeting endpoints. */
  token?: string;
  /** Choices made in the pre-join device check. Both default to off. */
  startMic?: boolean;
  startCam?: boolean;
}

type Phase = "idle" | "joining" | "in" | "ended" | "error";

const DATA_TOPIC = "suprah-meet";
const CHAT_TOPIC = "meet-chat";
/* ── Virtual background scenes ──────────────────────────────────────────────
 * Drawn on a canvas at runtime (no image assets to host or load). The same
 * scenes power personal backgrounds AND Together Mode, where every camera is
 * replaced with the identical room so the grid reads as one shared space. */
export type MeetSceneKey = "showroom" | "office" | "skyline" | "midnight";
export type MeetBackground = "none" | "blur" | MeetSceneKey;

export const MEET_SCENES: { key: MeetSceneKey; label: string; css: string }[] = [
  { key: "showroom", label: "Emerald showroom", css: "linear-gradient(160deg,#071410 0%,#0d2b1f 55%,#134034 100%)" },
  { key: "office",   label: "Night office",     css: "linear-gradient(160deg,#0b1220 0%,#16213a 60%,#1f2c4d 100%)" },
  { key: "skyline",  label: "Dusk skyline",     css: "linear-gradient(180deg,#0b1026 0%,#25204d 55%,#5a2a53 100%)" },
  { key: "midnight", label: "Midnight",         css: "linear-gradient(160deg,#04060c 0%,#0a0f1d 100%)" },
];
const isSceneKey = (v: unknown): v is MeetSceneKey => MEET_SCENES.some((s) => s.key === v);

const sceneCache = new Map<MeetSceneKey, Blob>();
async function sceneBlob(key: MeetSceneKey): Promise<Blob> {
  const hit = sceneCache.get(key);
  if (hit) return hit;
  const canvas = document.createElement("canvas");
  canvas.width = 1280; canvas.height = 720;
  const ctx = canvas.getContext("2d")!;
  const stops: Record<MeetSceneKey, [string, string, string]> = {
    showroom: ["#071410", "#0d2b1f", "#134034"],
    office:   ["#0b1220", "#16213a", "#1f2c4d"],
    skyline:  ["#0b1026", "#25204d", "#5a2a53"],
    midnight: ["#04060c", "#0a0f1d", "#0a0f1d"],
  };
  const [a, b, c] = stops[key];
  const g = ctx.createLinearGradient(0, 0, 320, 720);
  g.addColorStop(0, a); g.addColorStop(0.55, b); g.addColorStop(1, c);
  ctx.fillStyle = g; ctx.fillRect(0, 0, 1280, 720);
  if (key === "showroom") {          // faint digital grid, matches the room UI
    ctx.strokeStyle = "rgba(16,185,129,0.10)"; ctx.lineWidth = 1;
    for (let x = 0; x <= 1280; x += 64) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 720); ctx.stroke(); }
    for (let y = 0; y <= 720; y += 64) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(1280, y); ctx.stroke(); }
  } else if (key === "skyline") {    // blocky building silhouettes on the horizon
    ctx.fillStyle = "rgba(5,8,20,0.9)";
    for (let x = 0; x < 1280; x += 90) {
      const h = 140 + ((x * 37) % 160);
      ctx.fillRect(x, 720 - h, 70, h);
    }
  } else if (key === "midnight") {   // sparse stars
    ctx.fillStyle = "rgba(255,255,255,0.5)";
    for (let i = 0; i < 90; i++) {
      const x = (i * 137.5) % 1280, y = (i * 89.7) % 500;
      ctx.fillRect(x, y, (i % 3) === 0 ? 2 : 1, (i % 3) === 0 ? 2 : 1);
    }
  } else {                           // office window panes
    ctx.fillStyle = "rgba(120,160,255,0.06)";
    for (let x = 120; x < 1200; x += 260) ctx.fillRect(x, 90, 180, 380);
  }
  // gentle vignette so faces pop
  const v = ctx.createRadialGradient(640, 330, 240, 640, 360, 900);
  v.addColorStop(0, "rgba(0,0,0,0)"); v.addColorStop(1, "rgba(0,0,0,0.45)");
  ctx.fillStyle = v; ctx.fillRect(0, 0, 1280, 720);
  const blob = await new Promise<Blob>((res, rej) =>
    canvas.toBlob((bl) => (bl ? res(bl) : rej(new Error("scene render failed"))), "image/jpeg", 0.9));
  sceneCache.set(key, blob);
  return blob;
}

/** ExternalUserId is "crmUserId#session" (see joinMeeting on the backend). */
const crmIdFrom = (externalUserId?: string) => (externalUserId || "").split("#")[0];

export function useSuprahMeet(options: { probeBackgrounds?: boolean } = {}) {
  // Background blur/replacement support creates blob: worker and image URLs.
  // Only probe when a meeting surface is actually open — doing it from the
  // dashboard shell runs on every post-login page and can hand the main tab
  // a blob URL.
  const probeBackgrounds = options.probeBackgrounds === true;
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState<string | null>(null);
  const [endedReason, setEndedReason] = useState<string | null>(null);
  const [meeting, setMeeting] = useState<MeetingInfo | null>(null);
  const [canControl, setCanControl] = useState(false);
  const [canEndForAll, setCanEndForAll] = useState(false);
  const [selfAttendeeId, setSelfAttendeeId] = useState("");

  const [roster, setRoster] = useState<Record<string, RosterEntry>>({});
  const [tiles, setTiles] = useState<Record<number, TileInfo>>({});
  const [activeSpeakerId, setActiveSpeakerId] = useState("");

  const [micOn, setMicOn] = useState(false);
  const [camOn, setCamOn] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [handRaised, setHandRaised] = useState(false);
  const [recording, setRecording] = useState(false);
  const [reactions, setReactions] = useState<ReactionEvent[]>([]);

  // Non-fatal problems (e.g. recording failed on AWS) — shown as a toast.
  const [notice, setNotice] = useState<string | null>(null);

  // Virtual backgrounds + Together Mode
  const [background, setBackgroundState] = useState<MeetBackground>("none");
  const [backgroundsSupported, setBackgroundsSupported] = useState(false);
  const [togetherScene, setTogetherSceneState] = useState<MeetSceneKey | null>(null);
  const [layout, setLayout] = useState<MeetLayout>("conference");
  const [theme, setTheme] = useState<MeetTheme>("default");
  const [dealContext, setDealContext] = useState<TeamDealContext | PublicDealContext | null>(null);
  const [roomAudio, setRoomAudio] = useState<RoomAudioFlags>(DEFAULT_ROOM_AUDIO);
  const [noisePath, setNoisePath] = useState<MicPath>("browser");
  const [audioBusy, setAudioBusy] = useState(false);
  const clearNotice = useCallback(() => setNotice(null), []);

  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatUnread, setChatUnread] = useState(0);
  const [videoDeviceCount, setVideoDeviceCount] = useState(0);
  const [captionsVisible, setCaptionsVisible] = useState(false);
  const [captionStatus, setCaptionStatus] = useState<CaptionStatus>('off');
  const [captionLanguage, setCaptionLanguage] = useState('en-US');
  const [captionBusy, setCaptionBusy] = useState(false);
  const [captionLines, setCaptionLines] = useState<CaptionLine[]>([]);
  const [captionBlocker, setCaptionBlocker] = useState<CaptionBlocker | null>(null);
  const captionCleanupRef = useRef<(() => void) | null>(null);
  const captionEventTimeRef = useRef(0);
  const captionOperationRef = useRef(false);
  const speechCtlRef = useRef<SpeechCaptionController | null>(null);
  const remoteCaptionWantRef = useRef<Map<string, number>>(new Map());
  const chimeLiveRef = useRef(false);
  const captionBlockedRef = useRef<CaptionBlocker | null>(null);
  const captionsVisibleRef = useRef(false);
  const micOnRef = useRef(false);
  const phaseRef = useRef<Phase>("idle");
  const lastPartialBroadcastRef = useRef(0);
  const announcedContributeRef = useRef(false);
  const syncCaptionsRef = useRef<(userGesture?: boolean) => void>(() => {});
  const captionRetryTimerRef = useRef<number | null>(null);
  const captionGestureDisarmRef = useRef<(() => void) | null>(null);
  function clearCaptionRecovery() {
    if (captionRetryTimerRef.current !== null && typeof window !== "undefined") {
      window.clearTimeout(captionRetryTimerRef.current);
    }
    captionRetryTimerRef.current = null;
    captionGestureDisarmRef.current?.();
    captionGestureDisarmRef.current = null;
  }
  micOnRef.current = micOn;
  captionsVisibleRef.current = captionsVisible;
  phaseRef.current = phase;
  useEffect(() => {
    if (phase !== 'in' || captionStatus !== 'starting') return;
    const timeout = setTimeout(() => setCaptionStatus((status) => status === 'starting' ? 'failed' : status), 20_000);
    return () => clearTimeout(timeout);
  }, [phase, captionStatus]);

  useEffect(() => {
    if (phase !== 'in') return;
    const timer = setInterval(() => {
      const cutoff = Date.now() - 12_000;
      setCaptionLines((lines) => lines.some((line) => line.updatedAt < cutoff)
        ? lines.filter((line) => line.updatedAt >= cutoff) : lines);
    }, 1_000);
    return () => clearInterval(timer);
  }, [phase]);

  const sessionRef = useRef<DefaultMeetingSession | null>(null);
  const joinAttemptRef = useRef(0);
  const teardownPendingRef = useRef<Promise<void> | null>(null);
  const resetPendingRef = useRef<Promise<void> | null>(null);
  const namesRef = useRef<Map<string, MeetParticipantInfo>>(new Map());
  const selfNameRef = useRef("You");
  const selfCrmIdRef = useRef("");
  const codeRef = useRef("");
  const selfAttendeeIdRef = useRef("");
  const leftIntentionallyRef = useRef(false);
  const presencePendingRef = useRef<Promise<void> | null>(null);
  const videoDevicesRef = useRef<{ deviceId: string; label: string }[]>([]);
  const camIndexRef = useRef(0);
  const joinedAtRef = useRef(0);
  const backgroundRef = useRef<MeetBackground>("none");
  const togetherRef = useRef<MeetSceneKey | null>(null);
  const togetherOwnerRef = useRef(false);        // did WE turn Together Mode on?
  const transformRef = useRef<DefaultVideoTransformDevice | null>(null);
  const applyTogetherRef = useRef<(scene: MeetSceneKey | null) => void>(() => {});
  // The hidden <audio> element (mounted in MeetSessionProvider). It mounts
  // BEFORE any meeting exists, so we remember it here and bind it during
  // join() — binding at mount time would hit a null session and remote audio
  // would never play.
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const audioPolicyRef = useRef<ClientAudioPolicy>(DEFAULT_ROOM_AUDIO.clientAudio);
  const micStopRef = useRef<(() => void) | null>(null);
  const seenReactionsRef = useRef<Set<string>>(new Set());
  const layoutRef = useRef<MeetLayout>("conference");
  const themeRef = useRef<MeetTheme>("default");
  const roomAudioRef = useRef<RoomAudioFlags>(DEFAULT_ROOM_AUDIO);
  const announcedLayoutRef = useRef("conference|default");
  const announcedAudioRef = useRef("1|1|1");
  const appliedLayoutStampRef = useRef<number | null>(null);
  const pendingLayoutRef = useRef<{ seq: number; layout: MeetLayout; theme: MeetTheme; baseline: number | null } | null>(null);
  const roomSeededRef = useRef(false);
  const localRoomChangeRef = useRef<"layout" | "audio" | null>(null);
  const localRoomChangeSeqRef = useRef(0);
  layoutRef.current = layout;
  themeRef.current = theme;
  roomAudioRef.current = roomAudio;
  audioPolicyRef.current = roomAudio.clientAudio;
  // External-guest mode: set when join() is given a guest pass. All backend
  // calls then use the public /guest endpoints with this bearer token.
  const guestTokenRef = useRef<string | null>(null);
  // Screen-share hardening (mobile): wake lock while sharing + hard end
  // detection so remote tiles never freeze on a dead share.
  const wakeLockRef = useRef<any>(null);
  const sharingRef = useRef(false);
  const contentStreamRef = useRef<MediaStream | null>(null);
  // Whether a microphone input was ever successfully started. When mic access
  // is blocked, we JOIN ANYWAY (listen-only) instead of failing the whole
  // meeting with Chime's "Error fetching device." — and the mic button then
  // retries acquisition once the user unblocks it.
  const micStartedRef = useRef(false);
  const micDeviceRef = useRef("");
  const micTogglePendingRef = useRef(false);
  const applyRoomSyncRef = useRef<(payload: unknown) => void>(() => {});

  const av = () => sessionRef.current?.audioVideo ?? null;

  const pushReaction = useCallback((emoji: string, name: string) => {
    const id = `${Date.now()}-${Math.random()}`;
    setReactions((r) => [...r.slice(-11), { id, emoji, name }]);
    setTimeout(() => setReactions((r) => r.filter((x) => x.id !== id)), 3600);
  }, []);

  const refreshNames = useCallback(async () => {
    if (!codeRef.current || leftIntentionallyRef.current) return;
    if (presencePendingRef.current) return presencePendingRef.current;
    const pending = (async () => {
      const session = sessionRef.current;
      const currentCode = codeRef.current;
      try {
      const attendeeId = selfAttendeeIdRef.current;
      const res = guestTokenRef.current
        ? attendeeId
          ? await apiClient.post(`/api/crm/meet/guest/${codeRef.current}/heartbeat`, { attendeeId },
              { headers: { Authorization: `Bearer ${guestTokenRef.current}` }, timeout: 5000 })
          : await apiClient.get(`/api/crm/meet/guest/${codeRef.current}/roster`,
              { headers: { Authorization: `Bearer ${guestTokenRef.current}` }, timeout: 5000 })
        : attendeeId
          ? await apiClient.post(`/api/crm/meet/meetings/${codeRef.current}/heartbeat`, { attendeeId }, { timeout: 5000 })
          : await apiClient.get(`/api/crm/meet/meetings/${codeRef.current}`, { timeout: 5000 });
      if (sessionRef.current !== session || codeRef.current !== currentCode || leftIntentionallyRef.current) return;
      const info = res.data?.data;
      if (info?.status === 'ended') {
        setMeeting(current => current ? { ...current, status: 'ended' } : current);
        setEndedReason(info.endedReason || 'This meeting has ended.');
        forgetRecentMeet(currentCode);
        setPhase('ended');
        return;
      }
      const list: MeetParticipantInfo[] = info?.participants ?? [];
      if (info?.timer) {
        setMeeting((current) => current ? {
          ...current,
          startedAt: info.startedAt ?? current.startedAt,
          timer: info.timer,
        } : current);
      }
      list.forEach((p) => namesRef.current.set(p.crmUserId, p));
      applyRoomSyncRef.current(info);
      setRoster((r) => {
        const next = { ...r };
        Object.values(next).forEach((entry) => {
          const known = namesRef.current.get(entry.crmUserId);
          if (known) {
            entry.name = known.fullName;
            entry.avatar = known.avatar ?? entry.avatar;
          }
        });
        return next;
      });
      } catch (error: unknown) {
        const failure = error as { response?: { status?: number; data?: { message?: string } } };
        if (!leftIntentionallyRef.current && sessionRef.current === session && codeRef.current === currentCode) {
          const status = failure.response?.status;
          const message = failure.response?.data?.message || "";
          if (status === 410) {
            setMeeting(current => current ? { ...current, status: 'ended' } : current);
            setEndedReason(message || 'This meeting has ended.');
            forgetRecentMeet(codeRef.current);
            setPhase('ended');
          } else if (status === 403 && /no longer valid/i.test(message)) {
            setEndedReason(message || 'This meeting link is no longer valid.');
            setPhase('ended');
          }
        }
      }
    })();
    presencePendingRef.current = pending;
    try { await pending; } finally {
      if (presencePendingRef.current === pending) presencePendingRef.current = null;
    }
  }, []);

  // Refresh the server-side device lease so a closed tab or lost network is
  // removed automatically without treating another device as disconnected.
  useEffect(() => {
    if (phase !== 'in') return;
    void refreshNames();
    const timer = window.setInterval(() => { void refreshNames(); }, 15_000);
    return () => window.clearInterval(timer);
  }, [phase, refreshNames]);

  /** Apply the room's clientAudio policy to the open microphone. Does not rejoin. */
  const upgradeMicrophone = useCallback(async (deviceId?: string, options?: { allowRawFallback?: boolean }) => {
    const audioVideo = av();
    const id = deviceId || micDeviceRef.current;
    if (!audioVideo || !id || !micStartedRef.current) return;
    micDeviceRef.current = id;
    const allowRawFallback = options?.allowRawFallback !== false;
    try {
      const prepared = await openRoomMicrophone(id, audioPolicyRef.current);
      if (av() !== audioVideo || !micStartedRef.current) {
        prepared.stop();
        return;
      }
      micStopRef.current?.();
      micStopRef.current = prepared.stop;
      try {
        await audioVideo.startAudioInput(prepared.device as never);
      } catch {
        prepared.stop();
        micStopRef.current = null;
        if (!allowRawFallback) {
          setNotice("Noise cancellation could not restart. Unmute again to retry.");
          return;
        }
        await audioVideo.startAudioInput(id);
        if (av() !== audioVideo) return;
        setNoisePath("off");
        return;
      }
      if (av() !== audioVideo) return;
      setNoisePath(prepared.path);
    } catch {
      if (av() !== audioVideo) return;
      if (!allowRawFallback) {
        setNotice("Noise cancellation could not restart. Unmute again to retry.");
        return;
      }
      try {
        await audioVideo.startAudioInput(id);
        setNoisePath("off");
      } catch {
        setNoisePath(audioPolicyRef.current.noiseSuppression ? "browser" : "off");
      }
    }
  }, []);

  const applyRoomSync = useCallback((payload: unknown) => {
    if (!payload || typeof payload !== "object") return;
    const raw = payload as Record<string, unknown>;
    const experience = (raw.experience && typeof raw.experience === "object" ? raw.experience : raw) as {
      layout?: unknown; theme?: unknown; updatedAt?: unknown; updatedBy?: unknown;
    };
    let nextLayout = layoutRef.current;
    let nextTheme = themeRef.current;
    const hasLayout = isMeetLayout(experience.layout) || isMeetTheme(experience.theme);
    const layoutStamp = changeStamp(experience.updatedAt) ?? (typeof raw.layout === "string" ? changeStamp(raw.updatedAt) : null);
    const pendingLayout = pendingLayoutRef.current;
    const matchesPending = !!pendingLayout
      && (!isMeetLayout(experience.layout) || experience.layout === pendingLayout.layout)
      && (!isMeetTheme(experience.theme) || experience.theme === pendingLayout.theme);
    const acceptLayout = hasLayout && shouldApplyRoomRevision(
      layoutStamp,
      appliedLayoutStampRef.current,
      pendingLayout ? pendingLayout.baseline : null,
      matchesPending,
    );
    if (acceptLayout) {
      if (isMeetLayout(experience.layout)) {
        nextLayout = experience.layout;
        layoutRef.current = experience.layout;
        setLayout(experience.layout);
      }
      if (isMeetTheme(experience.theme)) {
        nextTheme = experience.theme;
        themeRef.current = experience.theme;
        setTheme(experience.theme);
      }
      if (layoutStamp != null) {
        appliedLayoutStampRef.current = appliedLayoutStampRef.current == null
          ? layoutStamp
          : Math.max(appliedLayoutStampRef.current, layoutStamp);
      } else if (matchesPending && pendingLayout?.baseline != null) {
        appliedLayoutStampRef.current = Math.max(appliedLayoutStampRef.current ?? 0, pendingLayout.baseline + 1);
      }
    }
    const snapshotStale = hasLayout && !acceptLayout;
    const audioSource = raw.clientAudio ? raw : raw.audio;
    const parsed = snapshotStale ? null : parseRoomAudio(audioSource);
    let nextAudio = roomAudioRef.current;
    if (parsed) {
      nextAudio = parsed;
      const changed = JSON.stringify(parsed.clientAudio) !== JSON.stringify(audioPolicyRef.current);
      audioPolicyRef.current = parsed.clientAudio;
      roomAudioRef.current = parsed;
      setRoomAudio(parsed);
      if (changed && micStartedRef.current) void upgradeMicrophone();
    }
    const layoutKey = hasLayout && !acceptLayout ? announcedLayoutRef.current : `${nextLayout}|${nextTheme}`;
    const audioKey = `${Number(nextAudio.noiseCancellation)}|${Number(nextAudio.volumeLeveling)}|${Number(nextAudio.echoReduction)}`;
    if (!roomSeededRef.current) {
      roomSeededRef.current = true;
      announcedLayoutRef.current = layoutKey;
      announcedAudioRef.current = audioKey;
    } else if (announcedLayoutRef.current !== layoutKey || announcedAudioRef.current !== audioKey) {
      const [fromLayout = "conference", fromTheme = "default"] = announcedLayoutRef.current.split("|");
      const [fromNoise = "1", fromLevel = "1", fromEcho = "1"] = announcedAudioRef.current.split("|");
      const from: RoomSnapshot = {
        layout: fromLayout,
        theme: fromTheme,
        noiseCancellation: fromNoise === "1",
        volumeLeveling: fromLevel === "1",
        echoReduction: fromEcho === "1",
      };
      const layoutMoved = announcedLayoutRef.current !== layoutKey;
      const audioMoved = announcedAudioRef.current !== audioKey;
      const audioRecord = raw.audio && typeof raw.audio === "object" ? raw.audio as Record<string, unknown> : null;
      const audioStamp = changeStamp(audioRecord?.updatedAt)
        ?? ((raw.noiseCancellation !== undefined || raw.clientAudio) ? changeStamp(raw.updatedAt) : null);
      const fresh = (stamp: number | null) => stamp == null || Date.now() - stamp < 20_000;
      const tellLayout = layoutMoved && fresh(layoutStamp);
      const tellAudio = audioMoved && fresh(audioStamp);
      const actor = readUpdatedBy(raw, tellLayout ? "layout" : "audio");
      const initiated = (tellLayout && localRoomChangeRef.current === "layout")
        || (tellAudio && localRoomChangeRef.current === "audio");
      const name = actor?.name || (initiated ? selfNameRef.current : "") || "Someone";
      const to: RoomSnapshot = {
        layout: tellLayout ? nextLayout : from.layout,
        theme: tellLayout ? nextTheme : from.theme,
        noiseCancellation: tellAudio ? nextAudio.noiseCancellation : from.noiseCancellation,
        volumeLeveling: tellAudio ? nextAudio.volumeLeveling : from.volumeLeveling,
        echoReduction: tellAudio ? nextAudio.echoReduction : from.echoReduction,
      };
      announcedLayoutRef.current = layoutKey;
      announcedAudioRef.current = audioKey;
      const message = (tellLayout || tellAudio) ? roomChangeNotice({ name, from, to }) : null;
      if (message) setNotice(message);
    }
    if ("deal" in raw) setDealContext(parseDealContext(raw.deal));
    const hands = Array.isArray(raw.hands) ? raw.hands as { participantId?: string; raised?: boolean }[] : null;
    if (hands) {
      const raised = new Set(hands.filter((hand) => hand.raised !== false).map((hand) => hand.participantId));
      setRoster((roster) => {
        let changed = false;
        const next = { ...roster };
        for (const [attendeeId, entry] of Object.entries(next)) {
          const up = raised.has(entry.crmUserId);
          if (entry.handRaised !== up) {
            next[attendeeId] = { ...entry, handRaised: up };
            changed = true;
          }
        }
        return changed ? next : roster;
      });
      if (selfCrmIdRef.current) setHandRaised(raised.has(selfCrmIdRef.current));
    }
    if (Array.isArray(raw.reactions)) {
      for (const reaction of raw.reactions as { id?: string; emoji?: string; name?: string }[]) {
        if (!reaction?.emoji) continue;
        if (reaction.id && seenReactionsRef.current.has(reaction.id)) continue;
        if (reaction.id) seenReactionsRef.current.add(reaction.id);
        pushReaction(reaction.emoji, reaction.name || "");
      }
    }
  }, [pushReaction, upgradeMicrophone]);
  applyRoomSyncRef.current = applyRoomSync;

  const join = useCallback(async (code: string, options?: MeetJoinOptions) => {
    const attempt = ++joinAttemptRef.current;
    const currentCode = code.trim().toUpperCase();
    const token = options?.token ?? null;
    const isCurrent = () => joinAttemptRef.current === attempt && !leftIntentionallyRef.current;
    leftIntentionallyRef.current = false;
    setPhase("joining");
    setMicOn(false);
    setCanEndForAll(false);
    captionCleanupRef.current?.();
    captionCleanupRef.current = null;
    captionEventTimeRef.current = 0;
    try { speechCtlRef.current?.stop(); } catch { /* already stopped */ }
    clearCaptionRecovery();
    remoteCaptionWantRef.current.clear();
    chimeLiveRef.current = false;
    captionBlockedRef.current = null;
    announcedContributeRef.current = false;
    lastPartialBroadcastRef.current = 0;
    setCaptionLines([]);
    setCaptionsVisible(false);
    captionsVisibleRef.current = false;
    setCaptionBlocker(null);
    setCaptionStatus('off');
    setError(null);
    setEndedReason(null);
    codeRef.current = currentCode;
    guestTokenRef.current = token;
    layoutRef.current = "conference";
    themeRef.current = "default";
    roomSeededRef.current = false;
    appliedLayoutStampRef.current = null;
    pendingLayoutRef.current = null;
    setLayout("conference");
    setTheme("default");
    setDealContext(null);
    try {
      const res = guestTokenRef.current
        ? await apiClient.post(`/api/crm/meet/guest/${codeRef.current}/join`, {},
            { headers: { Authorization: `Bearer ${guestTokenRef.current}` } })
        : await apiClient.post(`/api/crm/meet/meetings/${codeRef.current}/join`);
      const data = res.data?.data;
      if (!isCurrent()) {
        // A cancelled join can finish after another room has been selected.
        // Release only the attendee created by that old request.
        const leaveUrl = token ? `/api/crm/meet/guest/${currentCode}/leave` : `/api/crm/meet/meetings/${currentCode}/leave`;
        void apiClient.post(leaveUrl, { attendeeId: data?.chime?.Attendee?.AttendeeId },
          token ? { headers: { Authorization: `Bearer ${token}` }, timeout: 5000 } : { timeout: 5000 }).catch(() => {});
        return;
      }
      const meetingInfo: MeetingInfo = data.meeting;
      setMeeting(meetingInfo);
      applyRoomSyncRef.current(meetingInfo);
      setCanControl(Boolean(data.self?.canControl));
      setCanEndForAll(!guestTokenRef.current && data.self?.canEndForAll === true);
      setCaptionLanguage(meetingInfo.captionLanguage || 'en-US');
      setCaptionStatus(meetingInfo.captionsEnabled ? 'starting' : 'off');
      selfNameRef.current = data.self?.fullName || "You";
      selfCrmIdRef.current = data.self?.crmUserId || "";
      meetingInfo.participants.forEach((p) => namesRef.current.set(p.crmUserId, p));
      setRecording(meetingInfo.recording?.status === "recording");

      const logger = new ConsoleLogger("SuprahMeet", LogLevel.ERROR);
      const configuration = new MeetingSessionConfiguration(data.chime.Meeting, data.chime.Attendee);
      const deviceController = new DefaultDeviceController(logger);
      // NoOpEventReporter silences the "Unhandled type received while
      // flattening attributes" telemetry error from Chime's default reporter.
      const eventController = new DefaultEventController(configuration, logger, new NoOpEventReporter());
      const session = new DefaultMeetingSession(configuration, logger, deviceController, eventController);
      sessionRef.current = session;
      selfAttendeeIdRef.current = String(data.chime.Attendee.AttendeeId || "");
      setSelfAttendeeId(data.chime.Attendee.AttendeeId);

      const audioVideo = session.audioVideo;
      const onTranscript = (event: TranscriptEvent) => {
        if (sessionRef.current !== session) return;
        if ('results' in event) {
          const hasText = event.results.some((result) => result.alternatives?.some((alternative) => alternative.transcript?.trim()));
          if (!hasText) return;
          // Room transcription is captioning everyone. Drop browser captions so
          // the same words are not shown twice, and stop the local recognizer.
          // Server transcripts are merged with peer captions. A transcript that
          // only heard this device must not erase what other people already sent.
          chimeLiveRef.current = true;
          if (captionBlockedRef.current === 'unsupported') {
            captionBlockedRef.current = null;
            setCaptionBlocker(null);
          }
          setCaptionStatus('on');
          setCaptionLines((lines) => updateCaptionLines(lines, event, Date.now()));
          return;
        }
        if (event.eventTimeMs < captionEventTimeRef.current) return;
        captionEventTimeRef.current = event.eventTimeMs;
        if (event.type === 'started' || event.type === 'resumed') setCaptionStatus('on');
        else if (event.type === 'stopped') {
          chimeLiveRef.current = false;
          setCaptionLines((lines) => lines.filter((line) => line.source !== 'chime'));
          syncCaptionsRef.current();
        }
        else if (event.type === 'interrupted') setCaptionStatus('interrupted');
        else if (event.type === 'failed') {
          chimeLiveRef.current = false;
          if (speechRecognitionConstructor()) {
            setCaptionStatus((status) => status === 'on' ? 'on' : 'starting');
            syncCaptionsRef.current();
          } else {
            setCaptionStatus('failed');
            setNotice('Live captions are unavailable. Try enabling captions again.');
          }
        }
      };
      audioVideo.transcriptionController?.subscribeToTranscriptEvent(onTranscript);
      captionCleanupRef.current = () => audioVideo.transcriptionController?.unsubscribeFromTranscriptEvent(onTranscript);

      // Smoothness: cap outgoing video so uplinks never choke the call.
      audioVideo.chooseVideoInputQuality(960, 540, 15);
      audioVideo.setVideoMaxBandwidthKbps(1000);

      audioVideo.realtimeSubscribeToAttendeeIdPresence((attendeeId, present, externalUserId) => {
        if (sessionRef.current !== session) return;
        if (attendeeId.includes("#content")) return;
        if (present) {
          // Someone just joined. If captions are on here, ask them to share their speech immediately.
          if (attendeeId !== data.chime.Attendee.AttendeeId && captionsVisibleRef.current) {
            audioVideo.realtimeSendDataMessage(DATA_TOPIC, JSON.stringify({ t: "caption-want", on: true }), 300_000);
          }
          const crmUserId = crmIdFrom(externalUserId);
          const isGuestAtt = crmUserId.startsWith("guest:");
          const known = crmUserId ? namesRef.current.get(crmUserId) : undefined;
          const isSelf = attendeeId === data.chime.Attendee.AttendeeId;
          setRoster((r) => ({
            ...r,
            [attendeeId]: {
              attendeeId, crmUserId,
              name: isSelf ? selfNameRef.current : known?.fullName || (isGuestAtt ? "Guest" : "Joining…"),
              avatar: known?.avatar ?? null,
              muted: isSelf ? audioVideo.realtimeIsLocalAudioMuted() : false, handRaised: false,
              isGuest: isGuestAtt,
              joinedAt: Date.now(),
            },
          }));
          void refreshNames();
          if (!isSelf && Date.now() - joinedAtRef.current > 2000) meetSounds.join();
          audioVideo.realtimeSubscribeToVolumeIndicator(attendeeId, (_id, _volume, muted) => {
            if (sessionRef.current !== session) return;
            if (muted === null) return;
            setRoster((r) => (r[attendeeId] ? { ...r, [attendeeId]: { ...r[attendeeId], muted } } : r));
          });
        } else {
          audioVideo.realtimeUnsubscribeFromVolumeIndicator(attendeeId);
          if (Date.now() - joinedAtRef.current > 2000) meetSounds.leave();
          setRoster((r) => { const next = { ...r }; delete next[attendeeId]; return next; });
          void refreshNames();
        }
      });

      audioVideo.subscribeToActiveSpeakerDetector(
        new DefaultActiveSpeakerPolicy(), (ids) => {
          if (sessionRef.current === session) setActiveSpeakerId(ids[0] ?? "");
        }
      );

      audioVideo.addObserver({
        videoTileDidUpdate: (tileState: VideoTileState) => {
          if (sessionRef.current !== session) return;
          if (!tileState.tileId || !tileState.boundAttendeeId) return;
          setTiles((t) => ({
            ...t,
            [tileState.tileId!]: {
              tileId: tileState.tileId!,
              attendeeId: tileState.boundAttendeeId!,
              isLocal: Boolean(tileState.localTile),
              isContent: Boolean(tileState.isContent),
            },
          }));
        },
        videoTileWasRemoved: (tileId: number) => {
          if (sessionRef.current !== session) return;
          setTiles((t) => { const next = { ...t }; delete next[tileId]; return next; });
        },
        audioVideoDidStop: (status: MeetingSessionStatus) => {
          if (sessionRef.current !== session || leftIntentionallyRef.current) return;
          const code = status.statusCode();
          if (code === MeetingSessionStatusCode.MeetingEnded) {
            setMeeting(current => current ? { ...current, status: 'ended' } : current);
            setEndedReason("This meeting has ended for everyone.");
            const endedCode = codeRef.current;
            const token = guestTokenRef.current;
            const url = token ? `/api/crm/meet/guest/${endedCode}/roster` : `/api/crm/meet/meetings/${endedCode}`;
            void apiClient.get(url, token ? { headers: { Authorization: `Bearer ${token}` } } : undefined)
              .then((response) => {
                if (codeRef.current !== endedCode || selfAttendeeIdRef.current !== String(data.chime.Attendee.AttendeeId)) return;
                const info = response.data?.data;
                if (info?.status === 'live' || info?.status === 'scheduled') {
                  setMeeting(current => current ? { ...current, status: info.status } : current);
                  setEndedReason('The media connection ended. You can rejoin this meeting.');
                } else if (info?.endedReason) setEndedReason(info.endedReason);
              }).catch(() => {});
            forgetRecentMeet(endedCode);
          } else if (code === MeetingSessionStatusCode.AudioJoinedFromAnotherDevice) {
            setEndedReason("You joined this meeting from another device, so this session was disconnected.");
          } else if (code !== MeetingSessionStatusCode.Left) {
            setEndedReason("The connection to the meeting was lost.");
          }
          setPhase("ended");
        },
      });

      audioVideo.addContentShareObserver({
        contentShareDidStop: () => {
          if (sessionRef.current !== session) return;
          sharingRef.current = false; setSharing(false); releaseWakeLock();
        },
      });

      audioVideo.realtimeSubscribeToReceiveDataMessage(DATA_TOPIC, (msg: DataMessage) => {
        if (sessionRef.current !== session) return;
        try {
          const payload = JSON.parse(msg.text());
          if (payload.t === "reaction") { pushReaction(payload.emoji, payload.name); meetSounds.reaction(); }
          if (payload.t === "hand") {
            if (payload.up) meetSounds.hand();
            setRoster((r) =>
              r[msg.senderAttendeeId]
                ? { ...r, [msg.senderAttendeeId]: { ...r[msg.senderAttendeeId], handRaised: Boolean(payload.up) } }
                : r
            );
          }
          if (payload.t === "recording") {
            setRecording(Boolean(payload.on));
            if (payload.on) meetSounds.recording();
          }
          if (payload.t === "together") {
            applyTogetherRef.current(isSceneKey(payload.scene) ? payload.scene : null);
          }
          if (payload.t === "caption" || payload.t === "caption-want") {
            if (msg.senderAttendeeId === selfAttendeeIdRef.current) return;
            const signal = parseCaptionSignal(payload, msg.senderAttendeeId, Date.now());
            if (!signal) return;
            if (signal.kind === "want") {
              if (signal.on) remoteCaptionWantRef.current.set(msg.senderAttendeeId, Date.now());
              else remoteCaptionWantRef.current.delete(msg.senderAttendeeId);
              syncCaptionsRef.current();
              return;
            }
            setCaptionStatus("on");
            setCaptionLines((lines) => applySharedCaption(lines, signal.caption, Date.now()));
          }
        } catch { /* ignore malformed */ }
      });

      audioVideo.realtimeSubscribeToReceiveDataMessage(CHAT_TOPIC, (msg: DataMessage) => {
        if (sessionRef.current !== session) return;
        try {
          // Chime can echo a data message back to its sender. The sender has
          // already appended the local message, so ignore that echo instead of
          // showing a duplicate notification/chat preview.
          if (msg.senderAttendeeId === selfAttendeeIdRef.current) return;
          const payload = JSON.parse(msg.text());
          setChatMessages((m) => [...m, {
            id: `${msg.timestampMs}-${msg.senderAttendeeId}`,
            name: payload.name || "Unknown",
            text: String(payload.text || ""),
            at: msg.timestampMs,
            isSelf: false,
          }]);
          setChatUnread((u) => u + 1);
          meetSounds.chat();
        } catch { /* ignore */ }
      });

      micStartedRef.current = false;
      audioVideo.realtimeMuteLocalAudio();

      videoDevicesRef.current = [];
      camIndexRef.current = 0;
      setVideoDeviceCount(0);

      // Bind remote audio NOW — the provider's <audio> element mounted long
      // before this session existed, so its ref-time bind was a no-op.
      if (audioElRef.current) {
        await audioVideo.bindAudioElement(audioElRef.current).catch(() => {});
      }
      if (!isCurrent() || sessionRef.current !== session) return;

      audioVideo.start();
      // Configure the native call session before the microphone opens, so
      // Voice Focus is built on the meeting audio session instead of being
      // interrupted by a later category change.
      await startMeetingBackgroundAudio({ microphone: Boolean(options?.startMic) });
      if (!isCurrent() || sessionRef.current !== session) return;
      // The preview stream has already been released by the pre-join screen.
      // Start only the devices the person explicitly chose there; a failed
      // device must never block a listen-only meeting join.
      if (options?.startMic) {
        try {
          const audioInputs = await audioVideo.listAudioInputDevices();
          if (!isCurrent() || sessionRef.current !== session) return;
          if (audioInputs[0]) {
            await audioVideo.startAudioInput(audioInputs[0].deviceId);
            if (!isCurrent() || sessionRef.current !== session) {
              await audioVideo.stopAudioInput().catch(() => {});
              return;
            }
            micStartedRef.current = true;
            micDeviceRef.current = audioInputs[0].deviceId;
            setMicOn(audioVideo.realtimeUnmuteLocalAudio());
            setNoisePath("browser");
            void upgradeMicrophone(audioInputs[0].deviceId);
          } else {
            setNotice("No microphone was found. You joined with your microphone off.");
          }
        } catch {
          if (!isCurrent() || sessionRef.current !== session) return;
          setNotice("The microphone couldn't be started. You joined with your microphone off.");
        }
      }
      if (options?.startCam) {
        try {
          const inputs = await audioVideo.listVideoInputDevices();
          if (!isCurrent() || sessionRef.current !== session) return;
          videoDevicesRef.current = inputs.map((device) => ({ deviceId: device.deviceId, label: device.label || "" }));
          const frontIdx = videoDevicesRef.current.findIndex((device) => /front|user/i.test(device.label));
          camIndexRef.current = frontIdx >= 0 ? frontIdx : 0;
          setVideoDeviceCount(videoDevicesRef.current.length);
          if (videoDevicesRef.current.length) {
            // No background transform is selected before a meeting starts.
            await audioVideo.startVideoInput(videoDevicesRef.current[camIndexRef.current].deviceId);
            if (!isCurrent() || sessionRef.current !== session) {
              await audioVideo.stopVideoInput().catch(() => {});
              return;
            }
            audioVideo.startLocalVideoTile();
            setCamOn(true);
          } else {
            setNotice("No camera was found. You joined with your camera off.");
          }
        } catch {
          if (!isCurrent() || sessionRef.current !== session) return;
          setNotice("The camera couldn't be started. You joined with your camera off.");
        }
      }
      if (!isCurrent() || sessionRef.current !== session) return;
      joinedAtRef.current = Date.now();
      if (!options?.startMic) setMicOn(false);
      if (!guestTokenRef.current) rememberRecentMeet({ code: codeRef.current, title: meetingInfo.title });
      setPhase("in");
    } catch (err: any) {
      if (!isCurrent()) return;
      setError(err?.response?.data?.message || err?.message || "Could not join the meeting.");
      setPhase("error");
    }
  }, [pushReaction, refreshNames, upgradeMicrophone]);

  const bindAudio = useCallback((el: HTMLAudioElement | null) => {
    audioElRef.current = el;
    if (el) void av()?.bindAudioElement(el).catch(() => {});
  }, []);
  const bindVideoTile = useCallback((tileId: number, el: HTMLVideoElement | null) => {
    if (el) av()?.bindVideoElement(tileId, el);
  }, []);

  const toggleMic = useCallback(async () => {
    const audioVideo = av();
    if (!audioVideo || phase !== 'in' || micTogglePendingRef.current) return;
    if (micOn) {
      audioVideo.realtimeMuteLocalAudio();
      micOnRef.current = false;
      setMicOn(false);
      syncCaptionsRef.current();
      return;
    }
    // The microphone is already allowed and this click is still a user gesture.
    // Start captions before any await, or the browser treats the start as automatic and rejects it.
    if (micStartedRef.current && (captionsVisibleRef.current || remoteCaptionWantRef.current.size > 0)) {
      micOnRef.current = true;
      syncCaptionsRef.current(true);
    }
    micTogglePendingRef.current = true;
    try {
      if (!micStartedRef.current) {
        const audioInputs = await audioVideo.listAudioInputDevices();
        if (av() !== audioVideo) return;
        if (!audioInputs[0]) throw new Error('No microphone found');
        await audioVideo.startAudioInput(audioInputs[0].deviceId);
        if (av() !== audioVideo) {
          await audioVideo.stopAudioInput();
          return;
        }
        micStartedRef.current = true;
        micDeviceRef.current = audioInputs[0].deviceId;
        setNoisePath("browser");
        void upgradeMicrophone(audioInputs[0].deviceId);
      }
      const unmuted = audioVideo.realtimeUnmuteLocalAudio();
      micOnRef.current = unmuted;
      setMicOn(unmuted);
      // After await this is no longer a click. A rejection here must be retried on the next tap,
      // not stored as a permanent permission failure.
      syncCaptionsRef.current(false);
    } catch {
      if (av() !== audioVideo) return;
      micOnRef.current = false;
      setMicOn(false);
      syncCaptionsRef.current();
      setNotice("The microphone couldn't be started. Check your microphone and browser permissions, then try again.");
    } finally {
      if (av() === audioVideo) micTogglePendingRef.current = false;
    }
  }, [micOn, phase, upgradeMicrophone]);

  // Backgrounds need WebGL2 + WASM — probe once, hide the UI when unsupported.
  useEffect(() => {
    if (!probeBackgrounds) return;
    let on = true;
    void (async () => {
      try {
        const [blur, repl] = await Promise.all([
          BackgroundBlurVideoFrameProcessor.isSupported(),
          BackgroundReplacementVideoFrameProcessor.isSupported(),
        ]);
        if (on) setBackgroundsSupported(Boolean(blur && repl));
      } catch { if (on) setBackgroundsSupported(false); }
    })();
    return () => { on = false; };
  }, [probeBackgrounds]);

  /** Together Mode overrides the personal background while it is active. */
  const effectiveBackground = () => togetherRef.current ?? backgroundRef.current;

  const stopTransform = useCallback(async () => {
    const t = transformRef.current;
    transformRef.current = null;
    if (t) await t.stop().catch(() => {});
  }, []);

  /** Wrap the raw camera in a blur/replacement pipeline when one is wanted. */
  const buildVideoDevice = useCallback(async (deviceId: string) => {
    const session = sessionRef.current;
    await stopTransform();
    if (sessionRef.current !== session) return deviceId;
    const wanted = effectiveBackground();
    if (wanted === "none") return deviceId;
    try {
      const processor = wanted === "blur"
        ? await BackgroundBlurVideoFrameProcessor.create()
        : await BackgroundReplacementVideoFrameProcessor.create(undefined, {
            imageBlob: await sceneBlob(wanted),
          });
      if (!processor || !session || sessionRef.current !== session) return deviceId;
      const device = new DefaultVideoTransformDevice(
        session.logger, deviceId, [processor]);
      transformRef.current = device;
      return device;
    } catch {
      return deviceId; // effect unavailable → plain camera, never break video
    }
  }, [stopTransform]);

  const startCamAt = useCallback(async (index: number) => {
    const audioVideo = av();
    const device = videoDevicesRef.current[index];
    if (!audioVideo || !device) throw new Error("No camera found");
    const input = await buildVideoDevice(device.deviceId);
    if (av() !== audioVideo) return;
    await audioVideo.startVideoInput(input);
    if (av() !== audioVideo) { await audioVideo.stopVideoInput().catch(() => {}); return; }
    audioVideo.startLocalVideoTile();
    camIndexRef.current = index;
  }, [buildVideoDevice]);

  const toggleCam = useCallback(async () => {
    const audioVideo = av();
    if (!audioVideo) return;
    try {
      if (camOn) {
        audioVideo.stopLocalVideoTile();
        await audioVideo.stopVideoInput();
        if (av() !== audioVideo) return;
        await stopTransform();
        if (av() !== audioVideo) return;
        setCamOn(false);
      } else {
        if (videoDevicesRef.current.length === 0) {
          const inputs = await audioVideo.listVideoInputDevices();
          if (av() !== audioVideo) return;
          videoDevicesRef.current = inputs.map((d) => ({ deviceId: d.deviceId, label: d.label || "" }));
          const frontIdx = videoDevicesRef.current.findIndex((device) => /front|user/i.test(device.label));
          camIndexRef.current = frontIdx >= 0 ? frontIdx : 0;
          setVideoDeviceCount(videoDevicesRef.current.length);
        }
        await startCamAt(camIndexRef.current);
        if (av() !== audioVideo) return;
        setCamOn(true);
      }
    } catch { if (av() === audioVideo) setCamOn(false); }
  }, [camOn, startCamAt, stopTransform]);

  /** Mobile back/front camera flip — cycles through available cameras. */
  const switchCamera = useCallback(async () => {
    if (!camOn || videoDevicesRef.current.length < 2) return;
    const next = (camIndexRef.current + 1) % videoDevicesRef.current.length;
    try { await startCamAt(next); } catch { /* keep current camera */ }
  }, [camOn, startCamAt]);

  const facingBack = () => /back|rear|environment/i.test(videoDevicesRef.current[camIndexRef.current]?.label || "");

  /** Pick a personal background ("none" | "blur" | scene). */
  const setBackground = useCallback(async (next: MeetBackground) => {
    backgroundRef.current = next;
    setBackgroundState(next);
    if (togetherRef.current) return;         // Together Mode wins until it's off
    if (camOn) { try { await startCamAt(camIndexRef.current); } catch { /* keep cam */ } }
  }, [camOn, startCamAt]);

  const applyTogether = useCallback(async (scene: MeetSceneKey | null) => {
    if (togetherRef.current === scene) return;
    togetherRef.current = scene;
    setTogetherSceneState(scene);
    if (scene === null) togetherOwnerRef.current = false;
    if (camOn) { try { await startCamAt(camIndexRef.current); } catch { /* keep cam */ } }
  }, [camOn, startCamAt]);
  useEffect(() => {
    applyTogetherRef.current = (scene) => { void applyTogether(scene); };
  }, [applyTogether]);


  /** Can this browser REALLY capture a screen? Phone browsers cannot — iOS
   *  has no screen capture for web at all, and Android Chrome DEFINES
   *  getDisplayMedia but always rejects it with NotAllowedError (a known
   *  quirk that fools plain feature detection). So: mobile UA → treat as
   *  unsupported and present the BACK CAMERA as the shared content instead,
   *  which works on every phone today. True phone screen-share requires the
   *  native companion app (ReplayKit / MediaProjection). */
  const isMobileUA =
    typeof navigator !== "undefined" &&
    (/Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ||
      // iPadOS reports itself as desktop Safari ("MacIntel") but has touch.
      ((navigator as any).platform === "MacIntel" && (navigator.maxTouchPoints ?? 0) > 1));
  const shareSupported =
    !isMobileUA &&
    typeof navigator !== "undefined" &&
    Boolean((navigator.mediaDevices as any)?.getDisplayMedia);

  const acquireWakeLock = useCallback(async () => {
    const audioVideo = av();
    try {
      const lock = await (navigator as any).wakeLock?.request?.("screen") ?? null;
      if (av() !== audioVideo || !sharingRef.current) { await lock?.release?.(); return; }
      wakeLockRef.current = lock;
    }
    catch { /* not granted / unsupported — share still works */ }
  }, []);
  const releaseWakeLock = useCallback(() => {
    try { wakeLockRef.current?.release?.(); } catch { /* already gone */ }
    wakeLockRef.current = null;
  }, []);
  // The OS releases the wake lock when the app backgrounds; re-acquire when
  // the user comes back so a long share doesn't die to the screen dimming.
  // Backgrounding must never mute. Restore playback and an unmuted mic if the
  // system paused them while the meeting is still joined.
  useEffect(() => {
    const recover = () => {
      if (document.visibilityState !== "visible") return;
      if (wakeLockRef.current === null && sharingRef.current) void acquireWakeLock();
      if (phaseRef.current !== "in") return;
      void (async () => {
        await recoverMeetingPlayback(audioElRef.current);
        // Resume alone can leave a dead Voice Focus graph attached. Rebuild
        // the processed microphone so the room hears noise cancellation, not
        // the raw device, after the tab or app comes back.
        if (micStartedRef.current) {
          await upgradeMicrophone(undefined, { allowRawFallback: false });
        } else if (meetingAudioGraphNeedsRebuild() && micDeviceRef.current) {
          await upgradeMicrophone(micDeviceRef.current, { allowRawFallback: false });
        }
        const audioVideo = av();
        if (!audioVideo) return;
        const restored = restoreUnmutedLocalAudio({
          micOn: micOnRef.current,
          isMuted: () => audioVideo.realtimeIsLocalAudioMuted(),
          unmute: () => audioVideo.realtimeUnmuteLocalAudio(),
        });
        if (micOnRef.current && restored) setMicOn(true);
        void refreshNames();
      })();
    };
    document.addEventListener("visibilitychange", recover);
    window.addEventListener("pageshow", recover);
    window.addEventListener("focus", recover);
    return () => {
      document.removeEventListener("visibilitychange", recover);
      window.removeEventListener("pageshow", recover);
      window.removeEventListener("focus", recover);
    };
  }, [acquireWakeLock, refreshNames, upgradeMicrophone]);

  useEffect(() => {
    if (phase !== "in") return;
    void startMeetingBackgroundAudio({ microphone: micOnRef.current });
    return () => { void stopMeetingBackgroundAudio(); };
  }, [phase]);
  useEffect(() => {
    if (phase !== "in") return;
    void startMeetingBackgroundAudio({ microphone: micOn });
  }, [phase, micOn]);

  const markShareStopped = useCallback(() => {
    sharingRef.current = false;
    setSharing(false);
    // Stop any camera track we opened for the mobile fallback presentation.
    try { contentStreamRef.current?.getTracks().forEach((t) => t.stop()); } catch { /* gone */ }
    contentStreamRef.current = null;
    releaseWakeLock();
  }, [releaseWakeLock]);

  const toggleShare = useCallback(async () => {
    const audioVideo = av();
    if (!audioVideo) return;
    if (sharing) {
      audioVideo.stopContentShare();
      markShareStopped();
    } else {
      try {
        let stream: MediaStream | undefined;
        if (shareSupported) {
          // Desktop: capture the screen OURSELVES instead of via Chime's
          // startContentShareFromScreenCapture. Chime wraps every failure —
          // including a plain picker cancel — in GetUserMediaError ("Error
          // fetching device.") and, depending on SDK version, drops the real
          // cause, making cancels impossible to tell apart from failures.
          // Raw getDisplayMedia keeps real DOMException names (NotAllowedError
          // on cancel, NotReadableError when the OS blocks capture).
          stream = await (navigator.mediaDevices as any).getDisplayMedia({
            video: { frameRate: { ideal: 15 } },
            audio: false,
          });
          if (av() !== audioVideo) { stream?.getTracks().forEach(track => track.stop()); return; }
          contentStreamRef.current = stream ?? null;
          if (stream) await audioVideo.startContentShare(stream);
        } else {
          // Phones: no mobile browser can capture the screen (Android Chrome
          // and iOS Safari both lack getDisplayMedia — OS-level capture needs
          // a native app). WORKING fallback: present the BACK CAMERA as the
          // shared content, full-screen for everyone — point the phone at the
          // vehicle, document, or whiteboard you want to show.
          //
          // Phones usually allow only ONE camera open at a time: if the
          // meeting camera is already running, acquiring a second one throws
          // Chime's "Error fetching device." — so release ours first.
          if (camOn) {
            try {
              audioVideo.stopLocalVideoTile();
              await audioVideo.stopVideoInput();
              if (av() !== audioVideo) return;
              await stopTransform();
              if (av() !== audioVideo) return;
              setCamOn(false);
            } catch { if (av() !== audioVideo) return; /* capture below may still work */ }
          }
          try {
            stream = await navigator.mediaDevices.getUserMedia({
              video: { facingMode: "environment", width: { ideal: 1280 }, height: { ideal: 720 } },
              audio: false,
            });
          } catch {
            if (av() !== audioVideo) return;
            // Some devices misreport facingMode — retry with any camera.
            stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
          }
          if (av() !== audioVideo) { stream?.getTracks().forEach(track => track.stop()); return; }
          contentStreamRef.current = stream;
          await audioVideo.startContentShare(stream);
          if (av() !== audioVideo) { stream?.getTracks().forEach(track => track.stop()); return; }
          setNotice("Phone browsers can't capture the screen, so you're presenting your BACK CAMERA instead — point it at what you want to show. Your meeting camera was turned off to free the lens.");
        }
        if (av() !== audioVideo) { stream?.getTracks().forEach(track => track.stop()); return; }
        sharingRef.current = true;
        setSharing(true);
        void acquireWakeLock();
        // The OS/browser can kill the broadcast at any time (stop button,
        // permission revoked, device locked). Tear Chime's share down the
        // instant the track dies so nobody is left seeing a frozen frame.
        stream?.getVideoTracks?.().forEach((t) =>
          t.addEventListener("ended", () => {
            if (av() !== audioVideo) return;
            try { audioVideo.stopContentShare(); } catch { /* already stopped */ }
            markShareStopped();
          })
        );
      } catch (err: any) {
        if (av() !== audioVideo) return;
        // Chime wraps capture failures in GetUserMediaError, whose message is
        // the unhelpful "Error fetching device." — the REAL reason sits in
        // err.cause. A plain CANCEL of the share picker lands here too (cause
        // NotAllowedError), and must stay silent.
        const cause = err?.cause;
        const name: string = cause?.name || err?.name || "";
        if (name === "NotAllowedError") { markShareStopped(); return; }
        if (name === "NotReadableError" || name === "AbortError") {
          setNotice(shareSupported
            ? "The screen couldn't be captured — the operating system is blocking it. On a Mac: System Settings → Privacy & Security → Screen Recording → allow your browser, then restart the browser."
            : "The camera couldn't be started — it may be in use by another app. Close other camera apps and try again.");
        } else if (name === "NotFoundError" || name === "OverconstrainedError") {
          setNotice("No usable camera/screen source was found on this device.");
        } else {
          setNotice(`Couldn't start sharing${cause?.message || err?.message ? `: ${cause?.message || err.message}` : "."}`);
        }
        markShareStopped();
      }
    }
  }, [sharing, shareSupported, camOn, stopTransform, acquireWakeLock, markShareStopped]);

  const sendData = useCallback((topic: string, payload: Record<string, unknown>, lifetimeMs = 5000) => {
    av()?.realtimeSendDataMessage(topic, JSON.stringify(payload), lifetimeMs);
  }, []);

  /** Host/admin: put EVERYONE in the same room (scene), or null to turn it off. */
  const toggleTogether = useCallback((scene: MeetSceneKey | null) => {
    togetherOwnerRef.current = scene !== null;
    sendData(DATA_TOPIC, { t: "together", scene }, 300_000);
    void applyTogether(scene);
  }, [sendData, applyTogether]);

  /** Anyone in the room. Updates the shared layout/theme without reconnecting. */
  const setRoomLayout = useCallback(async (nextLayout: MeetLayout, nextTheme?: MeetTheme) => {
    const previousLayout = layoutRef.current;
    const previousTheme = themeRef.current;
    const themeToSend = nextTheme ?? previousTheme;
    if (nextLayout === previousLayout && themeToSend === previousTheme) return;
    const previousKey = announcedLayoutRef.current;
    const changeSeq = ++localRoomChangeSeqRef.current;
    pendingLayoutRef.current = { seq: changeSeq, layout: nextLayout, theme: themeToSend, baseline: appliedLayoutStampRef.current };
    layoutRef.current = nextLayout;
    themeRef.current = themeToSend;
    setLayout(nextLayout);
    setTheme(themeToSend);
    localRoomChangeRef.current = "layout";
    try {
      const data = await postMeetLayout(codeRef.current, { layout: nextLayout, theme: themeToSend }, guestTokenRef.current);
      applyRoomSyncRef.current(data);
    } catch (error) {
      if (announcedLayoutRef.current === previousKey && layoutRef.current === nextLayout && themeRef.current === themeToSend) {
        layoutRef.current = previousLayout;
        themeRef.current = previousTheme;
        setLayout(previousLayout);
        setTheme(previousTheme);
      }
      setNotice(error instanceof Error ? error.message : "Could not change the meeting layout.");
    } finally {
      if (localRoomChangeSeqRef.current === changeSeq) localRoomChangeRef.current = null;
      if (pendingLayoutRef.current?.seq === changeSeq) pendingLayoutRef.current = null;
    }
  }, []);

  const setRoomTheme = useCallback((nextTheme: MeetTheme) => {
    void setRoomLayout(layoutRef.current, nextTheme);
  }, [setRoomLayout]);

  const updateRoomAudio = useCallback(async (patch: { noiseCancellation?: boolean; volumeLeveling?: boolean; echoReduction?: boolean }) => {
    const previous = roomAudioRef.current;
    const nextFlags = { ...previous, ...patch };
    if (
      nextFlags.noiseCancellation === previous.noiseCancellation
      && nextFlags.volumeLeveling === previous.volumeLeveling
      && nextFlags.echoReduction === previous.echoReduction
    ) return;
    const previousKey = announcedAudioRef.current;
    const changeSeq = ++localRoomChangeSeqRef.current;
    roomAudioRef.current = nextFlags;
    setRoomAudio(nextFlags);
    setAudioBusy(true);
    localRoomChangeRef.current = "audio";
    try {
      const data = await postMeetAudio(codeRef.current, patch, guestTokenRef.current);
      applyRoomSyncRef.current(data);
    } catch (error) {
      const current = roomAudioRef.current;
      const stillOurs = current.noiseCancellation === nextFlags.noiseCancellation
        && current.volumeLeveling === nextFlags.volumeLeveling
        && current.echoReduction === nextFlags.echoReduction;
      if (announcedAudioRef.current === previousKey && stillOurs) {
        roomAudioRef.current = previous;
        setRoomAudio(previous);
      }
      setNotice(error instanceof Error ? error.message : "Could not change room audio.");
    } finally {
      if (localRoomChangeSeqRef.current === changeSeq) localRoomChangeRef.current = null;
      setAudioBusy(false);
    }
  }, []);

  const lowerHand = useCallback(async (participantId: string) => {
    if (!canEndForAll) return;
    try {
      await postMeetHand(codeRef.current, { raised: false, participantId }, null);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not lower that hand.");
    }
  }, [canEndForAll]);

  useEffect(() => {
    if (phase !== "in" || !codeRef.current) return;
    let stop = () => {};
    let cancelled = false;
    const code = codeRef.current;
    const token = guestTokenRef.current;
    void watchMeeting(code, token, {
      onState: (payload) => applyRoomSyncRef.current(payload),
      onLayout: (payload) => applyRoomSyncRef.current(payload),
      onAudio: (payload) => applyRoomSyncRef.current(payload),
      onHand: (payload) => {
        const hand = payload as { participantId?: string; raised?: boolean; name?: string };
        if (!hand.participantId) return;
        const up = hand.raised !== false;
        if (up && hand.participantId !== selfCrmIdRef.current) meetSounds.hand();
        setRoster((roster) => {
          const next = { ...roster };
          for (const [attendeeId, entry] of Object.entries(next)) {
            if (entry.crmUserId === hand.participantId) next[attendeeId] = { ...entry, handRaised: up };
          }
          return next;
        });
        if (hand.participantId === selfCrmIdRef.current) setHandRaised(up);
      },
      onReaction: (payload) => {
        const reaction = payload as { id?: string; emoji?: string; name?: string };
        if (!reaction.emoji) return;
        if (reaction.id && seenReactionsRef.current.has(reaction.id)) return;
        if (reaction.id) seenReactionsRef.current.add(reaction.id);
        pushReaction(reaction.emoji, reaction.name || "");
        meetSounds.reaction();
      },
      onParticipantAudio: (payload) => {
        const update = payload as { participantId?: string; muted?: boolean };
        if (!update.participantId) return;
        if (update.participantId === selfCrmIdRef.current && update.muted) {
          av()?.realtimeMuteLocalAudio();
          micOnRef.current = false;
          setMicOn(false);
        }
        setRoster((roster) => {
          const next = { ...roster };
          for (const [attendeeId, entry] of Object.entries(next)) {
            if (entry.crmUserId === update.participantId && update.muted) next[attendeeId] = { ...entry, muted: true };
          }
          return next;
        });
      },
      onParticipantRemoved: (payload) => {
        const update = payload as { participantId?: string };
        if (update.participantId && update.participantId === selfCrmIdRef.current) {
          setEndedReason("The host removed you from this meeting.");
          setPhase("ended");
        }
      },
      onLinkRevoked: () => {
        if (!guestTokenRef.current) return;
        setEndedReason("This meeting link is no longer valid.");
        setPhase("ended");
      },
    }).then((unwatch) => {
      if (cancelled) unwatch();
      else stop = unwatch;
    });
    return () => {
      cancelled = true;
      stop();
    };
  }, [phase, pushReaction]);

  // Late joiners: whoever turned Together Mode on rebroadcasts the scene every
  // 8s, so someone who joins mid-meeting lands in the same room.
  useEffect(() => {
    if (!togetherScene || !togetherOwnerRef.current) return;
    const t = setInterval(
      () => sendData(DATA_TOPIC, { t: "together", scene: togetherScene }, 300_000), 8000);
    return () => clearInterval(t);
  }, [togetherScene, sendData]);

  const sendReaction = useCallback((emoji: string) => {
    void postMeetReaction(codeRef.current, emoji, guestTokenRef.current).then((data) => {
      const reaction = (data as { reaction?: { id?: string; emoji?: string; name?: string } } | undefined)?.reaction;
      if (!reaction?.emoji) return;
      if (reaction.id && seenReactionsRef.current.has(reaction.id)) return;
      if (reaction.id) seenReactionsRef.current.add(reaction.id);
      pushReaction(reaction.emoji, reaction.name || selfNameRef.current);
      meetSounds.reaction();
    }).catch((error) => {
      setNotice(error instanceof Error ? error.message : "Could not send that reaction.");
    });
  }, [pushReaction]);

  const toggleHand = useCallback(() => {
    const up = !handRaised;
    setHandRaised(up);
    if (up) meetSounds.hand();
    const selfId = sessionRef.current?.configuration.credentials?.attendeeId ?? "";
    setRoster((r) => (r[selfId] ? { ...r, [selfId]: { ...r[selfId], handRaised: up } } : r));
    void postMeetHand(codeRef.current, { raised: up }, guestTokenRef.current).catch((error) => {
      setHandRaised(!up);
      setRoster((r) => (r[selfId] ? { ...r, [selfId]: { ...r[selfId], handRaised: !up } } : r));
      setNotice(error instanceof Error ? error.message : "Could not update the raised hand.");
    });
  }, [handRaised]);

  const sendChat = useCallback((text: string) => {
    const clean = text.trim();
    if (!clean) return;
    sendData(CHAT_TOPIC, { name: selfNameRef.current, text: clean }, 60_000);
    setChatMessages((m) => [...m, {
      id: `${Date.now()}-self`, name: selfNameRef.current, text: clean, at: Date.now(), isSelf: true,
    }]);
  }, [sendData]);

  const markChatRead = useCallback(() => setChatUnread(0), []);

  // Recording failures are NON-FATAL: caught here, surfaced via `notice`,
  // never thrown — so the room stays up and nothing hits the console as an
  // unhandled rejection.
  const startRecording = useCallback(async () => {
    const session = sessionRef.current;
    try {
      await apiClient.post(`/api/crm/meet/meetings/${codeRef.current}/recording/start`);
      if (sessionRef.current !== session) return;
      setRecording(true);
      meetSounds.recording();
      sendData(DATA_TOPIC, { t: "recording", on: true }, 300_000);
    } catch (err: any) {
      if (sessionRef.current !== session) return;
      setNotice(err?.response?.data?.message ||
        "Recording could not start. Check the backend logs for the AWS reason.");
    }
  }, [sendData]);

  const stopRecording = useCallback(async () => {
    const session = sessionRef.current;
    try {
      await apiClient.post(`/api/crm/meet/meetings/${codeRef.current}/recording/stop`);
      if (sessionRef.current !== session) return;
      setRecording(false);
      sendData(DATA_TOPIC, { t: "recording", on: false }, 300_000);
    } catch (err: any) {
      if (sessionRef.current !== session) return;
      setNotice(err?.response?.data?.message ||
        "Recording could not be stopped. Check the backend logs for the AWS reason.");
    }
  }, [sendData]);

  const teardown = useCallback((): Promise<void> => {
    if (teardownPendingRef.current) return teardownPendingRef.current;
    ++joinAttemptRef.current;
    try { captionCleanupRef.current?.(); } catch { /* already detached */ }
    captionCleanupRef.current = null;
    try { speechCtlRef.current?.stop(); } catch { /* already stopped */ }
    clearCaptionRecovery();
    if (captionsVisibleRef.current) {
      try { sendData(DATA_TOPIC, { t: "caption-want", on: false }, 300_000); } catch { /* session already gone */ }
    }
    captionsVisibleRef.current = false;
    remoteCaptionWantRef.current.clear();
    chimeLiveRef.current = false;
    captionBlockedRef.current = null;
    setCaptionLines([]);
    setCaptionStatus('off');
    setCaptionsVisible(false);
    setCaptionBlocker(null);
    const audioVideo = av();
    sessionRef.current = null;
    setMicOn(false);
    try { contentStreamRef.current?.getTracks().forEach(track => track.stop()); } catch { /* already stopped */ }
    contentStreamRef.current = null;
    releaseWakeLock();
    const pending = (async () => {
      if (!audioVideo) return;
      // A device cleanup failure must not skip stopping the remaining media.
      for (const stop of [() => audioVideo.stopContentShare(), () => audioVideo.stopLocalVideoTile(),
        () => audioVideo.stopVideoInput(), () => stopTransform(), () => audioVideo.stopAudioInput(), () => audioVideo.stop()]) {
        try { await stop(); } catch { /* best effort */ }
      }
    })();
    teardownPendingRef.current = pending;
    void pending.finally(() => { if (teardownPendingRef.current === pending) teardownPendingRef.current = null; });
    return pending;
  }, [stopTransform, releaseWakeLock, sendData]);

  /** Reuse the layout-owned hook after a completed call without reloading CRM. */
  const reset = useCallback((): Promise<void> => {
    if (resetPendingRef.current) return resetPendingRef.current;
    if (phase !== 'ended' && phase !== 'error') return Promise.resolve();
    leftIntentionallyRef.current = true;
    const pending = (async () => {
      await presencePendingRef.current?.catch(() => {});
      await teardown();
      namesRef.current.clear();
      codeRef.current = ''; guestTokenRef.current = null; selfAttendeeIdRef.current = '';
      selfNameRef.current = 'You'; selfCrmIdRef.current = '';
      videoDevicesRef.current = []; camIndexRef.current = 0; joinedAtRef.current = 0;
      backgroundRef.current = 'none'; togetherRef.current = null; togetherOwnerRef.current = false;
      micStartedRef.current = false; micTogglePendingRef.current = false;
      captionOperationRef.current = false; captionEventTimeRef.current = 0;
      remoteCaptionWantRef.current.clear();
      chimeLiveRef.current = false;
      captionBlockedRef.current = null;
      announcedContributeRef.current = false;
      lastPartialBroadcastRef.current = 0;
      captionsVisibleRef.current = false;
      sharingRef.current = false;
      setMeeting(null); setError(null); setEndedReason(null);
      setCanControl(false); setCanEndForAll(false); setSelfAttendeeId('');
      setRoster({}); setTiles({}); setActiveSpeakerId('');
      setMicOn(false); setCamOn(false); setSharing(false); setHandRaised(false);
      setRecording(false); setReactions([]); setNotice(null);
      setBackgroundState('none'); setTogetherSceneState(null);
      micStopRef.current?.();
      micStopRef.current = null;
      micDeviceRef.current = '';
      layoutRef.current = 'conference';
      themeRef.current = 'default';
      roomAudioRef.current = DEFAULT_ROOM_AUDIO;
      announcedLayoutRef.current = 'conference|default';
      announcedAudioRef.current = '1|1|1';
      roomSeededRef.current = false;
      appliedLayoutStampRef.current = null;
      pendingLayoutRef.current = null;
      localRoomChangeRef.current = null;
      audioPolicyRef.current = DEFAULT_ROOM_AUDIO.clientAudio;
      seenReactionsRef.current.clear();
      setLayout('conference'); setTheme('default'); setDealContext(null); setNoisePath('browser');
      setRoomAudio(DEFAULT_ROOM_AUDIO);
      setChatMessages([]); setChatUnread(0); setVideoDeviceCount(0);
      setCaptionBusy(false); setCaptionLanguage('en-US'); setCaptionBlocker(null);
      setPhase('idle');
    })();
    resetPendingRef.current = pending;
    void pending.finally(() => { if (resetPendingRef.current === pending) resetPendingRef.current = null; });
    return pending;
  }, [phase, teardown]);

  // Server expiry must release devices in full rooms, guest rooms, and Mini Meet.
  useEffect(() => {
    if (phase !== 'ended') return;
    leftIntentionallyRef.current = true;
    void teardown();
  }, [phase, teardown]);

  const leave = useCallback(async () => {
    leftIntentionallyRef.current = true;
    const attendeeId = selfAttendeeIdRef.current;
    await presencePendingRef.current?.catch(() => {});
    await teardown();
    const leaveUrl = guestTokenRef.current
      ? `/api/crm/meet/guest/${codeRef.current}/leave`
      : `/api/crm/meet/meetings/${codeRef.current}/leave`;
    // An unfinished join has no attendee yet. Sending an empty ID would
    // clear every device for this person; the late join cleans up its own ID.
    if (attendeeId) await apiClient.post(leaveUrl, { attendeeId }, guestTokenRef.current
      ? { headers: { Authorization: `Bearer ${guestTokenRef.current}` }, timeout: 5000 }
      : { timeout: 5000 }).catch(() => {});
    selfAttendeeIdRef.current = "";
    setSelfAttendeeId("");
    setPhase("ended");
  }, [teardown]);

  const endMeeting = useCallback(async () => {
    if (!canEndForAll) {
      setNotice('Only the meeting host can end the meeting for everyone.');
      return;
    }
    leftIntentionallyRef.current = true;
    try {
      await apiClient.post(`/api/crm/meet/meetings/${codeRef.current}/end`);
    } catch (err: any) {
      leftIntentionallyRef.current = false;
      setNotice(err?.response?.data?.message || "Could not end the meeting.");
      return;
    }
    await teardown();
    forgetRecentMeet(codeRef.current);
    setMeeting(current => current ? { ...current, status: 'ended' } : current);
    selfAttendeeIdRef.current = "";
    setSelfAttendeeId("");
    setEndedReason(null);
    setPhase("ended");
  }, [canEndForAll, teardown]);

  const publishSpeechCaption = useCallback((update: { id: string; text: string; partial: boolean }) => {
    if (phaseRef.current !== "in") return;
    const now = Date.now();
    const attendeeId = selfAttendeeIdRef.current;
    const id = `${attendeeId}:${update.id}`;
    setCaptionStatus("on");
    setCaptionLines((lines) => applySharedCaption(lines, {
      id, resultId: id, speakerId: selfCrmIdRef.current, attendeeId,
      speakerName: selfNameRef.current, text: update.text, partial: update.partial,
      updatedAt: now, startTimeMs: now, source: "speech",
    }, now));
    if (update.partial && now - lastPartialBroadcastRef.current < 300) return;
    lastPartialBroadcastRef.current = now;
    sendData(DATA_TOPIC, {
      t: "caption", id: update.id, text: update.text, partial: update.partial,
      name: selfNameRef.current, speakerId: selfCrmIdRef.current,
    }, 20_000);
  }, [sendData]);

  const syncLocalCaptions = useCallback((userGesture = false) => {
    const pruneBefore = Date.now() - 20_000;
    for (const [attendeeId, seenAt] of remoteCaptionWantRef.current) {
      if (seenAt < pruneBefore) remoteCaptionWantRef.current.delete(attendeeId);
    }
    if (phaseRef.current !== "in") {
      speechCtlRef.current?.stop();
      clearCaptionRecovery();
      return;
    }
    const supported = Boolean(speechRecognitionConstructor());
    const wanted = captionsVisibleRef.current || remoteCaptionWantRef.current.size > 0;
    if (!supported && wanted) {
      captionBlockedRef.current = "unsupported";
      if (captionsVisibleRef.current) setCaptionBlocker("unsupported");
    }
    const shouldListen = wanted && micOnRef.current && !captionBlockedRef.current && supported;
    if (!shouldListen) {
      speechCtlRef.current?.stop();
      clearCaptionRecovery();
      return;
    }
    if (!speechCtlRef.current) {
      speechCtlRef.current = createSpeechCaptionController({
        getConstructor: speechRecognitionConstructor,
        onUpdate: publishSpeechCaption,
        onBlocked: (reason) => {
          captionBlockedRef.current = reason;
          setCaptionBlocker(reason);
          if (captionsVisibleRef.current) setCaptionStatus("failed");
        },
        onRetryable: () => {
          if (captionRetryTimerRef.current !== null || typeof window === "undefined") return;
          captionRetryTimerRef.current = window.setTimeout(() => {
            captionRetryTimerRef.current = null;
            syncCaptionsRef.current(false);
          }, 2_000);
        },
        onNeedsGesture: () => {
          if (captionGestureDisarmRef.current || typeof window === "undefined") return;
          const startFromClick = () => {
            clearCaptionRecovery();
            syncCaptionsRef.current(true);
          };
          captionGestureDisarmRef.current = () => {
            window.removeEventListener("pointerdown", startFromClick, true);
            window.removeEventListener("keydown", startFromClick, true);
            captionGestureDisarmRef.current = null;
          };
          window.addEventListener("pointerdown", startFromClick, true);
          window.addEventListener("keydown", startFromClick, true);
          if (!captionsVisibleRef.current && !announcedContributeRef.current) {
            announcedContributeRef.current = true;
            setNotice("Live captions are on in this meeting. Click anywhere to include your voice.");
          }
        },
        onListening: () => {
          clearCaptionRecovery();
          captionBlockedRef.current = null;
          setCaptionBlocker(null);
          setCaptionStatus("on");
          if (!captionsVisibleRef.current && !announcedContributeRef.current) {
            announcedContributeRef.current = true;
            setNotice("Live captions are on in this meeting. Your voice is captioned while you are unmuted.");
          }
        },
      });
    }
    speechCtlRef.current.start(userGesture);
  }, [publishSpeechCaption]);
  syncCaptionsRef.current = syncLocalCaptions;

  // Keep sharing captions for late joiners, and stop if a request goes stale
  // because that person left without a final "off" message.
  useEffect(() => {
    if (phase !== "in") return;
    const timer = window.setInterval(() => {
      if (captionsVisibleRef.current) sendData(DATA_TOPIC, { t: "caption-want", on: true }, 300_000);
      syncCaptionsRef.current();
    }, 8_000);
    return () => window.clearInterval(timer);
  }, [phase, sendData]);

  useEffect(() => { syncCaptionsRef.current(); }, [phase, micOn, captionsVisible, syncLocalCaptions]);

  const retryCaptions = useCallback(async () => {
    if (phase !== 'in' || captionOperationRef.current) return;
    const session = sessionRef.current;
    captionOperationRef.current = true;
    captionBlockedRef.current = null;
    setCaptionBlocker(null);
    speechCtlRef.current?.retry();
    setCaptionBusy(true);
    setCaptionStatus((status) => status === 'on' ? 'on' : 'starting');
    try {
      const token = guestTokenRef.current;
      const url = token
        ? `/api/crm/meet/guest/${codeRef.current}/captions`
        : `/api/crm/meet/meetings/${codeRef.current}/captions`;
      const response = await apiClient.post(url, { enabled: true, languageCode: 'en-US', retry: captionStatus === 'failed' },
        token ? { headers: { Authorization: `Bearer ${token}` } } : undefined);
      if (sessionRef.current !== session) return;
      setCaptionLanguage('en-US');
      setCaptionStatus((current) => current === 'on' || current === 'failed' ? current
        : response.data?.data?.reused ? 'on' : 'starting');
    } catch (err: any) {
      if (sessionRef.current !== session) return;
      // Browser captions still cover the room when meeting transcription cannot start.
      if (speechRecognitionConstructor()) setCaptionStatus('on');
      else {
        setCaptionStatus('failed');
        setNotice(err?.response?.data?.message || 'Live captions could not be started. Please try again.');
      }
    } finally {
      if (sessionRef.current === session) {
        captionOperationRef.current = false;
        setCaptionBusy(false);
        syncCaptionsRef.current();
      }
    }
  }, [phase, captionStatus]);

  const toggleCaptions = useCallback(() => {
    if (phase !== 'in') return;
    if (captionsVisible) {
      captionsVisibleRef.current = false;
      setCaptionsVisible(false);
      sendData(DATA_TOPIC, { t: "caption-want", on: false }, 300_000);
      syncCaptionsRef.current(true);
      return;
    }
    captionsVisibleRef.current = true;
    setCaptionsVisible(true);
    sendData(DATA_TOPIC, { t: "caption-want", on: true }, 300_000);
    syncCaptionsRef.current(true);
    void retryCaptions();
  }, [phase, captionsVisible, retryCaptions, sendData]);

  useEffect(() => () => { leftIntentionallyRef.current = true; void teardown(); }, [teardown]);

  return {
    phase, error, endedReason, meeting, canControl, canEndForAll, selfAttendeeId, shareSupported,
    roster, tiles: Object.values(tiles), activeSpeakerId,
    micOn, camOn, sharing, handRaised, recording, reactions,
    chatMessages, chatUnread, videoDeviceCount,
    notice, clearNotice,
    background, setBackground, backgroundsSupported,
    togetherScene, toggleTogether,
    layout, theme, setRoomLayout, setRoomTheme,
    roomAudio, updateRoomAudio, audioBusy, noisePath,
    dealContext, lowerHand,
    isBackCamera: facingBack(),
    join, reset, bindAudio, bindVideoTile,
    toggleMic, toggleCam, switchCamera, toggleShare, toggleHand,
    sendReaction, sendChat, markChatRead,
    startRecording, stopRecording, leave, endMeeting,
    captionsVisible, toggleCaptions, captionStatus, captionLanguage, captionBusy, captionLines, captionBlocker, retryCaptions,
  };
}
