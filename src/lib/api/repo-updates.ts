import { apiClient } from "../api-client";
import type {
  AddTrackedRepositoryInput,
  RepoUpdateFilters,
  RepoUpdatesResponse,
  SyncRepoUpdatesResult,
  TrackedRepository,
} from "../repo-updates";

export interface RepoUpdateQuery extends RepoUpdateFilters {
  page?: number;
  limit?: number;
}

function cleanParams(query: RepoUpdateQuery): Record<string, string | number> {
  const params: Record<string, string | number> = {};
  const text = (key: keyof RepoUpdateFilters, value: string | undefined) => {
    const trimmed = value?.trim();
    if (trimmed && trimmed !== "all") params[key] = trimmed;
  };
  text("category", query.category);
  text("repo", query.repo);
  text("branch", query.branch);
  text("author", query.author);
  text("search", query.search);
  if (typeof query.page === "number" && Number.isFinite(query.page)) params.page = query.page;
  if (typeof query.limit === "number" && Number.isFinite(query.limit)) params.limit = query.limit;
  return params;
}

function failureMessage(body: unknown, fallback: string): string {
  if (body && typeof body === "object" && "message" in body && typeof body.message === "string" && body.message.trim()) {
    return body.message.trim();
  }
  return fallback;
}

/**
 * `repo` is the tracked repository key when the API provides one, otherwise
 * the GitHub full name (`owner/name`). Category values are lowercase slugs.
 */
export async function listRepoUpdates(query: RepoUpdateQuery = {}): Promise<RepoUpdatesResponse> {
  const response = await apiClient.get<RepoUpdatesResponse & { message?: string }>("/api/repo-updates", {
    params: cleanParams(query),
  });
  const body = response.data;
  if (!body || body.success === false || !Array.isArray(body.data) || !body.pagination) {
    throw new Error(failureMessage(body, "Could not load repository updates."));
  }
  return body;
}

export async function listTrackedRepositories(): Promise<TrackedRepository[]> {
  const response = await apiClient.get<{ success: boolean; data: TrackedRepository[]; message?: string }>(
    "/api/repo-updates/repositories",
  );
  const body = response.data;
  if (!body || body.success === false || !Array.isArray(body.data)) {
    throw new Error(failureMessage(body, "Could not load tracked repositories."));
  }
  return body.data;
}

export async function addTrackedRepository(input: AddTrackedRepositoryInput): Promise<TrackedRepository | undefined> {
  const response = await apiClient.post<{ success: boolean; data?: TrackedRepository; message?: string }>(
    "/api/repo-updates/repositories",
    input,
  );
  const body = response.data;
  if (!body || body.success === false) {
    throw new Error(failureMessage(body, "Could not add the repository."));
  }
  return body.data;
}

export async function syncRepoUpdates(): Promise<SyncRepoUpdatesResult> {
  const response = await apiClient.post<SyncRepoUpdatesResult & { message?: string }>("/api/repo-updates/sync");
  const body = response.data;
  if (!body || body.success === false || typeof body.syncedCount !== "number" || typeof body.lastSyncedAt !== "string") {
    throw new Error(failureMessage(body, "Could not sync repository updates."));
  }
  return body;
}
