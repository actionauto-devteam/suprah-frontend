import { formatApiFailure } from './missing';
import {
  readStoredCrmToken,
  recoverCrmToken,
  redirectToSignInIfNeeded,
} from '@/lib/crm-token';
import { isNativeApp } from '@/lib/native-app';
import { isGatedAiRequestUrl, isAiConsentRequiredError } from '@/lib/app-safety';
import { ensureMobileAiConsent, handleAiConsentRequired, mobileClientHeaders } from '@/lib/app-safety-runtime';

/**
 * Deal Desk HTTP client.
 *
 * The only place that knows how the app authenticates API calls. Sends the
 * same Bearer token the rest of Suprah uses (localStorage["crm_token"]),
 * plus cookies. The socket connection uses the same token.
 */

export class DealDeskError extends Error {
  constructor(
    message: string,
    public status: number,
    public details: string[] = [],
    /** Raw JSON body, so a 409 can still show alternatives. */
    public payload: unknown = null,
  ) {
    super(message);
  }
}

type TokenGetter = () => string | null | undefined | Promise<string | null | undefined>;
let tokenGetter: TokenGetter | null = null;

export function setDealDeskTokenGetter(fn: TokenGetter | null) {
  tokenGetter = fn;
}

/**
 * Suprah keeps the CRM login in localStorage["crm_token"] and sends it as
 * "Authorization: Bearer …" — the Deal Desk does the same, so it works with
 * no extra wiring. A getter registered with setDealDeskTokenGetter() wins.
 */
function storedToken(): string | null {
  return readStoredCrmToken();
}

export async function getDealDeskToken(): Promise<string | null> {
  try {
    return (await tokenGetter?.()) || storedToken();
  } catch {
    return storedToken();
  }
}

export function apiBase(): string {
  const env = process.env.NEXT_PUBLIC_API_URL || process.env.NEXT_PUBLIC_BACKEND_URL || '';
  if (env) return env.replace(/\/+$/, '').replace(/\/api$/, '');
  if (typeof window === 'undefined') return '';
  const { protocol, hostname } = window.location;
  if (hostname === 'localhost' || hostname === '127.0.0.1') return `${protocol}//${hostname}:5000`;
  return `${protocol}//api.${hostname.replace(/^www\./, '')}`;
}

export const DEAL_DESK_PREFIX = '/api/crm/deal-desk';

export async function request<T>(
  path: string,
  opts: { method?: string; body?: unknown; form?: FormData; signal?: AbortSignal; prefix?: string; retried?: boolean } = {},
): Promise<T> {
  const token = await getDealDeskToken();
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (opts.body !== undefined && !opts.form) headers['Content-Type'] = 'application/json';
  Object.assign(headers, mobileClientHeaders());
  const fullPath = `${opts.prefix ?? DEAL_DESK_PREFIX}${path}`;
  if (isNativeApp() && isGatedAiRequestUrl(fullPath) && !opts.retried) {
    const allowed = await ensureMobileAiConsent();
    if (!allowed) throw new DealDeskError('AI sharing was not allowed. Other deal tools stay available.', 403);
  }

  let res: Response;
  try {
    res = await fetch(`${apiBase()}${opts.prefix ?? DEAL_DESK_PREFIX}${path}`, {
      method: opts.method || (opts.body !== undefined || opts.form ? 'POST' : 'GET'),
      credentials: 'include',
      headers,
      body: opts.form ?? (opts.body !== undefined ? JSON.stringify(opts.body) : undefined),
      signal: opts.signal,
      cache: 'no-store',
    });
  } catch (err) {
    if ((err as Error)?.name === 'AbortError') throw err;
    throw new DealDeskError('Can’t reach the server. Check your connection and try again.', 0);
  }

  let json: any = null;
  try {
    json = await res.json();
  } catch {
    /* empty body */
  }
  if (res.status === 401 && !opts.retried) {
    const latest = readStoredCrmToken();
    const recovered =
      latest && latest !== token ? latest : await recoverCrmToken(token);
    if (recovered && recovered !== token) {
      return request<T>(path, { ...opts, retried: true });
    }
    redirectToSignInIfNeeded();
  }
  if (!res.ok) {
    if (isAiConsentRequiredError({ status: res.status, message: json?.message, errorType: json?.errorType, payload: json })) {
      const allowed = await handleAiConsentRequired({ status: res.status, message: json?.message, errorType: json?.errorType || 'AI_CONSENT_REQUIRED' });
      if (allowed) return request<T>(path, { ...opts, retried: true });
    }
    const { message, details } = formatApiFailure(res.status, json);
    throw new DealDeskError(message, res.status, details, json);
  }
  return (json && 'data' in json ? json.data : json) as T;
}

/** Absolute URL for opening a document in a new tab (cookie auth). */
export function documentUrl(dealId: string, docId: string, download = false) {
  return `${apiBase()}${DEAL_DESK_PREFIX}/deals/${dealId}/documents/${docId}${download ? '?download=1' : ''}`;
}
