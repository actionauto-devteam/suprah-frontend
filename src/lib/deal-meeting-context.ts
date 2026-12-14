/**
 * Deal context carried on a meeting.
 * Team payloads include email, stock, amount, and stage. The customer-safe
 * subset (socket room, guest join, deal-link preview) does not.
 */

export interface PublicDealContext {
  id: string;
  dealNumber: number | null;
  customerName: string | null;
  vehicleLabel: string | null;
  purchaseType: "cash" | "finance" | null;
}

export interface TeamDealContext extends PublicDealContext {
  customerEmail: string | null;
  stockNumber: string | null;
  amountFinanced: number | null;
  stage: string | null;
  stageLabel: string | null;
  salespersonName: string | null;
  financeManagerName: string | null;
  shareActive: boolean;
}

export function isTeamDeal(deal: PublicDealContext | TeamDealContext | null): deal is TeamDealContext {
  return Boolean(deal && "shareActive" in deal);
}

function text(value: unknown, max = 160): string | null {
  if (typeof value !== "string") return null;
  const clean = value.trim();
  return clean ? clean.slice(0, max) : null;
}

function purchase(value: unknown): "cash" | "finance" | null {
  return value === "cash" || value === "finance" ? value : null;
}

/** Accepts either the team payload or the customer-safe subset. */
export function parseDealContext(value: unknown): TeamDealContext | PublicDealContext | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  const id = text(raw.id, 80);
  if (!id) return null;
  const dealNumber = typeof raw.dealNumber === "number" && Number.isFinite(raw.dealNumber)
    ? Math.trunc(raw.dealNumber)
    : null;
  const base: PublicDealContext = {
    id,
    dealNumber,
    customerName: text(raw.customerName, 80),
    vehicleLabel: text(raw.vehicleLabel),
    purchaseType: purchase(raw.purchaseType),
  };
  const teamFields = ["customerEmail", "stockNumber", "amountFinanced", "stage", "stageLabel", "salespersonName", "financeManagerName", "shareActive"];
  const hasTeam = teamFields.some((key) => raw[key] !== undefined);
  if (!hasTeam) return base;
  return {
    ...base,
    customerEmail: text(raw.customerEmail),
    stockNumber: text(raw.stockNumber, 40),
    amountFinanced: typeof raw.amountFinanced === "number" && Number.isFinite(raw.amountFinanced) ? raw.amountFinanced : null,
    stage: text(raw.stage, 40),
    stageLabel: text(raw.stageLabel, 40),
    salespersonName: text(raw.salespersonName, 80),
    financeManagerName: text(raw.financeManagerName, 80),
    shareActive: raw.shareActive === true,
  };
}

export interface DealShare {
  token: string;
  path: string;
  url: string;
}

export function absoluteShareUrl(share: DealShare | null | undefined): string {
  if (!share) return "";
  if (/^https?:\/\//i.test(share.url)) return share.url;
  const path = share.path || share.url;
  const origin = typeof window === "undefined" ? "" : window.location.origin;
  return `${origin}${path.startsWith("/") ? path : `/${path}`}`;
}
