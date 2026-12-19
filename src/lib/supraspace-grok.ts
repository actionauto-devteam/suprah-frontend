/**
 * Pure helpers for the per-channel Grok switch and the dealership Grok settings.
 * The server decides who may toggle a channel (`canToggleGrok`) and who may
 * edit the org webhook (`canManagePayments` on billing). These helpers only
 * shape that data for the screens.
 */

export const GROK_CHANNEL_TOOLTIP = 'Grok is on in this channel';
export const GROK_MANAGED_LINE = 'Grok is on - managed by people your admin has allowed.';
export const GROK_TOGGLE_FORBIDDEN = 'Only people your admin has allowed can turn Grok on or off.';
export const GROK_ENCRYPTION_KEY_MESSAGE = 'The server encryption key is missing, so Grok settings are unavailable.';
export const GROK_WEBHOOK_HTTPS_MESSAGE = 'Webhook URL must use https.';
export const GROK_WEBHOOK_REQUIRED_MESSAGE = 'Enter an https webhook URL before turning Grok on.';
export const GROK_INHERITED_STATUS = 'Grok is set up for your dealership. Turn it on or off in each SupraSpace channel.';
export const GROK_ORG_OVERRIDE_SUMMARY = 'Override for this dealership (advanced)';
export const GROK_PLATFORM_DEFAULT_LABEL = 'Platform default (all dealerships)';

export interface GrokConversationFlags {
  grokEnabled?: boolean | null;
  canToggleGrok?: boolean | null;
}

export interface GrokToggleUser {
  id: string;
  name: string;
  email: string;
}

export interface GrokUpdatedBy {
  id: string;
  name: string;
}

export interface GrokAgentConfig {
  webhookUrl: string;
  enabled: boolean;
  hasSecret: boolean;
  updatedBy: GrokUpdatedBy | null;
  updatedAt: string | null;
  grokToggleUserIds: string[];
  grokToggleUsers: GrokToggleUser[];
  /** Present on newer backends. Missing means the older settings screen. */
  platformDefaultActive?: boolean;
  inheritsPlatformDefault?: boolean;
  hideWebhookFields?: boolean;
  canEditWebhook?: boolean;
  canEditPlatformDefault?: boolean;
  scope?: 'organization' | 'platform';
}

export interface GrokConfigPutBody {
  webhookUrl?: string;
  enabled: boolean;
  grokToggleUserIds: string[];
  webhookSecret?: string;
}

export interface GrokPlatformPutBody {
  webhookUrl: string;
  webhookSecret?: string;
}

export interface GrokSettingsViewState {
  legacy: boolean;
  hideWebhookFields: boolean;
  inheritsPlatformDefault: boolean;
  canEditPlatformDefault: boolean;
  showWebhookFields: boolean;
  showOrgEnabledSwitch: boolean;
  showInheritedStatus: boolean;
  showPlatformDefault: boolean;
  collapseOrgOverride: boolean;
  showToggleUsers: boolean;
  orgWebhookUrl: string;
  orgHasSecret: boolean;
  requireOrgWebhookToSave: boolean;
  omitOrgWebhookOnSave: boolean;
  allowChannelToggleWithoutOrgConfig: boolean;
}

export function isGrokEnabled(conversation: { grokEnabled?: boolean | null } | null | undefined): boolean {
  return conversation?.grokEnabled === true;
}

/** Missing or non-true means the switch stays hidden. */
export function shouldShowGrokToggle(conversation: { canToggleGrok?: boolean | null } | null | undefined): boolean {
  return conversation?.canToggleGrok === true;
}

/** Read-only line for everyone who cannot flip the switch while Grok is on. */
export function grokReadOnlyNotice(conversation: GrokConversationFlags | null | undefined): string | null {
  if (!isGrokEnabled(conversation) || shouldShowGrokToggle(conversation)) return null;
  return GROK_MANAGED_LINE;
}

export function isBotMessageAuthor(sender: { isBot?: boolean | null } | null | undefined): boolean {
  return sender?.isBot === true;
}

export function mergeConversationUpdate<T extends { _id: string }>(
  conversations: T[],
  update: (Partial<T> & { _id?: string }) | null | undefined,
): T[] {
  if (!update?._id) return conversations;
  return conversations.map((conversation) => (
    conversation._id === update._id ? { ...conversation, ...update } : conversation
  ));
}

export function readHttpStatus(error: unknown): number | null {
  if (!error || typeof error !== 'object') return null;
  const status = (error as { response?: { status?: unknown } }).response?.status;
  return typeof status === 'number' ? status : null;
}

export function readServerMessage(error: unknown): string | null {
  if (!error || typeof error !== 'object') return null;
  const data = (error as { response?: { data?: unknown } }).response?.data;
  if (!data || typeof data !== 'object' || !('message' in data)) return null;
  const message = (data as { message?: unknown }).message;
  return typeof message === 'string' && message.trim() ? message.trim() : null;
}

export function grokToggleErrorMessage(error: unknown): string {
  if (readHttpStatus(error) === 403) return GROK_TOGGLE_FORBIDDEN;
  return readServerMessage(error) || 'Could not update Grok for this channel.';
}

export function grokConfigErrorMessage(error: unknown): string {
  if (readHttpStatus(error) === 503) return GROK_ENCRYPTION_KEY_MESSAGE;
  return readServerMessage(error)
    || (readHttpStatus(error) === 403
      ? 'You do not have permission to change Grok settings for this dealership.'
      : 'Could not save Grok settings.');
}

export function isHttpsWebhookUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  try {
    const url = new URL(trimmed);
    return url.protocol === 'https:' && Boolean(url.hostname);
  } catch {
    return false;
  }
}

export function grokConfigHasPlatformFlags(config: Partial<GrokAgentConfig> | null | undefined): boolean {
  if (!config) return false;
  return typeof config.hideWebhookFields === 'boolean'
    || typeof config.inheritsPlatformDefault === 'boolean'
    || typeof config.canEditPlatformDefault === 'boolean'
    || typeof config.platformDefaultActive === 'boolean'
    || typeof config.canEditWebhook === 'boolean';
}

/**
 * Decide what the Grok settings screen shows. Older backends omit the new
 * flags, so the screen keeps the current webhook form. Inherited platform
 * URL and secret are never copied into the dealership fields.
 */
export function grokSettingsViewState(config: Partial<GrokAgentConfig> | null | undefined): GrokSettingsViewState {
  const legacy = !grokConfigHasPlatformFlags(config);
  const hideWebhookFields = !legacy && config?.hideWebhookFields === true;
  const inheritsPlatformDefault = !legacy && config?.inheritsPlatformDefault === true;
  const canEditPlatformDefault = !legacy && config?.canEditPlatformDefault === true;
  const showWebhookFields = !hideWebhookFields;
  const orgWebhookUrl = inheritsPlatformDefault ? '' : (typeof config?.webhookUrl === 'string' ? config.webhookUrl : '');
  const orgHasSecret = inheritsPlatformDefault ? false : config?.hasSecret === true;
  return {
    legacy,
    hideWebhookFields,
    inheritsPlatformDefault,
    canEditPlatformDefault,
    showWebhookFields,
    showOrgEnabledSwitch: legacy,
    showInheritedStatus: hideWebhookFields,
    showPlatformDefault: canEditPlatformDefault,
    collapseOrgOverride: canEditPlatformDefault,
    showToggleUsers: true,
    orgWebhookUrl,
    orgHasSecret,
    requireOrgWebhookToSave: legacy,
    omitOrgWebhookOnSave: hideWebhookFields,
    allowChannelToggleWithoutOrgConfig: inheritsPlatformDefault || hideWebhookFields,
  };
}

/** Channel Grok is the on/off switch. A missing org webhook does not block it when the dealership inherits the platform default. */
export function grokChannelToggleNeedsOrgWebhook(
  config?: { inheritsPlatformDefault?: boolean | null } | null,
): boolean {
  if (config?.inheritsPlatformDefault === true) return false;
  return false;
}

export function buildGrokConfigPutBody(input: {
  webhookUrl: string;
  webhookSecret: string;
  clearSecret?: boolean;
  enabled: boolean;
  grokToggleUserIds: string[];
  requireWebhookUrl?: boolean;
  omitWebhook?: boolean;
}): { ok: true; body: GrokConfigPutBody } | { ok: false; message: string } {
  const webhookUrl = input.webhookUrl.trim();
  const requireWebhookUrl = input.requireWebhookUrl !== false;
  if (input.omitWebhook) {
    return {
      ok: true,
      body: {
        enabled: input.enabled === true,
        grokToggleUserIds: uniqueIds(input.grokToggleUserIds),
      },
    };
  }
  if (requireWebhookUrl && input.enabled && !webhookUrl) return { ok: false, message: GROK_WEBHOOK_REQUIRED_MESSAGE };
  if (webhookUrl && !isHttpsWebhookUrl(webhookUrl)) return { ok: false, message: GROK_WEBHOOK_HTTPS_MESSAGE };
  const body: GrokConfigPutBody = {
    webhookUrl,
    enabled: input.enabled === true,
    grokToggleUserIds: uniqueIds(input.grokToggleUserIds),
  };
  if (input.clearSecret && input.webhookSecret.trim() === '') body.webhookSecret = '';
  else if (input.webhookSecret !== '') body.webhookSecret = input.webhookSecret;
  return { ok: true, body };
}

export function buildGrokPlatformPutBody(input: {
  webhookUrl: string;
  webhookSecret: string;
  clearSecret?: boolean;
}): { ok: true; body: GrokPlatformPutBody } | { ok: false; message: string } {
  const webhookUrl = input.webhookUrl.trim();
  if (webhookUrl && !isHttpsWebhookUrl(webhookUrl)) return { ok: false, message: GROK_WEBHOOK_HTTPS_MESSAGE };
  const body: GrokPlatformPutBody = { webhookUrl };
  if (input.clearSecret && input.webhookSecret.trim() === '') body.webhookSecret = '';
  else if (input.webhookSecret !== '') body.webhookSecret = input.webhookSecret;
  return { ok: true, body };
}

export function formatGrokUpdatedLine(
  updatedBy: { name?: string | null } | null | undefined,
  updatedAtLabel: string | null | undefined,
): string | null {
  const name = updatedBy?.name?.trim() || '';
  const when = updatedAtLabel?.trim() || '';
  if (!name && !when) return null;
  if (name && when) return `Last updated by ${name} on ${when}.`;
  if (name) return `Last updated by ${name}.`;
  return `Last updated on ${when}.`;
}

export function addGrokToggleUser(selected: GrokToggleUser[], candidate: GrokToggleUser | null | undefined): GrokToggleUser[] {
  const id = candidate?.id?.trim() || '';
  if (!id || selected.some((user) => user.id === id)) return selected;
  return [...selected, { id, name: candidate?.name?.trim() || id, email: candidate?.email?.trim() || '' }];
}

export function removeGrokToggleUser(selected: GrokToggleUser[], id: string): GrokToggleUser[] {
  return selected.filter((user) => user.id !== id);
}

export function grokToggleUserIds(users: Array<{ id?: string | null }>): string[] {
  return uniqueIds(users.map((user) => user?.id || ''));
}

export function readGrokAgentConfig(payload: unknown): GrokAgentConfig | null {
  const record = unwrapConfig(payload);
  if (!record) return null;
  const users = readUsersFromRecord(record);
  const idsFromField = readIdList(record.grokToggleUserIds ?? record.toggleUserIds);
  const ids = idsFromField.length ? idsFromField : users.map((user) => user.id);
  const byId = new Map(users.map((user) => [user.id, user]));
  return {
    webhookUrl: typeof record.webhookUrl === 'string' ? record.webhookUrl : '',
    enabled: record.enabled === true,
    hasSecret: record.hasSecret === true,
    updatedBy: readUpdatedBy(record.updatedBy),
    updatedAt: typeof record.updatedAt === 'string' && record.updatedAt.trim() ? record.updatedAt : null,
    grokToggleUserIds: ids,
    grokToggleUsers: ids.map((id) => byId.get(id) || { id, name: id, email: '' }),
    ...readPlatformFlags(record),
  };
}

function readOptionalBoolean(value: unknown): boolean | undefined {
  return typeof value === 'boolean' ? value : undefined;
}

function readPlatformFlags(record: Record<string, unknown>): Pick<
  GrokAgentConfig,
  'platformDefaultActive' | 'inheritsPlatformDefault' | 'hideWebhookFields' | 'canEditWebhook' | 'canEditPlatformDefault' | 'scope'
> {
  const flags: Pick<
    GrokAgentConfig,
    'platformDefaultActive' | 'inheritsPlatformDefault' | 'hideWebhookFields' | 'canEditWebhook' | 'canEditPlatformDefault' | 'scope'
  > = {};
  const platformDefaultActive = readOptionalBoolean(record.platformDefaultActive);
  const inheritsPlatformDefault = readOptionalBoolean(record.inheritsPlatformDefault);
  const hideWebhookFields = readOptionalBoolean(record.hideWebhookFields);
  const canEditWebhook = readOptionalBoolean(record.canEditWebhook);
  const canEditPlatformDefault = readOptionalBoolean(record.canEditPlatformDefault);
  if (platformDefaultActive !== undefined) flags.platformDefaultActive = platformDefaultActive;
  if (inheritsPlatformDefault !== undefined) flags.inheritsPlatformDefault = inheritsPlatformDefault;
  if (hideWebhookFields !== undefined) flags.hideWebhookFields = hideWebhookFields;
  if (canEditWebhook !== undefined) flags.canEditWebhook = canEditWebhook;
  if (canEditPlatformDefault !== undefined) flags.canEditPlatformDefault = canEditPlatformDefault;
  if (record.scope === 'organization' || record.scope === 'platform') flags.scope = record.scope;
  return flags;
}

export function readGrokUserSearchResults(payload: unknown): GrokToggleUser[] {
  const seen = new Set<string>();
  const users: GrokToggleUser[] = [];
  for (const item of extractUserArray(payload)) {
    const user = normalizeUser(item);
    if (!user || seen.has(user.id)) continue;
    seen.add(user.id);
    users.push(user);
  }
  return users;
}

function uniqueIds(ids: string[]): string[] {
  const seen = new Set<string>();
  const next: string[] = [];
  for (const value of ids) {
    const id = String(value ?? '').trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    next.push(id);
  }
  return next;
}

function stringField(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function unwrapConfig(payload: unknown): Record<string, unknown> | null {
  let current: unknown = payload;
  for (let depth = 0; depth < 3; depth += 1) {
    if (!current || typeof current !== 'object' || Array.isArray(current)) return null;
    const record = current as Record<string, unknown>;
    if (looksLikeConfig(record)) return record;
    if (record.data && typeof record.data === 'object') {
      current = record.data;
      continue;
    }
    return null;
  }
  return null;
}

function looksLikeConfig(record: Record<string, unknown>): boolean {
  return 'webhookUrl' in record
    || 'enabled' in record
    || 'hasSecret' in record
    || 'grokToggleUserIds' in record
    || 'grokToggleUsers' in record
    || 'toggleUserIds' in record
    || 'hideWebhookFields' in record
    || 'inheritsPlatformDefault' in record
    || 'canEditPlatformDefault' in record
    || 'platformDefaultActive' in record;
}

function readIdList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return uniqueIds(value.map((item) => {
    if (typeof item === 'string') return item;
    if (item && typeof item === 'object') {
      const record = item as Record<string, unknown>;
      return stringField(record.id) || stringField(record._id) || stringField(record.userId);
    }
    return '';
  }));
}

function readUsersFromRecord(record: Record<string, unknown>): GrokToggleUser[] {
  const raw = record.grokToggleUsers ?? record.toggleUsers ?? record.users;
  if (!Array.isArray(raw)) return [];
  const users: GrokToggleUser[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    const user = normalizeUser(item);
    if (!user || seen.has(user.id)) continue;
    seen.add(user.id);
    users.push(user);
  }
  return users;
}

function readUpdatedBy(value: unknown): GrokUpdatedBy | null {
  if (!value || typeof value !== 'object') return null;
  const record = value as Record<string, unknown>;
  const id = stringField(record.id) || stringField(record._id);
  const name = stringField(record.name) || stringField(record.fullName);
  if (!id && !name) return null;
  return { id, name };
}

function extractUserArray(payload: unknown): unknown[] {
  if (Array.isArray(payload)) return payload;
  if (!payload || typeof payload !== 'object') return [];
  const record = payload as Record<string, unknown>;
  for (const key of ['users', 'results', 'grokToggleUsers']) {
    if (Array.isArray(record[key])) return record[key] as unknown[];
  }
  if ('data' in record) return extractUserArray(record.data);
  return [];
}

function normalizeUser(value: unknown): GrokToggleUser | null {
  if (!value || typeof value !== 'object') return null;
  const record = value as Record<string, unknown>;
  const id = stringField(record.id) || stringField(record._id) || stringField(record.userId);
  if (!id) return null;
  const name = stringField(record.name) || stringField(record.fullName) || stringField(record.username) || id;
  return { id, name, email: stringField(record.email) };
}
