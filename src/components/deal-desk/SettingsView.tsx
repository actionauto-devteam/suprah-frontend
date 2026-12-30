'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowLeft, Users, Timer, Target, Calculator, Globe, Landmark, Plus, Pencil, Trash2, Copy, Search, X, Save, Check, Download, ChevronDown, Phone, Mail, ShieldCheck } from 'lucide-react';
import { Button, Card, CardHeader, Field, Input, Select, Switch, PageHeader, Modal, Avatar, Pill, Skeleton, ErrorBanner, Textarea, Checkbox } from './ui';
import { dealDeskApi } from '@/lib/deal-desk/api';
import { useBootstrap, toast } from '@/lib/deal-desk/hooks';
import { apiBase } from '@/lib/deal-desk/http';
import { STAGE_META, cn, toNum } from '@/lib/deal-desk/format';
import { settingsHasLenderRuleConfig } from '@/lib/deal-desk/lenderRules';
import { LenderRulesPanel } from './LenderRulesPanel';
import type { DealDeskSettings, Lender, Person, DealStage } from '@/lib/deal-desk/types';

const SLA_STAGES: DealStage[] = ['submitted', 'picked_up', 'processing', 'needs_info', 'structured', 'ready_for_fi', 'in_fi'];

export function SettingsView() {
  const { boot } = useBootstrap();
  const isAdmin = !!boot?.roles.isAdmin;
  const [s, setS] = React.useState<DealDeskSettings | null>(null);
  const [people, setPeople] = React.useState<Person[]>([]);
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [dirty, setDirty] = React.useState(false);

  React.useEffect(() => {
    Promise.all([dealDeskApi.getSettings(), dealDeskApi.people()])
      .then(([settings, p]) => {
        setS(settings);
        setPeople(p.people);
      })
      .catch((e) => setError(e.message));
  }, []);

  const patch = (p: Partial<DealDeskSettings>) => {
    setS((x) => (x ? { ...x, ...p } : x));
    setDirty(true);
  };

  const save = async () => {
    if (!s) return;
    setSaving(true);
    try {
      await dealDeskApi.saveSettings({
        reviewerIds: s.reviewerIds,
        financeManagerIds: s.financeManagerIds,
        managerIds: s.managerIds,
        acceptWindowSeconds: s.acceptWindowSeconds,
        maxRoundsBeforeEscalation: s.maxRoundsBeforeEscalation,
        maxActiveDealsPerFm: s.maxActiveDealsPerFm,
        slaMinutes: s.slaMinutes,
        defaultTaxRate: s.defaultTaxRate,
        defaultDocFee: s.defaultDocFee,
        maxRateMarkup: s.maxRateMarkup,
        aiEnabled: s.aiEnabled,
        requireDocsToSubmit: s.requireDocsToSubmit,
        assignmentMode: s.assignmentMode || 'manual',
        showLiveEstimate: s.showLiveEstimate !== false,
        showDeskOwner: s.showDeskOwner === true,
        fmClockHours: {
          timezone: s.fmClockHours?.timezone || 'America/Denver',
          days: s.fmClockHours?.days || [1, 2, 3, 4, 5, 6],
          start: s.fmClockHours?.start || '10:00',
          end: s.fmClockHours?.end || '19:30',
        },
        ...(settingsHasLenderRuleConfig(s)
          ? {
              ...(typeof s.lenderRuleStaleDays === 'number' ? { lenderRuleStaleDays: s.lenderRuleStaleDays } : {}),
              ...(Array.isArray(s.lenderRuleApproverRoles) ? { lenderRuleApproverRoles: s.lenderRuleApproverRoles } : {}),
              ...(Array.isArray(s.lenderRuleApproverIds) ? { lenderRuleApproverIds: s.lenderRuleApproverIds } : {}),
            }
          : {}),
        widget: { enabled: s.widget.enabled, allowedOrigins: s.widget.allowedOrigins, depositAmount: s.widget.depositAmount, headline: s.widget.headline || '', accentColor: s.widget.accentColor || '#16a34a' },
      });
      setDirty(false);
      toast({ title: 'Deal Desk settings saved', tone: 'success' }, 3000);
    } catch (e: any) {
      toast({ title: 'Couldn’t save', body: e.message, tone: 'error' }, 8000);
    } finally {
      setSaving(false);
    }
  };

  if (error) return <div className="mx-auto max-w-4xl p-6"><ErrorBanner message={error} /></div>;
  if (!s) return <div className="mx-auto max-w-5xl space-y-4 p-6"><Skeleton className="h-20" /><Skeleton className="h-64" /><Skeleton className="h-64" /></div>;

  return (
    <div className="mx-auto w-full max-w-5xl px-3 pb-32 sm:px-6">
      <PageHeader
        back={<Link href="/crm/deal-desk" className="mb-2 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"><ArrowLeft className="size-3.5" />Deal Queue</Link>}
        kicker="Deal Desk // Settings"
        title="Deal Desk settings"
        subtitle={isAdmin ? 'Who works the queue, how the F&I rotation behaves, stage targets, the website widget and your lender matrix.' : 'View only — an admin can change these.'}
      />

      <fieldset disabled={!isAdmin} className="min-w-0 space-y-4">
        <Card>
          <CardHeader icon={<Users className="size-4" />} kicker="Team" title="Who works the Deal Desk" />
          <div className="grid grid-cols-1 gap-5 p-4 sm:p-5">
            <PeoplePicker label="Online sales team (reviewers)" hint="Pick up deals, run the Deal Builder, request info and approve for F&I." people={people} value={s.reviewerIds} onChange={(v) => patch({ reviewerIds: v })} />
            <PeoplePicker label="Finance Managers" hint="Claim deals that are ready for F&I (or get the 5-minute offers in automatic mode). They can also pick up new deals." people={people} value={s.financeManagerIds} onChange={(v) => patch({ financeManagerIds: v })} />
            <PeoplePicker label="Managers" hint="See everything, get escalations and can approve with override. CRM managers and admins already count." people={people} value={s.managerIds} onChange={(v) => patch({ managerIds: v })} />
          </div>
        </Card>

        <Card>
          <CardHeader icon={<Timer className="size-4" />} kicker="F&I" title="Finance Manager assignment" />
          <div className="grid grid-cols-1 gap-3 p-4 pb-0 sm:grid-cols-2 sm:p-5 sm:pb-0">
            {([
              { v: 'manual', title: 'Manual claim', body: 'Approved deals wait in “Ready for F&I” until a Finance Manager presses Claim. An FM who builds a deal keeps it. Managers can still assign anyone.' },
              { v: 'auto', title: 'Automatic rotation', body: 'Approved deals are offered to available FMs one at a time, with a time limit to accept before it moves on.' },
            ] as const).map((o) => (
              <button
                key={o.v}
                type="button"
                onClick={() => patch({ assignmentMode: o.v })}
                aria-pressed={(s.assignmentMode || 'manual') === o.v}
                className={cn(
                  'rounded-xl border p-4 text-left transition',
                  (s.assignmentMode || 'manual') === o.v ? 'border-primary bg-primary/5 ring-2 ring-primary/20' : 'border-border hover:border-primary/40',
                )}
              >
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <span className={cn('grid size-4 place-items-center rounded-full border-2', (s.assignmentMode || 'manual') === o.v ? 'border-primary' : 'border-muted-foreground/40')}>
                    {(s.assignmentMode || 'manual') === o.v && <span className="size-1.5 rounded-full bg-primary" />}
                  </span>
                  {o.title}
                </div>
                <p className="mt-1 text-xs text-muted-foreground">{o.body}</p>
              </button>
            ))}
          </div>
          <div className="grid gap-4 p-4 sm:grid-cols-3 sm:p-5">
            <Field label="FM clock opens" hint="Business hours, America/Denver by default">
              <Input value={s.fmClockHours?.start || '10:00'} onChange={(e) => patch({ fmClockHours: { timezone: s.fmClockHours?.timezone || 'America/Denver', days: s.fmClockHours?.days || [1, 2, 3, 4, 5, 6], start: e.target.value, end: s.fmClockHours?.end || '19:30' } })} />
            </Field>
            <Field label="FM clock closes">
              <Input value={s.fmClockHours?.end || '19:30'} onChange={(e) => patch({ fmClockHours: { timezone: s.fmClockHours?.timezone || 'America/Denver', days: s.fmClockHours?.days || [1, 2, 3, 4, 5, 6], start: s.fmClockHours?.start || '10:00', end: e.target.value } })} />
            </Field>
            <Field label="Time to accept" hint={(s.assignmentMode || 'manual') === 'manual' ? 'Only used in automatic rotation' : 'Then the deal moves to the next FM'}>
              <Select value={s.acceptWindowSeconds} onChange={(e) => patch({ acceptWindowSeconds: Number(e.target.value) })}>
                {[120, 180, 300, 420, 600, 900].map((v) => (
                  <option key={v} value={v}>{v / 60} minutes</option>
                ))}
              </Select>
            </Field>
            <Field label="Max active deals per FM">
              <Input type="number" min={1} max={20} value={s.maxActiveDealsPerFm} onChange={(e) => patch({ maxActiveDealsPerFm: Number(e.target.value) || 1 })} />
            </Field>
            <Field label="Escalate after" hint="Full rotations with no taker">
              <Select value={s.maxRoundsBeforeEscalation} onChange={(e) => patch({ maxRoundsBeforeEscalation: Number(e.target.value) })}>
                {[1, 2, 3].map((v) => (
                  <option key={v} value={v}>{v} round{v > 1 ? 's' : ''}</option>
                ))}
              </Select>
            </Field>
          </div>
        </Card>

        <Card>
          <CardHeader icon={<Target className="size-4" />} kicker="Deal Queue" title="Target time per stage" />
          <div className="p-4 sm:p-5">
            <p className="mb-4 text-sm text-muted-foreground">Timers stay green until the target, turn amber up to 2×, then red — and managers get an alert when a deal goes red.</p>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {SLA_STAGES.map((st) => (
                <Field key={st} label={STAGE_META[st].label}>
                  <Input type="number" min={1} value={s.slaMinutes[st] ?? ''} onChange={(e) => patch({ slaMinutes: { ...s.slaMinutes, [st]: Number(e.target.value) || 1 } })} suffix="min" />
                </Field>
              ))}
            </div>
          </div>
        </Card>

        <Card>
          <CardHeader icon={<Calculator className="size-4" />} kicker="Deal Builder" title="Defaults and AI" />
          <div className="grid gap-4 p-4 sm:grid-cols-3 sm:p-5">
            <Field label="Default sales tax"><Input inputMode="decimal" value={s.defaultTaxRate} onChange={(e) => patch({ defaultTaxRate: toNum(e.target.value) ?? 0 })} suffix="%" /></Field>
            <Field label="Default doc fee"><Input prefix="$" inputMode="decimal" value={s.defaultDocFee} onChange={(e) => patch({ defaultDocFee: toNum(e.target.value) ?? 0 })} /></Field>
            <Field label="Max rate markup" hint="Shown as the top of each lender’s rate range"><Input inputMode="decimal" value={s.maxRateMarkup} onChange={(e) => patch({ maxRateMarkup: toNum(e.target.value) ?? 0 })} suffix="%" /></Field>
            <div className="space-y-4 sm:col-span-3">
              <Switch checked={s.aiEnabled} onChange={(v) => patch({ aiEnabled: v })} label="AI document reading" description={boot?.capabilities.aiProvider === 'none' ? 'No AI provider key is configured on the server yet — the rules engine and template summary still work.' : `Provider: ${boot?.capabilities.aiProvider}. Reads Four Squares, credit apps and IDs to fill empty fields.`} />
              <Switch checked={s.requireDocsToSubmit} onChange={(v) => patch({ requireDocsToSubmit: v })} label="Require documents to submit" description="Finance deals need the credit application and driver’s license uploaded; cash deals need only the license. The Four Square is filled in on screen, so no upload is needed." />
              <Switch checked={s.showLiveEstimate !== false} onChange={(v) => patch({ showLiveEstimate: v })} label="Show live estimate while entering a deal" description="The payment and likely-lenders panel beside the deal form. Turn off if salespeople shouldn’t quote numbers before the desk structures the deal." />
              <Switch checked={s.showDeskOwner === true} onChange={(v) => patch({ showDeskOwner: v })} label="Show desk owner" description="Off by default. When off, the queue and deal page show the Finance Manager in place of the desk owner, and filters and Needs me key off the Finance Manager. Turn on to show the desk owner again." />
            </div>
          </div>
        </Card>

        <WidgetCard s={s} patch={patch} />

        <Card>
          <CardHeader icon={<ShieldCheck className="size-4" />} kicker="Lender rules" title="Who can approve a lender rule" />
          <div className="space-y-4 p-4 sm:p-5">
            {settingsHasLenderRuleConfig(s) ? (
              <>
                <Field label="Stale after" hint="A rule last checked longer ago than this shows a stale badge. 90 days when this is empty.">
                  <Input type="number" min={1} max={3650} value={s.lenderRuleStaleDays ?? 90} onChange={(e) => patch({ lenderRuleStaleDays: Math.min(3650, Math.max(1, Number(e.target.value) || 90)) })} suffix="days" />
                </Field>
                <div>
                  <div className="text-sm font-medium">Approver roles</div>
                  <p className="mb-2 text-xs text-muted-foreground">Leave roles and extra people empty to keep approval with CRM admins.</p>
                  <div className="flex flex-wrap gap-4">
                    {(['admin', 'manager', 'employee'] as const).map((role) => (
                      <Checkbox
                        key={role}
                        checked={(s.lenderRuleApproverRoles || []).includes(role)}
                        onChange={(on) => {
                          const cur = s.lenderRuleApproverRoles || [];
                          patch({ lenderRuleApproverRoles: on ? [...cur, role] : cur.filter((r) => r !== role) });
                        }}
                        label={role[0].toUpperCase() + role.slice(1)}
                      />
                    ))}
                  </div>
                </div>
                <PeoplePicker label="Extra approvers" hint="These people can approve even when their role isn’t listed." people={people} value={s.lenderRuleApproverIds || []} onChange={(v) => patch({ lenderRuleApproverIds: v })} />
              </>
            ) : (
              <p className="text-sm text-muted-foreground">Approvers are CRM admins, and a rule is stale after 90 days. Those settings show up here once the server stores them.</p>
            )}
          </div>
        </Card>
      </fieldset>

      <LenderMatrix editable={isAdmin} />
      <LenderRulesPanel actor={boot?.actor} roles={boot?.roles} settings={s} />

      {isAdmin && dirty && (
        <div className="fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+1rem)] z-40 flex justify-center px-3">
          <div className="flex items-center gap-3 rounded-2xl border border-border bg-background/95 py-2 pl-4 pr-2 shadow-2xl backdrop-blur">
            <span className="text-sm">You have unsaved changes</span>
            <Button loading={saving} onClick={save} icon={<Save className="size-4" />}>Save</Button>
          </div>
        </div>
      )}
    </div>
  );
}

function PeoplePicker({ label, hint, people, value, onChange }: { label: string; hint?: string; people: Person[]; value: string[]; onChange: (v: string[]) => void }) {
  const [q, setQ] = React.useState('');
  const [open, setOpen] = React.useState(false);
  const selected = value.map((id) => people.find((p) => p.id === id) || { id, name: 'Unknown user' });
  const matches = people.filter((p) => !value.includes(p.id) && `${p.name} ${p.email} ${p.department || ''}`.toLowerCase().includes(q.toLowerCase())).slice(0, 8);
  return (
    <div>
      <div className="text-sm font-medium">{label}</div>
      {hint && <div className="mb-2 text-xs text-muted-foreground">{hint}</div>}
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-input bg-background/60 p-2">
        {selected.map((p) => (
          <span key={p.id} className="inline-flex items-center gap-1.5 rounded-full border border-primary/25 bg-primary/10 py-0.5 pl-0.5 pr-1.5 text-xs font-medium">
            <Avatar name={p.name} size="xs" />
            {p.name}
            <button type="button" onClick={() => onChange(value.filter((x) => x !== p.id))} className="rounded-full p-0.5 hover:bg-primary/20" aria-label={`Remove ${p.name}`}><X className="size-3" /></button>
          </span>
        ))}
        <div className="relative min-w-[12rem] flex-1">
          <Search className="pointer-events-none absolute left-2 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <input value={q} onChange={(e) => setQ(e.target.value)} onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)} placeholder="Add a person…" className="h-8 w-full bg-transparent pl-7 text-sm outline-none placeholder:text-muted-foreground/70" />
          {open && matches.length > 0 && (
            <ul className="absolute left-0 top-full z-30 mt-1 w-full min-w-[16rem] overflow-hidden rounded-xl border border-border bg-popover shadow-xl">
              {matches.map((p) => (
                <li key={p.id}>
                  <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => { onChange([...value, p.id]); setQ(''); }} className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-muted">
                    <Avatar name={p.name} size="xs" />
                    <span className="min-w-0 flex-1 truncate">{p.name}<span className="ml-1 text-xs text-muted-foreground">{p.department || p.role}</span></span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

function WidgetCard({ s, patch }: { s: DealDeskSettings; patch: (p: Partial<DealDeskSettings>) => void }) {
  const [copied, setCopied] = React.useState(false);
  const [origins, setOrigins] = React.useState((s.widget.allowedOrigins || []).join('\n'));
  const snippet = `<script src="https://suprah-app.com/deal-desk-widget.js"\n  data-dealer="${s.orgKey || 'your-dealer-key'}"\n  data-api="${apiBase() || 'https://api.suprah-app.com'}"\n  data-vin="{{VIN}}" data-price="{{PRICE}}"\n  data-year="{{YEAR}}" data-make="{{MAKE}}" data-model="{{MODEL}}"\n  async></script>`;
  return (
    <Card>
      <CardHeader icon={<Globe className="size-4" />} kicker="Website" title="Online purchase widget" actions={s.widget.enabled ? <Pill className="border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">Live</Pill> : <Pill className="border-border text-muted-foreground">Off</Pill>} />
      <div className="grid grid-cols-1 gap-4 p-4 sm:grid-cols-2 sm:p-5">
        <div className="sm:col-span-2"><Switch checked={s.widget.enabled} onChange={(v) => patch({ widget: { ...s.widget, enabled: v } })} label="Let customers start a purchase on the website" description="Web deals land in this same queue, tagged “Website”." /></div>
        <Field label="Headline"><Input value={s.widget.headline || ''} onChange={(e) => patch({ widget: { ...s.widget, headline: e.target.value } })} placeholder={`Buy online with ${s.dealerName}`} /></Field>
        <Field label="Deposit to hold a vehicle"><Input prefix="$" inputMode="decimal" value={s.widget.depositAmount} onChange={(e) => patch({ widget: { ...s.widget, depositAmount: toNum(e.target.value) ?? 0 } })} /></Field>
        <Field label="Button color"><div className="flex gap-2"><input type="color" value={s.widget.accentColor || '#16a34a'} onChange={(e) => patch({ widget: { ...s.widget, accentColor: e.target.value } })} className="h-10 w-12 cursor-pointer rounded-lg border border-input bg-transparent" /><Input value={s.widget.accentColor || '#16a34a'} onChange={(e) => patch({ widget: { ...s.widget, accentColor: e.target.value } })} className="font-mono" /></div></Field>
        <Field label="Allowed websites" hint="One per line, e.g. https://actionautoutah.com. Leave empty to allow any site.">
          <Textarea rows={3} value={origins} onChange={(e) => { setOrigins(e.target.value); patch({ widget: { ...s.widget, allowedOrigins: e.target.value.split(/\s+/).map((x) => x.trim().replace(/\/+$/, '')).filter(Boolean) } }); }} className="font-mono text-xs" />
        </Field>
        <div className="sm:col-span-2">
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-xs font-medium text-foreground/80">Embed code — paste on each vehicle page</span>
            <Button type="button" size="sm" variant="outline" icon={copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />} onClick={() => { navigator.clipboard?.writeText(snippet); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>{copied ? 'Copied' : 'Copy'}</Button>
          </div>
          <pre className="overflow-x-auto rounded-xl border border-border bg-muted/50 p-3 font-mono text-[11.5px] leading-relaxed">{snippet}</pre>
          <p className="mt-1.5 text-xs text-muted-foreground">Replace the <code>{'{{…}}'}</code> values with your website’s vehicle fields. Add <code>data-button=&quot;false&quot;</code> and call <code>SuprahDealDesk.open()</code> to use your own button.</p>
        </div>
      </div>
    </Card>
  );
}

const EMPTY_LENDER: Partial<Lender> = { name: '', type: 'bank', active: true, rateTiers: [{ minScore: 720, rate: 6.49 }, { minScore: 660, rate: 8.99 }, { minScore: 600, rate: 13.49 }] };

function LenderMatrix({ editable }: { editable: boolean }) {
  const [lenders, setLenders] = React.useState<Lender[] | null>(null);
  const [edit, setEdit] = React.useState<Partial<Lender> | null>(null);
  const [saving, setSaving] = React.useState(false);

  const load = React.useCallback(() => dealDeskApi.lenders().then((r) => setLenders(r.lenders)).catch(() => setLenders([])), []);
  React.useEffect(() => { load(); }, [load]);

  const save = async () => {
    if (!edit) return;
    setSaving(true);
    try {
      const body = { ...edit, rateTiers: (edit.rateTiers || []).filter((t) => t.minScore != null && t.rate != null) };
      if (edit.id) await dealDeskApi.updateLender(edit.id, body);
      else await dealDeskApi.createLender(body);
      setEdit(null);
      load();
      toast({ title: 'Lender saved', tone: 'success' }, 2500);
    } catch (e: any) {
      toast({ title: 'Couldn’t save lender', body: e.message, tone: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const num = (k: keyof Lender) => ({ value: (edit?.[k] as number | undefined) ?? '', onChange: (e: React.ChangeEvent<HTMLInputElement>) => setEdit((x) => ({ ...x, [k]: toNum(e.target.value) })) });

  const [importing, setImporting] = React.useState(false);
  const [q, setQ] = React.useState('');
  const [openId, setOpenId] = React.useState<string | null>(null);
  const importPartners = async () => {
    setImporting(true);
    try {
      const r = await dealDeskApi.importPartnerLenders();
      setLenders(r.lenders);
      toast({ title: 'Partner lenders loaded', body: `${r.added} added, ${r.updated} updated from the current rate sheets.`, tone: 'success' }, 5000);
    } catch (e: any) {
      toast({ title: 'Couldn’t load partner lenders', body: e.message, tone: 'error' });
    } finally {
      setImporting(false);
    }
  };
  const toggle = async (l: Lender, active: boolean) => {
    setLenders((ls) => ls?.map((x) => (x.id === l.id ? { ...x, active } : x)) || ls);
    try {
      await dealDeskApi.updateLender(l.id, { active });
    } catch (e: any) {
      toast({ title: 'Couldn’t update', body: e.message, tone: 'error' });
      load();
    }
  };
  const shown = (lenders || []).filter((l) => !q || `${l.name} ${l.states?.join(' ') || ''}`.toLowerCase().includes(q.toLowerCase()));
  const activeCount = (lenders || []).filter((l) => l.active).length;

  return (
    <Card className="mt-4 overflow-hidden">
      <CardHeader
        icon={<Landmark className="size-4" />}
        kicker="Lender matrix"
        title={lenders ? `Lenders · ${activeCount} active of ${lenders.length}` : 'Lenders'}
        actions={
          editable && (
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" loading={importing} icon={<Download className="size-3.5" />} onClick={importPartners} title="Adds or refreshes the 19 partner lenders from their rate sheets">
                {lenders?.some((l) => l.partnerKey) ? 'Refresh partner lenders' : 'Load 19 partner lenders'}
              </Button>
              <Button size="sm" icon={<Plus className="size-3.5" />} onClick={() => setEdit({ ...EMPTY_LENDER })}>Add lender</Button>
            </div>
          )
        }
      />
      {!lenders ? (
        <div className="p-5"><Skeleton className="h-24" /></div>
      ) : !lenders.length ? (
        <div className="px-5 py-10 text-center">
          <Landmark className="mx-auto mb-2 size-8 text-muted-foreground/60" />
          <div className="font-medium">No lenders yet</div>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">Load your partner lenders — each one comes with its full rate sheet (tiers, terms, model years, LTV limits, rate adds and dealer flats), so every deal is priced exactly.</p>
          {editable && <Button className="mt-4" loading={importing} icon={<Download className="size-4" />} onClick={importPartners}>Load 19 partner lenders</Button>}
        </div>
      ) : (
        <>
          <div className="border-b border-border px-4 py-2.5 sm:px-5">
            <div className="relative max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search lenders or states" className="h-9 pl-9" />
            </div>
          </div>
          <ul className="divide-y divide-border/60">
            {shown.map((l) => {
              const rates = (l.tiers || []).flatMap((t) => t.rates.map((r) => r.rate).filter((x): x is number => x != null));
              const ltvs = (l.tiers || []).flatMap((t) => [t.maxLtv, ...t.rates.map((r) => r.maxLtv)]).filter((x): x is number => x != null);
              const sheet = !!l.tiers?.length;
              const ageDays = l.effectiveDate ? Math.floor((Date.now() - new Date(l.effectiveDate).getTime()) / 86400000) : null;
              const open = openId === l.id;
              return (
                <li key={l.id} className={cn(!l.active && 'bg-muted/30')}>
                  <div className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:px-5">
                    <button type="button" onClick={() => setOpenId(open ? null : l.id)} className="flex min-w-0 flex-1 items-start gap-3 text-left">
                      <span className={cn('mt-0.5 grid size-9 shrink-0 place-items-center rounded-lg text-xs font-bold', l.active ? 'bg-primary/10 text-primary' : 'bg-muted text-muted-foreground')}>
                        {l.name.split(/\s+/).filter((w) => /^[A-Z]/.test(w)).slice(0, 2).map((w) => w[0]).join('') || '?'}
                      </span>
                      <span className="min-w-0">
                        <span className="flex flex-wrap items-center gap-1.5">
                          <span className={cn('truncate font-medium', !l.active && 'text-muted-foreground')}>{l.name}</span>
                          {l.estimateOnly && <Pill className="border-border text-muted-foreground">“As low as”</Pill>}
                          {l.effectiveDate && <Pill className={cn(ageDays != null && ageDays > 90 ? 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300' : 'border-border text-muted-foreground')} title={ageDays != null && ageDays > 90 ? 'Rate sheet is over 90 days old' : 'Rate sheet date'}>Sheet {l.effectiveDate}</Pill>}
                        </span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {sheet
                            ? [`${l.tiers!.length} tiers`, rates.length ? `${Math.min(...rates)}–${Math.max(...rates)}%` : '', ltvs.length ? `LTV to ${Math.max(...ltvs)}%` : '', l.scoreModel, l.states?.length ? l.states.join(' ') : ''].filter(Boolean).join(' · ')
                            : [l.minScore != null && `Min score ${l.minScore}`, l.maxLtv != null && `LTV ${l.maxLtv}%`, l.rateTiers.length ? l.rateTiers.map((t) => `${t.minScore}+ ${t.rate}%`).join(', ') : 'default rates'].filter(Boolean).join(' · ')}
                        </span>
                      </span>
                    </button>
                    <div className="flex items-center gap-2 self-end sm:self-auto">
                      {editable && <Switch checked={l.active} onChange={(v) => toggle(l, v)} label={l.active ? 'Active' : 'Off'} />}
                      {editable && !sheet && <button onClick={() => setEdit({ ...l })} className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground" aria-label="Edit"><Pencil className="size-4" /></button>}
                      {editable && <button onClick={async () => { if (confirm(`Remove ${l.name}?`)) { await dealDeskApi.deleteLender(l.id).catch((e) => toast({ title: e.message, tone: 'error' })); load(); } }} className="rounded-md p-1.5 text-muted-foreground hover:bg-rose-500/10 hover:text-rose-600" aria-label="Delete"><Trash2 className="size-4" /></button>}
                      {sheet && <button type="button" onClick={() => setOpenId(open ? null : l.id)} className="rounded-md p-1.5 text-muted-foreground hover:bg-muted" aria-label="Show rate sheet"><ChevronDown className={cn('size-4 transition-transform', open && 'rotate-180')} /></button>}
                    </div>
                  </div>
                  {open && sheet && <RateSheet l={l} />}
                </li>
              );
            })}
          </ul>
        </>
      )}

      <Modal open={!!edit} onClose={() => setEdit(null)} size="lg" title={edit?.id ? `Edit ${edit.name}` : 'Add lender'} footer={<><Button variant="outline" onClick={() => setEdit(null)}>Cancel</Button><Button loading={saving} disabled={!edit?.name || edit.name.length < 2} onClick={save}>Save lender</Button></>}>
        {edit && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Name" required><Input value={edit.name || ''} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
            <Field label="Type">
              <Select value={edit.type} onChange={(e) => setEdit({ ...edit, type: e.target.value as Lender['type'] })}>
                <option value="bank">Bank</option>
                <option value="credit_union">Credit union</option>
                <option value="captive">Captive</option>
                <option value="subprime">Subprime</option>
                <option value="other">Other</option>
              </Select>
            </Field>
            <div className="grid grid-cols-2 gap-3 sm:col-span-2 sm:grid-cols-4">
              <Field label="Min score"><Input inputMode="numeric" {...num('minScore')} /></Field>
              <Field label="Max LTV"><Input inputMode="decimal" {...num('maxLtv')} suffix="%" /></Field>
              <Field label="Max DTI"><Input inputMode="decimal" {...num('maxDti')} suffix="%" /></Field>
              <Field label="Max PTI"><Input inputMode="decimal" {...num('maxPti')} suffix="%" /></Field>
              <Field label="Max term"><Input inputMode="numeric" {...num('maxTerm')} suffix="mo" /></Field>
              <Field label="Max amount"><Input prefix="$" inputMode="decimal" {...num('maxAmount')} /></Field>
              <Field label="Max mileage"><Input inputMode="numeric" {...num('maxMileage')} /></Field>
              <Field label="Max vehicle age"><Input inputMode="numeric" {...num('maxVehicleAge')} suffix="yrs" /></Field>
            </div>
            <div className="sm:col-span-2">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-medium text-foreground/80">Buy rate by credit score</span>
                <Button type="button" size="sm" variant="ghost" icon={<Plus className="size-3.5" />} onClick={() => setEdit({ ...edit, rateTiers: [...(edit.rateTiers || []), { minScore: 0, rate: 0 }] })}>Add tier</Button>
              </div>
              <div className="space-y-2">
                {(edit.rateTiers || []).map((t, i) => (
                  <div key={i} className="grid grid-cols-[1fr_1fr_auto] items-center gap-2">
                    <Input inputMode="numeric" value={t.minScore} onChange={(e) => { const tiers = [...(edit.rateTiers || [])]; tiers[i] = { ...t, minScore: toNum(e.target.value) ?? 0 }; setEdit({ ...edit, rateTiers: tiers }); }} prefix="≥" />
                    <Input inputMode="decimal" value={t.rate} onChange={(e) => { const tiers = [...(edit.rateTiers || [])]; tiers[i] = { ...t, rate: toNum(e.target.value) ?? 0 }; setEdit({ ...edit, rateTiers: tiers }); }} suffix="% APR" />
                    <button type="button" onClick={() => setEdit({ ...edit, rateTiers: (edit.rateTiers || []).filter((_, j) => j !== i) })} className="rounded-md p-2 text-muted-foreground hover:bg-muted" aria-label="Remove tier"><X className="size-4" /></button>
                  </div>
                ))}
              </div>
            </div>
            <div className="sm:col-span-2"><Switch checked={edit.active !== false} onChange={(v) => setEdit({ ...edit, active: v })} label="Active" description="Inactive lenders are ignored by the Deal Builder." /></div>
          </div>
        )}
      </Modal>
    </Card>
  );
}

function RateSheet({ l }: { l: Lender }) {
  const notes = Array.isArray(l.notes) ? l.notes : l.notes ? [l.notes] : [];
  const yr = (r: { minYear?: number; maxYear?: number }) => (r.minYear && r.maxYear ? `${r.minYear}–${r.maxYear}` : r.minYear ? `${r.minYear}+` : r.maxYear ? `≤${r.maxYear}` : 'Any');
  return (
    <div className="space-y-3 border-t border-border bg-muted/20 px-4 py-4 sm:px-5">
      <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground">
        {l.contact?.phone && <span className="inline-flex items-center gap-1"><Phone className="size-3" />{l.contact.phone}</span>}
        {l.contact?.email && <span className="inline-flex items-center gap-1"><Mail className="size-3" />{l.contact.email}</span>}
        {l.contact?.rep && <span>Rep: {l.contact.rep}</span>}
        {l.processingFee ? <span>Fee ${l.processingFee}</span> : null}
        {l.maxOtdLtv ? <span>Max OTD LTV {l.maxOtdLtv}%</span> : null}
        {l.maxRate ? <span>Max rate {l.maxRate}%</span> : null}
        {l.valuation && <span>Values: {l.valuation}</span>}
      </div>
      <div className="overflow-x-auto rounded-xl border border-border bg-background">
        <table className="w-full min-w-[560px] text-xs">
          <thead>
            <tr className="border-b border-border bg-muted/40 text-left text-[10px] uppercase tracking-wide text-muted-foreground">
              <th className="px-3 py-1.5 font-medium">Tier</th>
              <th className="px-3 py-1.5 font-medium">Model years</th>
              <th className="px-3 py-1.5 font-medium">Term</th>
              <th className="px-3 py-1.5 font-medium">Min amount</th>
              <th className="px-3 py-1.5 font-medium">LTV</th>
              <th className="px-3 py-1.5 text-right font-medium">Rate</th>
            </tr>
          </thead>
          <tbody>
            {(l.tiers || []).map((t) =>
              t.rates.map((r, i) => (
                <tr key={`${t.label}-${i}`} className={cn('border-b border-border/40 last:border-0', i === 0 && 'border-t border-border')}>
                  <td className="px-3 py-1 font-medium">{i === 0 ? t.label : ''}</td>
                  <td className="px-3 py-1 text-muted-foreground">{yr(r)}{r.condition ? ` · ${r.condition}` : ''}{r.maxMileage ? ` · ≤${(r.maxMileage / 1000).toFixed(0)}k mi` : ''}</td>
                  <td className="px-3 py-1 text-muted-foreground">{r.minTerm && r.minTerm > 1 ? `${r.minTerm}–` : '≤'}{r.maxTerm} mo</td>
                  <td className="px-3 py-1 text-muted-foreground">{r.minAmount ? `$${r.minAmount.toLocaleString()}` : '—'}</td>
                  <td className="px-3 py-1 text-muted-foreground">{r.maxLtv ?? t.maxLtv ?? '—'}{(r.maxLtv ?? t.maxLtv) ? '%' : ''}</td>
                  <td className="px-3 py-1 text-right font-semibold tabular-nums">{r.rate != null ? `${r.rate}%` : 'N/A'}</td>
                </tr>
              )),
            )}
          </tbody>
        </table>
      </div>
      {(l.rateAdds?.length || l.ltvOverageAdds?.length || l.flats?.length) ? (
        <div className="grid gap-3 text-xs sm:grid-cols-3">
          {!!l.rateAdds?.length && <Box title="Rate adds">{l.rateAdds.map((a) => <div key={a.label}>+{a.add}% · {a.label}</div>)}</Box>}
          {!!l.ltvOverageAdds?.length && <Box title="Over LTV">{l.ltvOverageAdds.map((a) => <div key={a.upTo}>up to {a.upTo} pts over: +{a.add}%</div>)}</Box>}
          {!!l.flats?.length && <Box title={`Dealer flat${l.flatMax ? ` (max $${l.flatMax.toLocaleString()})` : ''}`}>{l.flats.map((f, i) => <div key={i}>{f.fixed != null ? `$${f.fixed}` : `${f.pct}%`} · {f.label || 'all deals'}{f.cap ? ` (cap $${f.cap})` : ''}</div>)}</Box>}
        </div>
      ) : null}
      {notes.length > 0 && <Box title="Rules & notes">{notes.map((n) => <div key={n}>• {n}</div>)}</Box>}
      <p className="text-[11px] text-muted-foreground">Rates come from the lender’s rate sheet{l.source ? ` (${l.source})` : ''}. When a new sheet arrives, update the partner lender file and press “Refresh partner lenders”.</p>
    </div>
  );
}

function Box({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-border bg-background p-3 text-xs text-muted-foreground">
      <div className="mb-1 font-medium text-foreground">{title}</div>
      {children}
    </div>
  );
}
