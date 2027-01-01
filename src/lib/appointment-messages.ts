/**
 * The automatic messages about one appointment, and visits written down after
 * they happened (2026-12-19). The server checks all of this again.
 */

export type VisitResult = "" | "completed" | "no-show"

export const RESULT_LABEL: Record<"completed" | "no-show", string> = { completed: "Completed", "no-show": "No-show" }

/** On an earlier day, or earlier today once staff say how it went. Nothing goes out about these. */
export const isVisitOver = (time: { passed: boolean; today: boolean }, result: VisitResult): boolean =>
  time.passed && (!time.today || Boolean(result))

/** What the Schedule form sends for a customer's appointment. */
export function bookingFields({
  time, result, notes, messagesOn, textBooked,
}: {
  time: { passed: boolean; today: boolean }
  result: VisitResult
  notes: string
  messagesOn: boolean
  textBooked: boolean
}): { textCustomer: boolean; notifyCustomer: boolean; customerMessagesOff?: true; visitResult?: string; outcomeNotes?: string } {
  return {
    textCustomer: messagesOn && textBooked && !time.passed,
    notifyCustomer: messagesOn,
    ...(!messagesOn && !isVisitOver(time, result) ? { customerMessagesOff: true as const } : {}),
    ...(time.passed && result ? { visitResult: result, outcomeNotes: notes.trim() } : {}),
  }
}

/** What an edit sends: the switch only when it changed, and "don't tell them" only when they would have been told. */
export function editMessageFields({
  wasOff, messagesOn, mayBeTold, tellCustomer,
}: {
  wasOff: boolean
  messagesOn: boolean
  mayBeTold: boolean
  tellCustomer: boolean
}): { customerMessagesOff?: boolean; notifyCustomer?: false } {
  return {
    ...(wasOff === messagesOn ? { customerMessagesOff: !messagesOn } : {}),
    ...(mayBeTold && !tellCustomer ? { notifyCustomer: false as const } : {}),
  }
}
