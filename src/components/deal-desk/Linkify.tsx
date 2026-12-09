'use client';

/**
 * Turns web addresses, emails and phone numbers in plain text into links.
 * Used for deal messages, notes and the lot board. Never renders HTML from the
 * text itself — everything else stays plain text, so it's safe with user input.
 *
 *   https://… / http://… / www.…   → opens in a new tab
 *   name@example.com               → mailto:
 *   (801) 555-0123 / 801-555-0123  → tel:
 */
import * as React from 'react';
import { cn } from '@/lib/deal-desk/format';

const URL_RX = /\b((?:https?:\/\/|www\.)[^\s<>"']+[^\s<>"'.,;:!?)\]}])/i;
const EMAIL_RX = /\b([A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,})\b/i;
const PHONE_RX = /(?<![\w/.-])(\+?1[\s.-]?)?\(?(\d{3})\)?[\s.-]?(\d{3})[\s.-](\d{4})(?![\w/-])/;

type Match = { index: number; text: string; href: string; external: boolean };

function nextMatch(s: string): Match | null {
  const found: Match[] = [];
  const u = URL_RX.exec(s);
  if (u) found.push({ index: u.index, text: u[1], href: /^www\./i.test(u[1]) ? `https://${u[1]}` : u[1], external: true });
  const e = EMAIL_RX.exec(s);
  if (e) found.push({ index: e.index, text: e[1], href: `mailto:${e[1]}`, external: false });
  const p = PHONE_RX.exec(s);
  if (p) found.push({ index: p.index, text: p[0], href: `tel:+1${p[2]}${p[3]}${p[4]}`, external: false });
  if (!found.length) return null;
  // earliest wins; on a tie prefer the longer (a URL containing an email, say)
  found.sort((a, b) => a.index - b.index || b.text.length - a.text.length);
  return found[0];
}

/** Split text into plain strings and link parts. Exported for tests. */
export function linkParts(text: string): (string | { text: string; href: string; external: boolean })[] {
  const out: (string | { text: string; href: string; external: boolean })[] = [];
  let rest = text || '';
  let guard = 0;
  while (rest && guard++ < 500) {
    const m = nextMatch(rest);
    if (!m) break;
    if (m.index > 0) out.push(rest.slice(0, m.index));
    out.push({ text: m.text, href: m.href, external: m.external });
    rest = rest.slice(m.index + m.text.length);
  }
  if (rest) out.push(rest);
  return out;
}

export function Linkify({ text, className, linkClassName }: { text?: string | null; className?: string; linkClassName?: string }) {
  const parts = React.useMemo(() => linkParts(text || ''), [text]);
  return (
    <span className={className}>
      {parts.map((p, i) =>
        typeof p === 'string' ? (
          <React.Fragment key={i}>{p}</React.Fragment>
        ) : (
          <a
            key={i}
            href={p.href}
            {...(p.external ? { target: '_blank', rel: 'noopener noreferrer nofollow' } : {})}
            onClick={(e) => e.stopPropagation()}
            className={cn('[overflow-wrap:anywhere] font-medium underline decoration-current/40 underline-offset-2 hover:decoration-current', linkClassName)}
          >
            {p.text}
          </a>
        ),
      )}
    </span>
  );
}
