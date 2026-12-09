export const LEAD_LINK_TYPES: ReadonlySet<string> = new Set([
  'new_lead',
  'lead_assigned',
  'lead_status_changed',
  'lead_new_inquiry',
  'lead_message',
  'lead_rep_replied',
  'lead_note_mention',
  'missed_call',
  'sms_opt_out',
  'ai_agent_handoff_needed',
  'lead_split_deal',
  'crm_task_due',
  'crm_task_assigned',
  'reminder',
]);

const LEAD_ID_PATTERN = /^[a-f0-9]{24}$/i;

const GENERIC_LEAD_ROUTES = new Set(['', '/crm', '/crm/', '/crm/dashboard', '/crm/dashboard/', '/crm/leads', '/crm/leads/']);

export function leadNotificationRoute(
  type: string,
  metadata: { leadId?: unknown; route?: unknown } | null | undefined,
): string | null {
  if (!LEAD_LINK_TYPES.has(type)) return null;
  const leadId = String(metadata?.leadId ?? '').trim();
  if (!LEAD_ID_PATTERN.test(leadId)) return null;
  const route = typeof metadata?.route === 'string' ? metadata.route.trim() : '';
  if (!GENERIC_LEAD_ROUTES.has(route)) return null;
  return `/crm/leads?leadId=${leadId}`;
}
