'use client';

import * as React from 'react';
import { cn } from '@/lib/deal-desk/format';
import { splitMentionText } from '@/lib/deal-desk/mentions';
import { linkParts } from './Linkify';

/** Message body with links left intact and @Name drawn as a mention chip. */
export function MentionText({
  text,
  names,
  className,
  linkClassName,
  tone = 'other',
}: {
  text?: string | null;
  names?: readonly string[];
  className?: string;
  linkClassName?: string;
  tone?: 'own' | 'other';
}) {
  const parts = React.useMemo(() => linkParts(text || ''), [text]);
  const chip = tone === 'own'
    ? 'rounded bg-primary-foreground/20 px-1 font-semibold text-primary-foreground'
    : 'rounded bg-primary/15 px-1 font-semibold text-primary';
  return (
    <span className={className}>
      {parts.map((part, index) => {
        if (typeof part !== 'string') {
          return (
            <a
              key={index}
              href={part.href}
              {...(part.external ? { target: '_blank', rel: 'noopener noreferrer nofollow' } : {})}
              onClick={(event) => event.stopPropagation()}
              className={cn('[overflow-wrap:anywhere] font-medium underline decoration-current/40 underline-offset-2 hover:decoration-current', linkClassName)}
            >
              {part.text}
            </a>
          );
        }
        return splitMentionText(part, names).map((span, spanIndex) => (
          span.kind === 'mention'
            ? <span key={`${index}-${spanIndex}`} className={chip}>{span.text}</span>
            : <React.Fragment key={`${index}-${spanIndex}`}>{span.text}</React.Fragment>
        ));
      })}
    </span>
  );
}
