/**
 * Shared Suprah Meet layouts and themes.
 * Anyone in the room can change them. Switching only changes how tiles are
 * drawn — it does not rejoin the meeting or renegotiate media.
 *
 * Layouts: conference (default), together, classroom, presentation, gallery, speaker, sidebar.
 * Themes: default, midnight, daylight, slate, forest, showroom.
 */

export const MEET_LAYOUTS = [
  "conference",
  "together",
  "classroom",
  "presentation",
  "gallery",
  "speaker",
  "sidebar",
] as const;

export type MeetLayout = (typeof MEET_LAYOUTS)[number];

export const MEET_LAYOUT_META: { id: MeetLayout; label: string; description: string }[] = [
  { id: "conference", label: "Conference", description: "A panel of speakers up front, and the rest of the room behind them." },
  { id: "together", label: "Together", description: "Everyone sits in one shared scene." },
  { id: "classroom", label: "Classroom", description: "The presenter stays large. Everyone else is the class grid." },
  { id: "presentation", label: "Presentation", description: "Shared content fills the room, with the speaker in a thumbnail." },
  { id: "gallery", label: "Gallery", description: "Everyone in an equal grid." },
  { id: "speaker", label: "Speaker", description: "Whoever is talking fills the stage." },
  { id: "sidebar", label: "Sidebar", description: "One large video, with everyone else down the side." },
];

export const MEET_THEMES = [
  { id: "default", label: "Default", css: "#071410" },
  { id: "midnight", label: "Midnight", css: "linear-gradient(165deg,#05070d 0%,#10182b 100%)" },
  { id: "daylight", label: "Daylight", css: "linear-gradient(180deg,#f4f7f2 0%,#d5e6dc 100%)" },
  { id: "slate", label: "Slate", css: "linear-gradient(165deg,#1c2430 0%,#334155 100%)" },
  { id: "forest", label: "Forest", css: "linear-gradient(165deg,#07140c 0%,#14532d 100%)" },
  { id: "showroom", label: "Showroom", css: "linear-gradient(160deg,#071410 0%,#0d2b1f 55%,#134034 100%)" },
] as const;

export type MeetTheme = (typeof MEET_THEMES)[number]["id"];

export function isMeetLayout(value: unknown): value is MeetLayout {
  return typeof value === "string" && (MEET_LAYOUTS as readonly string[]).includes(value);
}

export function isMeetTheme(value: unknown): value is MeetTheme {
  return MEET_THEMES.some((theme) => theme.id === value);
}

export function themeCss(theme: MeetTheme): string {
  return MEET_THEMES.find((item) => item.id === theme)?.css ?? MEET_THEMES[0].css;
}

export interface PurposeSeat {
  id: string;
  self: boolean;
  pinned: boolean;
  speaking: boolean;
  hasVideo: boolean;
}

export interface PurposeArrangement {
  presenterId: string | null;
  panelIds: string[];
  audienceIds: string[];
  featuredIds: string[];
}

function prominence(person: PurposeSeat): number {
  return (person.pinned ? 0 : 8) + (person.speaking ? 0 : 4) + (person.hasVideo ? 0 : 2) + (person.self ? 1 : 0);
}

function byProminence(people: PurposeSeat[]): PurposeSeat[] {
  return [...people].sort((a, b) => prominence(a) - prominence(b) || a.id.localeCompare(b.id));
}

/** Stable seating. A re-render does not shuffle people on its own. */
export function arrangePurpose(layout: MeetLayout, people: PurposeSeat[]): PurposeArrangement {
  const ordered = byProminence(people);
  const presenterId = ordered[0]?.id ?? null;
  const rest = (id: string | null) => ordered.filter((person) => person.id !== id).map((person) => person.id);

  if (layout === "conference") {
    const panelIds = ordered.slice(0, Math.min(4, ordered.length)).map((person) => person.id);
    const panel = new Set(panelIds);
    return {
      presenterId,
      panelIds,
      audienceIds: ordered.filter((person) => !panel.has(person.id)).map((person) => person.id),
      featuredIds: panelIds,
    };
  }

  if (layout === "gallery" || layout === "together") {
    const seated = [...people].sort((a, b) => Number(a.self) - Number(b.self) || a.id.localeCompare(b.id));
    const ids = seated.map((person) => person.id);
    return { presenterId, panelIds: ids, audienceIds: [], featuredIds: ids };
  }

  return {
    presenterId,
    panelIds: presenterId ? [presenterId] : [],
    audienceIds: rest(presenterId),
    featuredIds: presenterId ? [presenterId] : [],
  };
}

export interface RoomSnapshot {
  layout: string;
  theme: string;
  noiseCancellation: boolean;
  volumeLeveling: boolean;
  echoReduction: boolean;
}

function layoutLabel(id: string): string {
  return MEET_LAYOUT_META.find((item) => item.id === id)?.label ?? id;
}

function themeLabel(id: string): string {
  return MEET_THEMES.find((item) => item.id === id)?.label ?? id;
}

/** One sentence for a shared layout, theme, or room-audio change. */
export function roomChangeNotice(input: { name: string; from: RoomSnapshot; to: RoomSnapshot }): string | null {
  const name = input.name.trim() || "Someone";
  const bits: string[] = [];
  const layoutChanged = input.from.layout !== input.to.layout;
  const themeChanged = input.from.theme !== input.to.theme;
  if (layoutChanged && themeChanged) {
    bits.push(`changed the layout to ${layoutLabel(input.to.layout)} and the theme to ${themeLabel(input.to.theme)}`);
  } else if (layoutChanged) {
    bits.push(`changed the layout to ${layoutLabel(input.to.layout)}`);
  } else if (themeChanged) {
    bits.push(`changed the theme to ${themeLabel(input.to.theme)}`);
  }
  const flags: [keyof RoomSnapshot, string][] = [
    ["noiseCancellation", "noise cancellation"],
    ["volumeLeveling", "volume leveling"],
    ["echoReduction", "echo reduction"],
  ];
  for (const [key, label] of flags) {
    if (input.from[key] === input.to[key]) continue;
    bits.push(`${input.to[key] ? "turned on" : "turned off"} ${label}`);
  }
  if (bits.length === 0) return null;
  if (bits.length === 1) return `${name} ${bits[0]}`;
  return `${name} ${bits.slice(0, -1).join(", ")} and ${bits[bits.length - 1]}`;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" ? value as Record<string, unknown> : null;
}

function actorOf(value: unknown): { id: string | null; name: string } | null {
  const actor = asRecord(value);
  const name = typeof actor?.name === "string" ? actor.name.trim() : "";
  if (!name) return null;
  return { id: actor?.id == null || actor.id === "" ? null : String(actor.id), name };
}

/** `meet:layout` / `meet:audio` and the matching POST body all carry `updatedBy`. */
export function readUpdatedBy(payload: unknown, prefer: "layout" | "audio" = "layout"): { id: string | null; name: string } | null {
  const raw = asRecord(payload);
  if (!raw) return null;
  const experience = asRecord(raw.experience);
  const audio = asRecord(raw.audio);
  const spots = prefer === "audio"
    ? [audio?.updatedBy, raw.updatedBy, experience?.updatedBy]
    : [experience?.updatedBy, raw.updatedBy, audio?.updatedBy];
  for (const spot of spots) {
    const actor = actorOf(spot);
    if (actor) return actor;
  }
  return null;
}

export function changeStamp(value: unknown): number | null {
  if (typeof value !== "string" && typeof value !== "number" && !(value instanceof Date)) return null;
  const time = new Date(value).getTime();
  return Number.isFinite(time) ? time : null;
}

/**
 * A meeting read can leave the server before a layout change is saved and
 * arrive after it. That older copy must not put the room back.
 * `matchesPending` is the change this client just asked for.
 */
export function shouldApplyRoomRevision(
  incomingStamp: number | null,
  appliedStamp: number | null,
  pendingBaseline: number | null,
  matchesPending: boolean,
): boolean {
  if (matchesPending) return true;
  if (incomingStamp != null && appliedStamp != null && incomingStamp < appliedStamp) return false;
  if (pendingBaseline != null && (incomingStamp == null || incomingStamp <= pendingBaseline)) return false;
  return true;
}
