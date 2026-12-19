"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowLeft, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { apiClient } from "@/lib/api-client";
import { useCrmToken } from "@/hooks/useCrmToken";
import { useSuprahPaySettings } from "@/hooks/useSuprahPay";
import { useUser } from "@/providers/AuthProvider";
import { Card, FONT, PrimaryButton, SectionLabel, T, TextInput } from "@/components/billing/ui";
import { fmtDateTimeMDT } from "@/lib/timezone";
import {
  addGrokToggleUser,
  buildGrokConfigPutBody,
  buildGrokPlatformPutBody,
  formatGrokUpdatedLine,
  grokConfigErrorMessage,
  grokSettingsViewState,
  GROK_ENCRYPTION_KEY_MESSAGE,
  GROK_INHERITED_STATUS,
  GROK_ORG_OVERRIDE_SUMMARY,
  GROK_PLATFORM_DEFAULT_LABEL,
  readGrokAgentConfig,
  readGrokUserSearchResults,
  removeGrokToggleUser,
  type GrokAgentConfig,
  type GrokSettingsViewState,
  type GrokToggleUser,
} from "@/lib/supraspace-grok";

const FIELD_LABEL: React.CSSProperties = {
  display: "block",
  fontSize: 13,
  fontWeight: 650,
  color: T.text,
  marginBottom: 6,
  fontFamily: FONT,
};

const AUTH_GET = (crmToken: string) => ({
  headers: { Authorization: `Bearer ${crmToken}` },
  _skipAuthRefresh: true,
} as { headers: { Authorization: string }; _skipAuthRefresh: boolean });

function updatedLineFrom(config: GrokAgentConfig): string | null {
  const when = config.updatedAt && Number.isFinite(new Date(config.updatedAt).getTime())
    ? fmtDateTimeMDT(config.updatedAt)
    : null;
  return formatGrokUpdatedLine(config.updatedBy, when);
}

export default function GrokBillingSettingsPage() {
  const crmToken = useCrmToken();
  const { user } = useUser();
  const settingsQuery = useSuprahPaySettings();
  const canManage = settingsQuery.data?.canManagePayments === true;
  const isSuperAdmin = user?.role === "super_admin";
  const canOpen = canManage || isSuperAdmin;
  const [loadingConfig, setLoadingConfig] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [savingPlatform, setSavingPlatform] = React.useState(false);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [formError, setFormError] = React.useState<string | null>(null);
  const [platformError, setPlatformError] = React.useState<string | null>(null);
  const [config, setConfig] = React.useState<GrokAgentConfig | null>(null);
  const [webhookUrl, setWebhookUrl] = React.useState("");
  const [webhookSecret, setWebhookSecret] = React.useState("");
  const [clearSecret, setClearSecret] = React.useState(false);
  const [hasSecret, setHasSecret] = React.useState(false);
  const [enabled, setEnabled] = React.useState(false);
  const [updatedLine, setUpdatedLine] = React.useState<string | null>(null);
  const [selectedUsers, setSelectedUsers] = React.useState<GrokToggleUser[]>([]);
  const [query, setQuery] = React.useState("");
  const [searching, setSearching] = React.useState(false);
  const [searchResults, setSearchResults] = React.useState<GrokToggleUser[]>([]);
  const [platformUrl, setPlatformUrl] = React.useState("");
  const [platformSecret, setPlatformSecret] = React.useState("");
  const [platformClearSecret, setPlatformClearSecret] = React.useState(false);
  const [platformHasSecret, setPlatformHasSecret] = React.useState(false);
  const [platformUpdatedLine, setPlatformUpdatedLine] = React.useState<string | null>(null);

  const view: GrokSettingsViewState = grokSettingsViewState(config);

  const applyConfig = React.useCallback((payload: unknown) => {
    const next = readGrokAgentConfig(payload);
    if (!next) return false;
    const nextView = grokSettingsViewState(next);
    setConfig(next);
    setWebhookUrl(nextView.orgWebhookUrl);
    setEnabled(next.enabled);
    setHasSecret(nextView.orgHasSecret);
    setSelectedUsers(next.grokToggleUsers);
    setWebhookSecret("");
    setClearSecret(false);
    setUpdatedLine(updatedLineFrom(next));
    return true;
  }, []);

  const applyPlatformConfig = React.useCallback((payload: unknown) => {
    const next = readGrokAgentConfig(payload);
    if (!next) return false;
    setPlatformUrl(next.webhookUrl);
    setPlatformHasSecret(next.hasSecret);
    setPlatformSecret("");
    setPlatformClearSecret(false);
    setPlatformUpdatedLine(updatedLineFrom(next));
    return true;
  }, []);

  const loadConfig = React.useCallback(async () => {
    if (!canOpen || !crmToken) return;
    setLoadingConfig(true);
    setLoadError(null);
    try {
      const res = await apiClient.get("/api/integrations/agent/config", AUTH_GET(crmToken));
      if (!applyConfig(res.data)) {
        setLoadError("Grok settings could not be read.");
        return;
      }
      const loaded = readGrokAgentConfig(res.data);
      if (loaded?.canEditPlatformDefault === true) {
        try {
          const platformRes = await apiClient.get("/api/integrations/agent/config", {
            ...AUTH_GET(crmToken),
            params: { scope: "platform" },
          } as { headers: { Authorization: string }; params: { scope: string }; _skipAuthRefresh: boolean });
          if (!applyPlatformConfig(platformRes.data)) setPlatformError("Platform default settings could not be read.");
          else setPlatformError(null);
        } catch (error) {
          setPlatformError(grokConfigErrorMessage(error));
        }
      }
    } catch (error) {
      setLoadError(grokConfigErrorMessage(error));
    } finally {
      setLoadingConfig(false);
    }
  }, [applyConfig, applyPlatformConfig, canOpen, crmToken]);

  React.useEffect(() => {
    if (!canOpen || !crmToken) return;
    void loadConfig();
  }, [canOpen, crmToken, loadConfig]);

  React.useEffect(() => {
    const q = query.trim();
    if (!canManage || !crmToken || q.length < 1) {
      setSearchResults([]);
      setSearching(false);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      setSearching(true);
      apiClient.get("/api/integrations/agent/users", {
        headers: { Authorization: `Bearer ${crmToken}` },
        params: { q },
        _skipAuthRefresh: true,
      } as { headers: { Authorization: string }; params: { q: string }; _skipAuthRefresh: boolean })
        .then((res) => {
          if (!cancelled) setSearchResults(readGrokUserSearchResults(res.data));
        })
        .catch(() => {
          if (!cancelled) setSearchResults([]);
        })
        .finally(() => {
          if (!cancelled) setSearching(false);
        });
    }, 250);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [canManage, crmToken, query]);

  const save = async () => {
    if (!crmToken || saving) return;
    const built = buildGrokConfigPutBody({
      webhookUrl,
      webhookSecret,
      clearSecret,
      enabled: view.legacy ? enabled : true,
      grokToggleUserIds: selectedUsers.map((user) => user.id),
      requireWebhookUrl: view.requireOrgWebhookToSave,
      omitWebhook: view.omitOrgWebhookOnSave,
    });
    if (!built.ok) {
      setFormError(built.message);
      return;
    }
    setFormError(null);
    setSaving(true);
    try {
      const res = await apiClient.put("/api/integrations/agent/config", built.body, {
        headers: { Authorization: `Bearer ${crmToken}` },
        _skipAuthRefresh: true,
      } as { headers: { Authorization: string }; _skipAuthRefresh: boolean });
      if (!applyConfig(res.data)) await loadConfig();
      toast.success("Grok settings saved");
    } catch (error) {
      const message = grokConfigErrorMessage(error);
      setFormError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  const savePlatform = async () => {
    if (!crmToken || savingPlatform) return;
    const built = buildGrokPlatformPutBody({
      webhookUrl: platformUrl,
      webhookSecret: platformSecret,
      clearSecret: platformClearSecret,
    });
    if (!built.ok) {
      setPlatformError(built.message);
      return;
    }
    setPlatformError(null);
    setSavingPlatform(true);
    try {
      const res = await apiClient.put("/api/integrations/agent/config?scope=platform", built.body, {
        headers: { Authorization: `Bearer ${crmToken}` },
        _skipAuthRefresh: true,
      } as { headers: { Authorization: string }; _skipAuthRefresh: boolean });
      if (!applyPlatformConfig(res.data)) await loadConfig();
      toast.success("Platform default saved");
    } catch (error) {
      const message = grokConfigErrorMessage(error);
      setPlatformError(message);
      toast.error(message);
    } finally {
      setSavingPlatform(false);
    }
  };

  const webhookFields = (
    <>
      <label style={FIELD_LABEL} htmlFor="grok-webhook-url">
        Webhook URL
        <TextInput
          id="grok-webhook-url"
          name="grok-webhook-url"
          type="url"
          inputMode="url"
          autoComplete="off"
          placeholder="https://example.com/grok"
          value={webhookUrl}
          onChange={(event) => setWebhookUrl(event.target.value)}
          style={{ marginTop: 6 }}
        />
      </label>

      <label style={FIELD_LABEL} htmlFor="grok-webhook-secret">
        Webhook secret
        <TextInput
          id="grok-webhook-secret"
          name="grok-webhook-secret"
          type="password"
          autoComplete="new-password"
          placeholder={hasSecret && !clearSecret ? "Saved" : ""}
          value={webhookSecret}
          onChange={(event) => {
            setWebhookSecret(event.target.value);
            if (event.target.value !== "") setClearSecret(false);
          }}
          style={{ marginTop: 6 }}
        />
      </label>
      <p style={{ margin: "-8px 0 0", fontSize: 12, color: T.textSub, lineHeight: 1.45 }}>
        {clearSecret
          ? "The saved secret will be removed when you save."
          : hasSecret
            ? "A secret is saved. Leave this blank to keep it."
            : "Leave this blank if you do not want to set a secret yet."}
      </p>
      {hasSecret && !clearSecret ? (
        <button
          type="button"
          onClick={() => { setClearSecret(true); setWebhookSecret(""); }}
          style={{ justifySelf: "start", background: "none", border: 0, padding: 0, color: T.danger, fontSize: 12, fontWeight: 700, cursor: "pointer" }}
        >
          Clear saved secret
        </button>
      ) : null}
    </>
  );

  const enabledSwitch = (
    <label htmlFor="grok-enabled" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, fontSize: 14, fontWeight: 650 }}>
      Enabled
      <input
        id="grok-enabled"
        name="grok-enabled"
        type="checkbox"
        role="switch"
        checked={enabled}
        onChange={(event) => setEnabled(event.target.checked)}
      />
    </label>
  );

  const toggleUsers = (
    <div>
      <label style={FIELD_LABEL} htmlFor="grok-toggle-users">Who can turn Grok on or off</label>
      <p style={{ margin: "0 0 8px", fontSize: 12, color: T.textSub, lineHeight: 1.45 }}>
        People in this dealership. Everyone else can see when Grok is on, and cannot turn it off.
      </p>
      {selectedUsers.length > 0 ? (
        <ul style={{ display: "flex", flexWrap: "wrap", gap: 8, listStyle: "none", margin: "0 0 8px", padding: 0 }}>
          {selectedUsers.map((user) => (
            <li key={user.id} style={{ display: "inline-flex", alignItems: "center", gap: 6, borderRadius: 999, background: T.surfaceAlt, padding: "4px 8px 4px 10px", fontSize: 12 }}>
              <span>{user.name}{user.email ? ` · ${user.email}` : ""}</span>
              <button type="button" aria-label={`Remove ${user.name}`} onClick={() => setSelectedUsers((current) => removeGrokToggleUser(current, user.id))} style={{ border: 0, background: "none", color: T.textSub, cursor: "pointer", fontWeight: 700 }}>
                ×
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p style={{ margin: "0 0 8px", fontSize: 12, color: T.textMute }}>No one is selected yet.</p>
      )}
      <TextInput
        id="grok-toggle-users"
        name="grok-toggle-users"
        type="search"
        autoComplete="off"
        placeholder="Search people in this dealership"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      {searching ? <p style={{ margin: "8px 0 0", fontSize: 12, color: T.textMute }}>Searching…</p> : null}
      {searchResults.length > 0 ? (
        <ul role="listbox" aria-label="Dealership people" style={{ listStyle: "none", margin: "8px 0 0", padding: 0, border: `1px solid ${T.border}`, borderRadius: 12, overflow: "hidden" }}>
          {searchResults.map((user) => {
            const selected = selectedUsers.some((item) => item.id === user.id);
            return (
              <li key={user.id}>
                <button
                  type="button"
                  role="option"
                  aria-selected={selected}
                  disabled={selected}
                  onClick={() => {
                    setSelectedUsers((current) => addGrokToggleUser(current, user));
                    setQuery("");
                    setSearchResults([]);
                  }}
                  style={{ width: "100%", textAlign: "left", background: "transparent", border: 0, borderBottom: `1px solid ${T.border}`, padding: "10px 12px", cursor: selected ? "default" : "pointer", color: T.text }}
                >
                  <span style={{ display: "block", fontSize: 13, fontWeight: 650 }}>{user.name}</span>
                  <span style={{ display: "block", fontSize: 12, color: T.textSub }}>{user.email || (selected ? "Already added" : "")}</span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );

  return (
    <div style={{ minHeight: "100vh", background: T.bg, color: T.text, fontFamily: FONT }}>
      <div style={{ maxWidth: 760, margin: "0 auto", padding: "28px 20px 64px" }}>
        <Link href="/billing" style={{ display: "inline-flex", alignItems: "center", gap: 8, color: T.textSub, textDecoration: "none", fontSize: 13, fontWeight: 600 }}>
          <ArrowLeft style={{ width: 16, height: 16 }} />
          Billing
        </Link>
        <h1 style={{ fontSize: 28, fontWeight: 750, margin: "16px 0 6px" }}>Grok</h1>
        <p style={{ fontSize: 14, color: T.textSub, margin: "0 0 22px", lineHeight: 1.5 }}>
          Choose who in this dealership can turn Grok on in a channel, and where Grok sends its webhook.
        </p>

        {settingsQuery.isLoading && !isSuperAdmin ? (
          <Card>
            <p style={{ display: "flex", alignItems: "center", gap: 8, margin: 0, color: T.textSub }}>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              Loading
            </p>
          </Card>
        ) : !canOpen ? (
          <Card>
            <p style={{ margin: 0, fontSize: 14, lineHeight: 1.5 }}>
              Only people who can manage billing for this dealership can change Grok settings.
            </p>
          </Card>
        ) : (
          <Card>
            <SectionLabel>Grok access</SectionLabel>
            {(loadingConfig || !crmToken) && !loadError ? (
              <p style={{ display: "flex", alignItems: "center", gap: 8, margin: 0, color: T.textSub }}>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                Loading Grok settings
              </p>
            ) : null}
            {loadError ? (
              <div role="alert" style={{ padding: "12px 14px", borderRadius: 12, background: T.dangerBg, color: T.text }}>
                <p style={{ margin: 0, fontSize: 14, lineHeight: 1.5 }}>{loadError}</p>
                {loadError !== GROK_ENCRYPTION_KEY_MESSAGE ? (
                  <button type="button" onClick={() => { void loadConfig(); }} style={{ marginTop: 8, background: "none", border: 0, padding: 0, color: T.brand, fontWeight: 700, cursor: "pointer" }}>
                    Try again
                  </button>
                ) : null}
              </div>
            ) : null}

            {!loadError && !loadingConfig && crmToken ? <div style={{ display: "grid", gap: 16, maxWidth: 520 }}>
              {view.showPlatformDefault ? (
                <div style={{ display: "grid", gap: 16 }}>
                  <SectionLabel>{GROK_PLATFORM_DEFAULT_LABEL}</SectionLabel>
                  <label style={FIELD_LABEL} htmlFor="grok-platform-webhook-url">
                    Webhook URL
                    <TextInput
                      id="grok-platform-webhook-url"
                      name="grok-platform-webhook-url"
                      type="url"
                      inputMode="url"
                      autoComplete="off"
                      placeholder="https://example.com/grok"
                      value={platformUrl}
                      onChange={(event) => setPlatformUrl(event.target.value)}
                      style={{ marginTop: 6 }}
                    />
                  </label>
                  <label style={FIELD_LABEL} htmlFor="grok-platform-webhook-secret">
                    Webhook secret
                    <TextInput
                      id="grok-platform-webhook-secret"
                      name="grok-platform-webhook-secret"
                      type="password"
                      autoComplete="new-password"
                      placeholder={platformHasSecret && !platformClearSecret ? "Saved" : ""}
                      value={platformSecret}
                      onChange={(event) => {
                        setPlatformSecret(event.target.value);
                        if (event.target.value !== "") setPlatformClearSecret(false);
                      }}
                      style={{ marginTop: 6 }}
                    />
                  </label>
                  <p style={{ margin: "-8px 0 0", fontSize: 12, color: T.textSub, lineHeight: 1.45 }}>
                    {platformClearSecret
                      ? "The saved secret will be removed when you save."
                      : platformHasSecret
                        ? "A secret is saved. Leave this blank to keep it."
                        : "Leave this blank if you do not want to set a secret yet."}
                  </p>
                  {platformHasSecret && !platformClearSecret ? (
                    <button
                      type="button"
                      onClick={() => { setPlatformClearSecret(true); setPlatformSecret(""); }}
                      style={{ justifySelf: "start", background: "none", border: 0, padding: 0, color: T.danger, fontSize: 12, fontWeight: 700, cursor: "pointer" }}
                    >
                      Clear saved secret
                    </button>
                  ) : null}
                  {platformUpdatedLine ? <p style={{ margin: 0, fontSize: 12, color: T.textSub }}>{platformUpdatedLine}</p> : null}
                  {platformError ? <p role="alert" style={{ margin: 0, fontSize: 13, color: T.danger, lineHeight: 1.45 }}>{platformError}</p> : null}
                  <PrimaryButton id="grok-platform-config-save" type="button" disabled={savingPlatform || !crmToken} onClick={() => { void savePlatform(); }}>
                    {savingPlatform ? "Saving…" : "Save"}
                  </PrimaryButton>
                </div>
              ) : null}

              {view.showInheritedStatus ? (
                <div role="status" style={{ padding: "12px 14px", borderRadius: 12, background: T.brandSofter, border: `1px solid ${T.brandBorder}`, color: T.text }}>
                  <p style={{ margin: 0, fontSize: 14, lineHeight: 1.5 }}>{GROK_INHERITED_STATUS}</p>
                </div>
              ) : null}

              {view.collapseOrgOverride ? (
                <details style={{ border: `1px solid ${T.border}`, borderRadius: 12, padding: "12px 14px" }}>
                  <summary style={{ cursor: "pointer", fontSize: 14, fontWeight: 650, color: T.text }}>
                    {GROK_ORG_OVERRIDE_SUMMARY}
                  </summary>
                  <div style={{ display: "grid", gap: 16, marginTop: 16 }}>
                    {view.showWebhookFields ? webhookFields : null}
                    {view.showOrgEnabledSwitch ? enabledSwitch : (
                      <input id="grok-enabled" name="grok-enabled" type="checkbox" role="switch" checked={enabled} readOnly hidden />
                    )}
                  </div>
                </details>
              ) : (
                <>
                  {view.showWebhookFields ? webhookFields : null}
                  {view.showOrgEnabledSwitch ? enabledSwitch : (
                    <input id="grok-enabled" name="grok-enabled" type="checkbox" role="switch" checked={enabled} readOnly hidden />
                  )}
                </>
              )}

              {view.showToggleUsers ? toggleUsers : null}

              {updatedLine ? <p style={{ margin: 0, fontSize: 12, color: T.textSub }}>{updatedLine}</p> : null}
              {formError ? <p role="alert" style={{ margin: 0, fontSize: 13, color: T.danger, lineHeight: 1.45 }}>{formError}</p> : null}

              <PrimaryButton id="grok-config-save" type="button" disabled={saving || !crmToken} onClick={() => { void save(); }}>
                {saving ? "Saving…" : "Save"}
              </PrimaryButton>
            </div> : null}
          </Card>
        )}
      </div>
    </div>
  );
}
