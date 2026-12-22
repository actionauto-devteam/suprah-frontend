import * as React from 'react';
import { useAuth, useUser } from '@/providers/AuthProvider';
import { apiClient } from '@/lib/api-client';
import {
  clearCrmToken,
  isUsableCrmToken,
  readStoredCrmToken,
  subscribeCrmToken,
  writeCrmToken,
} from '@/lib/crm-token';
import { isCrmAccessToken } from '@/lib/auth-session';

/**
 * Resolves the CRM JWT (`crm_token`) needed to authenticate against the
 * SupraSpace socket and `/api/supraspace/*` REST endpoints. Mirrors the
 * SSO flow in useOpenDm.ts / crm/supra-space/page.tsx.
 */
export function useCrmToken() {
  const { getToken, isLoaded, isSignedIn, orgId } = useAuth();
  const { user } = useUser();
  const [crmToken, setCrmToken] = React.useState<string | null>(null);
  const [refreshNonce, setRefreshNonce] = React.useState(0);

  React.useEffect(() => {
    return subscribeCrmToken((token) => {
      setCrmToken(token);
    });
  }, []);

  React.useEffect(() => {
    const refresh = () => {
      clearCrmToken();
      setCrmToken(null);
      setRefreshNonce((n) => n + 1);
    };
    window.addEventListener('supraspace:refresh-crm-token', refresh);
    return () => window.removeEventListener('supraspace:refresh-crm-token', refresh);
  }, []);

  React.useEffect(() => {
    let active = true;

    // Wait until AuthProvider has resolved the account. Running the CRM SSO
    // flow before this point can misclassify a valid session while auth is
    // still being restored.
    if (!isLoaded) {
      return () => {
        active = false;
      };
    }

    // A signed-out browser must not retain a CRM token from a previous user.
    if (!isSignedIn) {
      clearCrmToken();
      setCrmToken(null);
      return () => {
        active = false;
      };
    }

    // Drivers are a shared platform pool and may legitimately have no home
    // organization. That account can still use the Driver Portal, GPS,
    // available loads and Suprah Dispatch Chat, but it has no CRM/SupraSpace
    // organization identity to exchange for a crm_token.
    //
    // Do not call /api/supraspace/session-token or /api/auth/crm-sso for this
    // case. Also remove any stale token left by a previous account in the same
    // browser.
    const isStandaloneDriver = user?.role === 'driver' && !orgId;
    if (isStandaloneDriver) {
      clearCrmToken();
      setCrmToken(null);
      return () => {
        active = false;
      };
    }

    (async () => {
      let t: string | null = null;
      if (typeof window !== 'undefined') {
        t = readStoredCrmToken();
        if (t && (!isUsableCrmToken(t) || !isCrmAccessToken(t))) {
          clearCrmToken();
          t = null;
        }
      }

      if (!t) {
        try {
          const mainToken = await getToken();
          if (mainToken) {
            const sso = await apiClient.post(
              '/api/supraspace/session-token',
              {},
              { headers: { Authorization: `Bearer ${mainToken}` } }
            );
            t = sso.data?.data?.token ?? null;
            if (t) writeCrmToken(t);
          }
        } catch {
          try {
            const mainToken = await getToken();
            if (mainToken) {
              const sso = await apiClient.get('/api/auth/crm-sso', {
                headers: { Authorization: `Bearer ${mainToken}` },
              });
              t = sso.data?.data?.token ?? null;
              if (t) writeCrmToken(t);
            }
          } catch {}
        }
      }

      if (active) {
        setCrmToken(t);
        if (t) writeCrmToken(t);
      }
    })();

    return () => {
      active = false;
    };
  }, [
    getToken,
    isLoaded,
    isSignedIn,
    orgId,
    refreshNonce,
    user?.id,
    user?.role,
  ]);

  return crmToken;
}
