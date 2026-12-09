import * as React from "react";

const URL_PATTERN = /(https?:\/\/[^\s<>]+[^\s<>.,;:!?'")\]}*])|(^|[^\w.@\/-])(www\.[a-z0-9][^\s<>]*[^\s<>.,;:!?'")\]}*])/gi;

export function linkifyText(text: string, keyPrefix = "lk"): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;
  let i = 0;
  const re = new RegExp(URL_PATTERN);
  let match: RegExpExecArray | null;
  while ((match = re.exec(text)) !== null) {
    const url = match[1] || match[3];
    const start = match.index + match[0].length - url.length;
    if (start > lastIndex) nodes.push(text.slice(lastIndex, start));
    const href = match[1] ? url : `https://${url}`;
    nodes.push(
      <a
        key={`${keyPrefix}-${i++}`}
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="underline break-all"
      >
        {url}
      </a>
    );
    lastIndex = start + url.length;
  }
  if (lastIndex < text.length) nodes.push(text.slice(lastIndex));
  return nodes;
}
