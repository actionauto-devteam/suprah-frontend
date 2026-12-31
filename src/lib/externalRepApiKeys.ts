export interface ExternalRepApiKeyRow {
  id: string;
  name: string;
  keyPrefix: string;
  scopes: string[];
  createdAt: string | null;
  revokedAt: string | null;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : null;
}

function payloadOf(body: unknown): Record<string, unknown> | null {
  const root = asRecord(body);
  if (!root) return null;
  return asRecord(root.data) || root;
}

export function readExternalRepApiKeys(body: unknown): ExternalRepApiKeyRow[] {
  const payload = payloadOf(body);
  const rows = Array.isArray(payload?.keys) ? payload.keys : [];
  return rows.flatMap((row) => {
    const item = asRecord(row);
    const id = typeof item?.id === "string" ? item.id : "";
    if (!id) return [];
    return [{
      id,
      name: typeof item?.name === "string" && item.name.trim() ? item.name : "External rep",
      keyPrefix: typeof item?.keyPrefix === "string" ? item.keyPrefix : "",
      scopes: Array.isArray(item?.scopes) ? item.scopes.map((scope) => String(scope)) : ["rep:messages"],
      createdAt: typeof item?.createdAt === "string" ? item.createdAt : null,
      revokedAt: typeof item?.revokedAt === "string" ? item.revokedAt : null,
    }];
  });
}

/** Reads the one-time plaintext key. Callers must not persist or log the result. */
export function readCreatedExternalRepApiKey(body: unknown): string | null {
  const payload = payloadOf(body);
  const key = typeof payload?.key === "string" ? payload.key.trim() : "";
  return key || null;
}

export function externalRepKeyStatus(row: Pick<ExternalRepApiKeyRow, "revokedAt">): "Active" | "Revoked" {
  return row.revokedAt ? "Revoked" : "Active";
}
