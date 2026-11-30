const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface LeadContactFields {
  phone?: string | null;
  email?: string | null;
  identityEmailExcluded?: boolean | null;
  channel?: string | null;
}

export function leadHasNoContact(lead: LeadContactFields | null | undefined): boolean {
  if (!lead || lead.channel === "webchat") return false;
  const hasPhone = String(lead.phone || "").replace(/\D/g, "").length >= 10;
  const email = String(lead.email || "").trim();
  const hasEmail = EMAIL_PATTERN.test(email) && !lead.identityEmailExcluded;
  return !hasPhone && !hasEmail;
}

export const NO_CONTACT_LABEL = "No phone or email";
export const NO_CONTACT_HINT = "This lead has no phone number or email address, so there is no way to reach the customer from here.";
