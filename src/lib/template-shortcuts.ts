/**
 * Message template shortcuts for the CRM lead message box: the one-tap
 * buttons above the box, the "/" search inside it, and filling a template
 * with the lead's details. The server fills templates with the same rules
 * (for the Chrome extension), so a template reads the same everywhere.
 */

/** How many templates one person can pin above the message box (the server checks it too). */
export const MAX_PINNED_TEMPLATES = 5;
/** Without pins, this many of the person's most-used templates show as buttons. */
export const MOST_USED_BUTTONS = 3;
/** The most matches the "/" search lists at once. */
export const SLASH_MATCH_LIMIT = 6;
export const TEMPLATE_TITLE_MAX = 120;
export const TEMPLATE_BODY_MAX = 5000;

export interface TemplateValues {
  firstName?: string | null;
  lastName?: string | null;
  vehicle?: string | null;
}

export interface ShortcutTemplate {
  _id: string;
  title: string;
  body: string;
  mine?: boolean;
  sharedWithTeam?: boolean;
  pinned?: boolean;
  pinnedAt?: string | null;
  myUsageCount?: number;
  canEdit?: boolean;
  /** Who can delete it (2026-12-11); an older server sends only canEdit. */
  canDelete?: boolean;
  /** The name of the person who added it (2026-12-11); null when that account is gone. */
  createdByName?: string | null;
  /** Who last edited it and when (2026-12-11); empty until someone edits it. */
  lastEditedAt?: string | null;
  lastEditedByName?: string | null;
  lastEditedByYou?: boolean;
}

const PLACEHOLDER_NAME = /^(unknown|n\/a|-+)$/i;

export function realName(value?: string | null): string {
  const name = String(value || "").trim();
  return name && !PLACEHOLDER_NAME.test(name) ? name : "";
}

/**
 * {{firstName}} becomes the first name, or "there" when it's missing or a
 * placeholder ("Unknown", "-"); {{lastName}} is left out (with its space)
 * when missing; {{vehicle}} becomes "vehicle" when the lead has no car yet.
 */
export function fillTemplateText(body: string, values: TemplateValues = {}): string {
  const firstName = realName(values.firstName) || "there";
  const lastName = realName(values.lastName);
  const vehicle = String(values.vehicle || "").trim() || "vehicle";
  const text = lastName ? body : body.replace(/[ \t]*\{\{lastName\}\}/g, "");
  return text
    .split("{{firstName}}").join(firstName)
    .split("{{lastName}}").join(lastName)
    .split("{{vehicle}}").join(vehicle);
}

/** Templates this person can use as their own shortcut (their own or the team's, not someone else's private one). */
export function canPin(template: ShortcutTemplate): boolean {
  return template.mine !== false || template.sharedWithTeam === true;
}

/**
 * The buttons above the message box: the person's pins in the order they
 * pinned them, or, with no pins, their 3 most-used templates.
 */
export function quickTemplates(templates: ShortcutTemplate[]): { items: ShortcutTemplate[]; pinned: boolean } {
  const usable = templates.filter(canPin);
  const pins = usable
    .filter((template) => template.pinned === true)
    .map((template, index) => ({ template, index, at: Date.parse(template.pinnedAt || "") }))
    .sort((a, b) => (Number.isNaN(a.at) ? Infinity : a.at) - (Number.isNaN(b.at) ? Infinity : b.at) || a.index - b.index)
    .map((entry) => entry.template)
    .slice(0, MAX_PINNED_TEMPLATES);
  if (pins.length) return { items: pins, pinned: true };
  const mostUsed = usable
    .map((template, index) => ({ template, index, uses: template.myUsageCount || 0 }))
    .sort((a, b) => b.uses - a.uses || a.index - b.index)
    .map((entry) => entry.template)
    .slice(0, MOST_USED_BUTTONS);
  return { items: mostUsed, pinned: false };
}

export function pinnedCount(templates: ShortcutTemplate[]): number {
  return templates.filter((template) => template.pinned === true && canPin(template)).length;
}

/**
 * The "/" search being typed right before the cursor, if any: "/" at the start
 * of the message or after a space, then letters with no space. Links and
 * fractions ("and/or", "1/2", "https://") never open it.
 */
export function slashQuery(text: string, cursor: number): { start: number; query: string } | null {
  const before = text.slice(0, Math.max(0, cursor));
  const match = /(^|\s)\/([^\s/]{0,40})$/.exec(before);
  if (!match) return null;
  return { start: before.length - match[2].length - 1, query: match[2] };
}

const squash = (value: string) => value.toLowerCase().replace(/\s+/g, "");

/** Templates whose title matches the "/" search: title starts first, then a word, then anywhere; then text matches. */
export function matchTemplates<T extends ShortcutTemplate>(templates: T[], query: string, limit: number = SLASH_MATCH_LIMIT): T[] {
  const needle = squash(query);
  const usable = templates.filter(canPin);
  if (!needle) return usable.slice(0, limit);
  const ranked = usable
    .map((template, index) => {
      const title = template.title.toLowerCase();
      let rank = -1;
      if (squash(title).startsWith(needle)) rank = 0;
      else if (title.split(/\s+/).some((word) => word.startsWith(needle))) rank = 1;
      else if (squash(title).includes(needle)) rank = 2;
      else if (squash(template.body).includes(needle)) rank = 3;
      return { template, index, rank };
    })
    .filter((entry) => entry.rank >= 0)
    .sort((a, b) => a.rank - b.rank || a.index - b.index);
  return ranked.slice(0, limit).map((entry) => entry.template);
}

/** Swaps the typed "/search" for the filled template and says where the cursor goes. */
export function applySlashTemplate(text: string, start: number, cursor: number, filled: string): { value: string; caret: number } {
  const value = text.slice(0, start) + filled + text.slice(cursor);
  return { value, caret: start + filled.length };
}

/** Whether the person viewing can delete a template: its maker, a manager, an admin, or staff with Finance access for team templates. */
export function canDeleteTemplate(template: ShortcutTemplate): boolean {
  return typeof template.canDelete === "boolean" ? template.canDelete : template.canEdit !== false;
}

/** "CR" for "Casey Rep", "C" for "Casey", "?" when there's no name. */
export function nameInitials(name?: string | null): string {
  const parts = String(name ?? "").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  const first = Array.from(parts[0])[0] ?? "";
  const last = parts.length > 1 ? Array.from(parts[parts.length - 1])[0] ?? "" : "";
  return (first + last).toUpperCase() || "?";
}

/** The initials on a template's avatar and what it says on hover or a long press (2026-12-11). */
export function templateMaker(template: ShortcutTemplate): { initials: string; label: string } {
  const name = String(template.createdByName ?? "").trim();
  if (template.mine !== false) return { initials: nameInitials(name || "You"), label: name ? `Added by you (${name})` : "Added by you" };
  if (!name) return { initials: "?", label: "Added by someone who is no longer on the team" };
  return { initials: nameInitials(name), label: `Added by ${name}` };
}

/** "Last edited by Jasmin Reyes, Dec 11" under the avatar's name (2026-12-11); null until someone edits it. */
export function templateEditedNote(template: ShortcutTemplate, now: Date = new Date()): string | null {
  if (!template.lastEditedAt) return null;
  const at = new Date(template.lastEditedAt);
  if (Number.isNaN(at.getTime())) return null;
  const name = String(template.lastEditedByName ?? "").trim();
  const who = template.lastEditedByYou ? "you" : name || "someone who is no longer on the team";
  const day = at.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: at.getFullYear() === now.getFullYear() ? undefined : "numeric",
  });
  return `Last edited by ${who}, ${day}`;
}
