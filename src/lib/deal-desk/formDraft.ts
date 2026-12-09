'use client';

/**
 * Unsaved-work safety net for the Deal Desk form.
 *
 * The form only saves to the server when you move to another step. If a
 * salesperson leaves the page mid-step (to look up a VIN, the stock #, a
 * payoff…) whatever they typed on that step used to be lost — and a brand-new
 * deal that was never saved was lost entirely.
 *
 * Every change is now kept in this browser (per deal, or "new") until it is
 * saved to the server, submitted, or discarded. The full SSN is never stored.
 */

const PREFIX = 'dealdesk:form-draft:v1:';
const TTL_MS = 24 * 3600_000;

export interface FormDraft<T> {
  form: T;
  step: number;
  savedAt: number;
}

const keyFor = (dealId?: string | null) => `${PREFIX}${dealId || 'new'}`;

/** Never keep the full SSN in browser storage. */
function scrub<T>(form: T): T {
  const f = form as any;
  if (f?.creditApp && 'ssn' in f.creditApp) return { ...f, creditApp: { ...f.creditApp, ssn: '' } };
  return form;
}

export const dealFormDraft = {
  load<T>(dealId?: string | null): FormDraft<T> | null {
    try {
      const raw = localStorage.getItem(keyFor(dealId));
      if (!raw) return null;
      const d = JSON.parse(raw) as FormDraft<T>;
      if (!d?.form || Date.now() - (d.savedAt || 0) > TTL_MS) {
        localStorage.removeItem(keyFor(dealId));
        return null;
      }
      return d;
    } catch {
      return null;
    }
  },
  save<T>(dealId: string | null | undefined, form: T, step: number) {
    try {
      localStorage.setItem(keyFor(dealId), JSON.stringify({ form: scrub(form), step, savedAt: Date.now() }));
    } catch {
      /* private mode / storage full — nothing to do */
    }
  },
  clear(dealId?: string | null) {
    try {
      localStorage.removeItem(keyFor(dealId));
    } catch {
      /* ignore */
    }
  },
};