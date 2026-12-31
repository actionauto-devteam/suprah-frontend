'use client';

import * as React from 'react';
import { stripResidualSupraSpaceInlineControlMarkers } from '@/lib/supra-space-message-formatting';
import { findSupraSpaceMarkdownLink, getSuprahMeetRoomHref, isSuprahMeetCode, splitSupraSpaceTrailingUrlPunctuation } from '@/lib/supra-space-links';

const FONT_FAMILIES = {
  default: 'inherit',
  arial: 'Arial, sans-serif',
  aptos: 'Aptos, Calibri, sans-serif',
  calibri: 'Calibri, Arial, sans-serif',
  georgia: 'Georgia, serif',
  times: "'Times New Roman', serif",
  verdana: 'Verdana, sans-serif',
  trebuchet: "'Trebuchet MS', sans-serif",
  tahoma: 'Tahoma, sans-serif',
  courier: "'Courier New', monospace",
} as const;

const FONT_SIZES = new Set([10, 12, 14, 16, 18, 20, 24, 28, 32, 36]);

type FormatToken = {
  start: number;
  end: number;
  type: 'color' | 'highlight' | 'font' | 'size' | 'bold' | 'strike' | 'underline' | 'italic' | 'underlineItalic' | 'code' | 'link';
  color?: string;
  fontFamily?: keyof typeof FONT_FAMILIES;
  fontSize?: number;
  contentStart?: number;
  contentEnd?: number;
  linkText?: string;
  linkHref?: string;
};

const OWN_BUBBLE_COLORS = [[21, 128, 61], [22, 163, 74]];
const DARK_OTHER_BUBBLE_COLOR = [37, 42, 49];
const LIGHT_OTHER_BUBBLE_COLOR = [255, 255, 255];
const BUBBLE_BLEND_DISTANCE = 25;

function colorChannels(color?: string): number[] | null {
  const raw = color?.trim().replace(/^#/, '');
  if (!raw || (raw.length !== 3 && raw.length !== 6 && raw.length !== 8)) return null;
  const expanded = raw.length === 3 ? raw.split('').map(ch => ch + ch).join('') : raw.slice(0, 6);
  const channels = [0, 2, 4].map(index => Number.parseInt(expanded.slice(index, index + 2), 16));
  return channels.every(Number.isFinite) ? channels : null;
}

function labFromChannels(channels: number[]): number[] {
  const [r, g, b] = channels
    .map(channel => channel / 255)
    .map(value => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
  const pivot = (value: number) => (value > 0.008856 ? Math.cbrt(value) : 7.787 * value + 16 / 116);
  const x = pivot((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047);
  const y = pivot(0.2126 * r + 0.7152 * g + 0.0722 * b);
  const z = pivot((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

function blendsIntoBubble(channels: number[], bubble: number[]): boolean {
  const [textL, textA, textB] = labFromChannels(channels);
  const [bubbleL, bubbleA, bubbleB] = labFromChannels(bubble);
  return Math.hypot(textL - bubbleL, textA - bubbleA, textB - bubbleB) < BUBBLE_BLEND_DISTANCE;
}

function blendsIntoOwnBubble(color?: string): boolean {
  const channels = colorChannels(color);
  return !!channels && OWN_BUBBLE_COLORS.some(bubble => blendsIntoBubble(channels, bubble));
}

function readableColorClass(color?: string, isOwn?: boolean): string | undefined {
  const channels = colorChannels(color);
  if (!channels) return undefined;
  if (channels.every(channel => channel <= 24) || (!isOwn && blendsIntoBubble(channels, DARK_OTHER_BUBBLE_COLOR))) return 'ss4-readable-dark-color';
  if (!isOwn && (channels.every(channel => channel >= 238) || blendsIntoBubble(channels, LIGHT_OTHER_BUBBLE_COLOR))) return 'ss4-readable-light-color';
  return undefined;
}

function stripTypographyControlTags(value: string): string {
  return value
    .replace(/\{\s*font\s*:\s*[a-z-]+\s*\}/gi, '')
    .replace(/\{\s*\/\s*font\s*\}/gi, '')
    .replace(/\{\s*size\s*:\s*\d{1,3}\s*\}/gi, '')
    .replace(/\{\s*\/\s*size\s*\}/gi, '');
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function mentionTokenPattern(mentionAliases: readonly string[]): RegExp {
  const aliases = Array.from(new Set(mentionAliases
    .map(alias => alias.trim().replace(/^@/, ''))
    .filter(Boolean)))
    .sort((a, b) => b.length - a.length)
    .map(alias => escapeRegExp(alias).replace(/\s+/g, '\\s+'));
  // When the conversation is available, match only aliases that its mention
  // picker can insert. This gives multi-word names an exact end boundary, so
  // ordinary prose after a mention cannot become part of its visual chip.
  const mention = aliases.length
    ? `@\\s*(?:${aliases.join('|')})(?![\\p{L}\\p{N}_])`
    : '@\\s*[\\p{L}\\p{N}_]+';
  return new RegExp(
    `(https?:\\/\\/[^\\s]+|\\bMEET-(?:\\d{8}|\\d{4})\\b|(?<![\\p{L}\\p{N}_.+-])(?:${mention}|#[\\p{L}\\p{N}_]+))`,
    'giu',
  );
}

function findNextToken(text: string, from: number): FormatToken | null {
  const candidates: FormatToken[] = [];
  const linkMatch = findSupraSpaceMarkdownLink(text, from);
  if (linkMatch) candidates.push({ start: linkMatch.start, end: linkMatch.end, type: 'link', linkText: linkMatch.label, linkHref: linkMatch.href });

  const controlDefinitions: Array<{ kind: 'color' | 'highlight' | 'font' | 'size'; re: RegExp }> = [
    { kind: 'color', re: /\{\s*color\s*:\s*(#[0-9a-f]{3,8})\s*\}/gi },
    { kind: 'highlight', re: /\{\s*highlight\s*:\s*(#[0-9a-f]{3,8})\s*\}/gi },
    { kind: 'font', re: /\{\s*font\s*:\s*([a-z-]+)\s*\}/gi },
    { kind: 'size', re: /\{\s*size\s*:\s*(\d{1,3})\s*\}/gi },
  ];

  controlDefinitions.forEach(({ kind, re }) => {
    re.lastIndex = from;
    const opening = re.exec(text);
    if (!opening) return;
    const closingRe = new RegExp(`\\{\\s*\\/\\s*${kind}\\s*\\}`, 'gi');
    closingRe.lastIndex = opening.index + opening[0].length;
    const closing = closingRe.exec(text);
    if (!closing) return;
    const token: FormatToken = {
      start: opening.index,
      end: closing.index + closing[0].length,
      type: kind,
      contentStart: opening.index + opening[0].length,
      contentEnd: closing.index,
    };
    if (kind === 'color' || kind === 'highlight') token.color = opening[1];
    if (kind === 'font' && opening[1].toLowerCase() in FONT_FAMILIES) token.fontFamily = opening[1].toLowerCase() as keyof typeof FONT_FAMILIES;
    if (kind === 'size' && FONT_SIZES.has(Number.parseInt(opening[1], 10))) token.fontSize = Number.parseInt(opening[1], 10);
    if ((kind !== 'font' || token.fontFamily) && (kind !== 'size' || token.fontSize)) candidates.push(token);
  });

  const combined = /(?<!_)___([^_\n]+)___(?!_)/g;
  combined.lastIndex = from;
  const combinedMatch = combined.exec(text);
  if (combinedMatch) candidates.push({ start: combinedMatch.index, end: combinedMatch.index + combinedMatch[0].length, type: 'underlineItalic' });

  ([['**', 'bold'], ['~~', 'strike'], ['__', 'underline'], ['`', 'code']] as const).forEach(([marker, type]) => {
    const start = text.indexOf(marker, from);
    if (start < 0) return;
    const end = text.indexOf(marker, start + marker.length);
    if (end > start + marker.length && !text.slice(start + marker.length, end).includes('\n')) candidates.push({ start, end: end + marker.length, type });
  });

  const italicRe = /(?<!\w)_([^_\n]+)_(?!\w)/g;
  italicRe.lastIndex = from;
  const italicMatch = italicRe.exec(text);
  if (italicMatch) candidates.push({ start: italicMatch.index, end: italicMatch.index + italicMatch[0].length, type: 'italic' });

  return candidates.sort((a, b) => a.start - b.start || (a.type === 'underlineItalic' ? -1 : b.type === 'underlineItalic' ? 1 : a.end - b.end))[0] || null;
}

export type SupraSpaceGroupMentionRender = {
  aliases: readonly string[];
  memberNames: readonly string[];
};

function groupMentionTitle(token: string, groupMentions: readonly SupraSpaceGroupMentionRender[]): string | undefined {
  const label = token.replace(/^@\s*/, '').replace(/\s+/g, ' ').trim().toLowerCase();
  const match = groupMentions.find(group => group.aliases.some(alias => alias.trim().replace(/^@/, '').toLowerCase() === label));
  if (!match) return undefined;
  return match.memberNames.length ? match.memberNames.join(', ') : 'Mention group';
}

function GroupMentionChip({ token, title, isOwn }: { token: string; title: string; isOwn: boolean }) {
  const [open, setOpen] = React.useState(false);
  return (
    <span className="relative inline-flex">
      <button
        type="button"
        className="ss4-group-mention font-bold"
        title={title}
        aria-label={`${token}: ${title}`}
        onClick={event => {
          event.preventDefault();
          event.stopPropagation();
          setOpen(current => !current);
        }}
        style={isOwn
          ? { color: 'rgba(255,255,255,0.95)', background: 'rgba(255,255,255,0.22)', borderRadius: 4, padding: '0 3px', borderBottom: '1px dashed rgba(255,255,255,0.7)' }
          : { color: 'var(--accent-text)', background: 'var(--accent-muted, rgba(22,163,74,0.12))', borderRadius: 4, padding: '0 3px', borderBottom: '1px dashed var(--accent)' }}
      >
        {token}
      </button>
      {open && (
        <span
          role="tooltip"
          className="absolute left-0 top-full z-20 mt-1 max-w-56 rounded-md px-2 py-1 text-left font-medium shadow"
          style={{ fontSize: 11, background: 'var(--bg-elevated, #111)', color: 'var(--text-primary, #fff)', border: '1px solid var(--border-2, rgba(255,255,255,0.12))' }}
        >
          {title}
        </span>
      )}
    </span>
  );
}

export function renderSupraSpaceRichTextInline(
  text: string,
  isOwn: boolean,
  keyPrefix: string,
  insideLink = false,
  mentionAliases: readonly string[] = [],
  groupMentions: readonly SupraSpaceGroupMentionRender[] = [],
): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  let cursor = 0;
  let index = 0;

  const pushPlain = (value: string) => {
    if (!value) return;
    const plain = stripTypographyControlTags(value.replace(/\{\s*\/?\s*(?:color|highlight)(?:\s*:\s*#[0-9a-f]{3,8})?\s*\}/gi, ''));
    // An @ inside an email address is not a mention.  Treating the "@gmail"
    // part as one gave it the mention chip background in an outgoing bubble,
    // which looked like a white highlight pasted from Gmail.
    const tokenPattern = mentionTokenPattern(mentionAliases);
    let last = 0;
    let match: RegExpExecArray | null;
    while ((match = tokenPattern.exec(plain)) !== null) {
      if (match.index > last) nodes.push(plain.slice(last, match.index));
      const token = match[0];
      const key = `${keyPrefix}-plain-${index++}`;
      if (/^https?:\/\//i.test(token) && !insideLink) {
        const { href, trailing } = splitSupraSpaceTrailingUrlPunctuation(token);
        nodes.push(<React.Fragment key={key}><a href={href} target="_blank" rel="noopener noreferrer" className="font-semibold underline underline-offset-2" style={{ color: isOwn ? '#fff' : 'var(--accent-text)', wordBreak: 'break-all' }}>{href}</a>{trailing}</React.Fragment>);
      } else if (/^https?:\/\//i.test(token)) {
        nodes.push(token);
      } else if (isSuprahMeetCode(token) && !insideLink) {
        const code = token.toUpperCase();
        nodes.push(<a key={key} href={getSuprahMeetRoomHref(code)} className="rounded px-1 font-mono font-bold underline underline-offset-2" style={{ color: isOwn ? '#fff' : 'var(--accent-text)', background: isOwn ? 'rgba(255,255,255,0.22)' : 'rgba(20,184,166,0.12)' }} title={`Open Suprah Meet ${code}`}>{code}</a>);
      } else {
        const groupTitle = groupMentionTitle(token, groupMentions);
        if (groupTitle) {
          nodes.push(<GroupMentionChip key={key} token={token} title={groupTitle} isOwn={isOwn} />);
        } else {
          nodes.push(isOwn
            ? <span key={key} className="font-bold" style={{ color: 'rgba(255,255,255,0.95)', background: 'rgba(255,255,255,0.22)', borderRadius: 4, padding: '0 3px' }}>{token}</span>
            : <span key={key} className="font-bold" style={{ color: 'var(--accent-text)' }}>{token}</span>);
        }
      }
      last = match.index + token.length;
    }
    if (last < plain.length) nodes.push(stripResidualSupraSpaceInlineControlMarkers(plain.slice(last)));
  };

  while (cursor < text.length) {
    const token = findNextToken(text, cursor);
    if (!token) {
      pushPlain(text.slice(cursor));
      break;
    }
    if (token.start > cursor) pushPlain(text.slice(cursor, token.start));
    const key = `${keyPrefix}-fmt-${index++}`;
    const inner = text.slice(token.contentStart, token.contentEnd);
    if (token.type === 'color') nodes.push(<span key={key} className={readableColorClass(token.color, isOwn)} style={isOwn && blendsIntoOwnBubble(token.color) ? undefined : { color: token.color }}>{renderSupraSpaceRichTextInline(inner, isOwn, key, insideLink, mentionAliases, groupMentions)}</span>);
    else if (token.type === 'highlight') nodes.push(<span key={key} style={{ backgroundColor: token.color, borderRadius: 3, padding: '0 2px' }}>{renderSupraSpaceRichTextInline(inner, isOwn, key, insideLink, mentionAliases, groupMentions)}</span>);
    else if (token.type === 'font') nodes.push(<span key={key} style={{ fontFamily: FONT_FAMILIES[token.fontFamily || 'default'] }}>{renderSupraSpaceRichTextInline(inner, isOwn, key, insideLink, mentionAliases, groupMentions)}</span>);
    else if (token.type === 'size') nodes.push(<span key={key} style={{ fontSize: `calc(${token.fontSize || 16}px * var(--ss4-message-font-scale, 1))` }}>{renderSupraSpaceRichTextInline(inner, isOwn, key, insideLink, mentionAliases, groupMentions)}</span>);
    else if (token.type === 'bold') nodes.push(<strong key={key}>{renderSupraSpaceRichTextInline(text.slice(token.start + 2, token.end - 2), isOwn, key, insideLink, mentionAliases, groupMentions)}</strong>);
    else if (token.type === 'strike') nodes.push(<s key={key}>{renderSupraSpaceRichTextInline(text.slice(token.start + 2, token.end - 2), isOwn, key, insideLink, mentionAliases, groupMentions)}</s>);
    else if (token.type === 'underlineItalic') nodes.push(<u key={key}><em>{renderSupraSpaceRichTextInline(text.slice(token.start + 3, token.end - 3), isOwn, key, insideLink, mentionAliases, groupMentions)}</em></u>);
    else if (token.type === 'underline') nodes.push(<u key={key}>{renderSupraSpaceRichTextInline(text.slice(token.start + 2, token.end - 2), isOwn, key, insideLink, mentionAliases, groupMentions)}</u>);
    else if (token.type === 'italic') nodes.push(<em key={key}>{renderSupraSpaceRichTextInline(text.slice(token.start + 1, token.end - 1), isOwn, key, insideLink, mentionAliases, groupMentions)}</em>);
    else if (token.type === 'link') nodes.push(<a key={key} href={token.linkHref} target="_blank" rel="noopener noreferrer" className="font-semibold underline underline-offset-2" style={{ color: isOwn ? '#fff' : 'var(--accent-text)', wordBreak: 'break-all' }}>{renderSupraSpaceRichTextInline(token.linkText || '', isOwn, key, true, mentionAliases, groupMentions)}</a>);
    else nodes.push(<code key={key} style={{ fontFamily: 'monospace', fontSize: '0.85em', background: 'rgba(128,128,128,0.15)', padding: '1px 4px', borderRadius: 3 }}>{text.slice(token.start + 1, token.end - 1)}</code>);
    cursor = token.end;
  }

  return nodes;
}
