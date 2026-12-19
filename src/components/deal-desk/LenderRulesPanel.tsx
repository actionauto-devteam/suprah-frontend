'use client';

/**
 * Lender eligibility rules, inside Deal Desk settings.
 * Finance managers propose. Approvers approve, reject, expire, and verify.
 * A 403 hides the approver buttons after the server says so; a missing route
 * shows a plain message instead of breaking the page.
 */
import * as React from 'react';
import Link from 'next/link';
import { Check, ChevronDown, History, Plus, ShieldCheck, X } from 'lucide-react';
import { Button, Card, CardHeader, Field, Input, Modal, Pill, Select, Skeleton, Textarea } from './ui';
import { dealDeskApi } from '@/lib/deal-desk/api';
import { DealDeskError } from '@/lib/deal-desk/http';
import { toast } from '@/lib/deal-desk/hooks';
import { cn, shortTime } from '@/lib/deal-desk/format';
import type { Lender, LenderRule, Roles } from '@/lib/deal-desk/types';
import {
  approverFromPayload,
  canProposeLenderRule,
  draftFromRule,
  emptyRuleDraft,
  groupRulesByLender,
  historyEntries,
  lenderRuleErrorMessage,
  proposalBody,
  reviewDealHref,
  ruleNeedsReview,
  ruleSummary,
  ruleVerification,
  rulesFromPayload,
  showApproverActions,
  SOURCE_LABEL,
  staleDaysFrom,
  type HistoryView,
  type RuleDraft,
  type SourceKind,
  type Tri,
} from '@/lib/deal-desk/lenderRules';

const STATUS_TONE: Record<string, string> = {
  active: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  proposed: 'border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-200',
  expired: 'border-border text-muted-foreground',
  rejected: 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300',
};

const STATUS_LABEL: Record<string, string> = {
  active: 'Active',
  proposed: 'Proposed',
  expired: 'Expired',
  rejected: 'Rejected',
};

type Filter = 'all' | 'active' | 'proposed' | 'expired' | 'rejected' | 'needs_review';
type ReasonKind = 'reject' | 'expire';

export function LenderRulesPanel({
  actor,
  roles,
  settings,
}: {
  actor?: { id: string; name: string; role: string } | null;
  roles?: Roles | null;
  settings?: unknown;
}) {
  const [rules, setRules] = React.useState<LenderRule[] | null>(null);
  const [lenders, setLenders] = React.useState<Lender[]>([]);
  const [error, setError] = React.useState<string | null>(null);
  const [unavailable, setUnavailable] = React.useState(false);
  const [approver, setApprover] = React.useState<boolean | null>(null);
  const [filter, setFilter] = React.useState<Filter>('all');
  const [draft, setDraft] = React.useState<RuleDraft | null>(null);
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [original, setOriginal] = React.useState<LenderRule | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [reasonFor, setReasonFor] = React.useState<{ kind: ReasonKind; rule: LenderRule } | null>(null);
  const [reason, setReason] = React.useState('');
  const [historyFor, setHistoryFor] = React.useState<LenderRule | null>(null);
  const [history, setHistory] = React.useState<HistoryView[] | null>(null);
  const [historyError, setHistoryError] = React.useState<string | null>(null);

  const staleDays = staleDaysFrom(settings);
  const actorRef = React.useRef(actor);
  const settingsRef = React.useRef(settings);
  const payloadRef = React.useRef<unknown>(null);
  actorRef.current = actor;
  settingsRef.current = settings;

  const load = React.useCallback((opts?: { needsReview?: boolean }) => {
    setError(null);
    return dealDeskApi
      .listLenderRules(opts?.needsReview ? { needsReview: true } : undefined)
      .then((res) => {
        payloadRef.current = res;
        setRules(rulesFromPayload(res));
        setApprover(approverFromPayload(res, actorRef.current, settingsRef.current));
        setUnavailable(false);
      })
      .catch((e: unknown) => {
        const status = e instanceof DealDeskError ? e.status : undefined;
        const message = lenderRuleErrorMessage(status, e instanceof Error ? e.message : '');
        if (status === 404) {
          setUnavailable(true);
          setRules([]);
          return;
        }
        if (status === 403) setApprover(false);
        setError(message);
        setRules([]);
      });
  }, []);

  React.useEffect(() => {
    load();
    dealDeskApi.lenders().then((r) => setLenders(r.lenders || [])).catch(() => setLenders([]));
  }, [load]);

  React.useEffect(() => {
    if (payloadRef.current) setApprover(approverFromPayload(payloadRef.current, actor, settings));
  }, [actor, settings]);

  const propose = roles ? canProposeLenderRule(roles, approver) : true;
  const showApprover = showApproverActions(approver);

  const openNew = () => {
    setEditingId(null);
    setOriginal(null);
    setFormError(null);
    setDraft(emptyRuleDraft());
  };
  const openChange = (rule: LenderRule) => {
    setEditingId(rule.status === 'proposed' ? rule.id || null : null);
    setOriginal(rule);
    setFormError(null);
    setDraft(draftFromRule(rule));
  };

  const submit = async () => {
    if (!draft) return;
    const built = proposalBody(draft, { original, mode: editingId ? 'patch' : 'create' });
    if (!built.ok) {
      setFormError(built.error);
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      if (editingId) await dealDeskApi.updateLenderRule(editingId, built.body);
      else await dealDeskApi.proposeLenderRule(built.body);
      setDraft(null);
      toast({ title: editingId ? 'Proposal updated' : 'Proposal submitted', tone: 'success' }, 3000);
      await load();
    } catch (e) {
      const status = e instanceof DealDeskError ? e.status : undefined;
      setFormError(lenderRuleErrorMessage(status, e instanceof Error ? e.message : ''));
    } finally {
      setSaving(false);
    }
  };

  const markReviewed = async (rule: LenderRule) => {
    if (!rule.id) return;
    setBusyId(rule.id);
    try {
      await dealDeskApi.clearLenderRuleReview(rule.id);
      toast({ title: 'Marked reviewed', tone: 'success' }, 2500);
      await load(filter === 'needs_review' ? { needsReview: true } : undefined);
    } catch (e) {
      const status = e instanceof DealDeskError ? e.status : undefined;
      toast({ title: 'Couldn’t clear the review', body: lenderRuleErrorMessage(status, e instanceof Error ? e.message : ''), tone: 'error' });
    } finally {
      setBusyId(null);
    }
  };

  const act = async (rule: LenderRule, kind: 'approve' | 'verify' | 'reject' | 'expire' | 'withdraw', note?: string) => {
    if (!rule.id) return;
    setBusyId(rule.id);
    try {
      if (kind === 'approve') await dealDeskApi.approveLenderRule(rule.id, note);
      else if (kind === 'verify') await dealDeskApi.verifyLenderRule(rule.id, note);
      else if (kind === 'reject') await dealDeskApi.rejectLenderRule(rule.id, note || '');
      else if (kind === 'expire') await dealDeskApi.expireLenderRule(rule.id, note || '');
      else await dealDeskApi.deleteLenderRule(rule.id);
      const title = { approve: 'Proposal approved', verify: 'Rule verified', reject: 'Proposal rejected', expire: 'Rule expired', withdraw: 'Proposal withdrawn' }[kind];
      toast({ title, tone: 'success' }, 2500);
      setReasonFor(null);
      setReason('');
      await load(filter === 'needs_review' ? { needsReview: true } : undefined);
    } catch (e) {
      const status = e instanceof DealDeskError ? e.status : undefined;
      if (status === 403 && (kind === 'approve' || kind === 'verify' || kind === 'reject' || kind === 'expire')) setApprover(false);
      toast({ title: 'Couldn’t update the rule', body: lenderRuleErrorMessage(status, e instanceof Error ? e.message : ''), tone: 'error' });
    } finally {
      setBusyId(null);
    }
  };

  const openHistory = (rule: LenderRule) => {
    setHistoryFor(rule);
    setHistory(null);
    setHistoryError(null);
    if (!rule.id) {
      setHistory([]);
      return;
    }
    dealDeskApi
      .lenderRuleHistory(rule.id)
      .then((res) => setHistory(historyEntries(res)))
      .catch((e: unknown) => {
        const status = e instanceof DealDeskError ? e.status : undefined;
        setHistoryError(lenderRuleErrorMessage(status, e instanceof Error ? e.message : ''));
        setHistory([]);
      });
  };

  const filtered = (rules || []).filter((rule) => (filter === 'needs_review' ? ruleNeedsReview(rule) : filter === 'all' || rule.status === filter));
  const groups = groupRulesByLender(filtered);

  return (
    <Card className="mt-4 overflow-hidden" id="lender-rules">
      <CardHeader
        icon={<ShieldCheck className="size-4" />}
        kicker="Lender rules"
        title="Eligibility rules"
        actions={
          propose && !unavailable ? (
            <Button size="sm" icon={<Plus className="size-3.5" />} onClick={openNew}>Propose a rule</Button>
          ) : null
        }
      />
      <div className="border-b border-border px-4 py-3 sm:px-5">
        <p className="text-sm text-muted-foreground">
          A finance manager proposes a rule, with where it came from. An approver makes it active. The Deal Builder only uses an active rule.
        </p>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {(['all', 'active', 'proposed', 'expired', 'rejected', 'needs_review'] as const).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                setFilter(key);
                if (key === 'needs_review') load({ needsReview: true });
                else if (filter === 'needs_review') load();
              }}
              className={cn('rounded-full border px-2.5 py-1 text-xs font-medium', filter === key ? 'border-primary bg-primary/10 text-primary' : 'border-border text-muted-foreground hover:text-foreground')}
            >
              {key === 'all' ? 'All' : key === 'needs_review' ? 'Needs review' : STATUS_LABEL[key]}
            </button>
          ))}
        </div>
      </div>

      {rules == null ? (
        <div className="p-5"><Skeleton className="h-24" /></div>
      ) : unavailable ? (
        <p className="px-5 py-8 text-center text-sm text-muted-foreground">Lender rules aren’t on this server yet. The ranking still works without them.</p>
      ) : error && !rules.length ? (
        <p className="px-5 py-8 text-center text-sm text-muted-foreground">{error}</p>
      ) : !groups.length ? (
        <p className="px-5 py-8 text-center text-sm text-muted-foreground">{filter === 'needs_review' ? 'No rules need review.' : filter === 'all' ? 'No lender rules yet. Propose one when a program has a limit the rate sheet doesn’t show.' : 'No rules in this status.'}</p>
      ) : (
        <div className="divide-y divide-border/60">
          {groups.map((group) => (
            <section key={group.lenderId} className="px-4 py-3 sm:px-5">
              <h4 className="text-sm font-semibold">{group.lenderName}</h4>
              <ul className="mt-2 space-y-2">
                {group.rules.map((rule) => {
                  const status = String(rule.status || 'active');
                  const verified = ruleVerification(rule, Date.now(), staleDays);
                  const summary = ruleSummary(rule);
                  const mine = !!actor?.id && rule.owner === actor.id;
                  return (
                    <li key={rule.id || `${group.lenderId}-${status}-${summary}`} className="rounded-xl border border-border px-3 py-2.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Pill className={STATUS_TONE[status] || STATUS_TONE.expired}>{STATUS_LABEL[status] || status}</Pill>
                        {rule.version != null && <span className="text-[11px] text-muted-foreground">v{rule.version}</span>}
                        {verified && <span className="text-[11px] text-muted-foreground">{verified.label}</span>}
                        {verified?.stale && <Pill className="border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-200">Stale</Pill>}
                        {ruleNeedsReview(rule) && <Pill className="border-orange-500/40 bg-orange-500/10 text-orange-800 dark:text-orange-200">Needs review</Pill>}
                      </div>
                      {summary && <p className="mt-1 text-xs text-muted-foreground">{summary}</p>}
                      {ruleNeedsReview(rule) && (rule.reviewReason || reviewDealHref(rule)) && (
                        <p className="mt-1 text-xs text-amber-800 dark:text-amber-200">
                          {rule.reviewReason}
                          {reviewDealHref(rule) && (
                            <Link href={reviewDealHref(rule) || '#'} className="ml-1 font-medium underline">Open deal</Link>
                          )}
                        </p>
                      )}
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        <Button size="sm" variant="ghost" icon={<History className="size-3.5" />} onClick={() => openHistory(rule)}>History</Button>
                        {ruleNeedsReview(rule) && rule.id && (
                          <Button size="sm" variant="outline" loading={busyId === rule.id} onClick={() => markReviewed(rule)}>Mark reviewed</Button>
                        )}
                        {propose && status === 'active' && <Button size="sm" variant="outline" onClick={() => openChange(rule)}>Propose a change</Button>}
                        {propose && status === 'proposed' && (mine || approver === true || roles?.isAdmin) && (
                          <Button size="sm" variant="outline" onClick={() => openChange(rule)}>Edit proposal</Button>
                        )}
                        {status === 'proposed' && (mine || roles?.isFm || approver === true) && (
                          <Button size="sm" variant="ghost" loading={busyId === rule.id} onClick={() => act(rule, 'withdraw')}>Withdraw</Button>
                        )}
                        {showApprover && status === 'proposed' && (
                          <>
                            <Button size="sm" variant="success" loading={busyId === rule.id} icon={<Check className="size-3.5" />} onClick={() => act(rule, 'approve')}>Approve</Button>
                            <Button size="sm" variant="danger" loading={busyId === rule.id} onClick={() => { setReasonFor({ kind: 'reject', rule }); setReason(''); }}>Reject</Button>
                          </>
                        )}
                        {showApprover && status === 'active' && (
                          <>
                            <Button size="sm" variant="outline" loading={busyId === rule.id} onClick={() => act(rule, 'verify')}>Verify</Button>
                            <Button size="sm" variant="ghost" loading={busyId === rule.id} onClick={() => { setReasonFor({ kind: 'expire', rule }); setReason(''); }}>Expire</Button>
                          </>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}

      <Modal
        open={!!draft}
        onClose={() => setDraft(null)}
        size="lg"
        title={editingId ? 'Edit proposal' : original ? `Propose a change · ${original.lenderName || 'Lender'}` : 'Propose a lender rule'}
        description="Include where the rule came from. It stays a proposal until an approver accepts it."
        footer={<><Button variant="outline" onClick={() => setDraft(null)}>Cancel</Button><Button loading={saving} onClick={submit}>Submit proposal</Button></>}
      >
        {draft && (
          <RuleForm
            draft={draft}
            setDraft={setDraft}
            lenders={lenders}
            lockLender={!!original}
            error={formError}
          />
        )}
      </Modal>

      <Modal
        open={!!reasonFor}
        onClose={() => setReasonFor(null)}
        size="sm"
        title={reasonFor?.kind === 'expire' ? 'Expire this rule' : 'Reject this proposal'}
        description={reasonFor?.kind === 'expire' ? 'Tell the desk why this rule should stop applying.' : 'The finance manager sees this reason.'}
        footer={
          <>
            <Button variant="outline" onClick={() => setReasonFor(null)}>Cancel</Button>
            <Button
              variant={reasonFor?.kind === 'reject' ? 'danger' : 'primary'}
              loading={busyId === reasonFor?.rule.id}
              disabled={reason.trim().length < 3}
              onClick={() => reasonFor && act(reasonFor.rule, reasonFor.kind, reason.trim())}
            >
              {reasonFor?.kind === 'expire' ? 'Expire' : 'Reject'}
            </Button>
          </>
        }
      >
        <Textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="At least 3 characters" aria-label="Reason" autoFocus />
      </Modal>

      {historyFor && (
        <div className="fixed inset-0 z-[80]">
          <button type="button" className="absolute inset-0 bg-black/40" aria-label="Close history" onClick={() => setHistoryFor(null)} />
          <aside className="absolute inset-y-0 right-0 flex w-full max-w-md flex-col border-l border-border bg-background shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-border px-4 py-3">
              <div>
                <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">History</div>
                <h2 className="text-base font-semibold">{historyFor.lenderName || 'Lender rule'}</h2>
              </div>
              <button type="button" onClick={() => setHistoryFor(null)} className="rounded-md p-1 text-muted-foreground hover:bg-muted" aria-label="Close">
                <X className="size-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-4 py-3">
              {history == null ? (
                <Skeleton className="h-24" />
              ) : historyError ? (
                <p className="text-sm text-muted-foreground">{historyError}</p>
              ) : !history.length ? (
                <p className="text-sm text-muted-foreground">No history on this rule yet.</p>
              ) : (
                <ol className="space-y-3">
                  {history.map((entry, i) => (
                    <li key={`${entry.at || i}-${entry.action}`} className="rounded-xl border border-border px-3 py-2">
                      <div className="flex items-center justify-between gap-2 text-sm">
                        <span className="font-medium">{entry.action}</span>
                        <time className="text-[11px] text-muted-foreground">{entry.at ? shortTime(entry.at) : ''}</time>
                      </div>
                      <div className="text-xs text-muted-foreground">{entry.actorName}</div>
                      {entry.reason && <p className="mt-1 text-sm">{entry.reason}</p>}
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </aside>
        </div>
      )}
    </Card>
  );
}

function RuleForm({
  draft,
  setDraft,
  lenders,
  lockLender,
  error,
}: {
  draft: RuleDraft;
  setDraft: React.Dispatch<React.SetStateAction<RuleDraft | null>>;
  lenders: Lender[];
  lockLender: boolean;
  error: string | null;
}) {
  const set = <K extends keyof RuleDraft>(key: K, value: RuleDraft[K]) => setDraft((d) => (d ? { ...d, [key]: value } : d));
  const tri = (key: 'membershipRequired' | 'establishedCreditRequired' | 'ftbAllowed' | 'ftbDirect' | 'ftbIndirect' | 'ftbEstablished') => (
    <Select value={draft[key]} onChange={(e) => set(key, e.target.value as Tri)}>
      <option value="">Not set</option>
      <option value="yes">Yes</option>
      <option value="no">No</option>
    </Select>
  );
  return (
    <div className="space-y-4">
      {error && <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-700 dark:text-rose-300">{error}</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Lender" required>
          <Select value={draft.lenderId} disabled={lockLender} onChange={(e) => set('lenderId', e.target.value)}>
            <option value="">Choose…</option>
            {draft.lenderId && !lenders.some((l) => l.id === draft.lenderId) && <option value={draft.lenderId}>Current lender</option>}
            {lenders.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
          </Select>
        </Field>
        <Field label="Source" required>
          <Select value={draft.sourceKind} onChange={(e) => set('sourceKind', e.target.value as '' | SourceKind)}>
            <option value="">Choose…</option>
            <option value="fm_note">{SOURCE_LABEL.fm_note}</option>
            <option value="rate_sheet">{SOURCE_LABEL.rate_sheet}</option>
            <option value="lender_rep">{SOURCE_LABEL.lender_rep}</option>
          </Select>
        </Field>
        <Field label="Reference" required className="sm:col-span-2">
          <Input value={draft.sourceReference} onChange={(e) => set('sourceReference', e.target.value)} placeholder="March rate sheet, or who you talked to" />
        </Field>
        <Field label="Attachment link" hint="Optional" className="sm:col-span-2">
          <Input value={draft.attachmentUrl} onChange={(e) => set('attachmentUrl', e.target.value)} placeholder="https://" />
        </Field>
        <Field label="Reason" required className="sm:col-span-2">
          <Textarea rows={2} value={draft.reason} onChange={(e) => set('reason', e.target.value)} placeholder="Why this rule, or why it should change" />
        </Field>
        <Field label="Effective from" hint="Leave blank to start when it’s approved">
          <Input type="datetime-local" value={draft.effectiveFrom} onChange={(e) => set('effectiveFrom', e.target.value)} />
        </Field>
        <Field label="Short name"><Input value={draft.shortName} onChange={(e) => set('shortName', e.target.value)} placeholder="Alpine" /></Field>
      </div>

      <details className="rounded-xl border border-border" open>
        <summary className="flex cursor-pointer list-none items-center justify-between px-3 py-2 text-sm font-medium">
          Program limits
          <ChevronDown className="size-4 text-muted-foreground" />
        </summary>
        <div className="grid gap-3 border-t border-border p-3 sm:grid-cols-2">
          <Field label="Out of state">
            <Select value={draft.outOfState} onChange={(e) => set('outOfState', e.target.value as RuleDraft['outOfState'])}>
              <option value="">Not set</option>
              <option value="allowed">Allowed</option>
              <option value="not_allowed">Not allowed</option>
              <option value="in_person_only">In person only</option>
            </Select>
          </Field>
          <Field label="Membership required">{tri('membershipRequired')}</Field>
          <Field label="How membership is met" className="sm:col-span-2"><Input value={draft.membershipHow} onChange={(e) => set('membershipHow', e.target.value)} /></Field>
          <Field label="Membership requirement" className="sm:col-span-2"><Input value={draft.membershipRequirement} onChange={(e) => set('membershipRequirement', e.target.value)} /></Field>
          <Field label="Established credit required">{tri('establishedCreditRequired')}</Field>
          <Field label="First-time buyers allowed">{tri('ftbAllowed')}</Field>
          <Field label="First-time buyers, direct">{tri('ftbDirect')}</Field>
          <Field label="First-time buyers, indirect">{tri('ftbIndirect')}</Field>
          <Field label="First-time buyers need established credit">{tri('ftbEstablished')}</Field>
          <Field label="First-time buyer months on the job"><Input inputMode="numeric" value={draft.ftbMinEmployment} onChange={(e) => set('ftbMinEmployment', e.target.value.replace(/[^\d.]/g, ''))} /></Field>
          <Field label="Ranking boost" hint="First-time buyer with established credit. Negative ranks lower."><Input inputMode="decimal" value={draft.rankingBoost} onChange={(e) => set('rankingBoost', e.target.value.replace(/[^\d.-]/g, ''))} /></Field>
          <Num label="Min months on the job" value={draft.minEmploymentMonths} onChange={(v) => set('minEmploymentMonths', v)} />
          <Num label="Min months at residence" value={draft.minResidenceMonths} onChange={(v) => set('minResidenceMonths', v)} />
          <Num label="Min credit history (months)" value={draft.minCreditHistoryMonths} onChange={(v) => set('minCreditHistoryMonths', v)} />
          <Num label="Min score" value={draft.minScore} onChange={(v) => set('minScore', v)} />
          <Num label="Max term" value={draft.maxTerm} onChange={(v) => set('maxTerm', v)} />
          <Num label="Max LTV" value={draft.maxLtv} onChange={(v) => set('maxLtv', v)} />
          <Num label="Max mileage" value={draft.maxMileage} onChange={(v) => set('maxMileage', v)} />
          <Num label="Oldest model year" value={draft.minModelYear} onChange={(v) => set('minModelYear', v)} />
          <Field label="States" hint="Comma separated" className="sm:col-span-2"><Input value={draft.states} onChange={(e) => set('states', e.target.value)} placeholder="UT, ID" /></Field>
          <Field label="Geographic note" className="sm:col-span-2"><Input value={draft.geographicEligibility} onChange={(e) => set('geographicEligibility', e.target.value)} /></Field>
          <Field label="Employers" hint="Comma separated" className="sm:col-span-2"><Input value={draft.employers} onChange={(e) => set('employers', e.target.value)} /></Field>
          <Field label="Employer note" className="sm:col-span-2"><Input value={draft.employerEligibility} onChange={(e) => set('employerEligibility', e.target.value)} /></Field>
          <Field label="Other requirement" hint="The desk confirms this by hand" className="sm:col-span-2"><Input value={draft.requirement} onChange={(e) => set('requirement', e.target.value)} /></Field>
        </div>
      </details>
    </div>
  );
}

function Num({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <Field label={label}>
      <Input inputMode="decimal" value={value} onChange={(e) => onChange(e.target.value.replace(/[^\d.]/g, ''))} />
    </Field>
  );
}
