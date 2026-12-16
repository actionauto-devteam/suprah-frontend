/**
 * How a payment request reaches the customer (2026-12-16): by email, by text,
 * or both. An email isn't needed when there's a phone number and invoice texts
 * are on (a super admin's switch on Admin, SuprahPay).
 */
export interface PaymentContact {
  email: string;
  phone: string;
  /** Invoice texts are turned on. */
  textsOn: boolean;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** What to fix before the request can be sent, or null. The server checks it again. */
export function paymentContactProblem({ email, phone, textsOn }: PaymentContact): string | null {
  const typed = email.trim();
  if (typed) return EMAIL_PATTERN.test(typed) ? null : "Check the customer's email address, for example name@example.com.";
  if (!textsOn) return "Add the customer's email. The link to pay can't go by text, because invoice texts are turned off.";
  return phone.replace(/\D/g, "").length >= 10 ? null : "Add the customer's email, or a mobile number to text the link to.";
}

/** Where the link to pay will go, in plain words. */
export function paymentLinkGoesTo({ email, phone, textsOn }: PaymentContact): string {
  const byText = textsOn && phone.trim() !== "";
  if (!email.trim()) return "No email, so the link to pay goes to the phone number by text only.";
  return byText ? "The link to pay goes to the customer's email, and to the phone number by text." : "The link to pay goes to the customer's email.";
}

/** A typed phone number finds the saved one, however either is written. */
export function phoneMatches(saved: string | undefined, typed: string): boolean {
  if (!saved || !/^[\d\s()+.-]+$/.test(typed)) return false;
  const digits = typed.replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");
  return digits.length >= 4 && saved.replace(/\D/g, "").includes(digits);
}
