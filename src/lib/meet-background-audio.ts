/**
 * Keep meeting audio alive when the person leaves the meeting screen.
 *
 * Desktop browsers usually keep WebRTC running in a background tab. Phone
 * browsers, especially iOS Safari, often pause the microphone. The native
 * apps need OS background-audio support (declared in the iOS/Android
 * projects) plus this bridge, which starts that support while a meeting is
 * open and restores playback when the page is visible again.
 *
 * This module never mutes. Manual mute/unmute stays in the meeting controls.
 */

import { registerPlugin } from "@capacitor/core";
import { isNativeApp } from "@/lib/native-app";
import { resumeMeetingAudioContexts } from "@/lib/meet-audio";

export interface MeetCallAudioPlugin {
  start(options?: { microphone?: boolean }): Promise<void>;
  stop(): Promise<void>;
}

export const MeetCallAudio = registerPlugin<MeetCallAudioPlugin>("MeetCallAudio");

export const MOBILE_BROWSER_MEETING_HINT =
  "On a phone browser, switching apps can pause the microphone. Keep this meeting on screen, or use the Suprah app, to keep talking and listening.";

export function isMobileMeetingBrowser(userAgent = typeof navigator === "undefined" ? "" : navigator.userAgent, platform = typeof navigator === "undefined" ? "" : navigator.platform, touchPoints = typeof navigator === "undefined" ? 0 : navigator.maxTouchPoints ?? 0): boolean {
  if (/Android|iPhone|iPad|iPod/i.test(userAgent)) return true;
  return platform === "MacIntel" && touchPoints > 1;
}

/** Hint for phone browsers. Native apps get OS background audio instead. */
export function mobileBrowserMeetingHint(options: { nativeApp?: boolean; userAgent?: string; platform?: string; touchPoints?: number } = {}): string | null {
  const nativeApp = options.nativeApp ?? (typeof window !== "undefined" && isNativeApp());
  if (nativeApp) return null;
  if (!isMobileMeetingBrowser(options.userAgent, options.platform, options.touchPoints)) return null;
  return MOBILE_BROWSER_MEETING_HINT;
}

export async function startMeetingBackgroundAudio(options: { microphone?: boolean } = {}): Promise<void> {
  if (typeof window === "undefined" || !isNativeApp()) return;
  try {
    await MeetCallAudio.start({ microphone: options.microphone === true });
  } catch {
    // Older store builds do not include this plugin yet. The meeting still runs in the foreground.
  }
}

export async function stopMeetingBackgroundAudio(): Promise<void> {
  if (typeof window === "undefined" || !isNativeApp()) return;
  try {
    await MeetCallAudio.stop();
  } catch {
    // Ignore a missing plugin or an already stopped session.
  }
}

/** Resume remote playback and the room audio graph after the page was hidden. */
export async function recoverMeetingPlayback(audioEl: HTMLAudioElement | null): Promise<void> {
  resumeMeetingAudioContexts();
  if (!audioEl) return;
  try {
    if (audioEl.paused) await audioEl.play();
  } catch {
    // Autoplay can wait for the next tap; the meeting itself stays joined.
  }
}

/**
 * If the person is still unmuted, turn local transmission back on after a
 * system mute. A manual mute is left alone.
 */
export function restoreUnmutedLocalAudio(options: {
  micOn: boolean;
  isMuted: () => boolean;
  unmute: () => boolean;
}): boolean {
  if (!options.micOn) return false;
  if (!options.isMuted()) return true;
  return options.unmute();
}
