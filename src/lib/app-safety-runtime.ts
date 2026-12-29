/**
 * Browser runtime for app-safety: availability, consent prompting, and the
 * in-memory blocked-id set used by chat sockets.
 */

import { isNativeApp } from "@/lib/native-app";
import {
  FALLBACK_AI_PROVIDERS,
  blockedIdSet,
  isAiConsentRequiredError,
  type AiConsentState,
  type AiProviderInfo,
  type UserBlock,
} from "@/lib/app-safety";

export type AppSafetyAvailability = "unknown" | "available" | "unavailable";

type ConsentResolver = (granted: boolean) => void;

export type ConsentTarget =
  | { kind: "account" }
  | { kind: "shop"; sessionId: string }
  | { kind: "webchat"; sessionId: string; token: string };

let availability: AppSafetyAvailability = "unknown";
let consentState: AiConsentState | null = null;
let blockedIds = new Set<string>();
let consentWaiters: ConsentResolver[] = [];
let consentPromptOpen = false;
let consentTarget: ConsentTarget = { kind: "account" };
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((listener) => listener());
}

export function subscribeAppSafety(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getAppSafetyAvailability(): AppSafetyAvailability {
  return availability;
}

export function setAppSafetyAvailability(next: AppSafetyAvailability) {
  availability = next;
  emit();
}

export function isAppSafetyAvailable(): boolean {
  return availability === "available";
}

export function getCachedConsent(): AiConsentState | null {
  return consentState;
}

export function setCachedConsent(next: AiConsentState | null) {
  consentState = next;
  emit();
}

export function getBlockedIdSet(): Set<string> {
  return blockedIds;
}

export function isSenderCurrentlyBlocked(senderId: string | null | undefined): boolean {
  return Boolean(senderId && blockedIds.has(String(senderId)));
}

export function setCachedBlocks(blocks: UserBlock[]) {
  blockedIds = blockedIdSet(blocks);
  emit();
}

export function currentAiProviders(): AiProviderInfo[] {
  return consentState?.providers?.length ? consentState.providers : FALLBACK_AI_PROVIDERS;
}

export function mobileClientHeaders(): Record<string, string> {
  if (typeof window === "undefined" || !isNativeApp()) return {};
  return { "X-Suprah-Client": "mobile" };
}

export function getConsentTarget(): ConsentTarget {
  return consentTarget;
}

export function requestAiConsentPrompt(target: ConsentTarget = { kind: "account" }): Promise<boolean> {
  if (typeof window === "undefined") return Promise.resolve(true);
  if (!isNativeApp()) return Promise.resolve(true);
  if (availability === "unavailable") return Promise.resolve(true);
  if (consentState?.granted && target.kind === "account") return Promise.resolve(true);

  consentTarget = target;
  consentPromptOpen = true;
  emit();
  return new Promise((resolve) => {
    consentWaiters.push(resolve);
  });
}

export function isAiConsentPromptOpen(): boolean {
  return consentPromptOpen;
}

export function resolveAiConsentPrompt(granted: boolean) {
  consentPromptOpen = false;
  const waiters = consentWaiters;
  consentWaiters = [];
  waiters.forEach((resolve) => resolve(granted));
  emit();
}

export async function ensureMobileAiConsent(): Promise<boolean> {
  if (typeof window === "undefined" || !isNativeApp()) return true;
  if (availability === "unavailable") return true;
  if (consentState?.granted) return true;
  return requestAiConsentPrompt();
}

export async function handleAiConsentRequired(error: unknown): Promise<boolean> {
  if (!isAiConsentRequiredError(error)) return false;
  if (availability === "unavailable") return false;
  return requestAiConsentPrompt();
}

export function notifyBlocksChanged() {
  emit();
}
