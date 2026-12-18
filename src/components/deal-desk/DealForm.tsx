'use client';

/**
 * New / edit deal — laid out like the paper deal worksheet:
 *   1 Deal sheet & buyers   2 Vehicles   3 Four Square   4 Credit app   5 Documents   6 Review
 * Every step is clickable once the deal is saved, so a wrong entry is always
 * one click away. While typing, the side panel shows a live payment and which
 * of the dealership's lenders would take the deal.
 */
import * as React from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowLeft, ArrowRight, Check, User, Users, Car, Repeat, ClipboardList, FileStack, Send, Eye, EyeOff, Lock, CircleAlert, CheckCircle2,
  LayoutGrid, Tag, Wallet, CalendarClock, Landmark, Info, Sparkles, Pencil, ClipboardCheck, BadgePercent, History,
} from 'lucide-react';
import { dealFormDraft } from '@/lib/deal-desk/formDraft';
import { Button, Card, Input, Select, Checkbox, Switch, PageHeader, Kicker, Skeleton, ErrorBanner, Textarea, YesNo, Chips } from './ui';
import { DocumentsPanel } from './DocumentsPanel';
import { MissingChecklist } from './parts';
import { dealDeskApi, type DealPayload } from '@/lib/deal-desk/api';
import { useBootstrap, toast } from '@/lib/deal-desk/hooks';
import { estimate, money, toNum, cn } from '@/lib/deal-desk/format';
import type { DealDetail, QuoteResult, RateGuide } from '@/lib/deal-desk/types';

/* ───────────────────────── form state ───────────────────────── */

type Addr = { street: string; city: string; state: string; zip: string };
type FormState = {
  worksheet: { dealDate: string; salesRepName: string; leadSource: string; appointmentSet?: boolean; walkaroundVideoSent?: boolean; deliveryToday: boolean; outOfState: boolean };
  customer: { firstName: string; lastName: string; email: string; phone: string; dob: string; leadId: string } & Addr;
  coBuyer: {
    present: boolean; firstName: string; lastName: string; phone: string; email: string; relationship: string;
    grossMonthlyIncome: string; otherMonthlyIncome: string; employer: string; jobTitle: string; employmentMonths: string;
  } & Addr;
  vehicle: { vin: string; stockNumber: string; vtrNumber: string; color: string; year: string; make: string; model: string; trim: string; mileage: string; condition: string; price: string; bookValue: string; bookSource: string };
  tradeIn: { present: boolean; vin: string; color: string; year: string; make: string; model: string; trim: string; mileage: string; allowance: string; desiredValue: string; payoff: string; payoffPerDiem: string; payoffGoodThrough: string; lienholder: string };
  fourSquare: {
    salePrice: string; docFee: string; otherFees: string; taxRate: string; downPayment: string; backendProducts: string; desiredPayment: string; desiredTerm: string;
    purchaseType: string; downPaymentWhen: string; downPaymentMethod: string; priceComments: string; firstTimeBuyer?: boolean;
    preApproval: { has?: boolean; where: string; amount: string; rate: string; term: string; ltv: string };
  };
  creditApp: { employer: string; jobTitle: string; employmentMonths: string; grossMonthlyIncome: string; otherMonthlyIncome: string; housingStatus: string; housingPayment: string; residenceMonths: string; monthlyDebt: string; creditScore: string; creditScoreSource: string; ssn: string; consentGranted: boolean };
};
type Section = keyof FormState;

const s = (v: unknown) => (v == null ? '' : String(v));
const day = (v?: string) => (v ? v.slice(0, 10) : '');
const today = () => new Date().toISOString().slice(0, 10);

function fromDeal(d?: DealDetail | null, defaults?: { taxRate?: number; docFee?: number }, me?: string): FormState {
  const ws = d?.worksheet || {};
  const fs = d?.fourSquare || {};
  const pa = fs.preApproval || {};
  return {
    worksheet: {
      dealDate: day(ws.dealDate) || today(),
      salesRepName: s(ws.salesRepName || d?.salesperson?.name || me),
      leadSource: s(ws.leadSource),
      appointmentSet: ws.appointmentSet,
      walkaroundVideoSent: ws.walkaroundVideoSent,
      deliveryToday: !!ws.deliveryToday,
      outOfState: !!ws.outOfState,
    },
    customer: {
      firstName: s(d?.customer.firstName), lastName: s(d?.customer.lastName), email: s(d?.customer.email), phone: s(d?.customer.phone),
      dob: day(d?.customer.dob),
      leadId: s((d?.customer as any)?.leadId),
      street: s(d?.customer.address?.street), city: s(d?.customer.address?.city), state: s(d?.customer.address?.state), zip: s(d?.customer.address?.zip),
    },
    coBuyer: {
      present: !!d?.coBuyer.present, firstName: s(d?.coBuyer.firstName), lastName: s(d?.coBuyer.lastName), phone: s(d?.coBuyer.phone), email: s(d?.coBuyer.email),
      grossMonthlyIncome: s(d?.coBuyer.grossMonthlyIncome), otherMonthlyIncome: s(d?.coBuyer.otherMonthlyIncome),
      employer: s(d?.coBuyer.employer), jobTitle: s(d?.coBuyer.jobTitle), employmentMonths: s(d?.coBuyer.employmentMonths), relationship: s(d?.coBuyer.relationship),
      street: s(d?.coBuyer.address?.street), city: s(d?.coBuyer.address?.city), state: s(d?.coBuyer.address?.state), zip: s(d?.coBuyer.address?.zip),
    },
    vehicle: {
      vin: s(d?.vehicle.vin), stockNumber: s(d?.vehicle.stockNumber), vtrNumber: s(d?.vehicle.vtrNumber), color: s(d?.vehicle.color),
      year: s(d?.vehicle.year), make: s(d?.vehicle.make), model: s(d?.vehicle.model), trim: s(d?.vehicle.trim), mileage: s(d?.vehicle.mileage),
      condition: s(d?.vehicle.condition || 'used'), price: s(d?.vehicle.price), bookValue: s(d?.vehicle.bookValue), bookSource: s(d?.vehicle.bookSource),
    },
    tradeIn: {
      present: !!d?.tradeIn.present, vin: s(d?.tradeIn.vin), color: s(d?.tradeIn.color), year: s(d?.tradeIn.year), make: s(d?.tradeIn.make), model: s(d?.tradeIn.model),
      trim: s(d?.tradeIn.trim), mileage: s(d?.tradeIn.mileage), allowance: s(d?.tradeIn.allowance), desiredValue: s(d?.tradeIn.desiredValue), payoff: s(d?.tradeIn.payoff),
      payoffPerDiem: s(d?.tradeIn.payoffPerDiem), payoffGoodThrough: day(d?.tradeIn.payoffGoodThrough), lienholder: s(d?.tradeIn.lienholder),
    },
    fourSquare: {
      salePrice: s(fs.salePrice), docFee: s(fs.docFee ?? defaults?.docFee), otherFees: s(fs.otherFees), taxRate: s(fs.taxRate ?? defaults?.taxRate),
      downPayment: s(fs.downPayment), backendProducts: s(fs.backendProducts), desiredPayment: s(fs.desiredPayment), desiredTerm: s(fs.desiredTerm || 72),
      purchaseType: s(fs.purchaseType || 'finance'), downPaymentWhen: s(fs.downPaymentWhen), downPaymentMethod: s(fs.downPaymentMethod), priceComments: s(fs.priceComments),
      firstTimeBuyer: fs.firstTimeBuyer,
      preApproval: { has: pa.has, where: s(pa.where), amount: s(pa.amount), rate: s(pa.rate), term: s(pa.term), ltv: s(pa.ltv) },
    },
    creditApp: {
      employer: s(d?.creditApp.employer), jobTitle: s(d?.creditApp.jobTitle), employmentMonths: s(d?.creditApp.employmentMonths),
      grossMonthlyIncome: s(d?.creditApp.grossMonthlyIncome), otherMonthlyIncome: s(d?.creditApp.otherMonthlyIncome),
      housingStatus: s(d?.creditApp.housingStatus || 'rent'), housingPayment: s(d?.creditApp.housingPayment), residenceMonths: s(d?.creditApp.residenceMonths),
      monthlyDebt: s(d?.creditApp.monthlyDebt), creditScore: s(d?.creditApp.creditScore), creditScoreSource: s(d?.creditApp.creditScoreSource || 'self_reported'),
      ssn: '', consentGranted: !!d?.creditApp.consent?.granted,
    },
  };
}

const addr = (a: Addr) => ({ street: a.street, city: a.city, state: a.state, zip: a.zip });

function toPayload(f: FormState, original?: DealDetail | null): DealPayload {
  const { street, city, state, zip, ...cust } = f.customer;
  const { street: cs, city: cc, state: cst, zip: cz, ...co } = f.coBuyer;
  return {
    worksheet: f.worksheet,
    customer: { ...cust, dob: cust.dob || undefined, leadId: cust.leadId || undefined, address: { street, city, state, zip } },
    coBuyer: { ...co, address: addr({ street: cs, city: cc, state: cst, zip: cz }) },
    vehicle: { ...f.vehicle, condition: f.vehicle.condition || undefined },
    tradeIn: f.tradeIn,
    fourSquare: {
      ...f.fourSquare,
      purchaseType: f.fourSquare.purchaseType || undefined,
      downPaymentMethod: f.fourSquare.downPaymentMethod || undefined,
      preApproval: f.fourSquare.preApproval,
    },
    creditApp: {
      ...f.creditApp,
      ssn: f.creditApp.ssn || undefined,
      consentGranted: f.creditApp.consentGranted === !!original?.creditApp.consent?.granted ? undefined : f.creditApp.consentGranted,
      creditScoreSource: f.creditApp.creditScore ? f.creditApp.creditScoreSource : undefined,
      housingStatus: f.creditApp.housingStatus || undefined,
    },
  };
}

/* ───────────────────────── steps & checklist ───────────────────────── */

/** Fixed list so lead-source reports group cleanly (edit to match your marketing channels). */
const LEAD_SOURCES = [
  'Website', 'Walk-in', 'Phone call', 'Text / SMS', 'Referral', 'Repeat customer', 'Facebook', 'Facebook Marketplace', 'Instagram', 'Google',
  'CarGurus', 'Autotrader', 'Cars.com', 'KSL', 'TikTok', 'Email campaign', 'Drive-by', 'Other',
];

const STEPS = [
  { key: 'sheet', label: 'Deal sheet', icon: ClipboardCheck },
  { key: 'vehicles', label: 'Vehicles', icon: Car },
  { key: 'square', label: 'Four Square', icon: LayoutGrid },
  { key: 'credit', label: 'Credit app', icon: ClipboardList },
  { key: 'docs', label: 'Documents', icon: FileStack },
  { key: 'review', label: 'Review', icon: Send },
] as const;

/** The only fields that have to be present before a deal can go to the desk. */
function submitRequirements(f: FormState, salespersonName?: string | null) {
  const salesperson = (f.worksheet.salesRepName || salespersonName || '').trim();
  return [
    { ok: !!(f.customer.firstName.trim() && f.customer.lastName.trim()), label: 'Customer name', step: 0 },
    { ok: !!(f.customer.phone.trim() || f.customer.email.trim()), label: 'Phone or email', step: 0 },
    { ok: !!salesperson, label: 'Salesperson', step: 0 },
  ];
}

/* ───────────────────────── live lender quote ───────────────────────── */

function useQuote(input: Record<string, number | string | undefined> | null) {
  const [quote, setQuote] = React.useState<QuoteResult | null>(null);
  const [loading, setLoading] = React.useState(false);
  const key = input ? JSON.stringify(input) : '';
  React.useEffect(() => {
    if (!input) {
      setQuote(null);
      return;
    }
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      setLoading(true);
      dealDeskApi
        .quote(input, ctrl.signal)
        .then(setQuote)
        .catch(() => {})
        .finally(() => setLoading(false));
    }, 650);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return { quote, loading };
}

function useRateGuide(enabled: boolean) {
  const [guide, setGuide] = React.useState<RateGuide | null>(null);
  React.useEffect(() => {
    if (!enabled || guide) return;
    dealDeskApi.rateGuide().then(setGuide).catch(() => {});
  }, [enabled, guide]);
  return guide;
}

/* ───────────────────────── component ───────────────────────── */

export function DealForm({ dealId }: { dealId?: string }) {
  const router = useRouter();
  const params = useSearchParams();
  const { boot } = useBootstrap();
  const [deal, setDeal] = React.useState<DealDetail | null>(null);
  const [form, setForm] = React.useState<FormState | null>(dealId ? null : fromDeal(null));
  const [step, setStep] = React.useState(0);
  const [saving, setSaving] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [showSsn, setShowSsn] = React.useState(false);
  const dirty = React.useRef(false);
  const seeded = React.useRef(false);
  // unsaved work kept in this browser (see lib/deal-desk/formDraft.ts)
  const [restored, setRestored] = React.useState(false);
  const draftReady = React.useRef(false);
  const stepperRef = React.useRef<HTMLOListElement>(null);

  // keep the current step visible in the scrollable stepper on phones
  React.useEffect(() => {
    const ol = stepperRef.current;
    const nav = ol?.parentElement;
    const el = ol?.querySelector<HTMLElement>('[data-active]');
    // scroll only the stepper strip (scrollIntoView would also shift the page sideways)
    if (nav && el) nav.scrollTo({ left: el.offsetLeft - nav.clientWidth / 2 + el.clientWidth / 2, behavior: 'smooth' });
  }, [step]);

  React.useEffect(() => {
    if (!dealId) return;
    dealDeskApi
      .getDeal(dealId)
      .then((b) => {
        setDeal(b.deal);
        const d = dealFormDraft.load<FormState>(dealId);
        const serverAt = new Date(b.deal.updatedAt || 0).getTime();
        if (d && d.savedAt > serverAt) {
          // they left mid-step with unsaved changes — bring them back (SSN is never kept)
          const base = fromDeal(b.deal);
          setForm({ ...d.form, creditApp: { ...d.form.creditApp, ssn: base.creditApp.ssn } });
          setStep(d.step || 0);
          dirty.current = true;
          setRestored(true);
        } else {
          // someone saved a newer version since — the server copy wins
          if (d) dealFormDraft.clear(dealId);
          setForm(fromDeal(b.deal));
        }
        draftReady.current = true;
      })
      .catch((e) => setLoadError(e.message));
  }, [dealId]);

  // new deal: fill dealership defaults + the signed-in rep once bootstrap arrives
  React.useEffect(() => {
    if (dealId || !boot || seeded.current) return;
    seeded.current = true;
    // Started from a Lead profile: /crm/deal-desk/new?leadId=…&firstName=…&phone=…
    const p = (k: string) => params.get(k) || '';
    const fromLead = !!(p('leadId') || p('firstName') || p('phone'));
    draftReady.current = true;
    const d = fromLead ? null : dealFormDraft.load<FormState>(null);
    if (d) {
      setForm(d.form);
      // a deal that was never saved can only be on the first step
      setStep(0);
      dirty.current = true;
      setRestored(true);
      return;
    }
    setForm((f) =>
      f
        ? {
            ...f,
            customer: fromLead
              ? { ...f.customer, leadId: p('leadId'), firstName: p('firstName'), lastName: p('lastName'), phone: p('phone'), email: p('email'), street: p('street'), city: p('city'), state: p('state').toUpperCase().slice(0, 2), zip: p('zip') }
              : f.customer,
            vehicle: fromLead && (p('vin') || p('stock') || p('make'))
              ? { ...f.vehicle, vin: p('vin').toUpperCase(), stockNumber: p('stock'), year: p('year'), make: p('make'), model: p('model'), trim: p('trim') }
              : f.vehicle,
            worksheet: { ...f.worksheet, salesRepName: f.worksheet.salesRepName || boot.actor.name, leadSource: f.worksheet.leadSource || p('leadSource') },
            fourSquare: { ...f.fourSquare, taxRate: f.fourSquare.taxRate || String(boot.settings.defaultTaxRate), docFee: f.fourSquare.docFee || String(boot.settings.defaultDocFee) },
          }
        : f,
    );
    if (fromLead) dirty.current = true;
  }, [boot, dealId, params]);

  // keep every unsaved change in this browser; cleared once the server has it
  React.useEffect(() => {
    if (!form || !draftReady.current || !dirty.current) return;
    const t = setTimeout(() => dealFormDraft.save(deal?.id || dealId || null, form, step), 300);
    return () => clearTimeout(t);
  }, [form, step, deal?.id, dealId]);

  const discardDraft = () => {
    dealFormDraft.clear(deal?.id || dealId || null);
    setRestored(false);
    dirty.current = false;
    if (deal) setForm(fromDeal(deal));
    else {
      setStep(0);
      setForm(fromDeal(null));
      // re-seed dealership defaults
      if (boot) {
        seeded.current = true;
        setForm((f) => (f ? { ...f, worksheet: { ...f.worksheet, salesRepName: boot.actor.name }, fourSquare: { ...f.fourSquare, taxRate: String(boot.settings.defaultTaxRate), docFee: String(boot.settings.defaultDocFee) } } : f));
      }
    }
  };

  const set = <K extends Section>(section: K, key: keyof FormState[K], value: unknown) => {
    dirty.current = true;
    setForm((f) => (f ? { ...f, [section]: { ...f[section], [key]: value } } : f));
  };
  const setPre = (key: keyof FormState['fourSquare']['preApproval'], value: unknown) => {
    dirty.current = true;
    setForm((f) => (f ? { ...f, fourSquare: { ...f.fourSquare, preApproval: { ...f.fourSquare.preApproval, [key]: value } } } : f));
  };

  const save = async (): Promise<DealDetail | null> => {
    if (!form) return null;
    if (!deal && !(form.customer.firstName && form.customer.lastName)) {
      toast({ title: 'Add the buyer’s first and last name first', tone: 'warn' });
      return null;
    }
    if (deal && !dirty.current) return deal;
    setSaving(true);
    try {
      const payload = toPayload(form, deal);
      const res = deal ? await dealDeskApi.updateDeal(deal.id, payload) : await dealDeskApi.createDeal(payload);
      setDeal(res.deal);
      dirty.current = false;
      dealFormDraft.clear(null);
      dealFormDraft.clear(res.deal.id);
      setRestored(false);
      setForm((f) => (f ? { ...f, creditApp: { ...f.creditApp, ssn: '' } } : f));
      if (!deal) router.replace(`/crm/deal-desk/new?edit=${res.deal.id}`, { scroll: false });
      return res.deal;
    } catch (e: any) {
      toast({ title: 'Couldn’t save', body: e.message, tone: 'error' });
      return null;
    } finally {
      setSaving(false);
    }
  };

  const go = async (target: number) => {
    // cash deals have no Four Square or credit app — hop over both in either direction
    let to = target;
    if (form?.fourSquare.purchaseType === 'cash' && (to === 2 || to === 3)) to = target > step ? 4 : 1;
    if (to === step) return;
    if (to > step || dirty.current) {
      const saved = await save();
      if (!saved) return;
    }
    setStep(to);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const submit = async () => {
    if (!form) return;
    const unmet = submitRequirements(form, deal?.salesperson?.name).filter((item) => !item.ok);
    if (unmet.length) {
      toast({ title: `Add ${unmet.map((item) => item.label.toLowerCase()).join(', ')} first`, tone: 'warn' });
      return;
    }
    const saved = await save();
    if (!saved) return;
    setSubmitting(true);
    try {
      const res = await dealDeskApi.submit(saved.id);
      toast({ title: `Deal #${res.deal.dealNumber} submitted`, body: 'It’s in the queue for the online sales team.', tone: 'success' });
      router.push(`/crm/deal-desk/${res.deal.id}`);
    } catch (e: any) {
      toast({ title: e?.message || 'Not ready to submit', tone: 'warn' }, 9000);
    } finally {
      setSubmitting(false);
    }
  };

  /* live numbers (hooks must run before any early return) */
  const f = form;
  const price = f ? toNum(f.fourSquare.salePrice) ?? toNum(f.vehicle.price) : undefined;
  const term = f ? toNum(f.fourSquare.desiredTerm) || 72 : 72;
  const base = f
    ? estimate({
        price,
        docFee: toNum(f.fourSquare.docFee),
        otherFees: toNum(f.fourSquare.otherFees),
        taxRate: toNum(f.fourSquare.taxRate),
        down: toNum(f.fourSquare.downPayment),
        backend: toNum(f.fourSquare.backendProducts),
        tradeAllowance: f.tradeIn.present ? toNum(f.tradeIn.allowance) : 0,
        tradePayoff: f.tradeIn.present ? toNum(f.tradeIn.payoff) : 0,
        term,
        apr: 0,
      })
    : null;
  const income = f ? (toNum(f.creditApp.grossMonthlyIncome) || 0) + (toNum(f.creditApp.otherMonthlyIncome) || 0) + (f.coBuyer.present ? toNum(f.coBuyer.grossMonthlyIncome) || 0 : 0) : 0;
  const quoteInput =
    f && base && base.amount > 0 && f.fourSquare.purchaseType !== 'cash'
      ? {
          score: toNum(f.creditApp.creditScore),
          vehicleYear: toNum(f.vehicle.year),
          mileage: toNum(f.vehicle.mileage),
          condition: f.vehicle.condition || undefined,
          amountFinanced: base.amount,
          bookValue: toNum(f.vehicle.bookValue),
          term,
          income: income || undefined,
          monthlyDebt: toNum(f.creditApp.monthlyDebt),
          housingPayment: toNum(f.creditApp.housingPayment),
        }
      : null;
  const { quote, loading: quoting } = useQuote(quoteInput && quoteInput.score ? quoteInput : null);
  const guide = useRateGuide(step === 2 && f?.fourSquare.purchaseType !== 'cash');

  if (loadError) return <div className="mx-auto max-w-3xl p-6"><ErrorBanner message={loadError} /></div>;
  if (!form || !base) return <div className="mx-auto max-w-5xl space-y-4 p-6"><Skeleton className="h-16" /><Skeleton className="h-96" /></div>;

  const best = quote?.matches?.[0];
  const apr = best?.rate ?? 7.99;
  const est = estimate({
    price,
    docFee: toNum(form.fourSquare.docFee),
    otherFees: toNum(form.fourSquare.otherFees),
    taxRate: toNum(form.fourSquare.taxRate),
    down: toNum(form.fourSquare.downPayment),
    backend: toNum(form.fourSquare.backendProducts),
    tradeAllowance: form.tradeIn.present ? toNum(form.tradeIn.allowance) : 0,
    tradePayoff: form.tradeIn.present ? toNum(form.tradeIn.payoff) : 0,
    term: best?.term ?? term,
    apr,
  });
  const book = toNum(form.vehicle.bookValue);
  const requirements = submitRequirements(form, deal?.salesperson?.name);
  const ready = requirements.every((i) => i.ok);
  const laterGaps = {
    purchaseType: form.fourSquare.purchaseType,
    creditApp: {
      grossMonthlyIncome: form.creditApp.grossMonthlyIncome,
      consent: { granted: form.creditApp.consentGranted },
    },
    documents: deal?.documents || [],
  };
  const editingSubmitted = deal && !['draft', 'needs_info'].includes(deal.stage);
  const stepMissing = (i: number) => requirements.some((it) => it.step === i && !it.ok);
  const stepSub = [
    [form.customer.firstName, form.customer.lastName].filter(Boolean).join(' '),
    [form.vehicle.year, form.vehicle.make, form.vehicle.model].filter(Boolean).join(' '),
    form.fourSquare.purchaseType === 'cash' ? 'Not needed — cash' : price ? `${money(price)}` : '',
    form.fourSquare.purchaseType === 'cash' ? 'Not needed — cash' : form.creditApp.creditScore ? `Score ${form.creditApp.creditScore}` : '',
    deal?.documents.length ? `${deal.documents.length} file${deal.documents.length === 1 ? '' : 's'}` : '',
    ready ? 'Ready' : `${requirements.filter((i) => !i.ok).length} to go`,
  ];
  const cash = form.fourSquare.purchaseType === 'cash';
  // Cash deals skip the Four Square and the credit application.
  const skipped = (i: number) => cash && (i === 2 || i === 3);
  const canJump = (i: number) => !skipped(i) && (i <= step || !!deal);
  let prevIdx = step - 1;
  while (prevIdx >= 0 && skipped(prevIdx)) prevIdx--;
  let nextIdx = step + 1;
  while (nextIdx < STEPS.length && skipped(nextIdx)) nextIdx++;
  const prev = prevIdx >= 0 ? STEPS[prevIdx] : null;
  const next = nextIdx < STEPS.length ? STEPS[nextIdx] : null;
  const liveEstimate = boot?.settings.showLiveEstimate !== false;
  const setDealType = (t: 'cash' | 'finance') => {
    set('fourSquare', 'purchaseType', t);
    if (t === 'cash' && (step === 2 || step === 3)) setStep(1);
  };

  return (
    <div className="mx-auto w-full max-w-6xl px-3 pb-32 sm:px-6">
      <PageHeader
        back={
          <Link href={deal ? `/crm/deal-desk/${deal.id}` : '/crm/deal-desk'} className="mb-2 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
            <ArrowLeft className="size-3.5" /> {deal ? `Deal #${deal.dealNumber}` : 'Deal Queue'}
          </Link>
        }
        kicker="Supra // New Deal"
        title={deal ? (editingSubmitted ? `Edit deal #${deal.dealNumber}` : `Deal #${deal.dealNumber}`) : 'New deal'}
        subtitle="Fill it in like the paper worksheet. It saves as you move between steps — click any step to go back and fix something."
        actions={
          deal && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-border px-2.5 py-1 text-xs text-muted-foreground">
              {saving ? 'Saving…' : <><Check className="size-3.5 text-emerald-500" /> Saved</>}
            </span>
          )
        }
      />

      {/* deal type — decides which fields are required */}
      <div className="mb-4 flex flex-col gap-3 rounded-2xl border border-border bg-card p-3 sm:flex-row sm:items-center sm:justify-between sm:p-4">
        <div>
          <div className="text-sm font-semibold">Deal type</div>
          <div className="text-xs text-muted-foreground">
            {cash ? 'Cash: no credit application. Vehicle, stock number, and price can be added later.' : 'Finance: name, a phone or email, and a salesperson are enough to send it. Income, the credit app, and the license can be added on the desk.'}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-1 rounded-xl bg-muted/60 p-1 sm:w-80">
          {([
            { v: 'finance', label: 'Finance', icon: Landmark },
            { v: 'cash', label: 'Cash', icon: Wallet },
          ] as const).map(({ v, label, icon: Icon }) => (
            <button
              key={v}
              type="button"
              onClick={() => setDealType(v)}
              aria-pressed={(form.fourSquare.purchaseType || 'finance') === v}
              className={cn(
                'inline-flex h-10 items-center justify-center gap-2 rounded-lg text-sm font-semibold transition',
                (form.fourSquare.purchaseType || 'finance') === v ? 'bg-background text-foreground shadow-sm ring-1 ring-border' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <Icon className="size-4" /> {label}
            </button>
          ))}
        </div>
      </div>

      {/* stepper — every reachable step is a button */}
      <nav aria-label="Deal steps" className="relative -mx-3 mb-5 overflow-x-auto px-3 [scrollbar-width:none] sm:mx-0 sm:px-0">
        <ol ref={stepperRef} className="flex gap-1.5 lg:grid lg:grid-cols-6">
          {STEPS.map((st, i) => {
            const Icon = st.icon;
            const active = i === step;
            const done = i < step && !stepMissing(i);
            const warn = i < step && stepMissing(i);
            return (
              <li key={st.key} data-active={active || undefined} className="w-[9.5rem] shrink-0 lg:w-auto">
                <button
                  type="button"
                  onClick={() => canJump(i) && go(i)}
                  disabled={!canJump(i)}
                  aria-current={active ? 'step' : undefined}
                  className={cn(
                    'group relative flex w-full items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-all',
                    active ? 'border-primary bg-primary/10 ring-2 ring-primary/20' : skipped(i) ? 'border-dashed border-border opacity-50 line-through decoration-muted-foreground/40' : canJump(i) ? 'border-border bg-card hover:border-primary/40 hover:bg-primary/5' : 'border-dashed border-border opacity-60',
                  )}
                >
                  <span
                    className={cn(
                      'grid size-7 shrink-0 place-items-center rounded-full text-xs font-bold',
                      active ? 'bg-primary text-primary-foreground' : done ? 'bg-emerald-500 text-white' : warn ? 'bg-amber-500 text-white' : 'bg-muted text-muted-foreground',
                    )}
                  >
                    {done ? <Check className="size-3.5" /> : warn ? '!' : i + 1}
                  </span>
                  <span className="min-w-0">
                    <span className={cn('flex items-center gap-1 text-xs font-semibold', active ? 'text-foreground' : 'text-foreground/80')}>
                      <Icon className="size-3.5 opacity-60" /> {st.label}
                    </span>
                    <span className="block truncate text-[11px] text-muted-foreground">{stepSub[i] || (canJump(i) ? 'Not started' : 'Locked until saved')}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <Card className="overflow-hidden">
          <div className="space-y-6 p-4 sm:p-6">
            {restored && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-primary/30 bg-primary/5 px-3 py-2 text-sm" role="status">
                <span className="inline-flex items-center gap-1.5 font-medium text-primary">
                  <History className="size-4" />
                  Picked up where you left off. {deal ? 'These changes aren’t saved yet.' : 'This deal isn’t saved yet.'}
                </span>
                <span className="flex items-center gap-3 text-xs font-semibold">
                  <button type="button" onClick={discardDraft} className="text-muted-foreground hover:text-foreground">{deal ? 'Undo my changes' : 'Start over'}</button>
                  <button type="button" onClick={() => setRestored(false)} className="text-muted-foreground hover:text-foreground">Dismiss</button>
                </span>
              </div>
            )}
            {step === 0 && (
              <>
                <StepTitle n={1} title="Deal sheet" sub="Who’s buying and how they found us." />
                <Group title="Deal sheet" icon={<ClipboardCheck className="size-4" />}>
                  <div className="grid gap-4 sm:grid-cols-3">
                    <L label="Date"><Input type="date" value={form.worksheet.dealDate} onChange={(e) => set('worksheet', 'dealDate', e.target.value)} /></L>
                    <L label="Salesperson" required><Input value={form.worksheet.salesRepName} onChange={(e) => set('worksheet', 'salesRepName', e.target.value)} /></L>
                    <L label="Lead source" hint="Used to track which marketing brings buyers in">
                      <Select value={form.worksheet.leadSource} onChange={(e) => set('worksheet', 'leadSource', e.target.value)}>
                        <option value="">Choose…</option>
                        {[...LEAD_SOURCES, ...(form.worksheet.leadSource && !LEAD_SOURCES.includes(form.worksheet.leadSource) ? [form.worksheet.leadSource] : [])].map((x) => (
                          <option key={x} value={x}>{x}</option>
                        ))}
                      </Select>
                    </L>
                    <G label="Appointment set?"><YesNo value={form.worksheet.appointmentSet} onChange={(v) => set('worksheet', 'appointmentSet', v)} /></G>
                    <G label="Walk-around video sent?"><YesNo value={form.worksheet.walkaroundVideoSent} onChange={(v) => set('worksheet', 'walkaroundVideoSent', v)} /></G>
                    <G label="Out-of-state buyer?"><YesNo value={form.worksheet.outOfState} onChange={(v) => set('worksheet', 'outOfState', v)} /></G>
                  </div>
                </Group>

                <Group title="Primary buyer" icon={<User className="size-4" />}>
                  <PersonFields
                    value={form.customer}
                    onChange={(k, v) => set('customer', k as keyof FormState['customer'], v)}
                    required
                    extra={<L label="Date of birth"><Input type="date" value={form.customer.dob} onChange={(e) => set('customer', 'dob', e.target.value)} /></L>}
                  />
                </Group>

                <Group
                  title="Co-signer"
                  icon={<Users className="size-4" />}
                  aside={<Switch checked={form.coBuyer.present} onChange={(v) => set('coBuyer', 'present', v)} label={form.coBuyer.present ? 'Yes' : 'No co-signer'} />}
                  muted={!form.coBuyer.present}
                >
                  {form.coBuyer.present ? (
                    <PersonFields
                      value={form.coBuyer}
                      onChange={(k, v) => set('coBuyer', k as keyof FormState['coBuyer'], v)}
                      extra={<L label="Relationship to buyer"><Input value={form.coBuyer.relationship} onChange={(e) => set('coBuyer', 'relationship', e.target.value)} placeholder="Spouse, parent…" /></L>}
                    />
                  ) : (
                    <p className="text-sm text-muted-foreground">Turn on if someone is co-signing — their income helps the deal.</p>
                  )}
                </Group>
              </>
            )}

            {step === 1 && (
              <>
                <StepTitle n={2} title="Vehicles" sub="Optional. The car, VIN, and stock number can be filled in after the deal is on the desk." />
                <Group title="Vehicle being purchased" icon={<Car className="size-4" />}>
                  <div className="grid gap-4 sm:grid-cols-6">
                    <L label="Year" className="sm:col-span-1"><Input inputMode="numeric" value={form.vehicle.year} onChange={(e) => set('vehicle', 'year', e.target.value.replace(/\D/g, '').slice(0, 4))} /></L>
                    <L label="Make" className="sm:col-span-2"><Input value={form.vehicle.make} onChange={(e) => set('vehicle', 'make', e.target.value)} /></L>
                    <L label="Model" className="sm:col-span-2"><Input value={form.vehicle.model} onChange={(e) => set('vehicle', 'model', e.target.value)} /></L>
                    <L label="Trim" className="sm:col-span-1"><Input value={form.vehicle.trim} onChange={(e) => set('vehicle', 'trim', e.target.value)} /></L>
                    <L label="Color" className="sm:col-span-2"><Input value={form.vehicle.color} onChange={(e) => set('vehicle', 'color', e.target.value)} /></L>
                    <L label="Actual miles" className="sm:col-span-2"><Input inputMode="numeric" value={form.vehicle.mileage} onChange={(e) => set('vehicle', 'mileage', e.target.value.replace(/[^\d]/g, ''))} suffix="mi" /></L>
                    <G label="Condition" className="sm:col-span-2">
                      <Chips value={form.vehicle.condition as 'used'} onChange={(v) => set('vehicle', 'condition', v)} options={[{ value: 'used', label: 'Used' }, { value: 'cpo', label: 'CPO' }, { value: 'new', label: 'New' }]} />
                    </G>
                    <L label="VIN" hint="Optional" className="sm:col-span-3"><Input value={form.vehicle.vin} onChange={(e) => set('vehicle', 'vin', e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 17))} className="font-mono tracking-wider" /></L>
                    <L label="Stock #" hint="Optional" className="sm:col-span-1"><Input value={form.vehicle.stockNumber} onChange={(e) => set('vehicle', 'stockNumber', e.target.value)} /></L>
                    <L label="VTR #" className="sm:col-span-2"><Input value={form.vehicle.vtrNumber} onChange={(e) => set('vehicle', 'vtrNumber', e.target.value)} /></L>
                    <L label="Listed price" className="sm:col-span-2"><Input prefix="$" inputMode="decimal" value={form.vehicle.price} onChange={(e) => set('vehicle', 'price', e.target.value)} /></L>
                    <L label="Book value" hint="Lenders use this for LTV" className="sm:col-span-2"><Input prefix="$" inputMode="decimal" value={form.vehicle.bookValue} onChange={(e) => set('vehicle', 'bookValue', e.target.value)} /></L>
                    <L label="Book source" className="sm:col-span-2">
                      <Select value={form.vehicle.bookSource} onChange={(e) => set('vehicle', 'bookSource', e.target.value)}>
                        <option value="">—</option>
                        {['J.D. Power', 'NADA', 'KBB', 'Black Book', 'MSRP / invoice'].map((x) => <option key={x}>{x}</option>)}
                      </Select>
                    </L>
                  </div>
                </Group>

                <Group
                  title="Trade-in"
                  icon={<Repeat className="size-4" />}
                  aside={<Switch checked={form.tradeIn.present} onChange={(v) => set('tradeIn', 'present', v)} label={form.tradeIn.present ? 'Yes' : 'No trade'} />}
                  muted={!form.tradeIn.present}
                >
                  {form.tradeIn.present ? (
                    <div className="grid gap-4 sm:grid-cols-6">
                      <L label="Year"><Input inputMode="numeric" value={form.tradeIn.year} onChange={(e) => set('tradeIn', 'year', e.target.value.replace(/\D/g, '').slice(0, 4))} /></L>
                      <L label="Make" className="sm:col-span-2"><Input value={form.tradeIn.make} onChange={(e) => set('tradeIn', 'make', e.target.value)} /></L>
                      <L label="Model" className="sm:col-span-2"><Input value={form.tradeIn.model} onChange={(e) => set('tradeIn', 'model', e.target.value)} /></L>
                      <L label="Trim"><Input value={form.tradeIn.trim} onChange={(e) => set('tradeIn', 'trim', e.target.value)} /></L>
                      <L label="Color" className="sm:col-span-2"><Input value={form.tradeIn.color} onChange={(e) => set('tradeIn', 'color', e.target.value)} /></L>
                      <L label="Miles" className="sm:col-span-2"><Input inputMode="numeric" value={form.tradeIn.mileage} onChange={(e) => set('tradeIn', 'mileage', e.target.value.replace(/[^\d]/g, ''))} suffix="mi" /></L>
                      <L label="Lien holder" className="sm:col-span-2"><Input value={form.tradeIn.lienholder} onChange={(e) => set('tradeIn', 'lienholder', e.target.value)} placeholder="None if paid off" /></L>
                      <L label="VIN" className="sm:col-span-6"><Input value={form.tradeIn.vin} onChange={(e) => set('tradeIn', 'vin', e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 17))} className="font-mono tracking-wider" /></L>
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground">Turn on if the customer is trading in a vehicle. {cash ? 'Its values go in the cash numbers below.' : 'Values go on the Four Square next.'}</p>
                  )}
                </Group>

                {cash && (
                  <Group title="Cash deal numbers" icon={<Wallet className="size-4" />} aside={<span className="text-xs text-muted-foreground">No Four Square needed</span>}>
                    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_260px]">
                      <div className="min-w-0 space-y-4">
                        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                          <L label="Selling price" className="col-span-2"><Input prefix="$" inputMode="decimal" value={form.fourSquare.salePrice} onChange={(e) => set('fourSquare', 'salePrice', e.target.value)} placeholder={form.vehicle.price || ''} /></L>
                          <L label="Doc fee"><Input prefix="$" inputMode="decimal" value={form.fourSquare.docFee} onChange={(e) => set('fourSquare', 'docFee', e.target.value)} /></L>
                          <L label="Sales tax"><Input inputMode="decimal" value={form.fourSquare.taxRate} onChange={(e) => set('fourSquare', 'taxRate', e.target.value)} suffix="%" /></L>
                          <L label="Other fees" hint="Title, registration" className="col-span-2 sm:col-span-2"><Input prefix="$" inputMode="decimal" value={form.fourSquare.otherFees} onChange={(e) => set('fourSquare', 'otherFees', e.target.value)} /></L>
                          <L label="Products" hint="Optional — warranty, etc." className="col-span-2 sm:col-span-2"><Input prefix="$" inputMode="decimal" value={form.fourSquare.backendProducts} onChange={(e) => set('fourSquare', 'backendProducts', e.target.value)} /></L>
                        </div>
                        {form.tradeIn.present && (
                          <div className="grid grid-cols-2 gap-3 rounded-xl border border-dashed border-border p-3 sm:grid-cols-3">
                            <L label="Desired trade value"><Input prefix="$" inputMode="decimal" value={form.tradeIn.desiredValue} onChange={(e) => set('tradeIn', 'desiredValue', e.target.value)} /></L>
                            <L label="Trade allowance"><Input prefix="$" inputMode="decimal" value={form.tradeIn.allowance} onChange={(e) => set('tradeIn', 'allowance', e.target.value)} /></L>
                            <L label="10-day payoff"><Input prefix="$" inputMode="decimal" value={form.tradeIn.payoff} onChange={(e) => set('tradeIn', 'payoff', e.target.value)} /></L>
                          </div>
                        )}
                        <div className="grid grid-cols-2 gap-3">
                          <L label="Paid today"><Input prefix="$" inputMode="decimal" value={form.fourSquare.downPayment} onChange={(e) => set('fourSquare', 'downPayment', e.target.value)} /></L>
                          <L label="When is it available?"><Input value={form.fourSquare.downPaymentWhen} onChange={(e) => set('fourSquare', 'downPaymentWhen', e.target.value)} placeholder="Today, Friday…" /></L>
                          <G label="Paid by" className="col-span-2">
                            <Chips
                              value={form.fourSquare.downPaymentMethod as 'cash'}
                              onChange={(v) => set('fourSquare', 'downPaymentMethod', v)}
                              options={[
                                { value: 'cash', label: 'Cash' },
                                { value: 'personal_check', label: 'Personal check' },
                                { value: 'cashiers_check', label: 'Cashier’s check' },
                                { value: 'card', label: 'Card', hint: '+4% fee' },
                              ]}
                            />
                          </G>
                          {form.fourSquare.downPaymentMethod === 'card' && (toNum(form.fourSquare.downPayment) || 0) > 0 && (
                            <div className="col-span-2 rounded-lg bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
                              4% card fee on {money(toNum(form.fourSquare.downPayment))} ≈ <b>{money(Math.round((toNum(form.fourSquare.downPayment) || 0) * 0.04))}</b>
                            </div>
                          )}
                        </div>
                      </div>
                      <div className="h-fit rounded-xl bg-muted/60 p-3">
                        <Kicker className="mb-2">Balance due</Kicker>
                        <div className="mb-2 text-2xl font-bold tabular-nums">{price ? money(est.amount) : '—'}</div>
                        <dl className="space-y-1 text-sm">
                          <Row k="Price + fees" v={money((price || 0) + (toNum(form.fourSquare.docFee) || 0) + (toNum(form.fourSquare.otherFees) || 0))} />
                          <Row k="+ Sales tax" v={money(est.tax)} />
                          {(toNum(form.fourSquare.backendProducts) || 0) > 0 && <Row k="+ Products" v={money(toNum(form.fourSquare.backendProducts))} />}
                          {form.tradeIn.present && <Row k={est.netTrade < 0 ? '+ Payoff over value' : '− Trade equity'} v={money(Math.abs(est.netTrade))} />}
                          {(toNum(form.fourSquare.downPayment) || 0) > 0 && <Row k="− Paid today" v={money(toNum(form.fourSquare.downPayment))} />}
                        </dl>
                      </div>
                    </div>
                    <div className={cn('mt-4 rounded-xl border p-3', form.worksheet.deliveryToday ? 'border-emerald-500/30 bg-emerald-500/5' : 'border-border bg-muted/30')}>
                      <Checkbox checked={form.worksheet.deliveryToday} onChange={(v) => set('worksheet', 'deliveryToday', v)} label={<b>Customer will own and take delivery today.</b>} />
                    </div>
                  </Group>
                )}
              </>
            )}

            {step === 2 && (
              <>
                <StepTitle n={3} title="Four Square" sub="Price, trade, down and payment — the same four boxes as the paper worksheet." />
                <div className="grid gap-3 md:grid-cols-2">

                  <Quadrant n={1} title="Price" icon={<Tag className="size-4" />} big={price ? money(price) : '—'}>
                    <div className="grid grid-cols-2 gap-3">
                      <L label="Selling price" className="col-span-2"><Input prefix="$" inputMode="decimal" value={form.fourSquare.salePrice} onChange={(e) => set('fourSquare', 'salePrice', e.target.value)} placeholder={form.vehicle.price || ''} /></L>
                      <L label="Doc fee"><Input prefix="$" inputMode="decimal" value={form.fourSquare.docFee} onChange={(e) => set('fourSquare', 'docFee', e.target.value)} /></L>
                      <L label="Other fees" hint="Title, registration"><Input prefix="$" inputMode="decimal" value={form.fourSquare.otherFees} onChange={(e) => set('fourSquare', 'otherFees', e.target.value)} /></L>
                      <L label="Sales tax"><Input inputMode="decimal" value={form.fourSquare.taxRate} onChange={(e) => set('fourSquare', 'taxRate', e.target.value)} suffix="%" /></L>
                      <L label="Products" hint="Warranty, GAP"><Input prefix="$" inputMode="decimal" value={form.fourSquare.backendProducts} onChange={(e) => set('fourSquare', 'backendProducts', e.target.value)} /></L>
                      <L label="Comments" className="col-span-2"><Textarea rows={2} value={form.fourSquare.priceComments} onChange={(e) => set('fourSquare', 'priceComments', e.target.value)} placeholder="Anything about the price the desk should know" /></L>
                      <G label="1st time buyer?" className="col-span-2">
                        <div className="flex flex-wrap items-center gap-3">
                          <YesNo value={form.fourSquare.firstTimeBuyer} onChange={(v) => set('fourSquare', 'firstTimeBuyer', v)} />
                          {form.fourSquare.firstTimeBuyer && <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/10 px-2 py-1 text-xs font-medium text-amber-700 dark:text-amber-300"><Info className="size-3.5" /> Get paystubs</span>}
                        </div>
                      </G>
                      <G label="Pre-approval?" className="col-span-2">
                        <YesNo value={form.fourSquare.preApproval.has} onChange={(v) => setPre('has', v)} />
                      </G>
                      {form.fourSquare.preApproval.has && (
                        <div className="col-span-2 grid grid-cols-2 gap-3 rounded-xl border border-dashed border-border p-3 sm:grid-cols-3">
                          <L label="Where" className="col-span-2 sm:col-span-3"><Input value={form.fourSquare.preApproval.where} onChange={(e) => setPre('where', e.target.value)} placeholder="Bank / credit union" /></L>
                          <L label="Amount"><Input prefix="$" inputMode="decimal" value={form.fourSquare.preApproval.amount} onChange={(e) => setPre('amount', e.target.value)} /></L>
                          <L label="Rate"><Input inputMode="decimal" value={form.fourSquare.preApproval.rate} onChange={(e) => setPre('rate', e.target.value)} suffix="%" /></L>
                          <L label="Term"><Input inputMode="numeric" value={form.fourSquare.preApproval.term} onChange={(e) => setPre('term', e.target.value)} suffix="mo" /></L>
                          <L label="LTV"><Input inputMode="decimal" value={form.fourSquare.preApproval.ltv} onChange={(e) => setPre('ltv', e.target.value)} suffix="%" /></L>
                        </div>
                      )}
                    </div>
                  </Quadrant>

                  <Quadrant n={2} title="Trade-in" icon={<Repeat className="size-4" />} big={form.tradeIn.present ? money(toNum(form.tradeIn.allowance)) : 'No trade'}>
                    {form.tradeIn.present ? (
                      <div className="grid grid-cols-2 gap-3">
                        <div className="col-span-2 truncate text-xs text-muted-foreground">{[form.tradeIn.year, form.tradeIn.make, form.tradeIn.model].filter(Boolean).join(' ') || 'Trade vehicle'} · {form.tradeIn.mileage ? `${Number(form.tradeIn.mileage).toLocaleString()} mi` : 'miles —'}</div>
                        <L label="Desired trade value" hint="What the customer wants"><Input prefix="$" inputMode="decimal" value={form.tradeIn.desiredValue} onChange={(e) => set('tradeIn', 'desiredValue', e.target.value)} /></L>
                        <L label="Trade allowance" hint="What we’re giving"><Input prefix="$" inputMode="decimal" value={form.tradeIn.allowance} onChange={(e) => set('tradeIn', 'allowance', e.target.value)} /></L>
                        <L label="10-day payoff"><Input prefix="$" inputMode="decimal" value={form.tradeIn.payoff} onChange={(e) => set('tradeIn', 'payoff', e.target.value)} /></L>
                        <L label="Per diem"><Input prefix="$" inputMode="decimal" value={form.tradeIn.payoffPerDiem} onChange={(e) => set('tradeIn', 'payoffPerDiem', e.target.value)} suffix="/day" /></L>
                        <L label="Payoff good through" className="col-span-2"><Input type="date" value={form.tradeIn.payoffGoodThrough} onChange={(e) => set('tradeIn', 'payoffGoodThrough', e.target.value)} /></L>
                        {(() => {
                          const eq = (toNum(form.tradeIn.allowance) || 0) - (toNum(form.tradeIn.payoff) || 0);
                          return (
                            <div className={cn('col-span-2 flex items-center justify-between rounded-lg px-3 py-2 text-sm', eq < 0 ? 'bg-rose-500/10 text-rose-700 dark:text-rose-300' : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300')}>
                              <span>{eq < 0 ? 'Negative equity (added to the loan)' : 'Trade equity (lowers the loan)'}</span>
                              <b className="tabular-nums">{money(Math.abs(eq))}</b>
                            </div>
                          );
                        })()}
                      </div>
                    ) : (
                      <div className="flex h-full flex-col items-start justify-center gap-2 py-6 text-sm text-muted-foreground">
                        No trade-in on this deal.
                        <Button variant="outline" size="sm" onClick={() => { set('tradeIn', 'present', true); go(1); }}>Add a trade-in</Button>
                      </div>
                    )}
                  </Quadrant>

                  <Quadrant n={3} title={cash ? 'Payment' : 'Down payment'} icon={<Wallet className="size-4" />} big={money(toNum(form.fourSquare.downPayment) || 0)}>
                    <div className="grid grid-cols-2 gap-3">
                      <L label={cash ? 'Paid today' : 'Down payment amount'}><Input prefix="$" inputMode="decimal" value={form.fourSquare.downPayment} onChange={(e) => set('fourSquare', 'downPayment', e.target.value)} /></L>
                      <L label="When is it available?"><Input value={form.fourSquare.downPaymentWhen} onChange={(e) => set('fourSquare', 'downPaymentWhen', e.target.value)} placeholder="Today, Friday…" /></L>
                      <G label="Paid by" className="col-span-2">
                        <Chips
                          value={form.fourSquare.downPaymentMethod as 'cash'}
                          onChange={(v) => set('fourSquare', 'downPaymentMethod', v)}
                          options={[
                            { value: 'cash', label: 'Cash' },
                            { value: 'personal_check', label: 'Personal check' },
                            { value: 'cashiers_check', label: 'Cashier’s check' },
                            { value: 'card', label: 'Card', hint: '+4% fee' },
                          ]}
                        />
                      </G>
                      {form.fourSquare.downPaymentMethod === 'card' && (toNum(form.fourSquare.downPayment) || 0) > 0 && (
                        <div className="col-span-2 rounded-lg bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
                          4% card fee on {money(toNum(form.fourSquare.downPayment))} ≈ <b>{money(Math.round((toNum(form.fourSquare.downPayment) || 0) * 0.04))}</b>
                        </div>
                      )}
                    </div>
                  </Quadrant>

                  {cash ? (
                    <Quadrant n={4} title="Balance due" icon={<Wallet className="size-4" />} big={price ? money(est.amount) : '—'}>
                      <dl className="space-y-1 text-sm">
                        <Row k="Price + fees + tax" v={money((price || 0) + (toNum(form.fourSquare.docFee) || 0) + (toNum(form.fourSquare.otherFees) || 0) + est.tax)} />
                        {(toNum(form.fourSquare.backendProducts) || 0) > 0 && <Row k="+ Products" v={money(toNum(form.fourSquare.backendProducts))} />}
                        {(toNum(form.fourSquare.downPayment) || 0) > 0 && <Row k="− Paid today (down)" v={money(toNum(form.fourSquare.downPayment))} />}
                        {form.tradeIn.present && <Row k={est.netTrade < 0 ? '+ Trade payoff over value' : '− Trade equity'} v={money(Math.abs(est.netTrade))} />}
                        <Row k="= Balance due" v={money(est.amount)} strong />
                      </dl>
                      <p className="mt-3 text-xs text-muted-foreground">No financing — no credit application or lender needed. Set how they’re paying in box 3.</p>
                    </Quadrant>
                  ) : (
                  <Quadrant n={4} title="Monthly payment" icon={<CalendarClock className="size-4" />} big={price ? `${money(est.payment)}/mo` : '—'}>
                    <div className="grid grid-cols-2 gap-3">
                      <L label="Payment the customer wants"><Input prefix="$" inputMode="decimal" value={form.fourSquare.desiredPayment} onChange={(e) => set('fourSquare', 'desiredPayment', e.target.value)} suffix="/mo" /></L>
                      <L label="Term">
                        <Select value={form.fourSquare.desiredTerm} onChange={(e) => set('fourSquare', 'desiredTerm', e.target.value)}>
                          {[36, 48, 60, 66, 72, 75, 78, 84].map((t) => <option key={t} value={t}>{t} months</option>)}
                        </Select>
                      </L>
                      <div className="col-span-2 rounded-xl bg-muted/60 p-3 text-sm">
                        {price ? (
                          best ? (
                            <>
                              <div className="flex items-baseline justify-between gap-2">
                                <span className="text-muted-foreground">Best lender right now</span>
                                <b className="tabular-nums">{best.rate}% · {best.term} mo</b>
                              </div>
                              <div className="mt-0.5 truncate text-xs text-muted-foreground">{best.name}{best.tierLabel ? ` · ${best.tierLabel}` : ''}</div>
                            </>
                          ) : (
                            <span className="text-muted-foreground">{form.creditApp.creditScore ? (quoting ? 'Checking lenders…' : 'No lender fits yet — see the side panel.') : 'Add a credit score (step 4) to price it with real lender rates. Showing 7.99% until then.'}</span>
                          )
                        ) : (
                          <span className="text-muted-foreground">Enter the selling price to see a payment.</span>
                        )}
                        {toNum(form.fourSquare.desiredPayment) && price ? (
                          <div className={cn('mt-2 text-xs font-medium', est.payment <= (toNum(form.fourSquare.desiredPayment) || 0) ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400')}>
                            {est.payment <= (toNum(form.fourSquare.desiredPayment) || 0)
                              ? `${money((toNum(form.fourSquare.desiredPayment) || 0) - est.payment)} under their target`
                              : `${money(est.payment - (toNum(form.fourSquare.desiredPayment) || 0))} over their target`}
                          </div>
                        ) : null}
                      </div>
                    </div>
                  </Quadrant>
                  )}
                </div>

                {!cash && <PaymentGuide guide={guide} term={term} />}

                <div className={cn('rounded-xl border p-4', form.worksheet.deliveryToday ? 'border-emerald-500/30 bg-emerald-500/5' : 'border-border bg-muted/30')}>
                  <Checkbox
                    checked={form.worksheet.deliveryToday}
                    onChange={(v) => set('worksheet', 'deliveryToday', v)}
                    label={<b>Customer will own and take delivery today if terms are agreeable.</b>}
                  />
                </div>
              </>
            )}

            {step === 3 && (
              <>
                <StepTitle n={4} title="Credit application" sub="Income, housing and credit. Sensitive fields are encrypted." right={<span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground"><Lock className="size-3" /> Encrypted</span>} />
                <Group title="Job & income" icon={<Landmark className="size-4" />}>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <L label="Employer"><Input value={form.creditApp.employer} onChange={(e) => set('creditApp', 'employer', e.target.value)} /></L>
                    <L label="Job title"><Input value={form.creditApp.jobTitle} onChange={(e) => set('creditApp', 'jobTitle', e.target.value)} /></L>
                    <G label="Time at job"><YearsMonths value={form.creditApp.employmentMonths} onChange={(v) => set('creditApp', 'employmentMonths', v)} /></G>
                    <L label="Gross monthly income" hint="Can be added later"><Input prefix="$" inputMode="decimal" value={form.creditApp.grossMonthlyIncome} onChange={(e) => set('creditApp', 'grossMonthlyIncome', e.target.value)} /></L>
                    <L label="Other monthly income"><Input prefix="$" inputMode="decimal" value={form.creditApp.otherMonthlyIncome} onChange={(e) => set('creditApp', 'otherMonthlyIncome', e.target.value)} /></L>
                    <L label="Monthly debt payments" hint="Cards and loans — not rent/mortgage"><Input prefix="$" inputMode="decimal" value={form.creditApp.monthlyDebt} onChange={(e) => set('creditApp', 'monthlyDebt', e.target.value)} /></L>
                  </div>
                </Group>
                <Group title="Housing" icon={<User className="size-4" />}>
                  <div className="grid gap-4 sm:grid-cols-3">
                    <G label="Housing" className="sm:col-span-3">
                      <Chips value={form.creditApp.housingStatus as 'rent'} onChange={(v) => set('creditApp', 'housingStatus', v)} options={[{ value: 'rent', label: 'Rent' }, { value: 'own', label: 'Own' }, { value: 'family', label: 'Lives with family' }, { value: 'other', label: 'Other' }]} />
                    </G>
                    <L label="Housing payment"><Input prefix="$" inputMode="decimal" value={form.creditApp.housingPayment} onChange={(e) => set('creditApp', 'housingPayment', e.target.value)} suffix="/mo" /></L>
                    <G label="Time at address"><YearsMonths value={form.creditApp.residenceMonths} onChange={(v) => set('creditApp', 'residenceMonths', v)} /></G>
                  </div>
                </Group>
                {form.coBuyer.present && (
                  <Group title={`Co-signer${form.coBuyer.firstName ? ` — ${form.coBuyer.firstName} ${form.coBuyer.lastName}` : ''}`} icon={<Users className="size-4" />}>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <L label="Employer"><Input value={form.coBuyer.employer} onChange={(e) => set('coBuyer', 'employer', e.target.value)} /></L>
                      <L label="Job title"><Input value={form.coBuyer.jobTitle} onChange={(e) => set('coBuyer', 'jobTitle', e.target.value)} /></L>
                      <G label="Time at job"><YearsMonths value={form.coBuyer.employmentMonths} onChange={(v) => set('coBuyer', 'employmentMonths', v)} /></G>
                      <L label="Gross monthly income" hint="Counts toward DTI"><Input prefix="$" inputMode="decimal" value={form.coBuyer.grossMonthlyIncome} onChange={(e) => set('coBuyer', 'grossMonthlyIncome', e.target.value)} /></L>
                      <L label="Other monthly income"><Input prefix="$" inputMode="decimal" value={form.coBuyer.otherMonthlyIncome} onChange={(e) => set('coBuyer', 'otherMonthlyIncome', e.target.value)} /></L>
                    </div>
                  </Group>
                )}
                <Group title="Credit" icon={<BadgePercent className="size-4" />}>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <L label="Credit score" hint="Prices every lender instantly"><Input inputMode="numeric" value={form.creditApp.creditScore} onChange={(e) => set('creditApp', 'creditScore', e.target.value.replace(/\D/g, '').slice(0, 3))} /></L>
                    <G label="Where it came from">
                      <Chips value={form.creditApp.creditScoreSource as 'bureau'} onChange={(v) => set('creditApp', 'creditScoreSource', v)} options={[{ value: 'self_reported', label: 'Customer said' }, { value: 'bureau', label: 'Bureau pull' }, { value: 'lender', label: 'Lender' }]} />
                    </G>
                    <L label="Social Security number" hint={deal?.creditApp.ssnMasked ? `On file: ${deal.creditApp.ssnMasked} — type to replace` : 'Only F&I and managers can reveal it'} className="sm:col-span-2">
                      <div className="relative">
                        <Input
                          type={showSsn ? 'text' : 'password'}
                          inputMode="numeric"
                          autoComplete="off"
                          value={form.creditApp.ssn}
                          onChange={(e) => set('creditApp', 'ssn', e.target.value.replace(/[^\d-]/g, '').slice(0, 11))}
                          placeholder={deal?.creditApp.ssnMasked || '•••-••-••••'}
                          className="pr-10 font-mono"
                        />
                        <button type="button" onClick={() => setShowSsn((v) => !v)} className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground" aria-label={showSsn ? 'Hide' : 'Show'}>
                          {showSsn ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                        </button>
                      </div>
                    </L>
                  </div>
                  <div className={cn('mt-4 rounded-xl border p-4', form.creditApp.consentGranted ? 'border-emerald-500/30 bg-emerald-500/5' : 'border-amber-500/30 bg-amber-500/5')}>
                    <Checkbox checked={form.creditApp.consentGranted} onChange={(v) => set('creditApp', 'consentGranted', v)} label={<><b>The customer authorized a credit check.</b> <span className="text-muted-foreground">{boot?.consentText}</span></>} />
                  </div>
                  <p className="mt-3 flex items-center gap-1.5 text-xs text-muted-foreground"><Info className="size-3.5" /> With Experian the customer can rate-shop without it affecting their credit.</p>
                </Group>
              </>
            )}

            {step === 4 && (
              <>
                <StepTitle n={5} title="Documents" sub="Photos or PDFs of the signed worksheet, credit app, license and proof of income." />
                {deal ? <DocumentsPanel dealId={deal.id} documents={deal.documents} canUpload canDelete onChange={setDeal} cash={cash} /> : <div className="text-sm text-muted-foreground">Save the buyer first.</div>}
              </>
            )}

            {step === 5 && (
              <>
                <StepTitle n={6} title="Review & submit" sub="Check everything once. Click Edit on any box to fix it." />
                <div className="grid gap-3 sm:grid-cols-2">
                  <Summary title="Deal sheet & buyer" onEdit={() => go(0)} lines={[
                    [form.customer.firstName, form.customer.lastName].filter(Boolean).join(' '),
                    [form.customer.phone, form.customer.email].filter(Boolean).join(' · '),
                    form.coBuyer.present ? `Co-signer: ${[form.coBuyer.firstName, form.coBuyer.lastName].filter(Boolean).join(' ')}` : 'No co-signer',
                    [form.worksheet.salesRepName && `Rep ${form.worksheet.salesRepName}`, form.worksheet.leadSource].filter(Boolean).join(' · '),
                  ]} />
                  <Summary title="Vehicles" onEdit={() => go(1)} lines={[
                    [form.vehicle.year, form.vehicle.make, form.vehicle.model, form.vehicle.trim, form.vehicle.color && `· ${form.vehicle.color}`].filter(Boolean).join(' '),
                    [form.vehicle.vin, form.vehicle.mileage && `${Number(form.vehicle.mileage).toLocaleString()} mi`].filter(Boolean).join(' · '),
                    form.tradeIn.present ? `Trade: ${[form.tradeIn.year, form.tradeIn.make, form.tradeIn.model].filter(Boolean).join(' ')}` : 'No trade-in',
                  ]} />
                  {!cash && <Summary title="Four Square" onEdit={() => go(2)} lines={[
                    `Price ${money(price)} · Down ${money(toNum(form.fourSquare.downPayment) || 0)}`,
                    form.tradeIn.present ? `Trade ${money(toNum(form.tradeIn.allowance))} − payoff ${money(toNum(form.tradeIn.payoff))}` : '',
                    `Wants ${form.fourSquare.desiredPayment ? `${money(toNum(form.fourSquare.desiredPayment))}/mo` : '—'} · ${form.fourSquare.desiredTerm} mo`,
                    form.worksheet.deliveryToday ? 'Taking delivery today' : '',
                  ]} />}
                  {cash ? (
                    <Summary title="Cash deal" onEdit={() => go(1)} lines={[
                      `Price ${money(price)} · tax ${money(est.tax)} · balance due ${money(est.amount)}`,
                      form.tradeIn.present ? `Trade ${money(toNum(form.tradeIn.allowance))} − payoff ${money(toNum(form.tradeIn.payoff))}` : '',
                      form.fourSquare.downPaymentMethod ? `Paying by ${form.fourSquare.downPaymentMethod.replace(/_/g, ' ')}` : 'Payment method not set',
                      form.fourSquare.downPaymentWhen ? `Available ${form.fourSquare.downPaymentWhen}` : '',
                    ]} />
                  ) : (
                  <Summary title="Credit" onEdit={() => go(3)} lines={[
                    `Income ${money(income)}/mo${form.creditApp.creditScore ? ` · score ${form.creditApp.creditScore}` : ''}`,
                    form.creditApp.employer,
                    form.creditApp.consentGranted ? 'Credit authorized' : 'Credit NOT authorized',
                  ]} />
                  )}
                </div>
                <div className="rounded-xl border border-border p-4">
                  <Kicker className="mb-2">Before you submit</Kicker>
                  <ul className="grid gap-1.5 sm:grid-cols-2">
                    {requirements.map((i) => (
                      <li key={i.label}>
                        <button type="button" onClick={() => !i.ok && go(i.step)} className={cn('flex items-center gap-2 text-left text-sm', i.ok ? 'text-foreground' : 'text-amber-700 hover:underline dark:text-amber-300')}>
                          {i.ok ? <CheckCircle2 className="size-4 shrink-0 text-emerald-500" /> : <CircleAlert className="size-4 shrink-0" />}
                          {i.label}
                          {!i.ok && <span className="text-xs opacity-70">→ step {i.step + 1}</span>}
                        </button>
                      </li>
                    ))}
                  </ul>
                  <MissingChecklist deal={laterGaps} className="mt-3" />
                </div>
              </>
            )}
          </div>

          {/* bottom nav: always a way back */}
          <div className="sticky bottom-0 z-10 flex items-center justify-between gap-2 border-t border-border bg-background/90 px-4 py-3 backdrop-blur sm:px-6">
            {prev ? (
              <Button variant="outline" onClick={() => go(prevIdx)} icon={<ArrowLeft className="size-4" />}>
                <span className="sm:hidden">Back</span>
                <span className="hidden sm:inline">Back to {prev.label}</span>
              </Button>
            ) : (
              <span />
            )}
            {next ? (
              <Button onClick={() => go(nextIdx)} loading={saving}>
                <span className="hidden sm:inline">{deal ? 'Save & go to' : 'Continue to'} {next.label}</span>
                <span className="sm:hidden">Next: {next.label}</span>
                <ArrowRight className="size-4" />
              </Button>
            ) : editingSubmitted ? (
              <Button onClick={async () => { const d = await save(); if (d) router.push(`/crm/deal-desk/${d.id}`); }} loading={saving} icon={<Check className="size-4" />}>
                Save changes
              </Button>
            ) : (
              <Button onClick={submit} loading={submitting || saving} disabled={!ready} icon={<Send className="size-4" />}>
                Submit to Deal Desk
              </Button>
            )}
          </div>
        </Card>

        {/* side panel */}
        <aside className="space-y-4 lg:sticky lg:top-4 lg:self-start">
          {liveEstimate && (
          <Card className="overflow-hidden">
            <div className="relative p-4">
              <div aria-hidden className="absolute -right-10 -top-10 size-32 rounded-full bg-primary/15 blur-2xl" />
              <Kicker>{cash ? 'Balance due' : 'Estimated payment'}</Kicker>
              <div className="mt-1 text-3xl font-bold tabular-nums">
                {price ? money(cash ? est.amount : est.payment) : '—'}
                {!cash && <span className="text-sm font-medium text-muted-foreground">/mo</span>}
              </div>
              <div className="text-xs text-muted-foreground">
                {!price ? 'Add the price to see the numbers' : cash ? 'Cash deal — no financing' : best ? `${best.rate}% for ${best.term} mo · ${best.name}` : `at 7.99% for ${term} mo (placeholder until a score is entered)`}
              </div>
              {price ? (
                <dl className="mt-3 space-y-1 border-t border-dashed border-border pt-3 text-sm">
                  <Row k="Price + fees" v={money((price || 0) + (toNum(form.fourSquare.docFee) || 0) + (toNum(form.fourSquare.otherFees) || 0))} />
                  <Row k="+ Sales tax" v={money(est.tax)} />
                  {(toNum(form.fourSquare.backendProducts) || 0) > 0 && <Row k="+ Products" v={money(toNum(form.fourSquare.backendProducts))} />}
                  {(toNum(form.fourSquare.downPayment) || 0) > 0 && <Row k="− Down" v={money(toNum(form.fourSquare.downPayment))} />}
                  {form.tradeIn.present && <Row k={est.netTrade < 0 ? '+ Negative equity' : '− Trade equity'} v={money(Math.abs(est.netTrade))} />}
                  <Row k={cash ? '= Balance due' : '= Amount financed'} v={money(est.amount)} strong />
                  {!cash && <Row k="LTV" v={book ? `${Math.round((est.amount / book) * 1000) / 10}%` : 'add book value'} />}
                </dl>
              ) : null}
            </div>
          </Card>

          )}

          {liveEstimate && !cash && <LenderPreview quote={quote} loading={quoting} hasScore={!!toNum(form.creditApp.creditScore)} hasPrice={!!price} onAddScore={() => go(3)} />}

          <Card className="p-4">
            <div className="flex items-center justify-between">
              <Kicker>Ready to submit</Kicker>
              <span className="font-mono text-xs tabular-nums text-muted-foreground">{requirements.filter((i) => i.ok).length}/{requirements.length}</span>
            </div>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
              <div className="h-full rounded-full bg-primary transition-all duration-500" style={{ width: `${(requirements.filter((i) => i.ok).length / requirements.length) * 100}%` }} />
            </div>
            <ul className="mt-3 space-y-1">
              {requirements.map((i) => (
                <li key={i.label}>
                  <button type="button" onClick={() => !i.ok && canJump(i.step) && go(i.step)} className={cn('flex w-full items-center gap-2 rounded-md px-1 py-0.5 text-left text-xs', i.ok ? 'text-muted-foreground line-through decoration-muted-foreground/40' : 'text-foreground hover:bg-muted')}>
                    {i.ok ? <CheckCircle2 className="size-3.5 shrink-0 text-emerald-500" /> : <span className="size-3.5 shrink-0 rounded-full border border-border" />}
                    <span className="flex-1">{i.label}</span>
                    {!i.ok && <Pencil className="size-3 opacity-50" />}
                  </button>
                </li>
              ))}
            </ul>
            <MissingChecklist deal={laterGaps} className="mt-3" />
          </Card>
        </aside>
      </div>
    </div>
  );
}

/* ───────────────────────── pieces ───────────────────────── */

function StepTitle({ n, title, sub, right }: { n: number; title: string; sub: string; right?: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div>
        <div className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">Step {n} of 6</div>
        <h2 className="mt-0.5 text-xl font-bold tracking-tight">{title}</h2>
        <p className="text-sm text-muted-foreground">{sub}</p>
      </div>
      {right}
    </div>
  );
}

function Group({ title, icon, aside, muted, children }: { title: string; icon?: React.ReactNode; aside?: React.ReactNode; muted?: boolean; children: React.ReactNode }) {
  return (
    <section className={cn('rounded-2xl border p-4 sm:p-5', muted ? 'border-dashed border-border bg-muted/20' : 'border-border bg-card')}>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h3 className="flex items-center gap-2 text-sm font-semibold">
          <span className="grid size-7 place-items-center rounded-lg bg-primary/10 text-primary">{icon}</span>
          {title}
        </h3>
        {aside}
      </div>
      {children}
    </section>
  );
}

/** Text-input field (a <label>, so clicking the label focuses the input). */
function L({ label, hint, children, className, required }: { label: string; hint?: string; children: React.ReactNode; className?: string; required?: boolean }) {
  return (
    <label className={cn('flex min-w-0 flex-col gap-1.5', className)}>
      <span className="text-xs font-medium text-foreground/80">
        {label}
        {required && <span className="ml-0.5 text-rose-500">*</span>}
      </span>
      {children}
      {hint && <span className="text-[11px] text-muted-foreground">{hint}</span>}
    </label>
  );
}

/** Button-group field (a <div> — a <label> would click the first button). */
function G({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn('flex min-w-0 flex-col gap-1.5', className)}>
      <span className="text-xs font-medium text-foreground/80">{label}</span>
      {children}
    </div>
  );
}

function PersonFields({ value, onChange, required, extra }: { value: { firstName: string; lastName: string; phone: string; email: string } & Addr; onChange: (k: string, v: string) => void; required?: boolean; extra?: React.ReactNode }) {
  return (
    <div className="grid gap-4 sm:grid-cols-6">
      <L label="First name" required={required} className="sm:col-span-3"><Input value={value.firstName} onChange={(e) => onChange('firstName', e.target.value)} autoComplete="off" /></L>
      <L label="Last name" required={required} className="sm:col-span-3"><Input value={value.lastName} onChange={(e) => onChange('lastName', e.target.value)} autoComplete="off" /></L>
      <L label="Phone" hint={required ? 'Required if there’s no email' : undefined} className="sm:col-span-3"><Input type="tel" inputMode="tel" value={value.phone} onChange={(e) => onChange('phone', e.target.value)} placeholder="(801) 555-0123" /></L>
      <L label="Email" hint={required ? 'Required if there’s no phone' : undefined} className="sm:col-span-3"><Input type="email" value={value.email} onChange={(e) => onChange('email', e.target.value)} /></L>
      <L label="Address" className="sm:col-span-6"><Input value={value.street} onChange={(e) => onChange('street', e.target.value)} /></L>
      <L label="City" className="sm:col-span-3"><Input value={value.city} onChange={(e) => onChange('city', e.target.value)} /></L>
      <L label="ST" className="sm:col-span-1"><Input value={value.state} onChange={(e) => onChange('state', e.target.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 2))} placeholder="UT" /></L>
      <L label="ZIP" className="sm:col-span-2"><Input inputMode="numeric" value={value.zip} onChange={(e) => onChange('zip', e.target.value.replace(/[^\d-]/g, '').slice(0, 10))} /></L>
      {extra && <div className="sm:col-span-3">{extra}</div>}
    </div>
  );
}

function Quadrant({ n, title, icon, big, children }: { n: number; title: string; icon: React.ReactNode; big: React.ReactNode; children: React.ReactNode }) {
  const tones = ['from-sky-500/15', 'from-violet-500/15', 'from-emerald-500/15', 'from-amber-500/15'];
  return (
    <section className="relative overflow-hidden rounded-2xl border border-border bg-card">
      <div className={cn('flex items-center justify-between gap-3 bg-linear-to-r to-transparent px-4 py-3', tones[n - 1])}>
        <div className="flex items-center gap-2">
          <span className="grid size-6 place-items-center rounded-md bg-background font-mono text-[11px] font-bold shadow-sm">{n}</span>
          <span className="flex items-center gap-1.5 text-sm font-semibold">{icon}{title}</span>
        </div>
        <span className="truncate text-lg font-bold tabular-nums">{big}</span>
      </div>
      <div className="p-4">{children}</div>
    </section>
  );
}

function PaymentGuide({ guide, term }: { guide: RateGuide | null; term: number }) {
  const [t, setT] = React.useState<number>(guide?.terms.includes(term) ? term : 72);
  React.useEffect(() => {
    if (guide?.terms.includes(term)) setT(term);
  }, [term, guide]);
  if (!guide) return <Skeleton className="h-44" />;
  const ti = guide.terms.indexOf(t);
  return (
    <section className="rounded-2xl border border-border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-semibold"><Sparkles className="size-4 text-primary" /> Payment guide</h3>
          <p className="text-[11px] text-muted-foreground">From your lenders’ current rates · {guide.assumptions}</p>
        </div>
        <div className="inline-flex rounded-lg border border-border bg-muted/50 p-0.5">
          {guide.terms.map((x) => (
            <button key={x} type="button" onClick={() => setT(x)} className={cn('h-7 rounded-md px-2.5 text-xs font-medium', x === t ? 'bg-background shadow-sm ring-1 ring-border' : 'text-muted-foreground')}>
              {x} mo
            </button>
          ))}
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[480px] text-sm">
          <thead>
            <tr className="text-left text-[11px] text-muted-foreground">
              <th className="px-4 py-2 font-medium">Credit</th>
              {guide.amounts.map((a) => <th key={a} className="px-3 py-2 text-right font-medium">{money(a)}</th>)}
            </tr>
          </thead>
          <tbody>
            {guide.bands.map((b) => (
              <tr key={b.key} className="border-t border-border/60">
                <td className="px-4 py-2.5">
                  <div className="font-medium">{b.label}</div>
                  <div className="text-[11px] text-muted-foreground">{b.range}</div>
                </td>
                {b.cells.map((row, i) => {
                  const c = row[ti];
                  return (
                    <td key={i} className="px-3 py-2.5 text-right tabular-nums" title={c?.lender ? `${c.lender} at ${c.rate}%` : 'No lender at this term'}>
                      {c ? (
                        <>
                          <div className="font-semibold">{money(c.payment)}</div>
                          <div className="text-[11px] text-muted-foreground">{c.rate}%</div>
                        </>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="flex items-center gap-1.5 border-t border-border px-4 py-2.5 text-xs text-muted-foreground">
        <Info className="size-3.5 shrink-0" /> With Experian you are able to rate shop without it affecting credit.
      </p>
    </section>
  );
}

function LenderPreview({ quote, loading, hasScore, hasPrice, onAddScore }: { quote: QuoteResult | null; loading: boolean; hasScore: boolean; hasPrice: boolean; onAddScore: () => void }) {
  return (
    <Card className="p-4">
      <div className="flex items-center justify-between">
        <Kicker>Likely lenders</Kicker>
        {quote && <span className="text-[11px] text-muted-foreground">{quote.fitCount} of {quote.total} fit</span>}
      </div>
      {!hasPrice ? (
        <p className="mt-2 text-xs text-muted-foreground">Add the price and a credit score to see which lenders would take this deal.</p>
      ) : !hasScore ? (
        <div className="mt-2 text-xs text-muted-foreground">
          Needs a credit score.{' '}
          <button type="button" onClick={onAddScore} className="font-medium text-primary hover:underline">Add it →</button>
        </div>
      ) : loading && !quote ? (
        <div className="mt-3 space-y-2"><Skeleton className="h-10" /><Skeleton className="h-10" /></div>
      ) : quote && quote.matches.length ? (
        <ul className={cn('mt-3 space-y-2 transition-opacity', loading && 'opacity-60')}>
          {quote.matches.slice(0, 4).map((m, i) => (
            <li key={m.name} className={cn('rounded-lg border px-3 py-2', i === 0 ? 'border-primary/40 bg-primary/5' : 'border-border')}>
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-sm font-medium">{m.name}</span>
                <span className="shrink-0 text-sm font-bold tabular-nums">{m.rate}%</span>
              </div>
              <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                <span className="truncate">{m.tierLabel}{m.estimateOnly ? ' · as low as' : ''}</span>
                <span className="shrink-0 tabular-nums">{money(m.payment)}/mo · {m.term} mo</span>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <div className="mt-2 space-y-1 text-xs text-muted-foreground">
          <p>No lender fits as entered.</p>
          {quote?.topReasons?.map((r) => <p key={r}>• {r}</p>)}
        </div>
      )}
    </Card>
  );
}

function Row({ k, v, strong }: { k: string; v: string; strong?: boolean }) {
  return (
    <div className={cn('flex items-center justify-between gap-2', strong && 'border-t border-border pt-1 font-semibold')}>
      <dt className={strong ? '' : 'text-muted-foreground'}>{k}</dt>
      <dd className="tabular-nums">{v}</dd>
    </div>
  );
}

function Summary({ title, lines, onEdit }: { title: string; lines: (string | undefined | false)[]; onEdit: () => void }) {
  return (
    <div className="rounded-xl border border-border p-3">
      <div className="flex items-center justify-between">
        <Kicker>{title}</Kicker>
        <button type="button" onClick={onEdit} className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium text-primary hover:bg-primary/10">
          <Pencil className="size-3" /> Edit
        </button>
      </div>
      {lines.filter(Boolean).map((l, i) => (
        <div key={i} className={cn('truncate text-sm', i > 0 && 'text-muted-foreground')}>{l}</div>
      ))}
    </div>
  );
}

/** Time as years + months, stored as total months (what lenders and the API use). */
function YearsMonths({ value, onChange }: { value: string; onChange: (months: string) => void }) {
  const total = toNum(value);
  const y = total != null ? Math.floor(total / 12) : undefined;
  const m = total != null ? total % 12 : undefined;
  const put = (yy?: number, mm?: number) => {
    if (yy == null && mm == null) return onChange('');
    onChange(String((yy || 0) * 12 + Math.min(11, mm || 0)));
  };
  const num = (v: string) => (v === '' ? undefined : Math.max(0, Math.floor(Number(v.replace(/\D/g, '')) || 0)));
  return (
    <div className="grid grid-cols-2 gap-2">
      <Input inputMode="numeric" value={y ?? ''} onChange={(e) => put(num(e.target.value), m)} suffix="yrs" aria-label="Years" placeholder="0" />
      <Input inputMode="numeric" value={m ?? ''} onChange={(e) => put(y, num(e.target.value))} suffix="mos" aria-label="Months" placeholder="0" />
    </div>
  );
}
