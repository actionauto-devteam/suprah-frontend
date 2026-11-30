import { useSyncExternalStore, type KeyboardEvent } from "react";

const FINE_POINTER = "(pointer: fine)";

export function prefersEnterToSend(): boolean {
  return typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia(FINE_POINTER).matches;
}

function subscribeToPointer(onChange: () => void): () => void {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return () => {};
  const query = window.matchMedia(FINE_POINTER);
  query.addEventListener?.("change", onChange);
  return () => query.removeEventListener?.("change", onChange);
}

export function usePrefersEnterToSend(): boolean {
  return useSyncExternalStore(subscribeToPointer, prefersEnterToSend, () => false);
}

export function isSendShortcut(event: KeyboardEvent<HTMLElement>, plainEnterSends = true): boolean {
  if (event.key !== "Enter") return false;
  if (event.nativeEvent.isComposing || event.keyCode === 229) return false;
  if (event.metaKey || event.ctrlKey) return true;
  return plainEnterSends && !event.shiftKey && !event.altKey && prefersEnterToSend();
}
