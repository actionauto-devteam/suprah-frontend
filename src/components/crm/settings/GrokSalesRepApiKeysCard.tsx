"use client";

import * as React from "react";
import { CheckCircle2, Copy, Key, Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiClient } from "@/lib/api-client";
import {
  externalRepKeyStatus,
  readCreatedExternalRepApiKey,
  readExternalRepApiKeys,
  type ExternalRepApiKeyRow,
} from "@/lib/externalRepApiKeys";
import { fmtDateMDT } from "@/lib/timezone";

const AUTH = (token: string) => ({ headers: { Authorization: `Bearer ${token}` } });

function statusOf(error: unknown): number | null {
  const status = (error as { response?: { status?: number } })?.response?.status;
  return typeof status === "number" ? status : null;
}

export function GrokSalesRepApiKeysCard({
  token,
  confirm,
}: {
  token: string;
  confirm: (title: string, message: string, onConfirm: () => void | Promise<void>) => Promise<boolean>;
}) {
  const [hidden, setHidden] = React.useState(false);
  const [loading, setLoading] = React.useState(true);
  const [keys, setKeys] = React.useState<ExternalRepApiKeyRow[]>([]);
  const [name, setName] = React.useState("Anna");
  const [allowCalls, setAllowCalls] = React.useState(false);
  const [creating, setCreating] = React.useState(false);
  const [revokingId, setRevokingId] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [freshKey, setFreshKey] = React.useState<string | null>(null);
  const [copied, setCopied] = React.useState(false);

  const loadKeys = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.get("/api/integrations/external-rep/keys", AUTH(token));
      setKeys(readExternalRepApiKeys(res.data));
      setHidden(false);
    } catch (err) {
      if (statusOf(err) === 403) {
        setHidden(true);
        setKeys([]);
        return;
      }
      setError("Could not load Grok sales rep API keys.");
    } finally {
      setLoading(false);
    }
  }, [token]);

  React.useEffect(() => {
    void loadKeys();
    return () => {
      setFreshKey(null);
    };
  }, [loadKeys]);

  const createKey = async () => {
    const trimmed = name.trim() || "Anna";
    setCreating(true);
    setError(null);
    setCopied(false);
    try {
      const res = await apiClient.post(
        "/api/integrations/external-rep/keys",
        { name: trimmed, scopes: allowCalls ? ["rep:messages", "rep:calls"] : ["rep:messages"] },
        AUTH(token),
      );
      const key = readCreatedExternalRepApiKey(res.data);
      setFreshKey(key);
      if (!key) setError("The key was created, but the secret was not returned.");
      await loadKeys();
    } catch (err) {
      if (statusOf(err) === 403) {
        setHidden(true);
        return;
      }
      setError("Could not create the API key.");
    } finally {
      setCreating(false);
    }
  };

  const revokeKey = async (row: ExternalRepApiKeyRow) => {
    await confirm(
      "Revoke this API key?",
      `Revoke ${row.name}? Grok will stop using it immediately.`,
      async () => {
        setRevokingId(row.id);
        setError(null);
        try {
          await apiClient.post(`/api/integrations/external-rep/keys/${encodeURIComponent(row.id)}/revoke`, {}, AUTH(token));
          await loadKeys();
        } catch (err) {
          if (statusOf(err) === 403) {
            setHidden(true);
            return;
          }
          setError("Could not revoke the API key.");
        } finally {
          setRevokingId(null);
        }
      },
    );
  };

  const copyKey = async () => {
    if (!freshKey) return;
    try {
      await navigator.clipboard.writeText(freshKey);
      setCopied(true);
    } catch {
      setError("Could not copy the key. Select it and copy it yourself.");
    }
  };

  if (hidden) return null;

  return (
    <div className="rounded-2xl border border-border/40 bg-card overflow-hidden" data-testid="grok-sales-rep-api-keys">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-4 border-b border-border/30 bg-muted/10">
        <div className="flex items-center gap-3 min-w-0">
          <div className="h-10 w-10 rounded-xl bg-violet-500/10 flex items-center justify-center shrink-0">
            <Key className="h-5 w-5 text-violet-500" />
          </div>
          <div className="min-w-0">
            <p className="text-base font-bold truncate">Grok sales rep API keys</p>
            <p className="text-xs text-muted-foreground/60 mt-0.5">Keys Grok uses to read a lead conversation and send a sales-rep text.</p>
          </div>
        </div>
      </div>

      <div className="p-4 sm:p-6 space-y-4">
        {loading ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading keys
          </div>
        ) : (
          <>
            <div className="flex flex-col sm:flex-row gap-2 sm:items-end max-w-xl">
              <div className="space-y-1.5 flex-1 min-w-0">
                <label htmlFor="grok-sales-rep-key-name" className="text-sm font-semibold text-foreground">Key name</label>
                <Input
                  id="grok-sales-rep-key-name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  maxLength={80}
                  className="h-10"
                />
              </div>
              <label className="flex items-center gap-2 text-xs text-muted-foreground">
                <input
                  type="checkbox"
                  checked={allowCalls}
                  onChange={(event) => setAllowCalls(event.target.checked)}
                />
                Allow store-line AI calls
              </label>
              <Button
                type="button"
                onClick={() => void createKey()}
                disabled={creating}
                className="h-10 px-4 rounded-xl text-xs font-bold w-full sm:w-auto"
              >
                {creating ? <Loader2 className="h-3 w-3 animate-spin" /> : "Create key"}
              </Button>
            </div>

            {freshKey && (
              <div className="space-y-2 rounded-xl border border-amber-500/20 bg-amber-500/5 p-3">
                <label htmlFor="grok-sales-rep-fresh-key" className="text-sm font-semibold text-foreground">New API key</label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <Input
                    id="grok-sales-rep-fresh-key"
                    type="password"
                    readOnly
                    value={freshKey}
                    autoComplete="off"
                    className="h-10 font-mono text-xs"
                  />
                  <Button type="button" variant="outline" onClick={() => void copyKey()} className="h-10 w-full sm:w-auto">
                    {copied ? <CheckCircle2 className="h-4 w-4 text-emerald-500" /> : <Copy className="h-4 w-4" />}
                    Copy
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">Copy this now; it won&apos;t be shown again.</p>
              </div>
            )}

            {error && <p className="text-sm text-amber-600">{error}</p>}

            {keys.length === 0 ? (
              <p className="text-sm text-muted-foreground">No API keys yet.</p>
            ) : (
              <ul className="space-y-2">
                {keys.map((row) => {
                  const status = externalRepKeyStatus(row);
                  return (
                    <li key={row.id} className="flex flex-col sm:flex-row sm:items-center gap-2 rounded-xl border border-border/40 px-3 py-3">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold truncate">{row.name}</p>
                        <p className="text-xs text-muted-foreground break-all">
                          {row.keyPrefix || "No prefix"}
                          {row.scopes?.includes("rep:calls") ? " · AI calls" : ""}
                          {row.createdAt ? ` · Created ${fmtDateMDT(row.createdAt)}` : ""}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge className={status === "Active" ? "bg-emerald-500/10 text-emerald-600 shadow-none border-none" : "bg-muted text-muted-foreground shadow-none border-none"}>
                          {status}
                        </Badge>
                        {status === "Active" && (
                          <Button
                            type="button"
                            variant="outline"
                            disabled={revokingId === row.id}
                            onClick={() => void revokeKey(row)}
                            className="h-9 w-full sm:w-auto"
                          >
                            {revokingId === row.id ? <Loader2 className="h-3 w-3 animate-spin" /> : "Revoke"}
                          </Button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </>
        )}
      </div>
    </div>
  );
}
