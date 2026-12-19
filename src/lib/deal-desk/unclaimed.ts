/**
 * Soft “Unclaimed” rule for the Deal Queue.
 *
 * A deal is unclaimed when it is past Waiting pickup and no person owns it.
 * Desk owner is `reviewer`; Finance Manager is `financeManager`. Any FM
 * assignment counts as claimed. A reviewer counts as a person unless the
 * payload marks a bot/system pickup, or the reviewer id is in the configured
 * desk-bot account list.
 *
 * Queue summaries today only send `{ id, name }` for reviewer / FM. There is
 * no pickup source, actor, or isBot flag on the list payload, so automated
 * desk-bot pickup reviewer IDs are used. Defaults apply when
 * `NEXT_PUBLIC_DEAL_DESK_BOT_REVIEWER_IDS` is unset. Set that env to a
 * comma-separated id list to override, or to `none` / `off` to disable.
 */

/** Automated desk-bot pickup reviewer IDs used when the env override is unset. */
export const DEFAULT_BOT_REVIEWER_IDS = [
  '69da55c3af11cf0737a9b4e9',
  '69dd184dfd6a799036680f4f',
] as const;

export const PAST_PICKUP_STAGES = [
  'picked_up',
  'processing',
  'needs_info',
  'structured',
  'ready_for_fi',
  'offered',
  'working',
  'in_fi',
] as const;

export type PastPickupStage = (typeof PAST_PICKUP_STAGES)[number];

const PAST_PICKUP = new Set<string>(PAST_PICKUP_STAGES);

const BOT_PICKUP_TOKENS = new Set(['bot', 'system', 'agent', 'auto', 'automation', 'desk_bot', 'desk-bot']);

export interface UnclaimedPerson {
  id?: string | null;
  name?: string | null;
  isBot?: boolean | null;
  isAgent?: boolean | null;
  isSystem?: boolean | null;
}

export interface UnclaimedDealInput {
  stage?: string | null;
  dead?: unknown;
  reviewer?: UnclaimedPerson | null;
  financeManager?: UnclaimedPerson | null;
  pickupSource?: string | null;
  pickupActor?: string | UnclaimedPerson | null;
  pickedUpBy?: string | UnclaimedPerson | null;
  pickup?: {
    source?: string | null;
    actor?: string | UnclaimedPerson | null;
    by?: string | UnclaimedPerson | null;
    isAgent?: boolean | null;
    isBot?: boolean | null;
    isSystem?: boolean | null;
  } | null;
}

export interface UnclaimedOptions {
  botReviewerIds?: readonly string[] | null;
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function hasPerson(person: UnclaimedPerson | null | undefined): boolean {
  if (!person) return false;
  return !!(text(person.id) || text(person.name));
}

function personIsFlaggedBot(person: UnclaimedPerson | null | undefined): boolean {
  if (!person) return false;
  return person.isBot === true || person.isAgent === true || person.isSystem === true;
}

function tokenLooksLikeBot(value: unknown): boolean {
  const raw = text(value).toLowerCase().replace(/\s+/g, '_');
  return !!raw && BOT_PICKUP_TOKENS.has(raw);
}

function actorLooksLikeBot(actor: string | UnclaimedPerson | null | undefined): boolean {
  if (!actor) return false;
  if (typeof actor === 'string') return tokenLooksLikeBot(actor);
  return personIsFlaggedBot(actor) || tokenLooksLikeBot(actor.id) || tokenLooksLikeBot(actor.name);
}

/** Comma-separated user ids from env or a caller-supplied list. */
export function parseBotReviewerIds(raw?: string | readonly string[] | null): string[] {
  const parts = Array.isArray(raw) ? raw : String(raw || '').split(',');
  const ids: string[] = [];
  const seen = new Set<string>();
  for (const part of parts) {
    const id = text(part);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    ids.push(id);
  }
  return ids;
}

/**
 * Resolve automated desk-bot pickup reviewer IDs.
 * Unset / blank env uses the defaults. `none` or `off` disables the list.
 * Any other value replaces the defaults.
 */
export function configuredBotReviewerIds(raw: string | null | undefined = process.env.NEXT_PUBLIC_DEAL_DESK_BOT_REVIEWER_IDS): string[] {
  if (raw == null || !String(raw).trim()) return [...DEFAULT_BOT_REVIEWER_IDS];
  const value = String(raw).trim().toLowerCase();
  if (value === 'none' || value === 'off') return [];
  return parseBotReviewerIds(raw);
}

export function isPastPickupStage(stage?: string | null): boolean {
  return PAST_PICKUP.has(String(stage || ''));
}

/**
 * True when a pickup looks automated: payload flags, or reviewer id is a
 * configured desk-bot account. A human reviewer is not a bot pickup.
 */
export function isBotPickup(deal: UnclaimedDealInput | null | undefined, options?: UnclaimedOptions): boolean {
  if (!deal) return false;
  if (deal.pickup?.isBot === true || deal.pickup?.isAgent === true || deal.pickup?.isSystem === true) return true;
  if (tokenLooksLikeBot(deal.pickupSource) || tokenLooksLikeBot(deal.pickup?.source)) return true;
  if (actorLooksLikeBot(deal.pickupActor) || actorLooksLikeBot(deal.pickedUpBy)) return true;
  if (actorLooksLikeBot(deal.pickup?.actor) || actorLooksLikeBot(deal.pickup?.by)) return true;
  if (personIsFlaggedBot(deal.reviewer)) return true;
  const reviewerId = text(deal.reviewer?.id);
  if (!reviewerId) return false;
  const botIds = parseBotReviewerIds(options?.botReviewerIds ?? configuredBotReviewerIds());
  return botIds.includes(reviewerId);
}

function hasHumanOwner(deal: UnclaimedDealInput, options?: UnclaimedOptions): boolean {
  if (hasPerson(deal.financeManager)) return true;
  if (!hasPerson(deal.reviewer)) return false;
  return !isBotPickup(deal, options);
}

/**
 * Unclaimed: past Waiting pickup, not Dead, and no human desk owner or FM.
 * Submitted / Waiting pickup stays out — those deals are still in the pickup queue.
 */
export function isUnclaimedDeal(deal: UnclaimedDealInput | null | undefined, options?: UnclaimedOptions): boolean {
  if (!deal || deal.dead) return false;
  if (!isPastPickupStage(deal.stage)) return false;
  return !hasHumanOwner(deal, options);
}

export function countUnclaimedDeals(deals: readonly UnclaimedDealInput[] | null | undefined, options?: UnclaimedOptions): number {
  if (!deals?.length) return 0;
  let n = 0;
  for (const deal of deals) if (isUnclaimedDeal(deal, options)) n += 1;
  return n;
}
