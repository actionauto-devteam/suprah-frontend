/**
 * Salesperson for a deal started from an existing lead.
 *
 * Prefer the lead's sales rep (`assignedTo`, then `salesRep`), then
 * `onlineRep`. Never substitute the signed-in user. If the lead has no
 * rep, send nothing and let the backend pick.
 */

export interface LeadRepFields {
  assignedTo?: unknown;
  salesRep?: unknown;
  onlineRep?: unknown;
  salesRepName?: unknown;
  salesperson?: unknown;
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : value == null ? '' : String(value).trim();
}

/** User id from a lead assignment field, which may be a string or `{ _id, id, name }`. */
export function leadRepId(value: unknown): string {
  if (value == null || value === '') return '';
  if (typeof value === 'string' || typeof value === 'number') return text(value);
  if (typeof value === 'object') {
    const row = value as { _id?: unknown; id?: unknown };
    return text(row._id ?? row.id);
  }
  return '';
}

function leadRepName(value: unknown): string {
  if (value == null || value === '') return '';
  if (typeof value === 'string') {
    const named = value.trim();
    return named && !/^[a-f0-9]{24}$/i.test(named) ? named : '';
  }
  if (typeof value === 'object') {
    const row = value as { name?: unknown; fullName?: unknown; firstName?: unknown; lastName?: unknown };
    const named = text(row.name) || text(row.fullName);
    if (named) return named;
    return [text(row.firstName), text(row.lastName)].filter(Boolean).join(' ');
  }
  return '';
}

/** Lead sales rep id: assignedTo, then salesRep, then onlineRep. */
export function salespersonIdFromLead(lead: LeadRepFields | null | undefined): string {
  if (!lead) return '';
  return leadRepId(lead.assignedTo) || leadRepId(lead.salesRep) || leadRepId(lead.onlineRep);
}

/** Display name for the same lead rep, when the payload includes one. */
export function salespersonNameFromLead(lead: LeadRepFields | null | undefined): string {
  if (!lead) return '';
  return (
    leadRepName(lead.assignedTo) ||
    leadRepName(lead.salesRep) ||
    leadRepName(lead.onlineRep) ||
    leadRepName(lead.salesRepName) ||
    leadRepName(lead.salesperson)
  );
}

/** Body for POST from-lead. Empty when the lead has no rep, so the API can choose. */
export function startFromLeadBody(salespersonId: string | null | undefined): { salespersonId: string } | Record<string, never> {
  const id = text(salespersonId);
  return id ? { salespersonId: id } : {};
}
