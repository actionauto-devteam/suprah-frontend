'use client';

/**
 * DealersCloud result. Shown only when this deal has a prediction.
 * The FM picks one of four results, confirms the structure (prefilled from
 * the prediction), and saves. Saving again appends a version.
 */
import * as React from 'react';
import { ClipboardCheck, Pencil, Plus, Trash2 } from 'lucide-react';
import { Button, Card, CardHeader, Field, Input, Pill, Select, Skeleton, Textarea } from './ui';
import { dealDeskApi } from '@/lib/deal-desk/api';
import { useBootstrap, toast } from '@/lib/deal-desk/hooks';
import { money, shortTime, cn } from '@/lib/deal-desk/format';
import {
  CLASSIFICATION_LABEL,
  OUTCOME_RESULT_LABEL,
  OUTCOME_RESULTS,
  REASON_CODES,
  REASON_LABEL,
  actorName,
  approverTypeLabel,
  classificationOf,
  draftFromSources,
  formatPaymentGap,
  formatRateGap,
  outcomeRequestBody,
  outcomeViewFromPayload,
  resultLabel,
  showOutcomeCard,
  validateOutcomeDraft,
  type OutcomeClassification,
  type OutcomeDraft,
  type OutcomeResult,
  type OutcomeView,
} from '@/lib/deal-desk/approvalAccuracy';
import type { DealDetail } from '@/lib/deal-desk/types';

const RESULT_SUBTITLE = 'Log what the lender actually did vs. the desk’s prediction — used to track accuracy and tighten each lender’s rules.';

const CHIP: Record<OutcomeClassification, string> = {
  hit: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200',
  partial: 'border-amber-500/40 bg-amber-500/15 text-amber-800 dark:text-amber-200',
  miss: 'border-rose-500/40 bg-rose-500/15 text-rose-800 dark:text-rose-200',
  walked: 'border-border bg-muted text-muted-foreground',
};

export function OutcomeCard({ deal, onDeal }: { deal: DealDetail; onDeal: (d?: DealDetail) => void }) {
  const { boot } = useBootstrap();
  const [view, setView] = React.useState<OutcomeView | null>(null);
  const [hidden, setHidden] = React.useState(false);
  const [loading, setLoading] = React.useState(showOutcomeCard(deal));
  const [editing, setEditing] = React.useState(false);
  const [draft, setDraft] = React.useState<OutcomeDraft | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);
  const seeded = React.useRef(false);

  const canRecord = !!(boot?.roles.isFm || boot?.roles.isManager || boot?.roles.isAdmin);

  const load = React.useCallback(() => {
    if (!showOutcomeCard(deal)) {
      setHidden(true);
      setLoading(false);
      return Promise.resolve();
    }
    return dealDeskApi
      .getOutcome(deal.id)
      .then((res) => {
        const next = outcomeViewFromPayload(res);
        if (!next || !next.current) {
          setHidden(true);
          return;
        }
        setView(next);
        setHidden(false);
        if (!seeded.current) {
          seeded.current = true;
          setEditing(!next.outcome);
          setDraft(draftFromSources(next.current, next.outcome));
        }
      })
      .catch(() => setHidden(true))
      .finally(() => setLoading(false));
  }, [deal]);

  React.useEffect(() => {
    load();
  }, [load]);

  if (!showOutcomeCard(deal) || hidden) return null;
  if (loading && !view) {
    return (
      <Card className="mt-4 overflow-hidden">
        <CardHeader icon={<ClipboardCheck className="size-4" />} kicker="DealersCloud" title="DealersCloud result" subtitle={RESULT_SUBTITLE} />
        <div className="p-4"><Skeleton className="h-24" /></div>
      </Card>
    );
  }

  const current = view?.current || null;
  if (!current) return null;
  const outcome = view?.outcome || null;
  const diff = view?.diff || null;
  const classification = outcome
    ? classificationOf({
        result: outcome.result,
        classification: outcome.classification,
        lenderMatched: diff?.lenderMatched ?? outcome.lenderMatched,
        paymentGap: diff?.paymentGap ?? outcome.paymentGap,
      })
    : null;
  const paymentGap = diff?.paymentGap ?? outcome?.paymentGap;
  const rateGap = diff?.rateGap ?? outcome?.rateGap;
  const lenderMatched = diff?.lenderMatched ?? outcome?.lenderMatched;
  const activeDraft = draft || draftFromSources(current, outcome);
  const needsReason = activeDraft.result === 'countered' || activeDraft.result === 'declined';

  const pick = (result: OutcomeResult) => {
    setEditing(true);
    setError(null);
    setDraft((prev) => ({ ...(prev || draftFromSources(current, outcome)), result }));
  };

  const patch = (partial: Partial<OutcomeDraft>) => {
    setDraft((prev) => ({ ...(prev || activeDraft), ...partial }));
  };

  const save = async () => {
    const next = activeDraft;
    const check = validateOutcomeDraft(next);
    if (!check.ok) {
      setError(check.error);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const res = await dealDeskApi.saveOutcome(deal.id, outcomeRequestBody(next));
      const parsed = outcomeViewFromPayload(res);
      if (parsed?.current) {
        setView(parsed);
        setDraft(draftFromSources(parsed.current, parsed.outcome));
      } else {
        const fresh = outcomeViewFromPayload(await dealDeskApi.getOutcome(deal.id));
        if (fresh) {
          setView(fresh);
          setDraft(draftFromSources(fresh.current, fresh.outcome));
        }
      }
      setEditing(false);
      const saved = parsed?.outcome || outcome;
      const chip = classificationOf({
        result: next.result,
        classification: saved?.classification,
        lenderMatched: parsed?.diff?.lenderMatched ?? saved?.lenderMatched,
        paymentGap: parsed?.diff?.paymentGap ?? saved?.paymentGap,
      });
      toast({ title: chip ? `Recorded · ${CLASSIFICATION_LABEL[chip]}` : 'DealersCloud result saved', tone: 'success' }, 3000);
      onDeal();
    } catch (e: any) {
      setError(e?.message || 'Couldn’t save the result');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card className="mt-4 overflow-hidden">
      <CardHeader
        icon={<ClipboardCheck className="size-4" />}
        kicker="DealersCloud"
        title="DealersCloud result"
        subtitle={RESULT_SUBTITLE}
        actions={
          outcome && canRecord && !editing ? (
            <Button size="sm" variant="outline" icon={<Pencil className="size-3.5" />} onClick={() => { setEditing(true); setDraft(draftFromSources(current, outcome)); setError(null); }}>
              Edit result
            </Button>
          ) : null
        }
      />
      <div className="space-y-4 px-4 py-4 sm:px-5">
        <div>
          <div className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Predicted</div>
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Mini k="Lender" v={current.lender?.name || '—'} />
            <Mini k="Rate" v={current.rate != null ? `${current.rate}%` : '—'} />
            <Mini k="Term" v={current.term != null ? `${current.term} mo` : '—'} />
            <Mini k="Payment" v={money(current.payment, true)} />
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            {[
              actorName(current.predictedBy) && `Predicted by ${actorName(current.predictedBy)}`,
              approverTypeLabel(current.approverType),
              current.predictedAt && shortTime(current.predictedAt),
              current.amountFinanced != null && `Financed ${money(current.amountFinanced)}`,
            ].filter(Boolean).join(' · ')}
          </p>
        </div>

        {outcome && !editing && (
          <div className="rounded-xl border border-border bg-muted/30 p-3">
            <div className="flex flex-wrap items-center gap-2">
              {classification && <Pill className={CHIP[classification]}>{CLASSIFICATION_LABEL[classification]}</Pill>}
              <span className="text-sm font-semibold">{resultLabel(outcome.result)}</span>
              {typeof lenderMatched === 'boolean' && (
                <span className="text-xs text-muted-foreground">{lenderMatched ? 'Same lender' : 'Different lender'}</span>
              )}
            </div>
            <p className="mt-2 text-sm tabular-nums">
              Payment gap {formatPaymentGap(paymentGap)} · Rate gap {formatRateGap(rateGap)}
            </p>
            <p className="text-[11px] text-muted-foreground">Actual minus predicted. A hit is approved as-is, the same lender, and within $25.</p>
            {(outcome.reason || outcome.reasonCode) && (
              <p className="mt-1 text-xs text-muted-foreground">{[outcome.reasonCode ? REASON_LABEL[outcome.reasonCode as keyof typeof REASON_LABEL] || outcome.reasonCode : '', outcome.reason].filter(Boolean).join(' · ')}</p>
            )}
          </div>
        )}

        {canRecord && (editing || !outcome) && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              {OUTCOME_RESULTS.map((result) => (
                <button
                  key={result}
                  type="button"
                  aria-pressed={activeDraft.result === result}
                  onClick={() => pick(result)}
                  className={cn(
                    'rounded-xl border px-3 py-3 text-left text-sm font-semibold transition',
                    activeDraft.result === result ? 'border-primary bg-primary/10 text-foreground ring-2 ring-primary/30' : 'border-border bg-background hover:border-primary/40',
                  )}
                >
                  {OUTCOME_RESULT_LABEL[result]}
                </button>
              ))}
            </div>

            {activeDraft.result && (
              <>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Lender">
                    <Input
                      value={activeDraft.lenderName}
                      onChange={(e) => {
                        const lenderName = e.target.value;
                        const key = lenderName.trim().toLowerCase();
                        const predictedName = String(current.lender?.name || '').trim().toLowerCase();
                        const savedName = String(outcome?.lender?.name || '').trim().toLowerCase();
                        const lenderId = key && key === predictedName
                          ? String(current.lender?.id || '')
                          : key && key === savedName
                            ? String(outcome?.lender?.id || '')
                            : '';
                        patch({ lenderName, lenderId });
                      }}
                    />
                  </Field>
                  <Field label="Rate">
                    <Input inputMode="decimal" suffix="%" value={activeDraft.rate} onChange={(e) => patch({ rate: e.target.value })} />
                  </Field>
                  <Field label="Term">
                    <Input inputMode="numeric" suffix="mo" value={activeDraft.term} onChange={(e) => patch({ term: e.target.value })} />
                  </Field>
                  <Field label="Payment">
                    <Input inputMode="decimal" prefix="$" value={activeDraft.payment} onChange={(e) => patch({ payment: e.target.value })} />
                  </Field>
                  <Field label="Amount financed" className="sm:col-span-2">
                    <Input inputMode="decimal" prefix="$" value={activeDraft.amountFinanced} onChange={(e) => patch({ amountFinanced: e.target.value })} />
                  </Field>
                  <Field label="Reason" required={needsReason} className="sm:col-span-2" hint={needsReason ? 'Required for a counter or a decline.' : 'Optional.'}>
                    <Select value={activeDraft.reasonCode} onChange={(e) => patch({ reasonCode: e.target.value as OutcomeDraft['reasonCode'] })}>
                      <option value="">{needsReason ? 'Choose a reason' : 'No reason code'}</option>
                      {REASON_CODES.map((code) => (
                        <option key={code} value={code}>{REASON_LABEL[code]}</option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Note" className="sm:col-span-2">
                    <Textarea value={activeDraft.reason} onChange={(e) => patch({ reason: e.target.value })} placeholder="Optional" />
                  </Field>
                </div>

                <div>
                  <div className="mb-1.5 text-xs font-medium text-foreground/80">Backend products</div>
                  <div className="space-y-2">
                    {activeDraft.backendProducts.map((product, index) => (
                      <div key={index} className="grid grid-cols-[1fr_8rem_auto] gap-2">
                        <Input aria-label="Product name" placeholder="Warranty, GAP…" value={product.name} onChange={(e) => {
                          const backendProducts = activeDraft.backendProducts.slice();
                          backendProducts[index] = { ...product, name: e.target.value };
                          patch({ backendProducts });
                        }} />
                        <Input aria-label="Product price" inputMode="decimal" prefix="$" value={product.price} onChange={(e) => {
                          const backendProducts = activeDraft.backendProducts.slice();
                          backendProducts[index] = { ...product, price: e.target.value };
                          patch({ backendProducts });
                        }} />
                        <Button type="button" variant="ghost" size="icon" aria-label="Remove product" onClick={() => patch({ backendProducts: activeDraft.backendProducts.filter((_, i) => i !== index) })}>
                          <Trash2 className="size-3.5" />
                        </Button>
                      </div>
                    ))}
                  </div>
                  <Button type="button" className="mt-2" size="sm" variant="outline" icon={<Plus className="size-3.5" />} onClick={() => patch({ backendProducts: [...activeDraft.backendProducts, { name: '', price: '' }] })}>
                    Add product
                  </Button>
                </div>

                {error && <p className="text-sm text-rose-600">{error}</p>}
                <div className="flex flex-wrap gap-2">
                  <Button type="button" loading={saving} onClick={save}>Save result</Button>
                  {outcome && (
                    <Button type="button" variant="ghost" onClick={() => { setEditing(false); setError(null); setDraft(draftFromSources(current, outcome)); }}>
                      Cancel
                    </Button>
                  )}
                </div>
              </>
            )}
          </div>
        )}

        {!canRecord && !outcome && (
          <p className="text-sm text-muted-foreground">The Finance Manager records the DealersCloud result here.</p>
        )}

        {!!view?.history.length && (
          <div>
            <div className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">History</div>
            <ul className="mt-2 divide-y divide-border/70">
              {view.history.map((entry, index) => {
                const chip = classificationOf(entry);
                return (
                  <li key={`${entry.recordedAt || index}-${entry.result || index}`} className="flex flex-wrap items-baseline justify-between gap-2 py-2 text-sm">
                    <span className="flex min-w-0 flex-wrap items-center gap-1.5">
                      {chip && <Pill className={CHIP[chip]}>{CLASSIFICATION_LABEL[chip]}</Pill>}
                      <span className="font-medium">{resultLabel(entry.result)}</span>
                      <span className="truncate text-muted-foreground">{entry.lender?.name || ''}</span>
                    </span>
                    <span className="text-xs tabular-nums text-muted-foreground">
                      {[formatPaymentGap(entry.paymentGap), entry.recordedAt ? shortTime(entry.recordedAt) : ''].filter((part) => part && part !== '—').join(' · ')}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>
    </Card>
  );
}

function Mini({ k, v }: { k: string; v: string }) {
  return (
    <div className="rounded-lg bg-muted/60 px-2.5 py-2">
      <div className="text-[10px] uppercase tracking-wide text-muted-foreground">{k}</div>
      <div className="truncate text-sm font-semibold tabular-nums">{v}</div>
    </div>
  );
}
