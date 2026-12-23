/**
 * Shared customer-source mapping for CRM and Deal Desk.
 * Pure so node tests can load this file. Icons live in the UI component.
 */

export type CustomerSourceIconKey =
  | "website"
  | "facebook"
  | "instagram"
  | "google"
  | "tiktok"
  | "cargurus"
  | "autotrader"
  | "carscom"
  | "truecar"
  | "ksl"
  | "phone"
  | "sms"
  | "email"
  | "walkin"
  | "referral"
  | "repeat"
  | "manual"
  | "campaign"
  | "third_party"
  | "dealerscloud"
  | "supra"
  | "crm"
  | "demo"
  | "other";

export type ResolvedCustomerSource = {
  key: CustomerSourceIconKey;
  label: string;
  raw: string;
  provider: string | null;
  tooltip: string;
};

export type CustomerSourceInput = {
  source?: unknown;
  sourceProvider?: unknown;
  leadSource?: unknown;
};

type SourceRule = {
  key: CustomerSourceIconKey;
  label: string;
  aliases: string[];
};

const RULES: SourceRule[] = [
  { key: "cargurus", label: "CarGurus", aliases: ["cargurus", "car gurus"] },
  { key: "autotrader", label: "Autotrader", aliases: ["autotrader", "auto trader"] },
  { key: "carscom", label: "Cars.com", aliases: ["carscom", "cars.com", "cars com"] },
  { key: "truecar", label: "TrueCar", aliases: ["truecar", "true car"] },
  { key: "ksl", label: "KSL", aliases: ["ksl", "ksl cars", "kslcars"] },
  { key: "facebook", label: "Facebook", aliases: ["facebook", "facebook marketplace", "fb", "meta", "fb marketplace"] },
  { key: "instagram", label: "Instagram", aliases: ["instagram", "ig"] },
  { key: "google", label: "Google", aliases: ["google", "google ads", "googleads", "adwords"] },
  { key: "tiktok", label: "TikTok", aliases: ["tiktok", "tik tok"] },
  { key: "website", label: "Website", aliases: ["website", "web", "website booking", "website chat", "website inquiry", "webchat", "web chat"] },
  { key: "phone", label: "Phone", aliases: ["phone", "phone call", "inbound call", "call"] },
  { key: "sms", label: "Text / SMS", aliases: ["sms", "text", "text sms", "inbound sms", "text / sms"] },
  { key: "email", label: "Email", aliases: ["email", "email inquiry", "e mail"] },
  { key: "walkin", label: "Walk-in", aliases: ["walkin", "walk in", "walk-in", "driveby", "drive by", "drive-by"] },
  { key: "referral", label: "Referral", aliases: ["referral", "referred"] },
  { key: "repeat", label: "Repeat customer", aliases: ["repeat customer", "repeat", "returning customer"] },
  { key: "manual", label: "Manual Entry", aliases: ["manual entry", "manual", "added by team", "direct"] },
  { key: "campaign", label: "Email campaign", aliases: ["email campaign", "campaign"] },
  { key: "third_party", label: "Third-Party Lead", aliases: ["third party lead", "third-party lead", "thirdparty", "adf"] },
  { key: "dealerscloud", label: "DealersCloud", aliases: ["dealerscloud", "dealers cloud", "credit app", "creditapp", "credit application"] },
  { key: "supra", label: "Suprah", aliases: ["supra", "suprah", "supra ai", "suprah ai"] },
  { key: "crm", label: "CRM", aliases: ["crm"] },
  { key: "demo", label: "Demo", aliases: ["demo"] },
  { key: "other", label: "Other", aliases: ["other"] },
];

const ALIAS_INDEX: Array<{ alias: string; rule: SourceRule }> = RULES.flatMap((rule) =>
  rule.aliases.map((alias) => ({ alias: compactKey(alias), rule })),
).sort((a, b) => b.alias.length - a.alias.length);

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

export function compactKey(value: unknown): string {
  return text(value)
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "");
}

function matchRule(value: unknown): SourceRule | null {
  const key = compactKey(value);
  if (!key) return null;
  const exact = ALIAS_INDEX.find((entry) => entry.alias === key);
  if (exact) return exact.rule;
  const contained = ALIAS_INDEX.find((entry) => entry.alias.length >= 4 && key.includes(entry.alias));
  return contained?.rule ?? null;
}

function displayLabel(rule: SourceRule | null, raw: string): string {
  if (rule && rule.key !== "other") return rule.label;
  if (rule?.key === "other") return raw || "Other";
  return raw;
}

function humanizeSource(value: string): string {
  const rule = matchRule(value);
  if (rule && rule.key !== "other") return rule.label;
  return value;
}

function tooltipFor(label: string, raw: string, provider: string | null, source: string): string {
  const bits = [`Came from ${label}`];
  const extras = [provider, source, raw]
    .map((value) => humanizeSource(text(value)))
    .filter((value, index, all) => value && compactKey(value) !== compactKey(label) && all.indexOf(value) === index);
  if (extras.length) bits.push(extras.join(" · "));
  return bits.join(" — ");
}

/**
 * Resolve a human-readable customer source from CRM or Deal Desk fields.
 * Prefers a marketing provider / worksheet lead source over a generic bucket
 * such as "Third-Party Lead" or a Deal Desk intake channel.
 */
export function resolveCustomerSource(
  input?: CustomerSourceInput | string | null,
): ResolvedCustomerSource | null {
  const fields: CustomerSourceInput =
    typeof input === "string" || input == null ? { source: input } : input;

  const leadSource = text(fields.leadSource);
  const provider = text(fields.sourceProvider);
  const source = text(fields.source);
  if (!leadSource && !provider && !source) return null;

  const ranked = [leadSource, provider, source].filter(Boolean);
  let chosenRaw = ranked[0];
  let chosenRule = matchRule(chosenRaw);

  for (const candidate of ranked) {
    const rule = matchRule(candidate);
    if (rule && rule.key !== "third_party" && rule.key !== "other" && rule.key !== "crm") {
      chosenRaw = candidate;
      chosenRule = rule;
      break;
    }
    if (!chosenRule && rule) {
      chosenRaw = candidate;
      chosenRule = rule;
    }
  }

  if (!chosenRule) {
    chosenRaw = leadSource || provider || source;
    chosenRule = matchRule(chosenRaw);
  }

  const key = chosenRule?.key ?? "other";
  const label = displayLabel(chosenRule, chosenRaw);
  const raw = chosenRaw;
  return {
    key,
    label,
    raw,
    provider: provider || null,
    tooltip: tooltipFor(label, raw, provider || null, source),
  };
}

export function dealCustomerSourceFields(deal: {
  source?: unknown;
  leadSource?: unknown;
  worksheet?: { leadSource?: unknown } | null;
} | null | undefined): CustomerSourceInput {
  return {
    source: deal?.source,
    leadSource: text(deal?.worksheet?.leadSource) || text(deal?.leadSource) || undefined,
  };
}

export const CUSTOMER_SOURCE_ICON_KEYS: CustomerSourceIconKey[] = RULES.map((rule) => rule.key);
