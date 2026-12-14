/**
 * Appointment → lead link (2026-12-14): from an appointment's details, staff
 * jump straight to the customer's lead to reach back out.
 *
 * - Linked lead (online bookings, appointments made from a lead, test drives):
 *   "Open lead" opens that lead.
 * - No linked lead but the customer's details are known (appointments made on
 *   the Appointments page): "Find lead" searches the leads by the customer's
 *   email, else phone, else name; the Leads page opens the lead by itself when
 *   exactly one matches.
 */

const LEAD_ID = /^[a-f0-9]{24}$/i
// The Leads search reads at most 100 characters.
const MAX_SEARCH_LENGTH = 100

export type AppointmentLeadSource = {
  leadId?: unknown
  customerBooking?: {
    email?: unknown
    phone?: unknown
    firstName?: unknown
    lastName?: unknown
  } | null
} | null | undefined

export type AppointmentLeadLink = {
  kind: "open" | "find"
  href: string
  label: string
}

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "")

/** The linked lead's id, whether the server sent the id or the lead itself. */
export function linkedLeadId(appointment: AppointmentLeadSource): string {
  const raw = appointment?.leadId
  if (!raw) return ""
  const id = typeof raw === "string" ? raw : String((raw as { _id?: unknown })._id ?? "")
  return LEAD_ID.test(id) ? id : ""
}

function customerSearch(appointment: AppointmentLeadSource): string {
  const customer = appointment?.customerBooking
  if (!customer) return ""
  const name = [text(customer.firstName), text(customer.lastName)].filter(Boolean).join(" ")
  const value = text(customer.email) || text(customer.phone) || name
  // "%" would break the Leads page reading the link; it never helps a search.
  return value.replace(/%/g, " ").replace(/\s+/g, " ").trim().slice(0, MAX_SEARCH_LENGTH)
}

export function appointmentLeadLink(appointment: AppointmentLeadSource): AppointmentLeadLink | null {
  const leadId = linkedLeadId(appointment)
  if (leadId) return { kind: "open", href: `/crm/leads?leadId=${leadId}`, label: "Open lead" }
  const search = customerSearch(appointment)
  if (search) return { kind: "find", href: `/crm/leads?leadSearch=${encodeURIComponent(search)}`, label: "Find lead" }
  return null
}
