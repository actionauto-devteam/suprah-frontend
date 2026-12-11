"use client";

import * as React from "react";
import { FileText, Plus, Pencil, Pin, Trash2, Users } from "lucide-react";
import { toast } from "sonner";
import { Popover, PopoverAnchor, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { useCannedReplies, CannedReply } from "@/hooks/useCannedReplies";
import { userErrorMessage } from "@/lib/user-error";
import {
  MAX_PINNED_TEMPLATES,
  TEMPLATE_BODY_MAX,
  TEMPLATE_TITLE_MAX,
  canDeleteTemplate,
  canPin,
  fillTemplateText,
  pinnedCount,
  templateEditedNote,
  templateMaker,
} from "@/lib/template-shortcuts";

interface CannedReplyPickerProps {
  onInsert: (text: string) => void;
  leadContext?: { firstName?: string; lastName?: string; vehicle?: string };
  disabled?: boolean;
  anchorRef?: React.RefObject<HTMLElement | null>;
}

const ICON_BUTTON =
  "flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-slate-500 transition hover:bg-slate-200 hover:text-slate-700 disabled:opacity-40 dark:text-slate-400 dark:hover:bg-emerald-400/15 dark:hover:text-slate-200";

/** How long a finger stays on an avatar before the name shows. */
const LONG_PRESS_MS = 400;

/**
 * The initials of the person who added a template (2026-12-11). Their name,
 * and who last edited it, show on hover or keyboard focus, and on phones with
 * a tap or a long press.
 */
function TemplateMakerAvatar({ reply }: { reply: CannedReply }) {
  const { initials, label } = templateMaker(reply);
  const edited = templateEditedNote(reply);
  const [open, setOpen] = React.useState(false);
  const press = React.useRef({ timer: null as number | null, long: false, touch: false, wasOpen: false });

  const stopTimer = React.useCallback(() => {
    if (press.current.timer !== null) window.clearTimeout(press.current.timer);
    press.current.timer = null;
  }, []);
  React.useEffect(() => stopTimer, [stopTimer]);

  return (
    <Tooltip open={open} onOpenChange={setOpen}>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label={edited ? `${label}. ${edited}` : label}
          onPointerDown={(event) => {
            press.current.wasOpen = open;
            press.current.long = false;
            press.current.touch = event.pointerType !== "mouse";
            stopTimer();
            if (press.current.touch) {
              press.current.timer = window.setTimeout(() => {
                press.current.long = true;
                setOpen(true);
              }, LONG_PRESS_MS);
            }
          }}
          onPointerUp={stopTimer}
          onPointerCancel={stopTimer}
          onPointerLeave={stopTimer}
          onContextMenu={(event) => event.preventDefault()}
          onClick={(event) => {
            // Keeps the name showing after a click; on phones a tap shows or hides it.
            event.preventDefault();
            if (press.current.long) {
              press.current.long = false;
              return;
            }
            setOpen(press.current.touch ? !press.current.wasOpen : true);
          }}
          className="mt-0.5 flex h-8 w-8 shrink-0 select-none items-center justify-center rounded-full outline-none [-webkit-touch-callout:none] focus-visible:ring-2 focus-visible:ring-emerald-500/60"
        >
          <span
            aria-hidden="true"
            className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500/15 text-[11px] font-semibold text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-200"
          >
            {initials}
          </span>
        </button>
      </TooltipTrigger>
      <TooltipContent side="top" sideOffset={4} className="z-[210] max-w-[16rem] text-[12px] [overflow-wrap:anywhere]">
        <span className="block">{label}</span>
        {edited && <span className="block">{edited}</span>}
      </TooltipContent>
    </Tooltip>
  );
}

export function CannedReplyPicker({
  onInsert,
  leadContext,
  disabled,
  anchorRef,
}: CannedReplyPickerProps) {
  const [open, setOpen] = React.useState(false);
  const [search, setSearch] = React.useState("");
  const [creating, setCreating] = React.useState(false);
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [confirmingDeleteId, setConfirmingDeleteId] = React.useState<string | null>(null);
  const [draftTitle, setDraftTitle] = React.useState("");
  const [draftBody, setDraftBody] = React.useState("");
  const [draftShared, setDraftShared] = React.useState(false);
  const [showEveryone, setShowEveryone] = React.useState(false);

  const {
    replies,
    canShareWithTeam,
    canSeeAllReplies,
    createReply,
    updateReply,
    deleteReply,
    setPinned,
    recordUsage,
    isCreating,
    isUpdating,
    isDeleting,
    isPinning,
  } = useCannedReplies({ scope: showEveryone ? "all" : "mine" });

  const handleOpenChange = (next: boolean) => {
    setOpen(next);
    if (!next) {
      setCreating(false);
      setEditingId(null);
      setConfirmingDeleteId(null);
    }
  };

  const filtered = React.useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return replies;
    return replies.filter(
      (reply) =>
        reply.title.toLowerCase().includes(query) ||
        reply.body.toLowerCase().includes(query),
    );
  }, [replies, search]);

  const sections = React.useMemo(() => {
    const mine = filtered.filter((reply) => reply.mine !== false);
    const team = filtered.filter((reply) => reply.mine === false && reply.sharedWithTeam);
    const others = filtered.filter((reply) => reply.mine === false && !reply.sharedWithTeam);
    return [
      { key: "mine", label: "My templates", items: mine },
      { key: "team", label: "Team templates", items: team },
      { key: "others", label: "Other people's templates", items: others },
    ].filter((section) => section.items.length > 0);
  }, [filtered]);

  const pins = pinnedCount(replies);

  const resetForm = () => {
    setCreating(false);
    setEditingId(null);
    setDraftTitle("");
    setDraftBody("");
    setDraftShared(false);
  };

  const handleInsert = (reply: CannedReply) => {
    onInsert(fillTemplateText(reply.body, leadContext));
    recordUsage(reply._id);
    setOpen(false);
  };

  const startEdit = (reply: CannedReply) => {
    setEditingId(reply._id);
    setDraftTitle(reply.title);
    setDraftBody(reply.body);
    setDraftShared(reply.sharedWithTeam === true);
    setCreating(false);
    setConfirmingDeleteId(null);
  };

  const editingReply = editingId ? replies.find((reply) => reply._id === editingId) : null;
  const shareLocked = Boolean(editingReply && editingReply.mine === false && !canSeeAllReplies);

  const saveDraft = async () => {
    const title = draftTitle.trim();
    const body = draftBody.trim();
    if (!title || !body) return;

    const share = canShareWithTeam && !shareLocked ? { sharedWithTeam: draftShared } : {};
    try {
      if (editingId) {
        await updateReply({ id: editingId, title, body, ...share });
      } else {
        await createReply({ title, body, ...share });
      }
      resetForm();
    } catch (error) {
      toast.error(userErrorMessage(error, "save the template"));
    }
  };

  const confirmDelete = async (reply: CannedReply) => {
    try {
      await deleteReply(reply._id);
      setConfirmingDeleteId(null);
    } catch (error) {
      toast.error(userErrorMessage(error, "delete the template"));
    }
  };

  const togglePin = async (reply: CannedReply) => {
    const next = reply.pinned !== true;
    if (next && pins >= MAX_PINNED_TEMPLATES) {
      toast.error(`You can pin up to ${MAX_PINNED_TEMPLATES} templates. Unpin one first.`);
      return;
    }
    try {
      await setPinned({ id: reply._id, pinned: next });
    } catch (error) {
      toast.error(userErrorMessage(error, next ? "pin the template" : "unpin the template"));
    }
  };

  const isEditingForm = creating || Boolean(editingId);

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <button
          type="button"
          disabled={disabled}
          className="inline-flex h-9 min-w-9 items-center justify-center gap-1 rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-emerald-400/10 dark:hover:text-slate-200 sm:h-7 sm:min-w-7 @min-[32rem]:px-2"
          title="Templates"
          aria-label="Templates"
          aria-expanded={open}
        >
          <FileText className="h-4 w-4" />
          <span className="hidden text-[12px] font-medium @min-[32rem]:inline" aria-hidden="true">
            Templates
          </span>
        </button>
      </PopoverTrigger>
      {anchorRef && <PopoverAnchor virtualRef={anchorRef as React.RefObject<HTMLElement>} />}

      <PopoverContent
        side="top"
        align="end"
        sideOffset={8}
        collisionPadding={12}
        className="z-200 flex max-h-[min(26rem,65dvh,var(--radix-popover-content-available-height))] w-80 max-w-[calc(100vw-1.5rem)] flex-col gap-0 overflow-hidden rounded-xl border border-slate-200 bg-white p-0 shadow-xl sm:w-[22rem] dark:border-emerald-400/15 dark:bg-[#0f1f19]"
      >
        {isEditingForm ? (
          <div className="scrollbar-thin min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain p-3">
            <label className="block text-[12px] font-medium text-slate-600 dark:text-slate-300">
              Title
              <input
                value={draftTitle}
                onChange={(event) => setDraftTitle(event.target.value)}
                maxLength={TEMPLATE_TITLE_MAX}
                placeholder="For example: Store hours"
                className="mt-1 h-9 w-full rounded-md border border-slate-200 bg-slate-50 px-2 text-[16px] font-normal sm:text-[13px] text-slate-800 outline-none focus:border-emerald-500/50 dark:border-emerald-400/15 dark:bg-[#0a1410] dark:text-slate-100"
              />
            </label>
            <label className="block text-[12px] font-medium text-slate-600 dark:text-slate-300">
              Message
              <textarea
                value={draftBody}
                onChange={(event) => setDraftBody(event.target.value)}
                maxLength={TEMPLATE_BODY_MAX}
                placeholder="Hi {{firstName}}, the {{vehicle}} is still available."
                rows={4}
                className="mt-1 w-full resize-none rounded-md border border-slate-200 bg-slate-50 p-2 text-[16px] font-normal sm:text-[13px] text-slate-800 outline-none focus:border-emerald-500/50 dark:border-emerald-400/15 dark:bg-[#0a1410] dark:text-slate-100"
              />
            </label>
            <p className="text-[11px] leading-snug text-slate-500 dark:text-slate-400">
              {"{{firstName}}"}, {"{{lastName}}"} and {"{{vehicle}}"} fill in the lead&apos;s details. A missing first name reads &ldquo;there&rdquo;.
            </p>
            {canShareWithTeam && !shareLocked && (
              <label className="flex items-center gap-2 text-[12px] text-slate-600 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={draftShared}
                  onChange={(event) => setDraftShared(event.target.checked)}
                  className="h-4 w-4 accent-emerald-600"
                />
                Share with the team
              </label>
            )}
            <p className="text-[11px] leading-snug text-slate-500 dark:text-slate-400">
              {draftShared
                ? "Everyone on the team can use this template. Only you, a manager or an admin can change it. Staff with Finance access can also delete it."
                : "Only you can see and use this template."}
            </p>
            <div className="flex items-center justify-end gap-1.5">
              <button
                type="button"
                onClick={resetForm}
                className="min-h-9 rounded-md sm:min-h-8 px-2.5 text-[12px] text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-emerald-400/10"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void saveDraft()}
                disabled={!draftTitle.trim() || !draftBody.trim() || isCreating || isUpdating}
                className="min-h-9 rounded-md sm:min-h-8 bg-emerald-600 px-3 text-[12px] font-semibold text-white disabled:opacity-40"
              >
                {isCreating || isUpdating ? "Saving…" : editingId ? "Save" : "Create"}
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="flex shrink-0 items-center gap-1.5 border-b border-slate-100 p-2 dark:border-emerald-400/10">
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search templates"
                aria-label="Search templates"
                className="h-9 min-w-0 flex-1 rounded-md border border-slate-200 bg-slate-50 px-2 text-[16px] sm:text-[13px] text-slate-800 outline-none focus:border-emerald-500/50 dark:border-emerald-400/15 dark:bg-[#0a1410] dark:text-slate-100"
              />
              <button
                type="button"
                onClick={() => {
                  setCreating(true);
                  setConfirmingDeleteId(null);
                }}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-emerald-700 hover:bg-emerald-500/10 dark:text-emerald-400"
                title="New template"
                aria-label="New template"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>

            {canSeeAllReplies && (
              <label className="flex shrink-0 items-center gap-2 border-b border-slate-100 px-3 py-1.5 text-[11px] text-slate-600 dark:border-emerald-400/10 dark:text-slate-400">
                <input
                  type="checkbox"
                  checked={showEveryone}
                  onChange={(event) => setShowEveryone(event.target.checked)}
                  className="h-3.5 w-3.5 accent-emerald-600"
                />
                Show everyone&apos;s templates
              </label>
            )}

            <TooltipProvider delayDuration={200}>
              <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto overscroll-contain p-1.5">
                {filtered.length === 0 ? (
                  <p className="px-2 py-4 text-center text-[12px] text-slate-500 dark:text-slate-400">
                    {replies.length === 0 ? "No templates yet. Tap + to create one." : "No templates match."}
                  </p>
                ) : (
                  sections.map((section) => (
                    <div key={section.key} className="pb-1">
                      {(sections.length > 1 || section.key !== "mine") && (
                        <p className="px-2 pb-0.5 pt-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                          {section.label}
                        </p>
                      )}
                      {section.items.map((reply) =>
                        confirmingDeleteId === reply._id ? (
                          <div
                            key={reply._id}
                            role="alert"
                            className="space-y-1.5 rounded-lg border border-red-200 bg-red-50 px-2 py-2 dark:border-red-400/30 dark:bg-red-500/10"
                          >
                            <p className="text-[12px] leading-snug text-red-800 [overflow-wrap:anywhere] dark:text-red-200">
                              Delete &ldquo;{reply.title}&rdquo;?
                              {reply.sharedWithTeam ? " It's removed for everyone on the team." : ""}
                            </p>
                            <div className="flex justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => setConfirmingDeleteId(null)}
                                className="min-h-9 rounded-md sm:min-h-8 px-2.5 text-[12px] text-slate-700 hover:bg-white dark:text-slate-200 dark:hover:bg-white/10"
                              >
                                Keep it
                              </button>
                              <button
                                type="button"
                                onClick={() => void confirmDelete(reply)}
                                disabled={isDeleting}
                                className="min-h-9 rounded-md sm:min-h-8 bg-red-600 px-3 text-[12px] font-semibold text-white disabled:opacity-50"
                              >
                                {isDeleting ? "Deleting…" : "Delete"}
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div
                            key={reply._id}
                            className="group flex items-start gap-1 rounded-lg py-1.5 pl-1 pr-2 hover:bg-slate-50 dark:hover:bg-emerald-400/[0.06]"
                          >
                            <TemplateMakerAvatar reply={reply} />
                            <button
                              type="button"
                              onClick={() => handleInsert(reply)}
                              className="min-w-0 flex-1 text-left"
                            >
                              <p className="flex flex-wrap items-center gap-1 text-[13px] font-semibold leading-snug text-slate-800 dark:text-slate-100">
                                <span className="min-w-0 [overflow-wrap:anywhere]">{reply.title}</span>
                                {reply.sharedWithTeam && (
                                  <span className="inline-flex shrink-0 items-center gap-0.5 rounded bg-emerald-500/10 px-1 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
                                    <Users className="h-3 w-3" />
                                    Team
                                  </span>
                                )}
                              </p>
                              <p className="line-clamp-2 text-[12px] leading-snug text-slate-500 [overflow-wrap:anywhere] dark:text-slate-400">
                                {reply.body}
                              </p>
                            </button>
                            <div className="flex shrink-0 items-center">
                              {canPin(reply) && (
                                <button
                                  type="button"
                                  onClick={() => void togglePin(reply)}
                                  disabled={isPinning}
                                  className={`${ICON_BUTTON} ${reply.pinned ? "text-emerald-700 dark:text-emerald-300" : ""}`}
                                  title={reply.pinned ? "Unpin from the message box" : "Pin above the message box"}
                                  aria-label={reply.pinned ? `Unpin ${reply.title}` : `Pin ${reply.title} above the message box`}
                                  aria-pressed={reply.pinned === true}
                                >
                                  <Pin className={`h-3.5 w-3.5 ${reply.pinned ? "fill-current" : ""}`} />
                                </button>
                              )}
                              {reply.canEdit !== false && (
                                <button
                                  type="button"
                                  onClick={() => startEdit(reply)}
                                  className={ICON_BUTTON}
                                  title="Edit template"
                                  aria-label={`Edit ${reply.title}`}
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                              )}
                              {canDeleteTemplate(reply) && (
                                <button
                                  type="button"
                                  onClick={() => setConfirmingDeleteId(reply._id)}
                                  className={`${ICON_BUTTON} hover:bg-red-100 hover:text-red-600 dark:hover:bg-red-500/15 dark:hover:text-red-400`}
                                  title="Delete template"
                                  aria-label={`Delete ${reply.title}`}
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        ),
                      )}
                    </div>
                  ))
                )}

                {/* Part of the list, so on a short screen the templates get the room. */}
                {replies.length > 0 && (
                  <p className="mx-1 mt-1 border-t border-slate-100 px-1 pb-1 pt-2 text-[11px] leading-snug text-slate-500 dark:border-emerald-400/10 dark:text-slate-400">
                    Pin up to {MAX_PINNED_TEMPLATES} templates to show them above the message box. You can also type / in the message box to find one.
                  </p>
                )}
              </div>
            </TooltipProvider>
          </>
        )}
      </PopoverContent>
    </Popover>
  );
}
