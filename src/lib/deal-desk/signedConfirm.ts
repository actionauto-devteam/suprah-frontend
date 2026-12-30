/**
 * Finance Manager confirmation in the Mark signed dialog.
 *
 * One pre-checked box: "I, <FM name>, confirm this deal is signed". The FM is
 * the deal's finance manager, or the person clicking when none is assigned.
 * Pure helpers so the rules can be tested without the browser.
 */

export interface ConfirmPerson {
  id?: string | null;
  name?: string | null;
}

export interface SignedConfirmation {
  confirmedBy?: ConfirmPerson | null;
  confirmedAt?: string | null;
  financeManager?: ConfirmPerson | null;
  onBehalf?: boolean;
}

const idOf = (p?: ConfirmPerson | null) => (p?.id != null ? String(p.id).trim() : '');
const nameOf = (p?: ConfirmPerson | null) => String(p?.name || '').trim();

/**
 * The FM the confirmation is for: the assigned FM, else
 * the person clicking when no FM is assigned (Signed assigns them when their
 * role can be an FM).
 */
export function confirmingFm(opts: {
  assignedFm?: ConfirmPerson | null;
  me?: ConfirmPerson | null;
}): ConfirmPerson | null {
  if (idOf(opts.assignedFm)) return opts.assignedFm || null;
  if (idOf(opts.me)) return opts.me || null;
  return null;
}

/** Checkbox label, prefilled with the FM being confirmed. */
export function signedConfirmLabel(fm: ConfirmPerson | null | undefined): string {
  const name = nameOf(fm);
  return name ? `I, ${name}, confirm this deal is signed` : 'I confirm this deal is signed';
}

/** Extra fields for POST /deals/:id/stage. */
export function signedConfirmBody(opts: { confirmed: boolean; backendProfit?: string | number | null }): { fmConfirmed: boolean; backendProfit?: number } {
  const body: { fmConfirmed: boolean; backendProfit?: number } = { fmConfirmed: !!opts.confirmed };
  if (opts.backendProfit !== undefined && opts.backendProfit !== null && String(opts.backendProfit).trim() !== '') {
    const amount = Number(String(opts.backendProfit).replace(/[$,\s]/g, ''));
    if (Number.isFinite(amount)) body.backendProfit = amount;
  }
  return body;
}

/** Header / timeline text, e.g. "Confirmed by Erik Schofield" or "Confirmed by Steena Berry for Erik Schofield". */
export function signedConfirmationText(c: SignedConfirmation | null | undefined): string | null {
  if (!c || (!c.confirmedAt && !c.confirmedBy)) return null;
  const by = nameOf(c.confirmedBy) || 'the team';
  const fm = nameOf(c.financeManager);
  if (c.onBehalf && fm) return `Confirmed by ${by} for ${fm}`;
  return `Confirmed by ${by}`;
}

/** Timeline text from a Signed audit event's meta. */
export function signedEventConfirmationText(meta: Record<string, unknown> | null | undefined): string | null {
  if (!meta || meta.fmConfirmed !== true) return null;
  return signedConfirmationText({
    confirmedBy: { name: typeof meta.confirmedByName === 'string' ? meta.confirmedByName : '' },
    confirmedAt: typeof meta.confirmedAt === 'string' ? meta.confirmedAt : 'yes',
    financeManager: { name: typeof meta.confirmedFmName === 'string' ? meta.confirmedFmName : '' },
    onBehalf: meta.confirmedOnBehalf === true,
  });
}
