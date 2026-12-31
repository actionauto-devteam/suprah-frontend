"use client";

import * as React from "react";
import { Flag, Ban, MoreHorizontal } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ReportMessageDialog } from "@/components/app-safety/ReportMessageDialog";
import { BlockUserDialog } from "@/components/app-safety/BlockUserDialog";
import { useAppSafety } from "@/hooks/useAppSafety";
import {
  createContentReport,
  createWebchatVisitorReport,
  blockUser,
  listBlocks,
} from "@/lib/api/app-safety";
import {
  clientReportMessageId,
  isUnsavedAiMessageId,
  readErrorType,
  type ReportReason,
  type ReportSurface,
} from "@/lib/app-safety";
import { userErrorMessage } from "@/lib/user-error";

export interface MessageSafetyActionsProps {
  surface: ReportSurface;
  messageId: string;
  conversationId?: string | null;
  senderId?: string | null;
  senderName?: string | null;
  isOwn?: boolean;
  isAi?: boolean;
  canBlock?: boolean;
  content?: string | null;
  webchatSession?: { sessionId: string; token: string } | null;
  className?: string;
  /** `host` keeps the dialogs mounted while a parent menu closes. */
  presentation?: "icon" | "labeled" | "host";
  request?: "report" | "block" | null;
  onRequestHandled?: () => void;
}

export function MessageSafetyActions({
  surface,
  messageId,
  conversationId,
  senderId,
  senderName,
  isOwn,
  isAi,
  canBlock = true,
  content,
  webchatSession,
  className,
  presentation = "icon",
  request = null,
  onRequestHandled,
}: MessageSafetyActionsProps) {
  const { available } = useAppSafety();
  const [reportOpen, setReportOpen] = React.useState(false);
  const [blockOpen, setBlockOpen] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const showBlock = Boolean(canBlock && senderId && !isAi && !webchatSession);

  React.useEffect(() => {
    if (!request) return;
    setError(null);
    if (request === "report") setReportOpen(true);
    if (request === "block" && showBlock) setBlockOpen(true);
    onRequestHandled?.();
  }, [request, showBlock, onRequestHandled]);

  if (!available) return null;
  if (!messageId && !isAi) return null;
  if (isOwn && !isAi) return null;

  const submitReport = async (input: { reason: ReportReason; details: string }) => {
    setBusy(true);
    setError(null);
    try {
      if (webchatSession) {
        await createWebchatVisitorReport({
          sessionId: webchatSession.sessionId,
          token: webchatSession.token,
          messageId,
          reason: input.reason,
          details: input.details || undefined,
        });
      } else {
        const unsavedAi = Boolean(isAi && isUnsavedAiMessageId(messageId));
        await createContentReport({
          surface,
          conversationId: conversationId || undefined,
          messageId: unsavedAi ? clientReportMessageId(messageId) : messageId,
          reason: input.reason,
          details: input.details || undefined,
          targetKind: isAi ? "ai_reply" : "user_message",
          ...(unsavedAi ? { content: String(content || "").slice(0, 4000) } : {}),
        });
      }
      toast.success("Report submitted");
      setReportOpen(false);
    } catch (err) {
      const type = readErrorType(err);
      if (type === "REPORT_DUPLICATE") {
        toast.message("You already reported this message");
        setReportOpen(false);
      } else {
        setError(userErrorMessage(err, "submit this report"));
      }
    } finally {
      setBusy(false);
    }
  };

  const confirmBlock = async () => {
    if (!senderId) return;
    setBusy(true);
    setError(null);
    try {
      await blockUser(senderId);
      await listBlocks().catch(() => undefined);
      toast.success(`${senderName || "This person"} is blocked`);
      setBlockOpen(false);
    } catch (err) {
      setError(userErrorMessage(err, "block this person"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {presentation === "icon" && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className={`size-11 shrink-0 text-muted-foreground md:size-8 ${className || ""}`}
              aria-label="Message safety options"
            >
              <MoreHorizontal className="size-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="z-[10040] w-44">
            <DropdownMenuItem
              className="min-h-11"
              onSelect={() => {
                setError(null);
                setReportOpen(true);
              }}
            >
              <Flag className="mr-2 size-3.5" />
              Report
            </DropdownMenuItem>
            {showBlock && (
              <DropdownMenuItem
                className="min-h-11 text-destructive focus:text-destructive"
                onSelect={() => {
                  setError(null);
                  setBlockOpen(true);
                }}
              >
                <Ban className="mr-2 size-3.5" />
                Block
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      {presentation === "labeled" && (
        <div className={className}>
          <button
            type="button"
            className="flex min-h-11 w-full items-center gap-3 px-4 py-2.5 text-left"
            onClick={() => {
              setError(null);
              setReportOpen(true);
            }}
          >
            <Flag className="size-4 shrink-0" />
            Report
          </button>
          {showBlock && (
            <button
              type="button"
              className="flex min-h-11 w-full items-center gap-3 px-4 py-2.5 text-left text-destructive"
              onClick={() => {
                setError(null);
                setBlockOpen(true);
              }}
            >
              <Ban className="size-4 shrink-0" />
              Block
            </button>
          )}
        </div>
      )}
      <ReportMessageDialog
        open={reportOpen}
        busy={busy}
        error={error}
        isAi={isAi}
        onClose={() => setReportOpen(false)}
        onSubmit={(input) => void submitReport(input)}
      />
      <BlockUserDialog
        open={blockOpen}
        name={senderName}
        busy={busy}
        error={error}
        onClose={() => setBlockOpen(false)}
        onConfirm={() => void confirmBlock()}
      />
    </>
  );
}
