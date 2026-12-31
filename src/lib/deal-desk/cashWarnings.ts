/**
 * Soft cash-deal and lender warnings from Deal Desk / Deal Builder.
 * Missing fields stay hidden so older payloads keep today's layout.
 * These never block submit, F&I, or Mark signed.
 */

export const CASH_TRADE_CONFIRM_CODE = 'cash_trade_confirm';
export const CASH_TRADE_CONFIRM_LABEL = 'Confirm there is no trade-in';
export const CASH_TO_FINANCE_CODE = 'cash_closed_as_finance';
export const DC_TRADE_DATA_MISSING_CODE = 'dc_trade_data_missing';
export const DC_NEGATIVE_EQUITY_CODE = 'dc_negative_equity';
export const AFCU_DTI_FALLBACK_CODE = 'afcu_dti_cyprus_fallback';
export const AFCU_DTI_FALLBACK_MESSAGE =
  'America First cut this deal back for DTI. Try Cyprus Credit Union as the fallback.';
export const RATES_UNVERIFIED_LABEL = "Unverified: hasn't matched recent funded deals";
export const CYPRUS_FALLBACK_FOR = 'america-first-cu';

const WARNING_LABELS: Record<string, string> = {
  [CASH_TRADE_CONFIRM_CODE]: CASH_TRADE_CONFIRM_LABEL,
  [CASH_TO_FINANCE_CODE]: 'DealersCloud shows Finance',
  [DC_TRADE_DATA_MISSING_CODE]: 'DealersCloud trade amounts missing',
  [DC_NEGATIVE_EQUITY_CODE]: 'Negative equity on DealersCloud trade',
  [AFCU_DTI_FALLBACK_CODE]: 'Try Cyprus Credit Union',
};

export interface DealWarningView {
  code: string;
  label: string;
  message: string;
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function lenderFromFinanceMessage(message: string): string {
  const match = message.match(/\bwith\s+(.+?)\.\s+The Signed stage is unchanged/i);
  return match?.[1]?.trim() || '';
}

function labelFor(code: string, label: string, message: string): string {
  if (code === CASH_TO_FINANCE_CODE) {
    const lender = lenderFromFinanceMessage(message);
    return lender ? `DealersCloud shows Finance · ${lender}` : WARNING_LABELS[code];
  }
  return label || WARNING_LABELS[code] || message || code;
}

function rowFromUnknown(item: unknown): DealWarningView | null {
  if (!item || typeof item !== 'object') return null;
  const row = item as Record<string, unknown>;
  const code = text(row.code);
  const message = text(row.message) || text(row.label);
  const label = labelFor(code, text(row.label), message);
  if (!code && !label) return null;
  return { code: code || label, label: label || message, message: message || label };
}

function pushUnique(out: DealWarningView[], seen: Set<string>, row: DealWarningView | null) {
  if (!row) return;
  const key = row.code || row.label;
  if (seen.has(key)) return;
  seen.add(key);
  out.push(row);
}

/** Soft desk warnings from `warnings[]`, plus `cash_trade_confirm` on missingItems. */
export function dealWarnings(deal: {
  warnings?: unknown;
  missingItems?: unknown;
  missing?: unknown;
} | null | undefined): DealWarningView[] {
  if (!deal) return [];
  const out: DealWarningView[] = [];
  const seen = new Set<string>();
  if (Array.isArray(deal.warnings)) {
    for (const item of deal.warnings) pushUnique(out, seen, rowFromUnknown(item));
  }
  const lists = [deal.missingItems, deal.missing];
  for (const list of lists) {
    if (!Array.isArray(list)) continue;
    for (const item of list) {
      if (!item || typeof item !== 'object') continue;
      const row = item as Record<string, unknown>;
      if (text(row.code) !== CASH_TRADE_CONFIRM_CODE) continue;
      pushUnique(out, seen, {
        code: CASH_TRADE_CONFIRM_CODE,
        label: text(row.label) || CASH_TRADE_CONFIRM_LABEL,
        message: text(row.message) || text(row.label) || CASH_TRADE_CONFIRM_LABEL,
      });
    }
  }
  return out;
}

/** Mark signed (and similar) responses: `warning` string and/or `warnings[]`. */
export function signedResponseWarnings(payload: unknown): string[] {
  if (!payload || typeof payload !== 'object') return [];
  const body = payload as Record<string, unknown>;
  const out: string[] = [];
  const seen = new Set<string>();
  const add = (value: string) => {
    const line = value.trim();
    if (!line || seen.has(line)) return;
    seen.add(line);
    out.push(line);
  };
  if (typeof body.warning === 'string') add(body.warning);
  if (Array.isArray(body.warnings)) {
    for (const item of body.warnings) {
      if (typeof item === 'string') add(item);
      else if (item && typeof item === 'object') {
        const row = item as Record<string, unknown>;
        add(text(row.message) || text(row.label));
      }
    }
  }
  const deal = body.deal && typeof body.deal === 'object' ? (body.deal as { warnings?: unknown }) : null;
  if (deal && Array.isArray(deal.warnings)) {
    for (const item of deal.warnings) {
      const row = rowFromUnknown(item);
      if (row) add(row.message);
    }
  }
  return out;
}

export function ratesUnverifiedVisible(match: { ratesUnverified?: boolean | null; name?: string | null; partnerKey?: string | null } | null | undefined): boolean {
  if (match?.ratesUnverified === true) return true;
  const name = text(match?.name).toLowerCase();
  const key = text(match?.partnerKey).toLowerCase();
  return key === 'ridgeline-fcu' || key === 'alpine-fcu' || key === 'oe-fcu' || name.includes('ridgeline') || name.includes('alpine') || name.includes('oe federal') || name.includes('operating engineers');
}

function isCoreUtahCuName(match: { name?: string | null; partnerKey?: string | null }): boolean {
  const key = text(match.partnerKey).toLowerCase();
  const name = text(match.name).toLowerCase();
  return ['uccu', 'mountain-america-cu', 'america-first-cu', 'cyprus-cu'].includes(key)
    || name === 'uccu'
    || name.includes('utah community')
    || name.includes('mountain america')
    || name === 'macu'
    || name.includes('america first')
    || name === 'afcu'
    || name.includes('cyprus');
}

/** Keep the backend order, then move unverified lenders behind the last core Utah credit union. */
export function rankUnverifiedLendersForDisplay<T extends { fit?: string; name?: string | null; partnerKey?: string | null; ratesUnverified?: boolean | null }>(matches: T[]): T[] {
  if (!matches.some((match) => match.fit !== 'fail' && isCoreUtahCuName(match))) return matches;
  const held: T[] = [];
  const deferred: T[] = [];
  for (const match of matches) {
    if (match.fit !== 'fail' && ratesUnverifiedVisible(match)) deferred.push(match);
    else held.push(match);
  }
  if (!deferred.length) return matches;
  let lastCore = -1;
  held.forEach((match, index) => {
    if (match.fit !== 'fail' && isCoreUtahCuName(match)) lastCore = index;
  });
  if (lastCore < 0) return matches;
  return [...held.slice(0, lastCore + 1), ...deferred, ...held.slice(lastCore + 1)];
}

export function cyprusFallbackVisible(match: { fallbackFor?: string | null } | null | undefined): boolean {
  return text(match?.fallbackFor).toLowerCase() === CYPRUS_FALLBACK_FOR;
}

/** Analysis / quote warning for the America First DTI → Cyprus suggestion. */
export function afcuDtiFallbackNotice(source: {
  analysis?: { warnings?: unknown; flags?: unknown } | null;
  warnings?: unknown;
  flags?: unknown;
} | null | undefined): string | null {
  if (!source) return null;
  const lists = [
    source.warnings,
    source.flags,
    source.analysis?.warnings,
    source.analysis?.flags,
  ];
  for (const list of lists) {
    if (!Array.isArray(list)) continue;
    for (const item of list) {
      if (!item || typeof item !== 'object') continue;
      const row = item as Record<string, unknown>;
      if (text(row.code) === AFCU_DTI_FALLBACK_CODE) {
        return text(row.message) || AFCU_DTI_FALLBACK_MESSAGE;
      }
    }
  }
  return null;
}
