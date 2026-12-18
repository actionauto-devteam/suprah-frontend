"use client";

import { useState, type FormEvent } from "react";
import { ExternalLink, GitBranch, Loader2, Plus } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { RelativeTime } from "@/components/repo-updates/RelativeTime";
import { useAddTrackedRepository, useTrackedRepositories } from "@/hooks/useRepoUpdates";
import { useOrg } from "@/hooks/useOrg";
import { userErrorMessage } from "@/lib/user-error";
import {
  buildAddRepositoryInput,
  categoryPresentation,
  collectCategories,
  type SyncRepoUpdatesResult,
  type TrackedRepository,
} from "@/lib/repo-updates";
import { cn } from "@/lib/utils";

const EMPTY_DRAFT = {
  fullName: "",
  displayName: "",
  category: "",
  defaultBranch: "main",
  enabled: true,
};

export function TrackedRepositoriesDialog({
  repositories,
  now,
  sync,
}: {
  repositories: TrackedRepository[];
  now: Date;
  sync: {
    mutateAsync: () => Promise<SyncRepoUpdatesResult>;
    isPending: boolean;
  };
}) {
  const repoQuery = useTrackedRepositories();
  const addRepo = useAddTrackedRepository();
  const { userRole, isAdmin, isSuperAdmin } = useOrg();
  const canManage = Boolean(isSuperAdmin || isAdmin || userRole === "admin");
  const [open, setOpen] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [draft, setDraft] = useState(EMPTY_DRAFT);
  const [formError, setFormError] = useState<string | null>(null);

  const listed = repoQuery.data ?? repositories;
  const categories = collectCategories(listed, []);

  const openDialog = () => {
    void repoQuery.refetch();
  };

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const result = buildAddRepositoryInput(draft);
    if ("error" in result) {
      setFormError(result.error);
      return;
    }
    setFormError(null);
    try {
      await addRepo.mutateAsync(result.input);
      toast.success(`${result.input.displayName} is now tracked.`);
      setDraft(EMPTY_DRAFT);
      setShowForm(false);
      try {
        await sync.mutateAsync();
      } catch (error) {
        toast.error(userErrorMessage(error, "sync the new repository"));
      }
    } catch (error) {
      const message = userErrorMessage(error, "add the repository");
      setFormError(message);
      toast.error(message);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={openDialog}>
          <GitBranch className="size-3.5" />
          Tracked
          {listed.length > 0 ? <span className="tabular-nums text-muted-foreground">{listed.length}</span> : null}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Tracked repositories</DialogTitle>
          <DialogDescription>
            Pushes from these repositories appear in the feed. New categories show up automatically.
          </DialogDescription>
        </DialogHeader>

        {repoQuery.isLoading && listed.length === 0 ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" />
            Loading repositories
          </div>
        ) : null}

        {repoQuery.isError && listed.length === 0 ? (
          <p className="text-sm text-destructive">{userErrorMessage(repoQuery.error, "load tracked repositories")}</p>
        ) : null}

        {listed.length === 0 && !repoQuery.isLoading ? (
          <p className="rounded-xl border border-dashed px-3 py-6 text-center text-sm text-muted-foreground">
            No repositories are being tracked yet.
          </p>
        ) : (
          <ul className="max-h-72 space-y-2 overflow-y-auto pr-1">
            {listed.map((repo) => {
              const category = categoryPresentation(repo.category);
              return (
                <li key={repo.key || repo.fullName} className="rounded-xl border bg-card/60 px-3 py-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">{repo.displayName}</p>
                      <p className="truncate font-mono text-[11px] text-muted-foreground">{repo.fullName}</p>
                    </div>
                    <Badge
                      variant="outline"
                      className={cn("h-5 shrink-0 px-1.5 text-[10px] uppercase tracking-wider", category.badgeClass)}
                    >
                      {category.label}
                    </Badge>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                    <span className="inline-flex items-center gap-1 font-mono">
                      <GitBranch className="size-3" />
                      {repo.defaultBranch || "main"}
                    </span>
                    <span className={repo.enabled ? "text-emerald-700 dark:text-emerald-300" : ""}>
                      {repo.enabled ? "Enabled" : "Paused"}
                    </span>
                    {repo.lastSyncedAt ? (
                      <RelativeTime value={repo.lastSyncedAt} now={now} prefix="Synced" withExact={false} />
                    ) : (
                      <span>Not synced yet</span>
                    )}
                    {repo.repoUrl ? (
                      <a
                        href={repo.repoUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                      >
                        GitHub
                        <ExternalLink className="size-3" />
                      </a>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        {canManage ? (
          <div className="border-t pt-3">
            {showForm ? (
              <form onSubmit={onSubmit} className="space-y-3">
                <div className="space-y-1.5">
                  <Label htmlFor="repo-full-name">GitHub repository</Label>
                  <Input
                    id="repo-full-name"
                    value={draft.fullName}
                    onChange={(event) => setDraft((current) => ({ ...current, fullName: event.target.value }))}
                    placeholder="actionauto-devteam/suprah-frontend"
                    autoComplete="off"
                    required
                  />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="repo-display-name">Display name</Label>
                    <Input
                      id="repo-display-name"
                      value={draft.displayName}
                      onChange={(event) => setDraft((current) => ({ ...current, displayName: event.target.value }))}
                      placeholder="Frontend"
                      autoComplete="off"
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="repo-category">Category</Label>
                    <Input
                      id="repo-category"
                      value={draft.category}
                      onChange={(event) => setDraft((current) => ({ ...current, category: event.target.value }))}
                      placeholder="frontend"
                      list="repo-update-categories"
                      autoComplete="off"
                      required
                    />
                    <datalist id="repo-update-categories">
                      {categories.map((category) => (
                        <option key={category} value={category} />
                      ))}
                    </datalist>
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="repo-default-branch">Default branch</Label>
                  <Input
                    id="repo-default-branch"
                    value={draft.defaultBranch}
                    onChange={(event) => setDraft((current) => ({ ...current, defaultBranch: event.target.value }))}
                    placeholder="main"
                    autoComplete="off"
                  />
                </div>
                <div className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2">
                  <div>
                    <Label htmlFor="repo-enabled">Enabled</Label>
                    <p className="text-xs text-muted-foreground">Include this repository in the feed.</p>
                  </div>
                  <Switch
                    id="repo-enabled"
                    checked={draft.enabled}
                    onCheckedChange={(checked) => setDraft((current) => ({ ...current, enabled: checked }))}
                  />
                </div>
                {formError ? <p className="text-sm text-destructive">{formError}</p> : null}
                <div className="flex justify-end gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setShowForm(false);
                      setFormError(null);
                    }}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" size="sm" disabled={addRepo.isPending || sync.isPending}>
                    {addRepo.isPending ? <Loader2 className="size-3.5 animate-spin" /> : <Plus className="size-3.5" />}
                    Add repository
                  </Button>
                </div>
              </form>
            ) : (
              <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={() => setShowForm(true)}>
                <Plus className="size-3.5" />
                Add repository
              </Button>
            )}
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
