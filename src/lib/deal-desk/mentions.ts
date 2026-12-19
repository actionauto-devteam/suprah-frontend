/**
 * Deal Desk thread @mentions.
 *
 * The composer keeps plain "@Name" in the message body and sends the matching
 * user ids separately:
 *
 *   POST /api/crm/deal-desk/deals/:dealId/messages
 *   { body: string, mentions: string[] }
 *
 * A push for that mention should carry either
 *   data.url = "https://www.suprah-app.com/crm/deal-desk/<dealId>"
 *   or data.dealId = "<dealId>"
 * (a relative url "/crm/deal-desk/<dealId>" is fine). The service worker,
 * the iOS tap handler, and the in-app notification bell all open that deal.
 * In-app notifications use the same fields on metadata (route or url, plus
 * dealId) and the type deal_desk_mention.
 */

export interface MentionPerson {
  id: string;
  name: string;
  email?: string;
  role?: string;
  /** Salesperson, desk, or finance on this deal. Listed first. */
  onDeal?: boolean;
}

export interface MentionQuery {
  /** Index of the "@" that starts the active query. */
  anchor: number;
  query: string;
}

export interface MentionSpan {
  kind: 'text' | 'mention';
  text: string;
}

const SAFE_ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/;
const MENTION_TYPES = new Set([
  'deal_desk_mention',
  'deal_mention',
  'deal_thread_mention',
  'deal_desk_message',
]);
const GENERIC_NOTIFICATION_PATHS = new Set([
  '',
  '/',
  '/notifications',
  '/crm',
  '/crm/',
  '/crm/notifications',
  '/crm/notifications/',
  '/crm/deal-desk',
  '/crm/deal-desk/',
]);

/** "@" at the start or after whitespace, then up to four name words. */
const ACTIVE_QUERY = /(^|\s)@([A-Za-z0-9.'’-]{0,40}(?:[ ][A-Za-z0-9.'’-]{0,40}){0,3})$/;

function cleanName(value: string): string {
  return value.trim().replace(/\s+/g, ' ');
}

export function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function isSafeMentionId(value: unknown): value is string {
  return typeof value === 'string' && SAFE_ID.test(value.trim()) && value.trim() !== 'new';
}

function readId(value: unknown): string {
  if (typeof value === 'number' && Number.isFinite(value)) return String(Math.trunc(value));
  if (typeof value !== 'string') return '';
  return value.trim();
}

export function mentionQueryAtCaret(text: string, caret: number): MentionQuery | null {
  if (!Number.isInteger(caret) || caret < 0 || caret > text.length) return null;
  const before = text.slice(0, caret);
  const match = ACTIVE_QUERY.exec(before);
  if (!match) return null;
  return { anchor: before.length - match[2].length - 1, query: match[2] };
}

export function insertMention(text: string, anchor: number, caret: number, name: string): { text: string; caret: number } {
  const clean = cleanName(name);
  if (!clean || anchor < 0 || anchor > text.length || caret < anchor || caret > text.length) {
    return { text, caret: Math.max(0, Math.min(caret, text.length)) };
  }
  const token = `@${clean} `;
  return { text: text.slice(0, anchor) + token + text.slice(caret), caret: anchor + token.length };
}

export function removeMention(text: string, name: string): string {
  const clean = cleanName(name);
  if (!clean) return text;
  const pattern = new RegExp(`(^|[^\\w@])@${escapeRegExp(clean)}(?=$|[^A-Za-z0-9_'’.-]) ?`, 'gi');
  return text.replace(pattern, '$1');
}

function namePattern(names: string[]): RegExp | null {
  const unique = [...new Set(names.map(cleanName).filter(Boolean))].sort((a, b) => b.length - a.length || a.localeCompare(b));
  if (!unique.length) return null;
  return new RegExp(`(^|[^\\w@])@(${unique.map(escapeRegExp).join('|')})(?=$|[^A-Za-z0-9_'’.-])`, 'gi');
}

interface MentionHit {
  start: number;
  end: number;
  text: string;
  id?: string;
}

function mentionHits(text: string, names: string[]): MentionHit[] {
  const hits: MentionHit[] = [];
  const token = /@\[([^\]\n]+)\]\(([^)\s]+)\)/g;
  let tokenMatch: RegExpExecArray | null;
  while ((tokenMatch = token.exec(text))) {
    const id = readId(tokenMatch[2]);
    hits.push({
      start: tokenMatch.index,
      end: tokenMatch.index + tokenMatch[0].length,
      text: `@${cleanName(tokenMatch[1])}`,
      id: isSafeMentionId(id) ? id : undefined,
    });
  }
  const pattern = namePattern(names);
  if (pattern) {
    let nameMatch: RegExpExecArray | null;
    while ((nameMatch = pattern.exec(text))) {
      const start = nameMatch.index + nameMatch[1].length;
      hits.push({ start, end: start + 1 + nameMatch[2].length, text: text.slice(start, start + 1 + nameMatch[2].length) });
    }
  }
  hits.sort((a, b) => a.start - b.start || b.end - a.end);
  const kept: MentionHit[] = [];
  let cursor = 0;
  for (const hit of hits) {
    if (hit.start < cursor) continue;
    kept.push(hit);
    cursor = hit.end;
  }
  return kept;
}

export function splitMentionText(text: string, names: readonly string[] = []): MentionSpan[] {
  if (!text) return [];
  const hits = mentionHits(text, [...names]);
  if (!hits.length) return [{ kind: 'text', text }];
  const spans: MentionSpan[] = [];
  let cursor = 0;
  for (const hit of hits) {
    if (hit.start > cursor) spans.push({ kind: 'text', text: text.slice(cursor, hit.start) });
    spans.push({ kind: 'mention', text: hit.text });
    cursor = hit.end;
  }
  if (cursor < text.length) spans.push({ kind: 'text', text: text.slice(cursor) });
  return spans;
}

export function extractMentionIds(text: string, people: readonly MentionPerson[]): string[] {
  const directory = new Map<string, string[]>();
  for (const person of people) {
    const id = readId(person?.id);
    const name = cleanName(person?.name || '');
    if (!isSafeMentionId(id) || !name) continue;
    const key = name.toLowerCase();
    const ids = directory.get(key) || [];
    if (!ids.includes(id)) ids.push(id);
    directory.set(key, ids);
  }
  const ids: string[] = [];
  const seen = new Set<string>();
  const add = (id: string | undefined) => {
    if (!id || seen.has(id) || !isSafeMentionId(id)) return;
    seen.add(id);
    ids.push(id);
  };
  for (const hit of mentionHits(text, [...directory.keys()])) {
    if (hit.id) add(hit.id);
    const name = hit.text.startsWith('@') ? hit.text.slice(1) : hit.text;
    for (const id of directory.get(cleanName(name).toLowerCase()) || []) add(id);
  }
  return ids;
}

export function messageMentionPayload(text: string, people: readonly MentionPerson[]): { body: string; mentions: string[] } {
  const body = text.trim();
  return { body, mentions: extractMentionIds(body, people) };
}

export function mergeMentionPeople(groups: readonly (readonly MentionPerson[])[]): MentionPerson[] {
  const byId = new Map<string, MentionPerson>();
  for (const group of groups) {
    for (const person of group || []) {
      const id = readId(person?.id);
      const name = cleanName(person?.name || '');
      if (!isSafeMentionId(id) || !name) continue;
      const prev = byId.get(id);
      if (!prev) {
        byId.set(id, { id, name, email: person.email, role: person.role, onDeal: person.onDeal });
        continue;
      }
      byId.set(id, {
        id,
        name: name || prev.name,
        email: person.email || prev.email,
        role: prev.onDeal && prev.role ? prev.role : person.role || prev.role,
        onDeal: Boolean(prev.onDeal || person.onDeal),
      });
    }
  }
  return [...byId.values()];
}

export function peopleFromDirectory(
  rows: readonly { id?: string; name?: string; email?: string; role?: string }[] | null | undefined,
): MentionPerson[] {
  return mergeMentionPeople([(rows || []).map((row) => ({
    id: row?.id || '',
    name: row?.name || '',
    email: row?.email,
    role: row?.role,
  }))]);
}

type PersonRef = { id?: string | null; name?: string | null } | null | undefined;

export function participantPeople(deal: {
  salesperson?: PersonRef;
  reviewer?: PersonRef;
  financeManager?: PersonRef;
  createdBy?: PersonRef;
  offer?: { fmId?: string | null; fmName?: string | null } | null;
} | null | undefined): MentionPerson[] {
  if (!deal) return [];
  const rows: MentionPerson[] = [];
  const add = (ref: PersonRef, role: string) => {
    rows.push({ id: ref?.id || '', name: ref?.name || '', role, onDeal: true });
  };
  add(deal.salesperson, 'Salesperson');
  add(deal.reviewer, 'Desk');
  add(deal.financeManager, 'Finance');
  if (!readId(deal.financeManager?.id) && deal.offer?.fmId) {
    add({ id: deal.offer.fmId, name: deal.offer.fmName }, 'Finance');
  }
  add(deal.createdBy, 'Started the deal');
  return mergeMentionPeople([rows]);
}

export function filterMentionCandidates(people: readonly MentionPerson[], query: string, limit = 8): MentionPerson[] {
  const q = cleanName(query).toLowerCase();
  const seen = new Set<string>();
  const scored: { person: MentionPerson; score: number }[] = [];
  for (const person of people) {
    const id = readId(person?.id);
    const name = cleanName(person?.name || '');
    if (!isSafeMentionId(id) || !name || seen.has(id)) continue;
    seen.add(id);
    const nameKey = name.toLowerCase();
    const email = (person.email || '').toLowerCase();
    const role = (person.role || '').toLowerCase();
    let score = 0;
    if (!q) score = person.onDeal ? 2 : 1;
    else if (nameKey.startsWith(q)) score = 100;
    else if (nameKey.includes(q)) score = 80;
    else if (email.startsWith(q)) score = 60;
    else if (email.includes(q)) score = 40;
    else if (role.includes(q)) score = 20;
    if (!score) continue;
    if (q && person.onDeal) score += 5;
    scored.push({ person: { ...person, id, name }, score });
  }
  scored.sort((a, b) => b.score - a.score || a.person.name.localeCompare(b.person.name));
  return scored.slice(0, Math.max(0, limit)).map((row) => row.person);
}

function parseDealDeskLocation(url: string): string | null {
  let parsed: URL;
  try {
    parsed = new URL(url, 'https://www.suprah-app.com');
  } catch {
    return null;
  }
  if (parsed.username || parsed.password) return null;
  const parts = parsed.pathname.split('/').filter(Boolean);
  if (parts.length !== 3 || parts[0] !== 'crm' || parts[1] !== 'deal-desk') return null;
  let id = parts[2];
  try {
    id = decodeURIComponent(id);
  } catch {
    return null;
  }
  if (!isSafeMentionId(id)) return null;
  return `/crm/deal-desk/${encodeURIComponent(id)}${parsed.search}${parsed.hash}`;
}

function isGenericNotificationUrl(url: string): boolean {
  if (!url) return true;
  try {
    const parsed = new URL(url, 'https://www.suprah-app.com');
    return GENERIC_NOTIFICATION_PATHS.has(parsed.pathname);
  } catch {
    return false;
  }
}

/**
 * App path for a deal notification. A deal-desk url wins. A dealId is used
 * when the url is missing or only points at a generic inbox. A specific
 * other url (a lead, a chat, a load) is left alone.
 */
export function dealDeskNotificationPath(data: { url?: unknown; dealId?: unknown } | null | undefined): string | null {
  if (!data || typeof data !== 'object') return null;
  const url = typeof data.url === 'string' ? data.url.trim() : '';
  if (url) {
    const fromUrl = parseDealDeskLocation(url);
    if (fromUrl) return fromUrl;
    if (!isGenericNotificationUrl(url)) return null;
  }
  const id = readId(data.dealId);
  if (!isSafeMentionId(id)) return null;
  return `/crm/deal-desk/${encodeURIComponent(id)}`;
}

/** Absolute url on the worker or app origin, for a push click. */
export function dealDeskNotificationHref(
  data: { url?: unknown; dealId?: unknown } | null | undefined,
  origin: string,
): string | null {
  const path = dealDeskNotificationPath(data);
  if (!path) return null;
  try {
    const base = new URL(origin);
    if (base.protocol !== 'http:' && base.protocol !== 'https:') return null;
    return new URL(path, base.origin).href;
  } catch {
    return null;
  }
}

/**
 * In-app bell route. Any notification whose route/url is already a deal opens
 * that deal. Mention types also open from dealId when the stored route is
 * missing or points somewhere else.
 */
export function dealDeskMentionRoute(type: string, metadata?: object | null): string | null {
  const meta = (metadata ?? null) as { route?: unknown; url?: unknown; dealId?: unknown } | null;
  const route = typeof meta?.route === 'string' ? meta.route : '';
  const url = typeof meta?.url === 'string' ? meta.url : '';
  const located = dealDeskNotificationPath({ url: url || route, dealId: meta?.dealId });
  if (located) return located;
  if (!MENTION_TYPES.has(type)) return null;
  const id = readId(meta?.dealId);
  return isSafeMentionId(id) ? `/crm/deal-desk/${encodeURIComponent(id)}` : null;
}
