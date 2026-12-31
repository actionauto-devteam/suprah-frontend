/**
 * Which meetings a person is already in, so the "Suprah Meet: … has an open room · Join now" card
 * isn't shown for them (2026-12-30). When a room opens, the server tells everyone invited, the host
 * included, so the card used to pop up over the very meeting the person was sitting in.
 */

/** The code of the Suprah Meet room page that is open, read the same way the room page reads it. */
export function meetRoomCodeOf(pathname: string | null | undefined): string | null {
  const match = /^\/(?:crm\/suprah-meet\/room|live-meet)\/([^/?#]+)\/?$/i.exec(pathname ?? "");
  if (!match) return null;
  let code = match[1];
  try { code = decodeURIComponent(code); } catch { /* a malformed address keeps its raw code */ }
  code = code.trim().toUpperCase();
  return code || null;
}

/** The open room page, plus the meeting the person is connected to (also while it is minimized). */
export function meetingsHere(pathname: string | null | undefined, activeCode: string | null | undefined): Set<string> {
  const here = new Set<string>();
  const room = meetRoomCodeOf(pathname);
  if (room) here.add(room);
  const active = String(activeCode ?? "").trim().toUpperCase();
  if (active) here.add(active);
  return here;
}

/** True when an alert is for one of those meetings. */
export function isMeetingHere(code: string | null | undefined, here: ReadonlySet<string>): boolean {
  const value = String(code ?? "").trim().toUpperCase();
  return value !== "" && here.has(value);
}
