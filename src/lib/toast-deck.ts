/**
 * One toast card at a time (2026-11-13): when several toasts are open, the card
 * shows one of them and a button on its right steps through the rest
 * (1 → 2 → 3 → back to 1). These are the deck's rules, kept free of React so
 * they can be tested on their own.
 *
 * Toasts are listed newest first, as the toast library keeps them.
 */

export type DeckToastId = string | number;

/** The library's own default, used when a toast doesn't set its duration. */
export const DEFAULT_TOAST_LIFETIME = 4000;

/** The toast after the one on show; after the last one comes the first again. */
export function nextDeckIndex(current: number, count: number): number {
  if (count <= 0) return 0;
  return (((current + 1) % count) + count) % count;
}

/**
 * Which toast to show after the list changed:
 * - a toast that just arrived shows at once;
 * - otherwise the toast on show stays on show;
 * - if that one closed, the one that took its place shows (or the last one).
 */
export function deckIndexAfterChange(
  previousIds: readonly DeckToastId[],
  nextIds: readonly DeckToastId[],
  shownId: DeckToastId | null,
  shownIndex: number,
): number {
  if (nextIds.length === 0) return 0;
  const arrived = nextIds.find((id) => !previousIds.includes(id));
  if (arrived !== undefined) return nextIds.indexOf(arrived);
  if (shownId !== null) {
    const stillOpen = nextIds.indexOf(shownId);
    if (stillOpen !== -1) return stillOpen;
  }
  return Math.min(Math.max(shownIndex, 0), nextIds.length - 1);
}

/**
 * How long a toast stays on screen, in ms. Loading toasts (including a
 * promise toast still waiting) stay until they're updated or dismissed.
 */
export function toastLifetime(
  toast: { type?: string; duration?: number },
  fallback: number = DEFAULT_TOAST_LIFETIME,
): number {
  if (toast.type === "loading") return Infinity;
  if (typeof toast.duration === "number" && toast.duration > 0) return toast.duration;
  return fallback;
}

/**
 * How long a toast waits behind the one on screen before it closes by itself:
 * long enough to look through them, short enough that they can't pile up
 * (2026-12-03: 43 messages were waiting on a phone, a minute each).
 */
export const WAITING_LIFETIME = 30_000;

export function waitingLifetime(
  toast: { type?: string; duration?: number },
  fallback: number = DEFAULT_TOAST_LIFETIME,
): number {
  return Math.max(toastLifetime(toast, fallback), WAITING_LIFETIME);
}

/**
 * Which toasts use up their time on screen right now: the one on show. While
 * the one on show is still loading ("Preparing…"), the waiting ones do instead
 * and close on their own, as they did before the one-card deck (2026-11-14).
 * Every other waiting toast uses up its waiting time (see waitingLifetime).
 */
export function countingDownIds(
  toasts: ReadonlyArray<{ id: DeckToastId; type?: string; duration?: number }>,
  shownIndex: number,
  fallback: number = DEFAULT_TOAST_LIFETIME,
): DeckToastId[] {
  const shown = toasts[shownIndex];
  if (!shown) return [];
  if (toastLifetime(shown, fallback) !== Infinity) return [shown.id];
  return toasts
    .filter((toast, index) => index !== shownIndex && toastLifetime(toast, fallback) !== Infinity)
    .map((toast) => toast.id);
}

/** The switch button's position text, e.g. "2 of 3". */
export function deckPositionLabel(index: number, count: number): string {
  return `${Math.min(index, Math.max(count - 1, 0)) + 1} of ${count}`;
}

/** What the switch button says to screen readers. */
export function deckSwitchLabel(index: number, count: number): string {
  const next = nextDeckIndex(index, count) + 1;
  return `Message ${index + 1} of ${count}. Show message ${next}.`;
}

/** Which toasts "Clear all" closes: all but the ones still loading or that can't be closed. */
export function clearableToasts<T extends { type?: string; dismissible?: boolean }>(toasts: readonly T[]): T[] {
  return toasts.filter((toast) => toast.dismissible !== false && toast.type !== "loading");
}

// ─── Swiping a toast away ─────────────────────────────────────────────────────

export type SwipeAxis = "x" | "y";
/** The screen edge the toasts sit at: a swipe towards it closes them too. */
export type SwipeEdge = "top" | "bottom";

/** Movement before a press counts as a swipe, so a tap that slips a little is still a tap. */
const SWIPE_START_DISTANCE = 8;
/** How far a toast must be swiped to close it, in px. */
const SWIPE_CLOSE_DISTANCE: Record<SwipeAxis, number> = { x: 64, y: 32 };

/** Sideways or up/down, decided once the press has moved enough; null until then. */
export function swipeAxis(dx: number, dy: number): SwipeAxis | null {
  if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE_START_DISTANCE) return null;
  return Math.abs(dx) >= Math.abs(dy) ? "x" : "y";
}

/** How far the toast follows the swipe: either way sideways, but only towards its own edge up or down. */
export function swipeShift(axis: SwipeAxis, dx: number, dy: number, edge: SwipeEdge): number {
  if (axis === "x") return dx;
  return edge === "top" ? Math.min(0, dy) : Math.max(0, dy);
}

export function swipeCloses(axis: SwipeAxis, shift: number): boolean {
  return Math.abs(shift) >= SWIPE_CLOSE_DISTANCE[axis];
}
