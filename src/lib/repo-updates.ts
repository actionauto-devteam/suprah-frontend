/**
 * Pure helpers for the repository activity feed.
 * Kept free of network and UI imports so the feed rules can be tested directly.
 */

export interface RepoUpdateChanges {
  added?: string[];
  modified?: string[];
  removed?: string[];
  filesChanged?: number;
  additions?: number;
  deletions?: number;
}

export interface RepoUpdateItem {
  _id: string;
  repoKey: string;
  repoFullName: string;
  repoName: string;
  displayName: string;
  category: string;
  branch: string;
  commitId: string;
  shortCommitId: string;
  commitMessage: string;
  commitTitle: string;
  authorName: string;
  authorUsername?: string;
  authorEmail?: string;
  authorAvatarUrl?: string;
  pusherName?: string;
  timestamp: string;
  commitUrl: string;
  compareUrl?: string;
  changes?: RepoUpdateChanges;
  source?: "webhook" | "poll";
  createdAt?: string;
}

export interface TrackedRepository {
  key: string;
  fullName: string;
  displayName: string;
  category: string;
  enabled: boolean;
  defaultBranch: string;
  repoUrl: string;
  lastSyncedAt?: string;
}

export interface RepoUpdatesPagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface RepoUpdatesMeta {
  lastSyncedAt?: string;
  repositories?: TrackedRepository[];
}

export interface RepoUpdatesResponse {
  success: boolean;
  data: RepoUpdateItem[];
  pagination: RepoUpdatesPagination;
  meta?: RepoUpdatesMeta;
}

export interface RepoUpdateFilters {
  category?: string;
  repo?: string;
  branch?: string;
  author?: string;
  search?: string;
}

export interface RepoUpdateLiveEvent {
  updates: RepoUpdateItem[];
  repoFullName: string;
  branch: string;
}

export interface AddTrackedRepositoryInput {
  fullName: string;
  displayName: string;
  category: string;
  defaultBranch?: string;
  enabled?: boolean;
}

export interface SyncRepoUpdatesResult {
  success: boolean;
  syncedCount: number;
  lastSyncedAt: string;
}

export interface AddRepositoryDraft {
  fullName: string;
  displayName: string;
  category: string;
  defaultBranch: string;
  enabled: boolean;
}

export interface ChangeSummary {
  filesChanged: number;
  additions?: number;
  deletions?: number;
  added: string[];
  modified: string[];
  removed: string[];
  expandable: boolean;
}

export interface CategoryPresentation {
  key: string;
  label: string;
  badgeClass: string;
  dotClass: string;
}

const PREFERRED_CATEGORIES = ["frontend", "backend"];

const CATEGORY_PRESENTATION: Record<string, Omit<CategoryPresentation, "key">> = {
  frontend: {
    label: "Frontend",
    badgeClass: "border-sky-500/30 bg-sky-500/10 text-sky-800 dark:text-sky-200",
    dotClass: "bg-sky-500",
  },
  backend: {
    label: "Backend",
    badgeClass: "border-violet-500/30 bg-violet-500/10 text-violet-800 dark:text-violet-200",
    dotClass: "bg-violet-500",
  },
};

const EXTRA_CATEGORY_STYLES: Array<Pick<CategoryPresentation, "badgeClass" | "dotClass">> = [
  {
    badgeClass: "border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-200",
    dotClass: "bg-amber-500",
  },
  {
    badgeClass: "border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200",
    dotClass: "bg-emerald-500",
  },
  {
    badgeClass: "border-rose-500/30 bg-rose-500/10 text-rose-800 dark:text-rose-200",
    dotClass: "bg-rose-500",
  },
  {
    badgeClass: "border-orange-500/30 bg-orange-500/10 text-orange-800 dark:text-orange-200",
    dotClass: "bg-orange-500",
  },
  {
    badgeClass: "border-cyan-500/30 bg-cyan-500/10 text-cyan-800 dark:text-cyan-200",
    dotClass: "bg-cyan-500",
  },
  {
    badgeClass: "border-fuchsia-500/30 bg-fuchsia-500/10 text-fuchsia-800 dark:text-fuchsia-200",
    dotClass: "bg-fuchsia-500",
  },
];

export const GITHUB_REPOSITORY_PATTERN = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;

function present(value: string | undefined): string {
  return value?.trim() ?? "";
}

function timestampMs(value: string | undefined): number {
  const ms = value ? Date.parse(value) : Number.NaN;
  return Number.isFinite(ms) ? ms : 0;
}

export function updateIdentity(item: {
  commitId?: string;
  _id?: string;
  repoFullName?: string;
  timestamp?: string;
}): string {
  const sha = present(item.commitId) || present(item._id) || present(item.timestamp) || "unknown";
  const repo = present(item.repoFullName) || "repo";
  return `${repo}@${sha}`;
}

export function categoryKey(category: string | undefined): string {
  return present(category).toLowerCase();
}

export function categoryLabel(category: string | undefined): string {
  const key = categoryKey(category);
  if (!key) return "Repository";
  return CATEGORY_PRESENTATION[key]?.label ?? key.charAt(0).toUpperCase() + key.slice(1);
}

export function categoryPresentation(category: string | undefined): CategoryPresentation {
  const key = categoryKey(category) || "repository";
  const known = CATEGORY_PRESENTATION[key];
  if (known) return { key, ...known };
  let hash = 0;
  for (const char of key) hash = (hash + char.charCodeAt(0)) % EXTRA_CATEGORY_STYLES.length;
  const extra = EXTRA_CATEGORY_STYLES[hash] ?? EXTRA_CATEGORY_STYLES[0];
  return { key, label: categoryLabel(key), ...extra };
}

export function collectCategories(
  repositories: Array<{ category?: string }> | undefined,
  updates: Array<{ category?: string }> | undefined,
): string[] {
  const seen = new Set<string>();
  const extras: string[] = [];
  const add = (value?: string) => {
    const key = categoryKey(value);
    if (!key || seen.has(key)) return;
    seen.add(key);
    if (!PREFERRED_CATEGORIES.includes(key)) extras.push(key);
  };
  for (const repo of repositories ?? []) add(repo.category);
  for (const update of updates ?? []) add(update.category);
  if (seen.size === 0) return [...PREFERRED_CATEGORIES];
  return [...PREFERRED_CATEGORIES.filter((category) => seen.has(category)), ...extras];
}

export function collectBranches(
  repositories: Array<{ defaultBranch?: string }> | undefined,
  updates: Array<{ branch?: string }> | undefined,
): string[] {
  const seen = new Set<string>();
  for (const repo of repositories ?? []) {
    const branch = present(repo.defaultBranch);
    if (branch) seen.add(branch);
  }
  for (const update of updates ?? []) {
    const branch = present(update.branch);
    if (branch) seen.add(branch);
  }
  return [...seen].sort((a, b) => a.localeCompare(b));
}

export function unionSorted(current: string[], incoming: string[]): string[] {
  return [...new Set([...current, ...incoming].map((value) => value.trim()).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b),
  );
}

export function repositoryOptionValue(repo: { key?: string; fullName?: string }): string {
  return present(repo.key) || present(repo.fullName);
}

export function matchesRepoUpdateFilters(item: RepoUpdateItem, filters: RepoUpdateFilters): boolean {
  const category = present(filters.category).toLowerCase();
  if (category && category !== "all" && categoryKey(item.category) !== category) return false;

  const repo = present(filters.repo).toLowerCase();
  if (repo && repo !== "all") {
    const candidates = [item.repoKey, item.repoFullName, item.repoName]
      .map((value) => present(value).toLowerCase())
      .filter(Boolean);
    if (!candidates.includes(repo)) return false;
  }

  const branch = present(filters.branch);
  if (branch && branch !== "all" && item.branch !== branch) return false;

  const author = present(filters.author).toLowerCase();
  if (author) {
    const names = [item.authorName, item.authorUsername, item.authorEmail, item.pusherName]
      .map((value) => present(value).toLowerCase())
      .filter(Boolean);
    if (!names.some((name) => name.includes(author))) return false;
  }

  const tokens = present(filters.search).toLowerCase().split(/\s+/).filter(Boolean);
  if (tokens.length > 0) {
    const haystack = searchHaystack(item);
    if (!tokens.every((token) => haystack.includes(token))) return false;
  }

  return true;
}

function searchHaystack(item: RepoUpdateItem): string {
  const changes = item.changes;
  return [
    item.commitMessage,
    item.commitTitle,
    item.commitId,
    item.shortCommitId,
    item.authorName,
    item.authorUsername,
    item.authorEmail,
    item.pusherName,
    ...(changes?.added ?? []),
    ...(changes?.modified ?? []),
    ...(changes?.removed ?? []),
  ]
    .map((part) => present(part))
    .filter(Boolean)
    .join("\n")
    .toLowerCase();
}

export function mergeRepoUpdates(incoming: RepoUpdateItem[], existing: RepoUpdateItem[]): RepoUpdateItem[] {
  const byId = new Map<string, RepoUpdateItem>();
  for (const item of existing) byId.set(updateIdentity(item), item);
  for (const item of incoming) byId.set(updateIdentity(item), item);
  return [...byId.values()].sort((a, b) => {
    const delta = timestampMs(b.timestamp) - timestampMs(a.timestamp);
    if (delta !== 0) return delta;
    return updateIdentity(a).localeCompare(updateIdentity(b));
  });
}

export function commitTitleOf(item: Pick<RepoUpdateItem, "commitTitle" | "commitMessage">): string {
  const title = present(item.commitTitle);
  if (title) return title;
  const message = present(item.commitMessage);
  return message.split(/\r?\n/, 1)[0] || "Untitled commit";
}

export function commitBodyOf(item: Pick<RepoUpdateItem, "commitTitle" | "commitMessage">): string {
  const message = present(item.commitMessage).replace(/\r\n/g, "\n");
  if (!message) return "";
  const title = commitTitleOf(item);
  if (message === title) return "";
  if (message.startsWith(title)) return message.slice(title.length).replace(/^\n+/, "").trim();
  const rest = message.split("\n").slice(1).join("\n").trim();
  return rest;
}

export function shortShaOf(item: Pick<RepoUpdateItem, "shortCommitId" | "commitId">): string {
  return present(item.shortCommitId) || present(item.commitId).slice(0, 7);
}

export function authorLabelOf(item: Pick<RepoUpdateItem, "authorName" | "authorUsername" | "pusherName">): string {
  return present(item.authorName) || present(item.authorUsername) || present(item.pusherName) || "Unknown";
}

export function authorInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean).slice(0, 2);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[1][0] ?? ""}`.toUpperCase();
}

export function changeSummary(changes: RepoUpdateChanges | undefined): ChangeSummary | null {
  if (!changes) return null;
  const added = changes.added ?? [];
  const modified = changes.modified ?? [];
  const removed = changes.removed ?? [];
  const named = added.length + modified.length + removed.length;
  const filesChanged = changes.filesChanged ?? (named > 0 ? named : undefined);
  const hasLineStats = typeof changes.additions === "number" || typeof changes.deletions === "number";
  if (typeof filesChanged !== "number" && !hasLineStats && named === 0) return null;
  if ((filesChanged ?? 0) === 0 && (changes.additions ?? 0) === 0 && (changes.deletions ?? 0) === 0 && named === 0) {
    return null;
  }
  return {
    filesChanged: filesChanged ?? named,
    additions: changes.additions,
    deletions: changes.deletions,
    added,
    modified,
    removed,
    expandable: named > 0,
  };
}

export function latestSyncedAt(values: Array<string | undefined>): string | undefined {
  let latest: string | undefined;
  let latestMs = Number.NEGATIVE_INFINITY;
  for (const value of values) {
    const ms = timestampMs(value);
    if (value && ms > latestMs) {
      latest = value;
      latestMs = ms;
    }
  }
  return latest;
}

export function normalizeRepositoryFullName(value: string): string {
  return value
    .trim()
    .replace(/^https?:\/\/github\.com\//i, "")
    .replace(/\.git$/i, "")
    .replace(/\/+$/, "");
}

export function normalizeCategory(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[\s_]+/g, "-")
    .replace(/[^a-z0-9-]/g, "")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

export function normalizeBranchName(value: string): string {
  return value.trim().replace(/^refs\/heads\//, "");
}

export function buildAddRepositoryInput(
  draft: AddRepositoryDraft,
): { error: string } | { input: AddTrackedRepositoryInput } {
  const fullName = normalizeRepositoryFullName(draft.fullName);
  const displayName = draft.displayName.trim();
  const category = normalizeCategory(draft.category);
  const defaultBranch = normalizeBranchName(draft.defaultBranch);

  if (!GITHUB_REPOSITORY_PATTERN.test(fullName)) {
    return { error: "Enter a GitHub repository as owner/name." };
  }
  if (!displayName) return { error: "Enter a display name." };
  if (displayName.length > 80) return { error: "Display name must be 80 characters or fewer." };
  if (!category) return { error: "Enter a category such as frontend or backend." };
  if (category.length > 40) return { error: "Category must be 40 characters or fewer." };
  if (defaultBranch && !/^[A-Za-z0-9._/-]+$/.test(defaultBranch)) {
    return { error: "Enter a branch name without spaces." };
  }

  const input: AddTrackedRepositoryInput = {
    fullName,
    displayName,
    category,
    enabled: draft.enabled,
  };
  if (defaultBranch) input.defaultBranch = defaultBranch;
  return { input };
}
