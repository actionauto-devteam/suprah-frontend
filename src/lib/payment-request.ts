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
  if (!phone.trim()) return "Add the customer's email, or a mobile number to text the link to.";
  return paymentPhoneProblem(phone) ? "The link to pay can't go to this phone number. Fix it, or add the customer's email." : null;
}

/** Where the link to pay will go, in plain words. */
export function paymentLinkGoesTo({ email, phone, textsOn }: PaymentContact): string {
  const byText = textsOn && phone.trim() !== "";
  if (!email.trim()) return "No email, so the link to pay goes to the phone number by text only.";
  if (byText && paymentPhoneProblem(phone)) return "The link to pay goes to the customer's email only, until the phone number is fixed.";
  return byText ? "The link to pay goes to the customer's email, and to the phone number by text." : "The link to pay goes to the customer's email.";
}

/** A typed phone number finds the saved one, however either is written. */
export function phoneMatches(saved: string | undefined, typed: string): boolean {
  if (!saved || !/^[\d\s()+.-]+$/.test(typed)) return false;
  const digits = typed.replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");
  return digits.length >= 4 && saved.replace(/\D/g, "").includes(digits);
}

// ─── The phone number ───────────────────────────────────────────────────────

/**
 * The phone number on a payment request (2026-12-16). Numbers that can only
 * mean one thing are put in the right format for the staff; when the country
 * would be a guess, the staff pick it, because the private link to pay goes to
 * this number. The server checks the number again before it texts.
 */
export const PHONE_FORMAT_HELP = "US numbers: 10 digits. Other countries: start with + and the country code, like +63 917 123 4567.";

// Pasted from a chat or a contact card: invisible marks, and dashes and spaces that aren't the usual ones.
const HIDDEN_CHARACTERS = /[\u00AD\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g;
const DASHES = /[\u2010-\u2015\u2212\u00B7\u2022/]/g;
const US_NUMBER = /^[2-9]\d{2}[2-9]\d{6}$/;
/** A Philippine mobile number without its 0 or +63. */
const PH_MOBILE = /^9\d{9}$/;

const usFormat = (ten: string) => `(${ten.slice(0, 3)}) ${ten.slice(3, 6)}-${ten.slice(6)}`;
const phFormat = (ten: string) => `+63 ${ten.slice(0, 3)} ${ten.slice(3, 6)} ${ten.slice(6)}`;

interface PhoneParts {
  text: string;
  digits: string;
  /** Typed with + or a 00 / 011 in front, so the country code is there. */
  hasCountryCode: boolean;
}

function partsOf(value: string | null | undefined): PhoneParts {
  const text = String(value ?? "")
    .replace(HIDDEN_CHARACTERS, "")
    .replace(DASHES, "-")
    .replace(/\s+/g, " ")
    .trim();
  const plus = text.startsWith("+");
  // "+44 (0)20…": the 0 in brackets is only for calls inside that country.
  const digits = (plus ? text.replace("(0)", "") : text).replace(/\D/g, "");
  const dialedAbroad = plus ? null : /^(?:011|00)([1-9]\d{9,14})$/.exec(digits);
  return { text, digits: dialedAbroad ? dialedAbroad[1] : digits, hasCountryCode: plus || dialedAbroad !== null };
}

/** Letters, an extension or a second number: nothing to put in order. */
const hasOtherText = (text: string) => /[^\d\s()+.-]/.test(text) || text.lastIndexOf("+") > 0;

/** The number in the format texts need, when there's only one way to read it; otherwise as it was typed. */
export function tidyPaymentPhone(value: string | null | undefined): string {
  const { text, digits, hasCountryCode } = partsOf(value);
  if (!digits || hasOtherText(text)) return text;
  const usDigits = digits.length === 11 && digits.startsWith("1") ? digits.slice(1) : hasCountryCode ? "" : digits;
  if (US_NUMBER.test(usDigits)) return usFormat(usDigits);
  if (!hasCountryCode) return text;
  const philippine = /^630?(9\d{9})$/.exec(digits);
  if (philippine) return phFormat(philippine[1]);
  return wrongAbroad(digits) || digits.startsWith("1") ? text : `+${digits}`;
}

/** Digits with a country code other than +1 that can't be a whole phone number. */
function wrongAbroad(digits: string): boolean {
  if (digits.startsWith("639")) return digits.length !== 12;
  return digits.startsWith("0") || digits.length < 8 || digits.length > 15;
}

export interface PaymentPhoneProblem {
  message: string;
  /** What the number most likely is. The staff press it: it names another country, so it's never filled in by itself. */
  suggestion?: string;
}

/** Why this number can't get the link by text, in plain words; null when it can, or when it's empty. */
export function paymentPhoneProblem(value: string | null | undefined): PaymentPhoneProblem | null {
  const { text, digits, hasCountryCode } = partsOf(tidyPaymentPhone(value));
  if (!text) return null;
  if (hasOtherText(text)) {
    return { message: "Type only the phone number, without letters, an extension or a second number." };
  }
  if (hasCountryCode) {
    if (digits.startsWith("1")) {
      return US_NUMBER.test(digits.slice(1)) ? null : { message: "Check this number. After +1 it needs 10 digits, like +1 (801) 555-0100." };
    }
    return wrongAbroad(digits)
      ? { message: "Check this number. After the + comes the country code, then the rest of the number, like +63 917 123 4567." }
      : null;
  }
  if (US_NUMBER.test(digits)) return null;

  const mobile = digits.replace(/^(?:0|63)(?=9\d{9}$)/, "");
  const suggestion = PH_MOBILE.test(mobile) ? phFormat(mobile) : undefined;
  if (digits.length < 10) return { message: "This number is missing digits. A US number has 10, like (801) 555-0100." };
  if (digits.length === 10 && !digits.startsWith("0")) {
    return { message: "This isn't a US number. Check the digits, or start with + and the country code.", suggestion };
  }
  if (digits.startsWith("0")) {
    return { message: "We can't tell which country this number is from. Start with + and the country code instead of the 0.", suggestion };
  }
  return { message: "This number has more than the 10 digits of a US number. If it's from another country, start with + and the country code.", suggestion };
}
