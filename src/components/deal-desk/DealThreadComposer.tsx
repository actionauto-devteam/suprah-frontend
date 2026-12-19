'use client';

import * as React from 'react';
import { AtSign } from 'lucide-react';
import { cn } from '@/lib/deal-desk/format';
import {
  extractMentionIds,
  filterMentionCandidates,
  insertMention,
  mentionQueryAtCaret,
  removeMention,
  splitMentionText,
  type MentionPerson,
} from '@/lib/deal-desk/mentions';
import { Avatar } from './ui';

export function DealThreadComposer({
  text,
  onText,
  onSend,
  onTyping,
  sending,
  people,
  highlightNames,
}: {
  text: string;
  onText: (next: string) => void;
  onSend: () => void;
  onTyping?: () => void;
  sending?: boolean;
  people: readonly MentionPerson[];
  highlightNames?: readonly string[];
}) {
  const areaRef = React.useRef<HTMLTextAreaElement>(null);
  const backdropRef = React.useRef<HTMLDivElement>(null);
  const [query, setQuery] = React.useState<string | null>(null);
  const [anchor, setAnchor] = React.useState(0);
  const [active, setActive] = React.useState(0);

  const options = React.useMemo(
    () => (query === null ? [] : filterMentionCandidates(people, query)),
    [people, query],
  );
  const mentioned = React.useMemo(() => {
    const ids = new Set(extractMentionIds(text, people));
    return people.filter((person) => ids.has(person.id));
  }, [people, text]);
  const preview = React.useMemo(
    () => splitMentionText(text, highlightNames?.length ? highlightNames : people.map((person) => person.name)),
    [highlightNames, people, text],
  );

  React.useLayoutEffect(() => {
    const area = areaRef.current;
    if (!area) return;
    area.style.height = 'auto';
    area.style.height = `${Math.min(area.scrollHeight, 128)}px`;
  }, [text]);

  const sync = (value: string, caret: number) => {
    const next = mentionQueryAtCaret(value, caret);
    if (!next) {
      setQuery(null);
      return;
    }
    setQuery(next.query);
    setAnchor(next.anchor);
    setActive(0);
  };

  const select = (person: MentionPerson) => {
    const area = areaRef.current;
    const caret = area?.selectionStart ?? text.length;
    const next = insertMention(text, anchor, caret, person.name);
    onText(next.text);
    setQuery(null);
    requestAnimationFrame(() => {
      area?.focus();
      area?.setSelectionRange(next.caret, next.caret);
    });
  };

  const mentionAtCaret = () => {
    const area = areaRef.current;
    const caret = area?.selectionStart ?? text.length;
    const before = text.slice(0, caret);
    const gap = before.length > 0 && !/\s$/.test(before) ? ' ' : '';
    const next = `${before}${gap}@${text.slice(caret)}`;
    const pos = before.length + gap.length + 1;
    onText(next);
    requestAnimationFrame(() => {
      area?.focus();
      area?.setSelectionRange(pos, pos);
      sync(next, pos);
    });
  };

  return (
    <div className="relative min-w-0 flex-1">
      {query !== null && options.length > 0 && (
        <div className="absolute bottom-full left-0 z-30 mb-1.5 w-72 overflow-hidden rounded-xl border border-border bg-popover shadow-lg" role="listbox" aria-label="Mention someone">
          <div className="flex items-center gap-1.5 border-b border-border px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            <AtSign className="size-3 text-primary" /> Mention someone
          </div>
          <div className="max-h-60 overflow-y-auto py-1 [scrollbar-width:thin]">
            {options.map((person, index) => (
              <button
                key={person.id}
                type="button"
                role="option"
                aria-selected={index === active}
                onMouseDown={(event) => {
                  event.preventDefault();
                  select(person);
                }}
                onMouseEnter={() => setActive(index)}
                className={cn('flex w-full items-center gap-2.5 px-3 py-2 text-left', index === active ? 'bg-primary/10' : 'hover:bg-muted/60')}
              >
                <Avatar name={person.name} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-medium">{person.name}</span>
                  <span className="block truncate text-[10px] text-muted-foreground">
                    {person.onDeal ? `On this deal${person.role ? ` · ${person.role}` : ''}` : person.role || person.email || 'Teammate'}
                  </span>
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
      {mentioned.length > 0 && (
        <div className="mb-1.5 flex flex-wrap gap-1.5">
          {mentioned.map((person) => (
            <button
              key={person.id}
              type="button"
              onClick={() => onText(removeMention(text, person.name))}
              className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary hover:bg-primary/20"
            >
              @{person.name}
              <span aria-hidden className="text-[10px] text-primary/70">×</span>
              <span className="sr-only">Remove mention of {person.name}</span>
            </button>
          ))}
        </div>
      )}
      <div className="flex items-end rounded-xl border border-input bg-background/70 focus-within:border-primary/60 focus-within:ring-2 focus-within:ring-primary/20">
        <div className="relative min-h-10 min-w-0 flex-1">
          <div
            ref={backdropRef}
            aria-hidden
            className="pointer-events-none absolute inset-0 overflow-hidden whitespace-pre-wrap break-words px-3 py-2.5 text-sm leading-5 text-foreground"
          >
            {preview.map((span, index) => (
              span.kind === 'mention'
                ? <span key={index} className="rounded bg-primary/15 px-0.5 font-semibold text-primary">{span.text}</span>
                : <React.Fragment key={index}>{span.text}</React.Fragment>
            ))}
          </div>
          <textarea
            ref={areaRef}
            value={text}
            onChange={(event) => {
              onText(event.target.value);
              onTyping?.();
              sync(event.target.value, event.target.selectionStart ?? event.target.value.length);
            }}
            onClick={(event) => sync(text, event.currentTarget.selectionStart ?? 0)}
            onKeyUp={(event) => {
              if (event.key === 'ArrowLeft' || event.key === 'ArrowRight' || event.key === 'Home' || event.key === 'End') {
                sync(text, event.currentTarget.selectionStart ?? 0);
              }
            }}
            onScroll={(event) => {
              if (backdropRef.current) backdropRef.current.scrollTop = event.currentTarget.scrollTop;
            }}
            onKeyDown={(event) => {
              if (query !== null && options.length > 0) {
                if (event.key === 'ArrowDown') {
                  event.preventDefault();
                  setActive((index) => (index + 1) % options.length);
                  return;
                }
                if (event.key === 'ArrowUp') {
                  event.preventDefault();
                  setActive((index) => (index - 1 + options.length) % options.length);
                  return;
                }
                if (event.key === 'Enter' || event.key === 'Tab') {
                  event.preventDefault();
                  select(options[Math.min(active, options.length - 1)]);
                  return;
                }
                if (event.key === 'Escape') {
                  event.preventDefault();
                  setQuery(null);
                  return;
                }
              }
              if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault();
                onSend();
              }
            }}
            onBlur={() => {
              window.setTimeout(() => setQuery(null), 150);
            }}
            rows={1}
            placeholder="Message the deal team…  Type @ to mention"
            className="relative max-h-32 min-h-10 w-full resize-none whitespace-pre-wrap break-words bg-transparent px-3 py-2.5 text-sm leading-5 text-transparent caret-foreground placeholder:text-muted-foreground focus:outline-none"
          />
        </div>
        <button
          type="button"
          onClick={mentionAtCaret}
          disabled={sending}
          className="mb-1 mr-1 grid size-8 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-40"
          aria-label="Mention someone"
        >
          <AtSign className="size-4" />
        </button>
      </div>
    </div>
  );
}
