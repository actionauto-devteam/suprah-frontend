"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy, ExternalLink, GitBranch, GitCompare } from "lucide-react";
import { toast } from "sonner";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { RelativeTime } from "@/components/repo-updates/RelativeTime";
import {
  authorInitials,
  authorLabelOf,
  categoryPresentation,
  changeSummary,
  commitBodyOf,
  commitTitleOf,
  shortShaOf,
  type RepoUpdateItem,
} from "@/lib/repo-updates";
import { cn } from "@/lib/utils";

function FileGroup({
  label,
  files,
  tone,
}: {
  label: string;
  files: string[];
  tone: string;
}) {
  if (files.length === 0) return null;
  return (
    <div>
      <p className={cn("text-[10px] font-semibold uppercase tracking-widest", tone)}>
        {label}
        <span className="ml-1 tabular-nums">{files.length}</span>
      </p>
      <ul className="mt-1 space-y-0.5">
        {files.map((file) => (
          <li key={file} className="truncate font-mono text-[11px] text-muted-foreground" title={file}>
            {file}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function RepoUpdateCard({
  item,
  now,
  fresh = false,
}: {
  item: RepoUpdateItem;
  now: Date;
  fresh?: boolean;
}) {
  const title = commitTitleOf(item);
  const body = commitBodyOf(item);
  const shortSha = shortShaOf(item);
  const author = authorLabelOf(item);
  const category = categoryPresentation(item.category);
  const changes = changeSummary(item.changes);
  const [messageOpen, setMessageOpen] = useState(false);
  const [filesOpen, setFilesOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const copyTimer = useRef<number | undefined>(undefined);

  useEffect(() => {
    return () => {
      if (copyTimer.current) window.clearTimeout(copyTimer.current);
    };
  }, []);

  const copySha = async () => {
    const value = item.commitId || shortSha;
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      if (copyTimer.current) window.clearTimeout(copyTimer.current);
      copyTimer.current = window.setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error("Couldn't copy the commit ID.");
    }
  };

  const showPusher =
    Boolean(item.pusherName) && item.pusherName !== item.authorName && item.pusherName !== item.authorUsername;
  const fileCount = changes?.filesChanged ?? 0;

  return (
    <article
      className={cn(
        "relative overflow-hidden rounded-2xl border border-border/70 bg-card/80 p-4 shadow-sm transition-shadow sm:p-5",
        fresh && "ring-2 ring-primary/40 bg-primary/5",
      )}
    >
      <span className={cn("absolute inset-y-0 left-0 w-1", category.dotClass)} aria-hidden />

      <div className="flex items-start gap-3 pl-1.5">
        <Avatar className="size-10 shrink-0">
          {item.authorAvatarUrl ? <AvatarImage src={item.authorAvatarUrl} alt="" /> : null}
          <AvatarFallback className="text-xs font-semibold">{authorInitials(author)}</AvatarFallback>
        </Avatar>

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-foreground">{author}</p>
              {item.authorUsername ? (
                <a
                  href={`https://github.com/${encodeURIComponent(item.authorUsername)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs text-muted-foreground hover:text-foreground hover:underline"
                >
                  @{item.authorUsername}
                </a>
              ) : null}
              {showPusher ? (
                <p className="text-[11px] text-muted-foreground">Pushed by {item.pusherName}</p>
              ) : null}
            </div>
            <RelativeTime value={item.timestamp} now={now} className="shrink-0 text-xs text-muted-foreground" />
          </div>

          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            <span className="max-w-full truncate text-xs font-medium text-foreground" title={item.repoFullName}>
              {item.displayName || item.repoName}
            </span>
            <Badge variant="outline" className={cn("h-5 gap-1 px-1.5 text-[10px] uppercase tracking-wider", category.badgeClass)}>
              <span className={cn("size-1.5 rounded-full", category.dotClass)} aria-hidden />
              {category.label}
            </Badge>
            {item.branch ? (
              <Badge variant="outline" className="h-5 max-w-[14rem] gap-1 px-1.5 font-mono text-[10px] font-medium tracking-normal">
                <GitBranch className="size-3 shrink-0" />
                <span className="truncate">{item.branch}</span>
              </Badge>
            ) : null}
          </div>

          <h2 className="mt-3 break-words text-sm font-semibold leading-snug text-foreground sm:text-base">{title}</h2>
          {body && messageOpen ? (
            <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-muted-foreground">{body}</p>
          ) : null}
          {body ? (
            <button
              type="button"
              className="mt-1.5 text-xs font-medium text-primary hover:underline"
              onClick={() => setMessageOpen((open) => !open)}
              aria-expanded={messageOpen}
            >
              {messageOpen ? "Hide message" : "Show full message"}
            </button>
          ) : null}

          <div className="mt-3 flex flex-wrap items-center gap-2">
            {shortSha ? (
              <Tooltip>
                <TooltipTrigger asChild>
                  <span className="inline-flex items-center rounded-md border bg-muted/50 pl-2 font-mono text-[11px] text-foreground">
                    {shortSha}
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      className="ml-0.5"
                      onClick={copySha}
                      aria-label={`Copy commit ${item.commitId || shortSha}`}
                    >
                      {copied ? <Check className="text-emerald-600" /> : <Copy />}
                    </Button>
                  </span>
                </TooltipTrigger>
                <TooltipContent className="font-mono">{item.commitId || shortSha}</TooltipContent>
              </Tooltip>
            ) : null}

            {item.commitUrl ? (
              <Button variant="outline" size="sm" className="h-7 gap-1.5 px-2 text-xs" asChild>
                <a href={item.commitUrl} target="_blank" rel="noopener noreferrer">
                  GitHub
                  <ExternalLink className="size-3.5" />
                </a>
              </Button>
            ) : null}
            {item.compareUrl && item.compareUrl !== item.commitUrl ? (
              <Button variant="ghost" size="sm" className="h-7 gap-1.5 px-2 text-xs" asChild>
                <a href={item.compareUrl} target="_blank" rel="noopener noreferrer">
                  <GitCompare className="size-3.5" />
                  Compare
                </a>
              </Button>
            ) : null}
          </div>

          {changes ? (
            <div className="mt-3 border-t border-border/60 pt-3">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                <span className="text-muted-foreground">
                  <span className="font-medium tabular-nums text-foreground">{fileCount}</span>{" "}
                  {fileCount === 1 ? "file" : "files"} changed
                </span>
                {typeof changes.additions === "number" ? (
                  <span className="font-medium tabular-nums text-emerald-600 dark:text-emerald-400">
                    +{changes.additions}
                  </span>
                ) : null}
                {typeof changes.deletions === "number" ? (
                  <span className="font-medium tabular-nums text-rose-600 dark:text-rose-400">
                    -{changes.deletions}
                  </span>
                ) : null}
                {changes.expandable ? (
                  <button
                    type="button"
                    className="font-medium text-primary hover:underline"
                    onClick={() => setFilesOpen((open) => !open)}
                    aria-expanded={filesOpen}
                  >
                    {filesOpen ? "Hide files" : "Show files"}
                  </button>
                ) : null}
              </div>
              {filesOpen ? (
                <div className="mt-2 max-h-48 space-y-2 overflow-y-auto rounded-lg border bg-muted/20 p-2.5">
                  <FileGroup label="Added" files={changes.added} tone="text-emerald-700 dark:text-emerald-300" />
                  <FileGroup label="Modified" files={changes.modified} tone="text-amber-700 dark:text-amber-300" />
                  <FileGroup label="Removed" files={changes.removed} tone="text-rose-700 dark:text-rose-300" />
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
    </article>
  );
}
