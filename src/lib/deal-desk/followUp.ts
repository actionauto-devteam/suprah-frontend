/**
 * Follow Up is a parking status for deals waiting on the customer.
 * It can be entered from every stage. Leaving it uses the existing stage API.
 */

import { STAGE_META, STAGE_ORDER } from './format';
import type { DealScope, DealStage } from './types';

export const FOLLOW_UP_STAGE = 'follow_up' as const;
export const FOLLOW_UP_LABEL = 'Follow Up';

export function isFollowUpStage(stage: unknown): boolean {
  return String(stage || '').trim() === FOLLOW_UP_STAGE;
}

/**
 * Dead is not a stage. The live backend freezes a dead deal (`followUp: false`)
 * and `changeStage` rejects `follow_up` until the deal is restored.
 */
export function canMoveToFollowUp(deal: { stage?: string | null; dead?: unknown } | null | undefined): boolean {
  if (!deal || deal.dead) return false;
  return !isFollowUpStage(deal.stage);
}

/** Closed banners keep the stage action up front, and repeat Follow Up under More. */
export function followUpInMoreMenu(deal: { stage?: string | null; dead?: unknown } | null | undefined): boolean {
  if (!canMoveToFollowUp(deal)) return false;
  return deal?.stage === 'signed' || deal?.stage === 'funded' || deal?.stage === 'cancelled';
}

export function followUpReturnStage(deal: { followUpFromStatus?: string | null } | null | undefined): DealStage | null {
  const raw = String(deal?.followUpFromStatus || '').trim();
  if (!raw || raw === FOLLOW_UP_STAGE) return null;
  if ((STAGE_ORDER as string[]).includes(raw)) return raw as DealStage;
  return null;
}

export function followUpReturnLabel(deal: { followUpFromStatus?: string | null } | null | undefined): string | null {
  const stage = followUpReturnStage(deal);
  if (!stage) return null;
  return STAGE_META[stage]?.label || stage;
}

export function followUpBackLabel(deal: { followUpFromStatus?: string | null } | null | undefined): string {
  const label = followUpReturnLabel(deal);
  return label ? `Back to ${label}` : 'Back to previous status';
}

/** Statuses the fallback picker can offer when followUpFromStatus is missing. */
export function followUpPickerStages(): { stage: DealStage; label: string }[] {
  return STAGE_ORDER.filter((stage) => stage !== FOLLOW_UP_STAGE).map((stage) => ({
    stage,
    label: STAGE_META[stage]?.label || stage,
  }));
}

/**
 * Queue tabs keep Follow Up deals off the worked lists.
 * The Follow Up tab is the only place those deals appear.
 */
export function dealFitsQueueScope(stage: unknown, scope: DealScope | string): boolean {
  const followUp = isFollowUpStage(stage);
  if (scope === 'follow_up') return followUp;
  if (scope === 'moved_off') return true;
  if (followUp) return false;
  return true;
}

export function stageMeta(stage: unknown): { label: string; short: string; tone: string; dot: string } {
  const key = String(stage || '') as DealStage;
  return STAGE_META[key] || {
    label: key || 'Unknown',
    short: key || 'Unknown',
    tone: 'bg-muted text-muted-foreground border-border',
    dot: 'bg-muted-foreground',
  };
}
