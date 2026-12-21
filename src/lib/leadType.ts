export type LeadCampaignKind = "price_drop" | "reengagement" | "sms_campaign" | "email_campaign";

export interface LeadTypeOption {
  value: string;
  label: string;
}

export interface LeadTypeGroup {
  title: string;
  hint: string;
  options: LeadTypeOption[];
}

export const LEAD_TYPE_GROUPS: LeadTypeGroup[] = [
  {
    title: "Inbound",
    hint: "The customer reached out first. Use Source to narrow it to KSL, website, web chat and more.",
    options: [{ value: "inbound", label: "All inbound" }],
  },
  {
    title: "Outbound",
    hint: "Our team reached out first.",
    options: [
      { value: "outbound", label: "All outbound" },
      { value: "outbound:team_text", label: "Team texted first" },
      { value: "outbound:team_call", label: "Team called first" },
      { value: "outbound:added_by_team", label: "Added by team" },
    ],
  },
  {
    title: "Campaigns",
    hint: "Leads we sent a price drop, re-engagement text or campaign to.",
    options: [
      { value: "campaign", label: "All campaigns" },
      { value: "campaign:price_drop", label: "Price drop alerts" },
      { value: "campaign:reengagement", label: "Re-engagement texts" },
      { value: "campaign:sms_campaign", label: "SMS campaigns" },
      { value: "campaign:email_campaign", label: "Email campaigns" },
    ],
  },
];

export const CAMPAIGN_KIND_LABEL: Record<LeadCampaignKind, string> = {
  price_drop: "Price drop",
  reengagement: "Re-engagement",
  sms_campaign: "SMS campaign",
  email_campaign: "Email campaign",
};

export function campaignKindLabel(kind: unknown): string {
  return typeof kind === "string" && kind in CAMPAIGN_KIND_LABEL ? CAMPAIGN_KIND_LABEL[kind as LeadCampaignKind] : "Campaign";
}

export function leadTypeLabel(value: string | null | undefined): string {
  if (!value) return "All lead types";
  for (const group of LEAD_TYPE_GROUPS) {
    const option = group.options.find((item) => item.value === value);
    if (option) return option.label;
  }
  return value;
}

export function isCampaignLeadType(value: string | null | undefined): boolean {
  return typeof value === "string" && value.startsWith("campaign");
}

export interface LeadTypeSource {
  firstContactBy?: string | null;
  firstContactVia?: string | null;
  source?: string | null;
  campaign?: { kind?: string | null } | null;
}

export function leadTypeOf(lead: LeadTypeSource | null | undefined): string {
  const by = lead?.firstContactBy;
  const via = lead?.firstContactVia;
  const addedByHand = by !== "customer" && by !== "team" && lead?.source === "Manual Entry";
  let base = "Inbound";
  if (by === "team" && via === "team_text") base = "We texted";
  else if (by === "team" && via === "team_call") base = "We called";
  else if ((by === "team" && via === "added_by_team") || addedByHand) base = "Added by hand";
  else if (by === "team") base = "We reached out";
  return lead?.campaign ? `${base} · ${campaignKindLabel(lead.campaign.kind)}` : base;
}
