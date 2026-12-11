"use client";

import * as React from "react";
import {
  applySlashTemplate,
  fillTemplateText,
  matchTemplates,
  quickTemplates,
  slashQuery,
  type ShortcutTemplate,
  type TemplateValues,
} from "@/lib/template-shortcuts";

/**
 * One-tap template buttons in the top row of the lead message box: the
 * person's pinned templates, or their 3 most used. A tap writes the message
 * into the box; nothing is sent until they press Send. The row's Templates
 * button sits beside them (see ReplySection).
 */
export function QuickTemplateButtons({
  templates,
  leadContext,
  onUse,
  disabled,
}: {
  templates: ShortcutTemplate[];
  leadContext?: TemplateValues;
  onUse: (template: ShortcutTemplate) => void;
  disabled?: boolean;
}) {
  const { items, pinned } = React.useMemo(() => quickTemplates(templates), [templates]);
  if (!items.length) return null;

  return (
    <div
      role="group"
      aria-label={pinned ? "Pinned templates" : "Your most used templates"}
      className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5"
      data-testid="quick-templates"
    >
      <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
        {pinned ? "Pinned" : "Most used"}
      </span>
      {items.map((template, index) => (
        <button
          key={template._id}
          type="button"
          onClick={() => onUse(template)}
          disabled={disabled}
          title={fillTemplateText(template.body, leadContext)}
          aria-label={`Use template: ${template.title}`}
          className={`${index >= 3 ? "hidden sm:inline-flex" : "inline-flex"} min-h-9 max-w-full items-center rounded-full border border-emerald-500/30 bg-emerald-500/[0.06] px-3 py-1 text-left text-[12px] font-medium leading-snug text-emerald-800 transition [overflow-wrap:anywhere] hover:bg-emerald-500/15 disabled:opacity-50 dark:border-emerald-400/25 dark:text-emerald-200 sm:min-h-7`}
        >
          {template.title}
        </button>
      ))}
    </div>
  );
}

interface SlashState {
  start: number;
  query: string;
}

/**
 * Typing "/" in the message box lists matching templates by title. Up and
 * down move, Enter or Tab uses one, Escape closes the list.
 */
export function useTemplateSlash({
  textareaRef,
  value,
  setValue,
  templates,
  leadContext,
  onUsed,
  enabled,
}: {
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
  value: string;
  setValue: (next: string) => void;
  templates: ShortcutTemplate[];
  leadContext?: TemplateValues;
  onUsed: (id: string) => void;
  enabled: boolean;
}) {
  const [state, setState] = React.useState<SlashState | null>(null);
  // The highlighted row belongs to one search; a new search starts at the top.
  const [active, setActiveFor] = React.useState<{ key: string; index: number }>({ key: "", index: 0 });
  const dismissedRef = React.useRef<number | null>(null);
  const listboxId = React.useId();

  const matches = React.useMemo(
    () => (state ? matchTemplates(templates, state.query) : []),
    [state, templates],
  );
  const open = enabled && state !== null && matches.length > 0;
  const searchKey = state ? `${state.start}:${state.query}` : "";
  const activeIndex = active.key === searchKey ? Math.min(active.index, Math.max(0, matches.length - 1)) : 0;
  const setActive = (index: number) => setActiveFor({ key: searchKey, index });

  const close = React.useCallback(() => setState(null), []);

  // Leaving the box closes the list a moment later, so a tap on a result still lands on phones,
  // where the box can lose focus before the tap arrives.
  const closeTimer = React.useRef<number | null>(null);
  const cancelClose = React.useCallback(() => {
    if (closeTimer.current !== null) window.clearTimeout(closeTimer.current);
    closeTimer.current = null;
  }, []);
  const closeSoon = React.useCallback(() => {
    cancelClose();
    closeTimer.current = window.setTimeout(() => {
      closeTimer.current = null;
      setState(null);
    }, 250);
  }, [cancelClose]);
  React.useEffect(() => cancelClose, [cancelClose]);

  const sync = React.useCallback(
    (text: string, cursor: number) => {
      const found = enabled ? slashQuery(text, cursor) : null;
      if (!found) {
        dismissedRef.current = null;
        setState(null);
        return;
      }
      if (dismissedRef.current === found.start) {
        setState(null);
        return;
      }
      setState((previous) =>
        previous && previous.start === found.start && previous.query === found.query ? previous : found,
      );
    },
    [enabled],
  );

  const choose = (template: ShortcutTemplate) => {
    cancelClose();
    if (!state) return;
    const end = state.start + 1 + state.query.length;
    const filled = fillTemplateText(template.body, leadContext);
    const { value: next, caret } = applySlashTemplate(value, state.start, end, filled);
    setValue(next);
    setState(null);
    onUsed(template._id);
    window.setTimeout(() => {
      const textarea = textareaRef.current;
      if (!textarea) return;
      textarea.focus();
      textarea.setSelectionRange(caret, caret);
    }, 0);
  };

  /** Returns true when the key was used by the template list (so it doesn't also send). */
  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>): boolean => {
    if (!open || event.nativeEvent.isComposing) return false;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActive((matches.length + activeIndex + step) % matches.length);
      return true;
    }
    if ((event.key === "Enter" && !event.shiftKey) || event.key === "Tab") {
      event.preventDefault();
      choose(matches[activeIndex]);
      return true;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      dismissedRef.current = state?.start ?? null;
      setState(null);
      return true;
    }
    return false;
  };

  return {
    open,
    query: state?.query ?? "",
    matches,
    activeIndex,
    listboxId,
    sync,
    close,
    closeSoon,
    cancelClose,
    choose,
    setActive,
    handleKeyDown,
    textareaProps: {
      "aria-autocomplete": "list" as const,
      "aria-controls": open ? listboxId : undefined,
      "aria-activedescendant": open ? `${listboxId}-${activeIndex}` : undefined,
    },
  };
}

export function TemplateSlashMenu({
  listboxId,
  query,
  matches,
  activeIndex,
  leadContext,
  onChoose,
  onHover,
}: {
  listboxId: string;
  query: string;
  matches: ShortcutTemplate[];
  activeIndex: number;
  leadContext?: TemplateValues;
  onChoose: (template: ShortcutTemplate) => void;
  onHover: (index: number) => void;
}) {
  return (
    <div className="border-b border-slate-100 px-2 py-1.5 dark:border-emerald-400/10 sm:px-3" data-testid="template-slash-menu">
      <p className="px-1 pb-1 text-[11px] font-medium text-slate-500 dark:text-slate-400" aria-live="polite">
        {matches.length === 1 ? "1 template" : `${matches.length} templates`} for &ldquo;/{query}&rdquo;
        <span className="hidden sm:inline">. Use the up and down arrows, then Enter.</span>
      </p>
      <ul id={listboxId} role="listbox" aria-label="Templates" className="max-h-56 space-y-0.5 overflow-y-auto">
        {matches.map((template, index) => (
          <li
            key={template._id}
            id={`${listboxId}-${index}`}
            role="option"
            aria-selected={index === activeIndex}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => onChoose(template)}
            onMouseEnter={() => onHover(index)}
            className={`min-h-9 cursor-pointer rounded-lg px-2 py-1.5 ${
              index === activeIndex
                ? "bg-emerald-500/10 dark:bg-emerald-400/10"
                : "hover:bg-slate-50 dark:hover:bg-emerald-400/[0.06]"
            }`}
          >
            <p className="text-[13px] font-semibold leading-snug text-slate-800 [overflow-wrap:anywhere] dark:text-slate-100">
              {template.title}
            </p>
            <p className="line-clamp-2 text-[12px] leading-snug text-slate-500 [overflow-wrap:anywhere] dark:text-slate-400">
              {fillTemplateText(template.body, leadContext)}
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}
