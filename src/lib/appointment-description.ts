/**
 * Appointment cards (2026-12-28): an event pulled in from Google Calendar can
 * keep Google's formatting in its description (<b>, <br>, lists, &amp;), and
 * the cards printed those codes as they were. The cards now show only the
 * words. A description without formatting comes back exactly as it is, so
 * everything typed in Suprah looks the same as before. Nothing saved changes.
 */
import { decodeHtmlEntities } from "./utils"

/** Only text that really carries formatting: a known tag, or a code like &amp;. */
const FORMATTING_TAG =
  /<\/?(?:a|b|i|u|s|em|strong|br|p|div|span|ul|ol|li|font|h[1-6]|blockquote|hr|html-blob|sub|sup|strike|del|ins|small|big|code|pre|table|thead|tbody|tr|td|th|img)\b[^<>]*>/i
const FORMATTING_CODE = /&(?:#\d+|#x[0-9a-f]+|amp|lt|gt|quot|apos|nbsp);/i

/** Line breaks and list items keep the words apart once the tags are gone. */
const LINE_BREAK = /<br\b[^<>]*>|<hr\b[^<>]*>|<\/(?:p|div|li|ul|ol|h[1-6]|tr|blockquote|pre)\s*>/gi
const LIST_ITEM = /<li\b[^<>]*>/gi
const ANY_TAG = /<!--[\s\S]*?-->|<\/?[a-z][a-z0-9:-]*(?:\s[^<>]*)?\/?>/gi

export function hasFormatting(text: string): boolean {
  return FORMATTING_TAG.test(text) || FORMATTING_CODE.test(text)
}

/** The description as words only; unchanged when it has no formatting, and "" when there is none. */
export function readableDescription(text: string | null | undefined): string {
  if (typeof text !== "string") return ""
  if (!hasFormatting(text)) return text
  const words = decodeHtmlEntities(
    text.replace(LINE_BREAK, "\n").replace(LIST_ITEM, "\n• ").replace(ANY_TAG, ""),
  )
  return words
    .split("\n")
    .map((line) => line.replace(/[ \t\u00a0]+/g, " ").trim())
    .join("\n")
    .replace(/•[ \t]*•/g, "•")
    .replace(/^• *$/gm, "")
    .replace(/\n+(?=• )/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
}

/**
 * The same appointment with a readable description, for showing on a card.
 * Without formatting it's the very same object, so nothing else changes.
 */
export function withReadableDescription<T extends { description?: unknown }>(appointment: T): T {
  const description = appointment?.description
  if (typeof description !== "string") return appointment
  const readable = readableDescription(description)
  return readable === description ? appointment : { ...appointment, description: readable }
}
