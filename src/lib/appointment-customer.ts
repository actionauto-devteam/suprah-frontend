/** Who an appointment is for, on the calendar and the cards (2026-12-19). */

const text = (value: unknown): string => (typeof value === "string" || typeof value === "number" ? String(value).trim() : "")

/** The customer's name, else their phone or email; empty when it isn't a customer's appointment. */
export function appointmentCustomer(appointment: unknown): string {
  const customer = (appointment as { customerBooking?: Record<string, unknown> | null } | null | undefined)?.customerBooking
  if (!customer) return ""
  return [text(customer.firstName), text(customer.lastName)].filter(Boolean).join(" ") || text(customer.phone) || text(customer.email)
}

/** "Alex Lee – 2023 Toyota Highlander XLE – Stock #L22877", with the parts that are known. */
export function customerHeadline(appointment: unknown, car?: { name: string; stockNumber: string } | null): string {
  const customer = appointmentCustomer(appointment)
  if (!customer) return ""
  return [customer, car?.name, car?.stockNumber && `Stock #${car.stockNumber}`].filter(Boolean).join(" – ")
}
