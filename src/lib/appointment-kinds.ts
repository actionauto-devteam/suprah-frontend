/**
 * Appointments page → Show (2026-12-28): each person picks which kinds of
 * entries the calendar, Upcoming and History show, so a salesperson's
 * calendar isn't cluttered. It only changes what this page shows: nothing is
 * deleted or changed, and texts, reminders and Google Calendar stay the same.
 */

export const ENTRY_KINDS = ["appointment", "event", "task", "reminder"] as const
export type EntryKind = (typeof ENTRY_KINDS)[number]

/** This device remembers the kinds someone hid, like "Show appointments for". */
export const HIDDEN_KINDS_STORAGE_KEY = "crm-appointments-hidden-kinds"

const KIND_NAMES: Record<EntryKind, string> = {
  appointment: "Appointments",
  event: "Events",
  task: "Tasks",
  reminder: "Reminders",
}

export const kindName = (kind: EntryKind): string => KIND_NAMES[kind]

const isKind = (value: unknown): value is EntryKind =>
  typeof value === "string" && (ENTRY_KINDS as readonly string[]).includes(value)

/** In the same order as the buttons, each kind once. */
const inOrder = (kinds: readonly unknown[]): EntryKind[] => ENTRY_KINDS.filter((kind) => kinds.includes(kind))

/**
 * What this device remembered. Everything shows at first; anything it can't
 * read, or a kind it doesn't know, is left out, and everything hidden means
 * nothing is.
 */
export function readHiddenKinds(saved: unknown): EntryKind[] {
  if (typeof saved !== "string" || !saved) return []
  try {
    const parsed: unknown = JSON.parse(saved)
    if (!Array.isArray(parsed)) return []
    const hidden = inOrder(parsed.filter(isKind))
    return hidden.length < ENTRY_KINDS.length ? hidden : []
  } catch {
    return []
  }
}

type KindsStorage = Pick<Storage, "getItem" | "setItem">

/** A browser that refuses its storage (private mode, full) still shows the page. */
export function loadHiddenKinds(storage: KindsStorage | null | undefined): EntryKind[] {
  try {
    return readHiddenKinds(storage?.getItem(HIDDEN_KINDS_STORAGE_KEY))
  } catch {
    return []
  }
}

export function saveHiddenKinds(storage: KindsStorage | null | undefined, hidden: readonly EntryKind[]): void {
  try {
    storage?.setItem(HIDDEN_KINDS_STORAGE_KEY, JSON.stringify(inOrder(hidden)))
  } catch {
    // Only this device's memory of the choice is lost; the page still follows it.
  }
}

/** Turns one kind on or off. The last kind shown stays on, so the page is never empty by choice. */
export function toggleKind(hidden: readonly EntryKind[], kind: EntryKind): EntryKind[] {
  if (hidden.includes(kind)) return inOrder(hidden.filter((each) => each !== kind))
  const next = inOrder([...hidden, kind])
  return next.length < ENTRY_KINDS.length ? next : inOrder(hidden)
}

/**
 * Whether the page shows this entry. One with no kind is an appointment, as
 * everywhere else in Suprah; a kind this page doesn't know always shows.
 */
export function isKindShown(entry: { entryType?: unknown } | null | undefined, hidden: readonly EntryKind[]): boolean {
  if (!hidden.length) return true
  const kind = typeof entry?.entryType === "string" && entry.entryType ? entry.entryType : "appointment"
  return !isKind(kind) || !hidden.includes(kind)
}

/** Says what's hidden and where, e.g. "Hiding events and tasks on the calendar, Upcoming and History." */
export function hiddenKindsNote(hidden: readonly EntryKind[]): string | null {
  const names = inOrder(hidden).map((kind) => KIND_NAMES[kind].toLowerCase())
  if (!names.length) return null
  const list = names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`
  return `Hiding ${list} on the calendar, Upcoming and History.`
}
