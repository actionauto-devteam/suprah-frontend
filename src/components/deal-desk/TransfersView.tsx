'use client';

/**
 * Vehicle Transfers — the lot's "order line".
 *
 *   Reps:        Request a vehicle (last 6 of VIN or stock #, where the keys are, which store).
 *   Lot techs:   "Up next Orem / Up next Lehi" pulls the top request; Done stops the clock.
 *   Managers:    move requests up/down, mark urgent, hand one to a tech, cancel, coach from stats.
 *
 * Fast-food style: in-progress orders on top (longest running first), then the line
 * (urgent first, then oldest). Every row shows who asked, for where, when, who's on it,
 * and a live clock.
 */
import * as React from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import {
  Car, KeyRound, MapPin, Plus, Settings2, WifiOff, ChevronUp, ChevronDown, Zap, X, Check, Undo2, Hand, Timer, Hourglass,
  Truck, ListOrdered, BarChart3, UserPlus, ChevronsUp, Users, Trash2, Search, Bell, Inbox, Loader2, CircleCheck,
  History, MessageSquare, Pin, PinOff, AlertTriangle, StickyNote, Megaphone, Pencil, Send,
} from 'lucide-react';
import { Linkify } from './Linkify';
import { Button, Modal, Input, Textarea, Select, Switch, Avatar, LiveDot, Skeleton, ErrorBanner, Segmented } from './ui';
import { useNow, useSocketConnected, useDealDeskEvents, toast } from '@/lib/deal-desk/hooks';
import { cn, timeAgo } from '@/lib/deal-desk/format';
import {
  transfersApi, useTransferBoard, clockFor, clockTone, mmss, requestDraft,
  type Transfer, type TransferBoard, type TransferStats, type TransferSettings, type TransferNote, type TransferNoteKind,
} from '@/lib/deal-desk/transfers';

/* glass surface — same look as the Deal Queue */
const glass =
  'relative rounded-2xl border border-black/[0.07] bg-card/70 shadow-[0_1px_0_0_rgba(255,255,255,0.5)_inset,0_10px_30px_-14px_rgba(15,23,42,0.25)] backdrop-blur-xl supports-[backdrop-filter]:bg-card/55 dark:border-white/[0.08] dark:shadow-[0_1px_0_0_rgba(255,255,255,0.06)_inset,0_12px_32px_-12px_rgba(0,0,0,0.6)] dark:supports-[backdrop-filter]:bg-card/40';

const TONE_TEXT = { ok: 'text-emerald-600 dark:text-emerald-400', warn: 'text-amber-600 dark:text-amber-400', late: 'text-rose-600 dark:text-rose-400' } as const;
const TONE_BAR = { ok: 'before:bg-emerald-500', warn: 'before:bg-amber-500', late: 'before:bg-rose-500' } as const;
const LOC_KEY = 'transfers:location:v1';
const DEFAULT_LOTS = ['Orem', 'Lehi', 'Orem Overflow', 'Lehi Overflow/Ranch'];
const REQ_LOC_KEY = 'transfers:request-location:v1';

const clockTime = (iso?: string | null) => (iso ? new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '—');
const store = {
  get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
};

async function run<T>(p: Promise<T>, okMsg?: string): Promise<T | null> {
  try {
    const r = await p;
    if (okMsg) toast({ title: okMsg, tone: 'success' }, 3000);
    return r;
  } catch (e: any) {
    toast({ title: 'That didn’t work', body: e.message, tone: 'error' }, 7000);
    return null;
  }
}

/* ───────────────────────── page ───────────────────────── */

export function TransfersView() {
  const { board, error, reload, apply, applyNote, flash } = useTransferBoard();
  const connected = useSocketConnected();
  const params = useSearchParams();
  const router = useRouter();
  const [loc, setLocState] = React.useState<string>('all');
  const [tab, setTab] = React.useState<'line' | 'coaching'>('line');
  const [requestOpen, setRequestOpen] = React.useState(false);
  const [prefill, setPrefill] = React.useState<{ ref?: string; label?: string; dealId?: string } | null>(null);
  const [settingsOpen, setSettingsOpen] = React.useState(false);
  const [draftRef, setDraftRef] = React.useState<string | null>(null);
  const autoOpened = React.useRef(false);

  // Came back after leaving to look something up? Bring the half-done request back.
  React.useEffect(() => {
    if (!board || autoOpened.current) return;
    autoOpened.current = true;
    if (params.get('request')) return;
    const d = requestDraft.load();
    if (!d) return;
    setDraftRef(d.ref || 'your request');
    if (Date.now() - d.savedAt < 30 * 60_000) setRequestOpen(true);
  }, [board, params]);
  const closeRequest = () => {
    setRequestOpen(false);
    const d = requestDraft.load();
    setDraftRef(d ? d.ref || 'your request' : null);
  };

  React.useEffect(() => {
    const saved = store.get(LOC_KEY);
    if (saved) setLocState(saved);
  }, []);
  const setLoc = (v: string) => {
    setLocState(v);
    store.set(LOC_KEY, v);
  };

  // deep link from a deal: /crm/transfers?request=1&ref=L2288&label=2021 Toyota Tacoma&deal=<id>
  React.useEffect(() => {
    if (params.get('request')) {
      setPrefill({ ref: params.get('ref') || undefined, label: params.get('label') || undefined, dealId: params.get('deal') || undefined });
      setRequestOpen(true);
      router.replace('/crm/transfers');
    }
  }, [params, router]);

  const roles = board?.roles;
  const canCoach = !!(roles?.isManager || roles?.isTech);
  const locations = board?.locations || [];
  const validLoc = loc === 'all' || locations.some((l) => l.key === loc) ? loc : 'all';
  const shown = (board?.active || []).filter((t) => validLoc === 'all' || t.locationKey === validLoc);
  const myActive = board?.active.find((t) => t.status === 'in_progress' && t.tech?.id === board.actor.id) || null;

  return (
    <div className="relative isolate mx-auto w-full max-w-[1480px] px-3 pb-24 sm:px-6">
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[560px] overflow-hidden">
        <div className="absolute -left-40 top-10 size-[28rem] rounded-full bg-primary/15 blur-[100px]" />
        <div className="absolute -right-20 top-24 size-[24rem] rounded-full bg-amber-500/10 blur-[110px]" />
      </div>

      {/* ── hero ── */}
      <header className={cn(glass, 'mt-4 overflow-hidden p-5 sm:mt-6 sm:p-7')}>
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,color-mix(in_oklab,var(--primary)_9%,transparent)_1px,transparent_1px),linear-gradient(to_bottom,color-mix(in_oklab,var(--primary)_9%,transparent)_1px,transparent_1px)] bg-size-[32px_32px] [mask-image:radial-gradient(ellipse_at_top_right,black_10%,transparent_70%)]" />
        <div aria-hidden className="pointer-events-none absolute -right-24 -top-32 size-96 rounded-full bg-primary/25 blur-3xl" />
        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/30 bg-primary/10 px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-primary">Lot · Transfer line</span>
              <span className={cn('inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium', connected ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300' : 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300')}>
                {connected ? <LiveDot className="text-emerald-500" /> : <WifiOff className="size-3" />}
                {connected ? 'Live' : 'Reconnecting…'}
              </span>
              {roles?.isTech && <span className="rounded-full border border-sky-500/30 bg-sky-500/10 px-2.5 py-1 text-[11px] font-medium text-sky-700 dark:text-sky-300">You’re a lot tech</span>}
            </div>
            <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">Vehicle Transfers</h1>
            <p className="mt-1.5 max-w-xl text-sm text-muted-foreground">Request a car and it goes straight into line. A lot tech takes the next one, you get a heads-up, and the clock tracks every handoff.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {canCoach && (
              <div className="flex h-10 items-center gap-0.5 rounded-xl border border-white/10 bg-background/40 p-0.5 backdrop-blur dark:border-white/[0.08]">
                {([
                  { v: 'line', label: 'Line', icon: ListOrdered },
                  { v: 'coaching', label: 'Coaching', icon: BarChart3 },
                ] as const).map(({ v, label, icon: Icon }) => (
                  <button key={v} type="button" onClick={() => setTab(v)} aria-pressed={tab === v} className={cn('inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-medium transition', tab === v ? 'bg-foreground/10 text-foreground' : 'text-muted-foreground hover:text-foreground')}>
                    <Icon className="size-4" /> {label}
                  </button>
                ))}
              </div>
            )}
            {roles?.isManager && (
              <Button variant="outline" className="h-10 border-white/10 bg-background/40 backdrop-blur" icon={<Settings2 className="size-4" />} onClick={() => setSettingsOpen(true)} aria-label="Transfer settings">
                <span className="hidden sm:inline">Settings</span>
              </Button>
            )}
            <Button className="h-10 px-5 shadow-lg shadow-primary/30 max-sm:flex-1" icon={draftRef ? <History className="size-4" /> : <Plus className="size-4" />} onClick={() => { setPrefill(null); setRequestOpen(true); }} disabled={!board}>
              {draftRef ? `Finish request${draftRef !== 'your request' ? ` · ${draftRef}` : ''}` : 'Request a vehicle'}
            </Button>
          </div>
        </div>
      </header>

      {error && <div className="mt-4"><ErrorBanner message={error} onRetry={reload} /></div>}

      {!board ? (
        <div className="mt-5 grid gap-3">
          <Skeleton className="h-28 rounded-2xl" />
          <Skeleton className="h-80 rounded-2xl" />
        </div>
      ) : tab === 'coaching' && canCoach ? (
        <Coaching board={board} />
      ) : (
        <>
          {(roles?.isTech || roles?.isManager) ? (
            <TechConsole board={board} myActive={myActive} apply={apply} techOnly={!!roles?.isTech} />
          ) : (
            <p className="mt-3 px-1 text-xs text-muted-foreground">
              Lot tech and not seeing <b>Up next</b>? Ask a manager to add <b>{board.actor.name}</b> under Transfer settings → Lot techs.
            </p>
          )}
          <LineStats board={board} />
          <NotesBoard board={board} applyNote={applyNote} location={validLoc} />

          <div className="sticky top-2 z-30 mt-5">
            <div className={cn(glass, 'flex flex-col gap-2 p-2 sm:flex-row sm:items-center sm:justify-between')}>
              <div className="-mx-0.5 flex items-center gap-1 overflow-x-auto px-0.5 [scrollbar-width:none]">
                {[{ key: 'all', name: 'All stores' }, ...locations].map((l) => {
                  const n = board.active.filter((t) => l.key === 'all' || t.locationKey === l.key).length;
                  return (
                    <button key={l.key} type="button" onClick={() => setLoc(l.key)} aria-pressed={validLoc === l.key} className={cn('inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl px-3 text-sm font-medium transition', validLoc === l.key ? 'bg-foreground/10 text-foreground' : 'text-muted-foreground hover:bg-foreground/5 hover:text-foreground')}>
                      {l.key !== 'all' && <MapPin className="size-3.5 opacity-60" />}
                      {l.name}
                      <span className={cn('rounded-full px-1.5 font-mono text-[11px] tabular-nums', validLoc === l.key ? 'bg-primary text-primary-foreground' : 'bg-foreground/[0.06]')}>{n}</span>
                    </button>
                  );
                })}
              </div>
              <div className="flex items-center gap-3 px-2 text-[11px] text-muted-foreground">
                <span className="inline-flex items-center gap-1"><span className="size-2 rounded-full bg-emerald-500" />Under target</span>
                <span className="inline-flex items-center gap-1"><span className="size-2 rounded-full bg-amber-500" />Over</span>
                <span className="inline-flex items-center gap-1"><span className="size-2 rounded-full bg-rose-500" />2× over</span>
              </div>
            </div>
          </div>

          <OrderLine board={board} items={shown} flash={flash} apply={apply} />
          <Finished board={board} location={validLoc} />
        </>
      )}

      {board && (
        <RequestModal
          open={requestOpen}
          onClose={closeRequest}
          board={board}
          prefill={prefill}
          defaultLocation={validLoc !== 'all' ? validLoc : undefined}
          onDone={(t) => apply(t)}
        />
      )}
      {board && roles?.isManager && <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} board={board} onSaved={reload} />}
    </div>
  );
}

/* ───────────────────────── lot tech console ───────────────────────── */

function TechConsole({ board, myActive, apply, techOnly }: { board: TransferBoard; myActive: Transfer | null; apply: (t: Transfer) => void; techOnly: boolean }) {
  const now = useNow();
  const [busy, setBusy] = React.useState<string | null>(null);
  const [releaseOpen, setReleaseOpen] = React.useState(false);
  const target = board.settings.targetTransferMinutes;

  const pull = async (key: string, name: string) => {
    setBusy(key);
    const r = await run(transfersApi.upNext(key));
    setBusy(null);
    if (!r) return;
    if (!r.transfer) {
      toast({ title: `Nothing waiting for ${name}` }, 3000);
      return;
    }
    apply(r.transfer);
    toast({ title: `You’re on #${r.transfer.number} — ${r.transfer.vehicleRef}`, body: `Keys: ${r.transfer.keySource} · to ${r.transfer.locationName}`, tone: 'success' }, 6000);
  };

  if (myActive) {
    const c = clockFor(myActive, now);
    const tone = clockTone(c.ms, target);
    return (
      <section className={cn(glass, 'mt-4 overflow-hidden p-4 sm:p-5')} aria-label="Your current transfer">
        <div aria-hidden className={cn('pointer-events-none absolute -left-16 -top-16 size-56 rounded-full blur-3xl', tone === 'ok' ? 'bg-emerald-500/20' : tone === 'warn' ? 'bg-amber-500/20' : 'bg-rose-500/20')} />
        <div className="relative flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="flex min-w-0 items-center gap-4">
            <div className="grid size-14 shrink-0 place-items-center rounded-2xl bg-primary/15 text-primary"><Truck className="size-7" /></div>
            <div className="min-w-0">
              <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">You’re on #{myActive.number}</div>
              <div className="mt-0.5 flex flex-wrap items-baseline gap-x-2 text-2xl font-bold tracking-tight">
                <span className="font-mono">{myActive.vehicleRef}</span>
                <span className="text-base font-medium text-muted-foreground">→ {myActive.locationName}</span>
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
                {myActive.vehicleLot && <span className="inline-flex items-center gap-1 font-semibold text-foreground"><MapPin className="size-3.5" />Car at {myActive.vehicleLot}</span>}
                <span className="inline-flex items-center gap-1"><KeyRound className="size-3.5" />{myActive.keySource}</span>
                {myActive.vehicleLabel && <span className="inline-flex items-center gap-1"><Car className="size-3.5" />{myActive.vehicleLabel}</span>}
                <span>for {myActive.requestedBy?.name || '—'}</span>
              </div>
              {myActive.notes && <p className="mt-1.5 rounded-lg bg-foreground/[0.04] px-2.5 py-1.5 text-sm"><Linkify text={myActive.notes} linkClassName="text-primary" /></p>}
            </div>
          </div>
          <div className="flex items-center gap-3 md:shrink-0">
            <div className="text-right">
              <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">Transfer time</div>
              <div className={cn('font-mono text-3xl font-bold tabular-nums', TONE_TEXT[tone])} aria-live="off">{mmss(c.ms)}</div>
              <div className="text-[11px] text-muted-foreground">target {target} min</div>
            </div>
            <div className="flex flex-col gap-2">
              <Button variant="success" size="lg" icon={<Check className="size-5" />} loading={busy === 'done'} onClick={async () => { setBusy('done'); const r = await run(transfersApi.complete(myActive.id), `#${myActive.number} done — nice`); setBusy(null); if (r) apply(r.transfer); }}>
                Done
              </Button>
              <Button variant="outline" size="sm" icon={<Undo2 className="size-3.5" />} onClick={() => setReleaseOpen(true)}>Can’t get it</Button>
            </div>
          </div>
        </div>
        <ReasonModal
          open={releaseOpen}
          onClose={() => setReleaseOpen(false)}
          title={`Put #${myActive.number} back in line?`}
          description="It keeps its place, and the rep gets a heads-up."
          confirm="Put back"
          chips={['No keys at kiosk', 'Dead battery', 'Can’t find it on the lot', 'Blocked in', 'Needs service first']}
          onConfirm={async (note) => { const r = await run(transfersApi.release(myActive.id, note), 'Back in line'); if (r) apply(r.transfer); return !!r; }}
        />
      </section>
    );
  }

  const tiles = board.locations.map((l) => {
    const waiting = board.active.filter((t) => t.status === 'waiting' && t.locationKey === l.key);
    const oldest = waiting.reduce((m, t) => Math.max(m, now - new Date(t.requestedAt).getTime()), 0);
    return { ...l, count: waiting.length, oldest, urgent: waiting.some((t) => t.urgent) };
  });

  return (
    <section className="mt-4" aria-label="Up next">
      <div className={cn('grid gap-3', tiles.length >= 3 ? 'sm:grid-cols-3' : tiles.length === 2 ? 'sm:grid-cols-2' : '')}>
        {tiles.map((l) => {
          const tone = l.count ? clockTone(l.oldest, board.settings.targetWaitMinutes) : 'ok';
          return (
            <button
              key={l.key}
              type="button"
              disabled={!l.count || !!busy}
              onClick={() => pull(l.key, l.name)}
              className={cn(
                glass,
                'group flex items-center justify-between gap-4 p-4 text-left transition sm:p-5',
                l.count ? 'hover:-translate-y-0.5 hover:border-primary/50 hover:shadow-primary/20 active:translate-y-0' : 'cursor-not-allowed opacity-60',
              )}
            >
              <div className="min-w-0">
                <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">Up next</div>
                <div className="mt-0.5 text-2xl font-bold tracking-tight">{l.name}</div>
                <div className="mt-1 flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
                  <span><b className="text-foreground tabular-nums">{l.count}</b> waiting</span>
                  {l.count > 0 && <span className={cn('font-mono tabular-nums', TONE_TEXT[tone])}>· oldest {mmss(l.oldest)}</span>}
                  {l.urgent && <span className="inline-flex items-center gap-0.5 rounded bg-rose-500/15 px-1.5 text-[11px] font-semibold text-rose-600 dark:text-rose-300"><Zap className="size-3" />Urgent</span>}
                </div>
              </div>
              <span className={cn('grid size-14 shrink-0 place-items-center rounded-2xl transition', l.count ? 'bg-primary text-primary-foreground shadow-lg shadow-primary/30 group-hover:scale-105' : 'bg-muted text-muted-foreground')}>
                {busy === l.key ? <Loader2 className="size-6 animate-spin" /> : <Hand className="size-6" />}
              </span>
            </button>
          );
        })}
      </div>
      {!techOnly && <p className="mt-2 px-1 text-xs text-muted-foreground">You can pull vehicles as a manager. Lot techs are picked in Settings.</p>}
    </section>
  );
}

/* ───────────────────────── notes board ─────────────────────────
 * Anyone can leave a note, a message for the lot, or a disclosure.
 * Managers pin the ones everyone needs to see.
 */

const NOTE_KINDS: { value: TransferNoteKind; label: string; icon: React.ReactNode; chip: string; card: string }[] = [
  { value: 'note', label: 'Note', icon: <StickyNote className="size-3.5" />, chip: 'bg-foreground/[0.06] text-foreground/80', card: '' },
  { value: 'message', label: 'Message', icon: <Megaphone className="size-3.5" />, chip: 'bg-sky-500/15 text-sky-700 dark:text-sky-300', card: '' },
  { value: 'disclosure', label: 'Disclosure', icon: <AlertTriangle className="size-3.5" />, chip: 'bg-amber-500/15 text-amber-700 dark:text-amber-300', card: 'border-amber-500/30 bg-amber-500/[0.05]' },
];
const kindMeta = (k: TransferNoteKind) => NOTE_KINDS.find((x) => x.value === k) || NOTE_KINDS[0];

function NoteComposer({ board, transferId, onPosted, compact }: { board: TransferBoard; transferId?: string; onPosted: (n: TransferNote) => void; compact?: boolean }) {
  const [body, setBody] = React.useState('');
  const [kind, setKind] = React.useState<TransferNoteKind>('note');
  const [loc, setLoc] = React.useState('');
  const [pin, setPin] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const post = async () => {
    const text = body.trim();
    if (!text || busy) return;
    setBusy(true);
    const r = await run(transfersApi.postNote({ body: text, kind, transferId, locationKey: loc || undefined, pinned: pin || undefined }));
    setBusy(false);
    if (!r) return;
    onPosted(r.note);
    setBody('');
    setPin(false);
  };
  return (
    <div className="rounded-xl border border-border/70 bg-background/60 p-2.5">
      <Textarea
        value={body}
        onChange={(e) => setBody(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); post(); } }}
        rows={compact ? 2 : 2}
        maxLength={2000}
        placeholder={transferId ? 'Add a note about this car — damage, where it’s parked, what the customer said…' : 'Leave a note, a message for the lot, or a disclosure everyone should see…'}
        className="border-0 bg-transparent shadow-none focus-visible:ring-0"
        aria-label="Note"
      />
      <div className="mt-1.5 flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-0.5 rounded-lg bg-muted/60 p-0.5" role="radiogroup" aria-label="Kind">
          {NOTE_KINDS.map((k) => (
            <button key={k.value} type="button" role="radio" aria-checked={kind === k.value} onClick={() => setKind(k.value)} className={cn('inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold transition', kind === k.value ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground')}>
              {k.icon}{k.label}
            </button>
          ))}
        </div>
        {!transferId && (
          <select value={loc} onChange={(e) => setLoc(e.target.value)} aria-label="Which store" className="h-8 rounded-lg border border-border bg-background px-2 text-xs">
            <option value="">All stores</option>
            {board.locations.map((l) => <option key={l.key} value={l.key}>{l.name}</option>)}
          </select>
        )}
        {!transferId && board.roles.isManager && (
          <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-muted-foreground">
            <input type="checkbox" className="size-3.5 accent-[var(--primary)]" checked={pin} onChange={(e) => setPin(e.target.checked)} />
            Pin to top
          </label>
        )}
        <Button size="sm" className="ml-auto" icon={<Send className="size-3.5" />} loading={busy} disabled={!body.trim()} onClick={post}>Post</Button>
      </div>
    </div>
  );
}

function NoteItem({ n, board, onChanged, onRemoved }: { n: TransferNote; board: TransferBoard; onChanged: (n: TransferNote) => void; onRemoved: (n: TransferNote) => void }) {
  const now = useNow();
  const [editing, setEditing] = React.useState(false);
  const [text, setText] = React.useState(n.body);
  const [busy, setBusy] = React.useState<string | null>(null);
  const [confirmDel, setConfirmDel] = React.useState(false);
  const mine = n.author?.id === board.actor.id;
  const canEdit = mine || board.roles.isManager;
  const meta = kindMeta(n.kind);
  const loc = n.locationKey ? board.settings.locations.find((l) => l.key === n.locationKey)?.name || n.locationKey : null;
  React.useEffect(() => { if (!confirmDel) return; const t = setTimeout(() => setConfirmDel(false), 4000); return () => clearTimeout(t); }, [confirmDel]);
  return (
    <li className={cn('group rounded-xl border border-border/60 bg-background/50 p-3', meta.card, n.pinned && 'ring-1 ring-primary/30')}>
      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
        <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold', meta.chip)}>{meta.icon}{meta.label}</span>
        {n.pinned && <span className="inline-flex items-center gap-0.5 rounded-full bg-primary/10 px-2 py-0.5 font-semibold text-primary"><Pin className="size-3" />Pinned</span>}
        {loc && <span className="inline-flex items-center gap-0.5 rounded-full bg-foreground/[0.05] px-2 py-0.5 font-medium"><MapPin className="size-3" />{loc}</span>}
        <span className="ml-auto inline-flex items-center gap-1 text-muted-foreground">
          <Avatar name={n.author?.name} size="xs" />
          <span className="font-medium text-foreground/80">{n.author?.name || '—'}</span>
          · <time dateTime={n.createdAt} title={new Date(n.createdAt).toLocaleString()}>{timeAgo(n.createdAt, now)}</time>
          {n.editedAt && <span title={`Edited ${new Date(n.editedAt).toLocaleString()}`}>· edited</span>}
        </span>
      {!editing && (canEdit || (board.roles.isManager && !n.transferId)) && (
        <div className="flex items-center gap-0.5 opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
          {board.roles.isManager && !n.transferId && (
            <button type="button" onClick={async () => { setBusy('pin'); const r = await run(transfersApi.updateNote(n.id, { pinned: !n.pinned })); setBusy(null); if (r) onChanged(r.note); }} className="inline-flex h-7 items-center gap-1 rounded-lg px-2 text-xs font-medium text-muted-foreground hover:bg-foreground/[0.06] hover:text-foreground">
              {busy === 'pin' ? <Loader2 className="size-3.5 animate-spin" /> : n.pinned ? <PinOff className="size-3.5" /> : <Pin className="size-3.5" />}{n.pinned ? 'Unpin' : 'Pin'}
            </button>
          )}
          {canEdit && (
            <>
              <button type="button" onClick={() => { setText(n.body); setEditing(true); }} className="inline-flex h-7 items-center gap-1 rounded-lg px-2 text-xs font-medium text-muted-foreground hover:bg-foreground/[0.06] hover:text-foreground"><Pencil className="size-3.5" />Edit</button>
              <button
                type="button"
                onClick={async () => { if (!confirmDel) return setConfirmDel(true); setBusy('del'); const r = await run(transfersApi.deleteNote(n.id)); setBusy(null); if (r) onRemoved(n); }}
                className={cn('inline-flex h-7 items-center gap-1 rounded-lg px-2 text-xs font-medium transition', confirmDel ? 'bg-rose-600 text-white' : 'text-muted-foreground hover:bg-rose-500/10 hover:text-rose-600')}
              >
                {busy === 'del' ? <Loader2 className="size-3.5 animate-spin" /> : <Trash2 className="size-3.5" />}{confirmDel ? 'Delete?' : 'Delete'}
              </button>
            </>
          )}
        </div>
      )}
      </div>
      {editing ? (
        <div className="mt-2 space-y-2">
          <Textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} maxLength={2000} aria-label="Edit note" />
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="outline" onClick={() => { setEditing(false); setText(n.body); }}>Cancel</Button>
            <Button size="sm" loading={busy === 'save'} disabled={!text.trim()} onClick={async () => { setBusy('save'); const r = await run(transfersApi.updateNote(n.id, { body: text.trim() })); setBusy(null); if (r) { onChanged(r.note); setEditing(false); } }}>Save</Button>
          </div>
        </div>
      ) : (
        <p className="mt-1.5 whitespace-pre-wrap break-words text-sm leading-relaxed"><Linkify text={n.body} linkClassName="text-primary" /></p>
      )}
    </li>
  );
}

function NotesBoard({ board, applyNote, location }: { board: TransferBoard; applyNote: (n: TransferNote | null, removed?: { id: string; transferId: string | null }) => void; location: string }) {
  const [open, setOpen] = React.useState(true);
  const [showAll, setShowAll] = React.useState(false);
  const notes = (board.notes || []).filter((n) => location === 'all' || !n.locationKey || n.locationKey === location);
  const pinned = notes.filter((n) => n.pinned);
  const rest = notes.filter((n) => !n.pinned);
  const shown = [...pinned, ...(showAll ? rest : rest.slice(0, Math.max(0, 3 - Math.min(pinned.length, 3))))];
  const hidden = notes.length - shown.length;
  const disclosures = notes.filter((n) => n.kind === 'disclosure').length;
  return (
    <section className={cn(glass, 'mt-4 overflow-hidden')} aria-label="Lot board">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left sm:px-5">
        <span className="flex min-w-0 items-center gap-2.5">
          <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"><StickyNote className="size-4" /></span>
          <span className="min-w-0">
            <span className="block font-semibold">Lot board</span>
            <span className="block truncate text-xs text-muted-foreground">Notes, messages and disclosures for everyone{notes.length ? ` · ${notes.length} posted` : ''}{disclosures ? ` · ${disclosures} disclosure${disclosures === 1 ? '' : 's'}` : ''}</span>
          </span>
        </span>
        <ChevronDown className={cn('size-4 shrink-0 text-muted-foreground transition', open && 'rotate-180')} />
      </button>
      {open && (
        <div className="grid gap-3 border-t border-black/[0.05] p-3 sm:p-4 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)] dark:border-white/[0.05]">
          <div className="self-start"><NoteComposer board={board} onPosted={(n) => applyNote(n)} /></div>
          <div className="min-w-0">
            {shown.length ? (
              <ul className="grid gap-2">
                {shown.map((n) => (
                  <NoteItem key={n.id} n={n} board={board} onChanged={(x) => applyNote(x)} onRemoved={(x) => applyNote(null, { id: x.id, transferId: x.transferId })} />
                ))}
              </ul>
            ) : (
              <p className="grid h-full min-h-20 place-items-center rounded-xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">Nothing posted yet. Gate codes, lot closures, damage to disclose — put it here so everyone sees it.</p>
            )}
            {(hidden > 0 || showAll) && rest.length > 0 && (
              <button type="button" onClick={() => setShowAll((v) => !v)} className="mt-2 text-xs font-semibold text-primary hover:underline">
                {showAll ? 'Show less' : `Show ${hidden} more`}
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

function TransferThread({ t, board, onClose }: { t: Transfer; board: TransferBoard; onClose: () => void }) {
  const [notes, setNotes] = React.useState<TransferNote[] | null>(null);
  const listRef = React.useRef<HTMLUListElement>(null);
  React.useEffect(() => {
    let live = true;
    transfersApi.notes(t.id).then((r) => live && setNotes(r.notes)).catch(() => live && setNotes([]));
    return () => { live = false; };
  }, [t.id]);
  // live: someone else adds/removes a note while this is open
  useDealDeskEvents({
    'transfer:note': ({ note }: { note: TransferNote }) => {
      if (note.transferId === t.id) setNotes((xs) => (xs ? [...xs.filter((x) => x.id !== note.id), note].sort((a, b) => +new Date(a.createdAt) - +new Date(b.createdAt)) : xs));
    },
    'transfer:note-removed': ({ id }: { id: string }) => setNotes((xs) => (xs ? xs.filter((x) => x.id !== id) : xs)),
  });
  React.useEffect(() => { listRef.current?.lastElementChild?.scrollIntoView({ block: 'nearest' }); }, [notes?.length]);
  return (
    <Modal open onClose={onClose} title={`Notes · #${t.number} ${t.vehicleRef}`} description={`${t.vehicleLabel ? `${t.vehicleLabel} · ` : ''}${t.vehicleLot ? `at ${t.vehicleLot} → ` : '→ '}${t.locationName}. Everyone can read and add.`}>
      <div className="space-y-3">
        {!notes ? (
          <Skeleton className="h-24" />
        ) : notes.length ? (
          <ul ref={listRef} className="grid max-h-[45vh] gap-2 overflow-y-auto pr-1">
            {notes.map((n) => (
              <NoteItem key={n.id} n={n} board={board} onChanged={(x) => setNotes((xs) => xs!.map((y) => (y.id === x.id ? x : y)))} onRemoved={(x) => setNotes((xs) => xs!.filter((y) => y.id !== x.id))} />
            ))}
          </ul>
        ) : (
          <p className="rounded-xl border border-dashed border-border px-4 py-5 text-center text-sm text-muted-foreground">No notes on this car yet.</p>
        )}
        <NoteComposer board={board} transferId={t.id} compact onPosted={(n) => setNotes((xs) => [...(xs || []).filter((x) => x.id !== n.id), n])} />
        <p className="text-xs text-muted-foreground">The rep who asked and the lot tech on it get a heads-up.</p>
      </div>
    </Modal>
  );
}

/* ───────────────────────── stats strip ───────────────────────── */

function LineStats({ board }: { board: TransferBoard }) {
  const now = useNow();
  const waiting = board.active.filter((t) => t.status === 'waiting');
  const moving = board.active.filter((t) => t.status === 'in_progress');
  const longest = waiting.reduce((m, t) => Math.max(m, now - new Date(t.requestedAt).getTime()), 0);
  const today = new Date().toDateString();
  const doneToday = board.recent.filter((t) => t.status === 'done' && t.completedAt && new Date(t.completedAt).toDateString() === today);
  const avgMs = doneToday.length ? doneToday.reduce((s, t) => s + clockFor(t, now).ms, 0) / doneToday.length : 0;
  const tiles = [
    { label: 'Waiting', value: String(waiting.length), sub: waiting.length ? `${waiting.filter((t) => t.urgent).length} urgent` : 'Line is clear', icon: <Hourglass className="size-4" /> },
    { label: 'Being moved', value: String(moving.length), sub: moving.length ? moving.map((t) => t.tech?.name.split(' ')[0]).join(', ') : 'No one out', icon: <Truck className="size-4" /> },
    { label: 'Longest wait', value: waiting.length ? mmss(longest) : '—', sub: `target ${board.settings.targetWaitMinutes} min`, tone: waiting.length ? clockTone(longest, board.settings.targetWaitMinutes) : null, icon: <Timer className="size-4" /> },
    { label: 'Avg transfer today', value: doneToday.length ? mmss(avgMs) : '—', sub: `${doneToday.length} done · target ${board.settings.targetTransferMinutes} min`, tone: doneToday.length ? clockTone(avgMs, board.settings.targetTransferMinutes) : null, icon: <CircleCheck className="size-4" /> },
  ];
  return (
    <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
      {tiles.map((t) => (
        <div key={t.label} className={cn(glass, 'min-w-0 p-4')}>
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground">{t.label}</span>
            <span className="text-muted-foreground/70">{t.icon}</span>
          </div>
          <div className={cn('mt-2 font-mono text-2xl font-bold tabular-nums tracking-tight', t.tone ? TONE_TEXT[t.tone] : '')}>{t.value}</div>
          <div className="mt-0.5 truncate text-xs text-muted-foreground">{t.sub}</div>
        </div>
      ))}
    </div>
  );
}

/* ───────────────────────── the order line ───────────────────────── */

function OrderLine({ board, items, flash, apply }: { board: TransferBoard; items: Transfer[]; flash: Record<string, number>; apply: (t: Transfer) => void }) {
  const [cancelFor, setCancelFor] = React.useState<Transfer | null>(null);
  const [handFor, setHandFor] = React.useState<Transfer | null>(null);
  const [threadFor, setThreadFor] = React.useState<Transfer | null>(null);
  // place in line per location (1 = next up)
  const place = React.useMemo(() => {
    const m: Record<string, number> = {};
    const seen: Record<string, number> = {};
    for (const t of board.active) if (t.status === 'waiting') m[t.id] = seen[t.locationKey] = (seen[t.locationKey] || 0) + 1;
    return m;
  }, [board.active]);

  if (!items.length) {
    return (
      <div className={cn(glass, 'mt-3 flex flex-col items-center px-6 py-14 text-center')}>
        <div className="grid size-12 place-items-center rounded-2xl bg-primary/10 text-primary"><Inbox className="size-6" /></div>
        <div className="mt-3 font-semibold">No vehicles in line</div>
        <p className="mt-1 max-w-sm text-sm text-muted-foreground">Requests show up here the second they’re made. Hit “Request a vehicle” and type the last 6 of the VIN or the stock #.</p>
      </div>
    );
  }

  const rowProps = { board, place, apply, onCancel: setCancelFor, onHand: setHandFor, onThread: setThreadFor };
  return (
    <>
      {/* phones: cards */}
      <div className="mt-3 grid gap-2.5 md:hidden">
        {items.map((t) => <OrderCard key={t.id} t={t} flashAt={flash[t.id]} {...rowProps} />)}
      </div>

      {/* desktop: the order table */}
      <div className={cn(glass, 'mt-3 hidden overflow-hidden md:block')}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1080px] text-sm">
            <thead>
              <tr className="whitespace-nowrap border-b border-black/[0.06] text-left font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground dark:border-white/[0.06]">
                <th className="py-3 pl-5 pr-2 font-medium">Order</th>
                <th className="px-3 py-3 font-medium">Vehicle</th>
                <th className="px-3 py-3 font-medium">Pick up</th>
                <th className="px-3 py-3 font-medium">Bring to</th>
                <th className="px-3 py-3 font-medium">Requested by</th>
                <th className="px-3 py-3 font-medium">Time</th>
                <th className="px-3 py-3 font-medium">Lot tech</th>
                <th className="px-3 py-3 font-medium">Waiting / moving</th>
                <th className="py-3 pl-3 pr-5 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody>
              {items.map((t) => <OrderRow key={t.id} t={t} flashAt={flash[t.id]} {...rowProps} />)}
            </tbody>
          </table>
        </div>
      </div>

      <ReasonModal
        open={!!cancelFor}
        onClose={() => setCancelFor(null)}
        title={cancelFor ? `Cancel #${cancelFor.number} (${cancelFor.vehicleRef})?` : ''}
        description="It comes off the line for everyone."
        confirm="Cancel request"
        danger
        optional
        chips={['Customer left', 'Wrong vehicle', 'Already at the store', 'Duplicate']}
        onConfirm={async (reason) => { const r = await run(transfersApi.cancel(cancelFor!.id, reason), 'Request cancelled'); if (r) apply(r.transfer); return !!r; }}
      />
      {handFor && <HandToTech t={handFor} board={board} onClose={() => setHandFor(null)} apply={apply} />}
      {threadFor && <TransferThread t={threadFor} board={board} onClose={() => setThreadFor(null)} />}
    </>
  );
}

type RowProps = { t: Transfer; board: TransferBoard; place: Record<string, number>; flashAt?: number; apply: (t: Transfer) => void; onCancel: (t: Transfer) => void; onHand: (t: Transfer) => void; onThread: (t: Transfer) => void };

/** Notes on one transfer — anyone can open and add to it. */
function NotesButton({ t, board, onThread }: { t: Transfer; board: TransferBoard; onThread: (t: Transfer) => void }) {
  const n = board.noteCounts?.[t.id] || 0;
  return (
    <button
      type="button"
      onClick={(e) => { e.stopPropagation(); onThread(t); }}
      title={n ? `${n} note${n === 1 ? '' : 's'}` : 'Add a note'}
      aria-label={n ? `${n} notes on #${t.number}` : `Add a note to #${t.number}`}
      className={cn('inline-flex h-8 shrink-0 items-center justify-center gap-1 rounded-lg px-2 text-xs font-semibold transition', n ? 'bg-sky-500/10 text-sky-700 hover:bg-sky-500/20 dark:text-sky-300' : 'text-muted-foreground hover:bg-foreground/[0.06] hover:text-foreground')}
    >
      <MessageSquare className="size-3.5" />
      {n > 0 && <span className="tabular-nums">{n}</span>}
    </button>
  );
}

function useRowActions({ t, board, apply, onCancel, onHand }: RowProps) {
  const [busy, setBusy] = React.useState<string | null>(null);
  const me = board.actor.id;
  const { isManager, isTech } = board.roles;
  const mine = t.requestedBy?.id === me;
  const iAmBusy = board.active.some((x) => x.status === 'in_progress' && x.tech?.id === me);
  const act = async (key: string, p: Promise<{ transfer: Transfer }>, ok?: string) => {
    setBusy(key);
    const r = await run(p, ok);
    setBusy(null);
    if (r) apply(r.transfer);
  };
  const actions: { key: string; label: string; icon: React.ReactNode; onClick: () => void; tone?: 'primary' | 'danger' | 'urgent' | 'success'; active?: boolean }[] = [];
  if (t.status === 'waiting') {
    if ((isTech || isManager) && !iAmBusy) actions.push({ key: 'take', label: 'Take it', icon: <Hand className="size-3.5" />, tone: 'primary', onClick: () => act('take', transfersApi.start(t.id), `You’re on #${t.number}`) });
    if (isManager) {
      actions.push({ key: 'up', label: 'Move up', icon: <ChevronUp className="size-4" />, onClick: () => act('up', transfersApi.move(t.id, 'up')) });
      actions.push({ key: 'down', label: 'Move down', icon: <ChevronDown className="size-4" />, onClick: () => act('down', transfersApi.move(t.id, 'down')) });
      actions.push({ key: 'top', label: 'Move to top', icon: <ChevronsUp className="size-4" />, onClick: () => act('top', transfersApi.move(t.id, 'top')) });
      actions.push({ key: 'urgent', label: t.urgent ? 'Remove urgent' : 'Mark urgent', icon: <Zap className="size-3.5" />, tone: 'urgent', active: t.urgent, onClick: () => act('urgent', transfersApi.update(t.id, { urgent: !t.urgent }), t.urgent ? 'Not urgent anymore' : 'Marked urgent — it goes first') });
      if (board.settings.techIds.length) actions.push({ key: 'hand', label: 'Hand to a lot tech', icon: <UserPlus className="size-3.5" />, onClick: () => onHand(t) });
    }
  }
  if (t.status === 'in_progress' && (t.tech?.id === me || isManager)) {
    actions.push({ key: 'done', label: 'Mark done', icon: <Check className="size-3.5" />, tone: 'success', onClick: () => act('done', transfersApi.complete(t.id), `#${t.number} done`) });
    if (isManager && t.tech?.id !== me) actions.push({ key: 'release', label: 'Put back in line', icon: <Undo2 className="size-3.5" />, onClick: () => act('release', transfersApi.release(t.id, `Put back by ${board.actor.name}`), 'Back in line') });
  }
  if (mine || isManager) actions.push({ key: 'cancel', label: 'Cancel request', icon: <X className="size-3.5" />, tone: 'danger', onClick: () => onCancel(t) });
  return { actions, busy };
}

function ActionButtons({ actions, busy, compact }: ReturnType<typeof useRowActions> & { compact?: boolean }) {
  return (
    <div className="flex items-center justify-end gap-1">
      {actions.map((a) => {
        const labelled = a.key === 'take' || a.key === 'done';
        return (
          <button
            key={a.key}
            type="button"
            onClick={(e) => { e.stopPropagation(); a.onClick(); }}
            disabled={!!busy}
            title={a.label}
            aria-label={a.label}
            aria-pressed={a.key === 'urgent' ? !!a.active : undefined}
            className={cn(
              'inline-flex h-8 shrink-0 items-center justify-center gap-1 rounded-lg text-xs font-semibold transition disabled:opacity-50',
              labelled ? 'px-2.5' : 'w-8',
              a.tone === 'primary' && 'bg-primary text-primary-foreground shadow-sm shadow-primary/30 hover:bg-primary/90',
              a.tone === 'success' && 'bg-emerald-600 text-white shadow-sm shadow-emerald-600/30 hover:bg-emerald-600/90',
              a.tone === 'danger' && 'text-muted-foreground hover:bg-rose-500/10 hover:text-rose-600',
              a.tone === 'urgent' && (a.active ? 'bg-rose-500/15 text-rose-600 dark:text-rose-300' : 'text-muted-foreground hover:bg-rose-500/10 hover:text-rose-600'),
              !a.tone && 'text-muted-foreground hover:bg-foreground/[0.06] hover:text-foreground',
              compact && !labelled && 'w-9 h-9',
            )}
          >
            {busy === a.key ? <Loader2 className="size-3.5 animate-spin" /> : a.icon}
            {labelled && a.label.replace('Mark done', 'Done')}
          </button>
        );
      })}
    </div>
  );
}

function ordinal(n: number) {
  const v = n % 100;
  const suffix = v >= 11 && v <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] || 'th';
  return `${n}${suffix}`;
}

function StatusChip({ t, place }: { t: Transfer; place?: number }) {
  if (t.status === 'in_progress')
    return <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-sky-500/15 px-2 py-0.5 text-[11px] font-semibold text-sky-700 dark:text-sky-300"><Truck className="size-3" />On the way</span>;
  return (
    <span className={cn('inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold', place === 1 ? 'bg-primary/15 text-primary' : 'bg-foreground/[0.06] text-muted-foreground')}>
      {place === 1 ? 'Next up' : place ? `${ordinal(place)} in line` : 'Waiting'}
    </span>
  );
}

function Clock({ t, board }: { t: Transfer; board: TransferBoard }) {
  const now = useNow();
  const c = clockFor(t, now);
  const target = c.kind === 'wait' ? board.settings.targetWaitMinutes : board.settings.targetTransferMinutes;
  const tone = clockTone(c.ms, target);
  return (
    <div className="leading-tight">
      <div className={cn('font-mono text-base font-bold tabular-nums', TONE_TEXT[tone])}>{mmss(c.ms)}</div>
      <div className="text-[11px] text-muted-foreground">{c.kind === 'wait' ? 'waiting' : 'moving'}{t.status === 'in_progress' ? ` · waited ${mmss(new Date(t.startedAt!).getTime() - new Date(t.requestedAt).getTime())}` : ''}</div>
    </div>
  );
}

function OrderRow(p: RowProps) {
  const { t, board, place, flashAt } = p;
  const now = useNow();
  const ra = useRowActions(p);
  const c = clockFor(t, now);
  const tone = clockTone(c.ms, c.kind === 'wait' ? board.settings.targetWaitMinutes : board.settings.targetTransferMinutes);
  const flashing = !!flashAt && now - flashAt < 2500;
  return (
    <tr className={cn('relative border-b border-black/[0.05] transition-colors last:border-0 hover:bg-primary/[0.04] dark:border-white/[0.05]', t.status === 'in_progress' && 'bg-sky-500/[0.04]', flashing && 'bg-primary/10')}>
      <td className={cn('relative py-3 pl-5 pr-2 before:absolute before:inset-y-2 before:left-0 before:w-[3px] before:rounded-r before:content-[""]', TONE_BAR[tone])}>
        <div className="flex items-center gap-1.5">
          <span className="font-mono text-xs font-semibold">#{t.number}</span>
          {t.urgent && <span className="inline-flex items-center gap-0.5 rounded bg-rose-500/15 px-1 text-[10px] font-bold uppercase text-rose-600 dark:text-rose-300"><Zap className="size-2.5" />Urgent</span>}
        </div>
        <div className="mt-1"><StatusChip t={t} place={place[t.id]} /></div>
      </td>
      <td className="px-3 py-3">
        <div className="font-mono text-[15px] font-bold tracking-wide">{t.vehicleRef}</div>
        <div className="max-w-[11rem] truncate text-xs text-muted-foreground">{t.refType === 'vin' ? 'VIN' : 'Stock #'}{t.vehicleLabel ? ` · ${t.vehicleLabel}` : ''}</div>
        {t.notes && <div className="mt-0.5 max-w-[11rem] truncate text-xs italic text-muted-foreground" title={t.notes}>“{t.notes}”</div>}
      </td>
      <td className="px-3 py-3">
        {t.vehicleLot && <div className="flex max-w-[9.5rem] items-start gap-1 text-sm font-semibold leading-snug"><Car className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />{t.vehicleLot}</div>}
        <div className={cn('flex items-center gap-1', t.vehicleLot ? 'text-xs text-muted-foreground' : 'text-sm')}><KeyRound className="size-3.5 text-muted-foreground" />{t.keySource}</div>
      </td>
      <td className="px-3 py-3"><span className="inline-flex items-center gap-1 rounded-lg bg-foreground/[0.05] px-2 py-1 text-xs font-semibold"><MapPin className="size-3" />{t.locationName}</span></td>
      <td className="px-3 py-3">
        <div className="flex items-center gap-2">
          <Avatar name={t.requestedBy?.name} size="xs" />
          <span className="max-w-[7rem] truncate">{t.requestedBy?.name || '—'}</span>
        </div>
      </td>
      <td className="whitespace-nowrap px-3 py-3 font-mono text-xs tabular-nums text-muted-foreground">
        <div>{clockTime(t.requestedAt)}</div>
        {t.startedAt && <div className="text-[11px]">→ {clockTime(t.startedAt)}</div>}
      </td>
      <td className="px-3 py-3">
        {t.tech ? (
          <div className="flex items-center gap-2"><Avatar name={t.tech.name} size="xs" /><span className="max-w-[7rem] truncate font-medium">{t.tech.name}</span></div>
        ) : (
          <span className="text-xs text-muted-foreground">—</span>
        )}
      </td>
      <td className="px-3 py-3"><Clock t={t} board={board} /></td>
      <td className="py-3 pl-2 pr-4"><div className="ml-auto flex w-max items-center justify-end gap-1"><NotesButton t={t} board={board} onThread={p.onThread} /><ActionButtons {...ra} /></div></td>
    </tr>
  );
}

function OrderCard(p: RowProps) {
  const { t, board, place, flashAt } = p;
  const now = useNow();
  const ra = useRowActions(p);
  const c = clockFor(t, now);
  const tone = clockTone(c.ms, c.kind === 'wait' ? board.settings.targetWaitMinutes : board.settings.targetTransferMinutes);
  const flashing = !!flashAt && now - flashAt < 2500;
  return (
    <article className={cn(glass, 'overflow-hidden p-3.5 pl-4 before:absolute before:inset-y-0 before:left-0 before:w-[3px] before:content-[""]', TONE_BAR[tone], flashing && 'ring-2 ring-primary/50', t.status === 'in_progress' && 'border-sky-500/30')}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-mono text-[11px] font-semibold text-muted-foreground">#{t.number}</span>
            <StatusChip t={t} place={place[t.id]} />
            {t.urgent && <span className="inline-flex items-center gap-0.5 rounded bg-rose-500/15 px-1 text-[10px] font-bold uppercase text-rose-600 dark:text-rose-300"><Zap className="size-2.5" />Urgent</span>}
          </div>
          <div className="mt-1 font-mono text-xl font-bold tracking-wide">{t.vehicleRef}</div>
          {t.vehicleLabel && <div className="truncate text-xs text-muted-foreground">{t.vehicleLabel}</div>}
        </div>
        <Clock t={t} board={board} />
      </div>
      <dl className="mt-2.5 grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs">
        <div className="flex min-w-0 items-center gap-1"><Car className="size-3.5 shrink-0 text-muted-foreground" /><span className="truncate">{t.vehicleLot ? <b>{t.vehicleLot}</b> : 'Lot not given'}</span></div>
        <div className="flex min-w-0 items-center gap-1"><MapPin className="size-3.5 shrink-0 text-muted-foreground" /><span className="truncate">to <b>{t.locationName}</b></span></div>
        <div className="col-span-2 flex min-w-0 items-center gap-1"><KeyRound className="size-3.5 shrink-0 text-muted-foreground" /><span className="truncate">{t.keySource}</span></div>
        <div className="min-w-0 truncate text-muted-foreground">By {t.requestedBy?.name || '—'} · {clockTime(t.requestedAt)}</div>
        <div className="min-w-0 truncate text-muted-foreground">{t.tech ? `Tech: ${t.tech.name}` : 'No tech yet'}</div>
      </dl>
      {t.notes && <p className="mt-2 rounded-lg bg-foreground/[0.04] px-2.5 py-1.5 text-xs"><Linkify text={t.notes} linkClassName="text-primary" /></p>}
      <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-dashed border-black/10 pt-2.5 dark:border-white/10">
        <NotesButton t={t} board={board} onThread={p.onThread} />
        {ra.actions.length > 0 && <ActionButtons {...ra} compact />}
      </div>
    </article>
  );
}

function HandToTech({ t, board, onClose, apply }: { t: Transfer; board: TransferBoard; onClose: () => void; apply: (t: Transfer) => void }) {
  const [people, setPeople] = React.useState<{ id: string; name: string }[] | null>(null);
  const [pick, setPick] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  React.useEffect(() => {
    transfersApi.people().then((r) => setPeople(r.people.filter((p) => board.settings.techIds.includes(p.id)))).catch(() => setPeople([]));
  }, [board.settings.techIds]);
  const busyTechs = new Set(board.active.filter((x) => x.status === 'in_progress').map((x) => x.tech?.id));
  return (
    <Modal
      open
      onClose={onClose}
      size="sm"
      title={`Hand #${t.number} (${t.vehicleRef}) to…`}
      description="The tech gets a ping and the transfer clock starts now."
      footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={!pick} loading={busy} onClick={async () => { setBusy(true); const r = await run(transfersApi.start(t.id, pick), 'Handed off'); setBusy(false); if (r) { apply(r.transfer); onClose(); } }}>Hand off</Button></>}
    >
      {!people ? (
        <Skeleton className="h-24" />
      ) : (
        <div className="grid gap-1.5">
          {people.map((p) => (
            <label key={p.id} className={cn('flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-2.5 transition', pick === p.id ? 'border-primary bg-primary/5' : 'border-border hover:bg-muted/50', busyTechs.has(p.id) && 'opacity-50')}>
              <input type="radio" name="tech" className="accent-[var(--primary)]" checked={pick === p.id} disabled={busyTechs.has(p.id)} onChange={() => setPick(p.id)} />
              <Avatar name={p.name} size="xs" />
              <span className="flex-1 font-medium">{p.name}</span>
              {busyTechs.has(p.id) && <span className="text-xs text-muted-foreground">On a transfer</span>}
            </label>
          ))}
          {!people.length && <p className="text-sm text-muted-foreground">No lot techs yet — add them in Settings.</p>}
        </div>
      )}
    </Modal>
  );
}

/* ───────────────────────── finished today ───────────────────────── */

function Finished({ board, location }: { board: TransferBoard; location: string }) {
  const now = useNow();
  const [open, setOpen] = React.useState(true);
  const items = board.recent.filter((t) => location === 'all' || t.locationKey === location).slice(0, 15);
  if (!items.length) return null;
  return (
    <section className={cn(glass, 'mt-5 overflow-hidden')}>
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="flex w-full items-center justify-between gap-2 px-5 py-3 text-left">
        <span className="font-semibold">Recently finished <span className="ml-1 font-mono text-xs text-muted-foreground">{items.length}</span></span>
        <ChevronDown className={cn('size-4 text-muted-foreground transition', open && 'rotate-180')} />
      </button>
      {open && (
        <ul className="divide-y divide-black/[0.05] border-t border-black/[0.05] dark:divide-white/[0.05] dark:border-white/[0.05]">
          {items.map((t) => {
            const wait = t.startedAt ? new Date(t.startedAt).getTime() - new Date(t.requestedAt).getTime() : null;
            const move = t.status === 'done' ? clockFor(t, now).ms : null;
            return (
              <li key={t.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-2.5 text-sm">
                <span className="w-12 font-mono text-xs text-muted-foreground">#{t.number}</span>
                <span className="min-w-[5.5rem] font-mono font-semibold">{t.vehicleRef}</span>
                <span className="text-muted-foreground">→ {t.locationName}</span>
                {t.status === 'done' ? (
                  <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400"><Check className="size-3.5" />{t.tech?.name}</span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-muted-foreground"><X className="size-3.5" />Cancelled{t.cancelReason ? ` · ${t.cancelReason}` : ''}</span>
                )}
                <span className="ml-auto flex items-center gap-4 font-mono text-xs tabular-nums text-muted-foreground">
                  {wait != null && <span title="Time waiting in line">wait {mmss(wait)}</span>}
                  {move != null && <span title="Transfer time" className={TONE_TEXT[clockTone(move, board.settings.targetTransferMinutes)]}>moved {mmss(move)}</span>}
                  <span>{clockTime(t.completedAt || t.cancelledAt)}</span>
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/* ───────────────────────── coaching ───────────────────────── */

function Coaching({ board }: { board: TransferBoard }) {
  const [range, setRange] = React.useState<'today' | '7d' | '30d' | '90d'>('7d');
  const [location, setLocation] = React.useState('');
  const [stats, setStats] = React.useState<TransferStats | null>(null);
  const [err, setErr] = React.useState<string | null>(null);
  React.useEffect(() => {
    let live = true;
    setStats(null);
    transfersApi.stats(range, location || undefined).then((s) => live && setStats(s)).catch((e) => live && setErr(e.message));
    return () => { live = false; };
  }, [range, location]);
  const target = stats?.targetTransferMinutes ?? board.settings.targetTransferMinutes;
  const maxAvg = Math.max(target * 2, ...(stats?.techs.map((t) => t.avgTransferMin) || [0]));

  return (
    <div className="mt-5 space-y-4">
      <div className={cn(glass, 'flex flex-col gap-2 p-2 sm:flex-row sm:items-center sm:justify-between')}>
        <Segmented size="sm" value={range} onChange={setRange} options={[{ value: 'today', label: 'Today' }, { value: '7d', label: '7 days' }, { value: '30d', label: '30 days' }, { value: '90d', label: '90 days' }]} />
        <Select value={location} onChange={(e) => setLocation(e.target.value)} className="h-9 sm:w-48" aria-label="Location">
          <option value="">All stores</option>
          {board.settings.locations.map((l) => <option key={l.key} value={l.key}>{l.name}</option>)}
        </Select>
      </div>
      {err && <ErrorBanner message={err} />}
      {!stats ? (
        <Skeleton className="h-64 rounded-2xl" />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              { label: 'Transfers done', value: String(stats.completed), sub: `${stats.cancelled} cancelled` },
              { label: 'Avg wait for a tech', value: stats.avgWaitMin ? `${stats.avgWaitMin}m` : '—', sub: `target ${stats.targetWaitMinutes} min`, tone: stats.avgWaitMin ? clockTone(stats.avgWaitMin * 60000, stats.targetWaitMinutes) : null },
              { label: 'Avg transfer', value: stats.avgTransferMin ? `${stats.avgTransferMin}m` : '—', sub: `median ${stats.medianTransferMin || '—'}m`, tone: stats.avgTransferMin ? clockTone(stats.avgTransferMin * 60000, target) : null },
              { label: 'Target', value: `${target}m`, sub: 'per transfer — set in Settings' },
            ].map((t) => (
              <div key={t.label} className={cn(glass, 'min-w-0 p-4')}>
                <div className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground">{t.label}</div>
                <div className={cn('mt-2 font-mono text-2xl font-bold tabular-nums', t.tone ? TONE_TEXT[t.tone] : '')}>{t.value}</div>
                <div className="mt-0.5 truncate text-xs text-muted-foreground">{t.sub}</div>
              </div>
            ))}
          </div>

          <section className={cn(glass, 'overflow-hidden')}>
            <div className="flex items-center justify-between gap-2 px-5 py-3.5">
              <div>
                <div className="font-semibold">Lot techs</div>
                <div className="text-xs text-muted-foreground">{board.roles.isManager ? 'Average transfer time per tech, against the target.' : 'Your numbers for this range.'}</div>
              </div>
              <Users className="size-4 text-muted-foreground" />
            </div>
            {stats.techs.length ? (
              <div className="overflow-x-auto border-t border-black/[0.05] dark:border-white/[0.05]">
                <table className="w-full min-w-[640px] text-sm">
                  <thead>
                    <tr className="text-left font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                      <th className="py-2.5 pl-5 pr-2 font-medium">Tech</th>
                      <th className="px-3 py-2.5 text-right font-medium">Done</th>
                      <th className="w-[38%] px-3 py-2.5 font-medium">Avg transfer</th>
                      <th className="px-3 py-2.5 text-right font-medium">Median</th>
                      <th className="px-3 py-2.5 text-right font-medium">Fastest</th>
                      <th className="px-3 py-2.5 text-right font-medium">Slowest</th>
                      <th className="py-2.5 pl-3 pr-5 text-right font-medium">Over target</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stats.techs.map((t) => {
                      const tone = clockTone(t.avgTransferMin * 60000, target);
                      return (
                        <tr key={t.techId} className="border-t border-black/[0.05] dark:border-white/[0.05]">
                          <td className="py-2.5 pl-5 pr-2"><div className="flex items-center gap-2"><Avatar name={t.name} size="xs" /><span className="font-medium">{t.name}</span></div></td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums">{t.count}</td>
                          <td className="px-3 py-2.5">
                            <div className="flex items-center gap-2">
                              <div className="relative h-2 flex-1 overflow-hidden rounded-full bg-foreground/[0.06]" role="img" aria-label={`${t.avgTransferMin} minutes average, target ${target}`}>
                                <div className={cn('absolute inset-y-0 left-0 rounded-full', tone === 'ok' ? 'bg-emerald-500' : tone === 'warn' ? 'bg-amber-500' : 'bg-rose-500')} style={{ width: `${Math.min(100, (t.avgTransferMin / maxAvg) * 100)}%` }} />
                                <div className="absolute inset-y-[-2px] w-px bg-foreground/50" style={{ left: `${(target / maxAvg) * 100}%` }} title={`Target ${target} min`} />
                              </div>
                              <span className={cn('w-12 text-right font-mono text-xs font-semibold tabular-nums', TONE_TEXT[tone])}>{t.avgTransferMin}m</span>
                            </div>
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums">{t.medianTransferMin}m</td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-muted-foreground">{t.fastestMin}m</td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-muted-foreground">{t.slowestMin}m</td>
                          <td className="py-2.5 pl-3 pr-5 text-right font-mono tabular-nums">{t.overTarget ? <span className="text-rose-600 dark:text-rose-400">{t.overTarget}</span> : '0'}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="border-t border-black/[0.05] px-5 py-8 text-center text-sm text-muted-foreground dark:border-white/[0.05]">No finished transfers in this range yet.</p>
            )}
          </section>

          {stats.locations.length > 0 && (
            <section className={cn(glass, 'p-5')}>
              <div className="font-semibold">Wait for a tech, by store</div>
              <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {stats.locations.map((l) => {
                  const name = board.settings.locations.find((x) => x.key === l.key)?.name || l.key;
                  const tone = clockTone(l.avgWaitMin * 60000, stats.targetWaitMinutes);
                  return (
                    <div key={l.key} className="rounded-xl border border-border/70 bg-background/40 p-3">
                      <div className="flex items-center justify-between text-sm"><span className="inline-flex items-center gap-1 font-medium"><MapPin className="size-3.5" />{name}</span><span className="text-xs text-muted-foreground">{l.started} pulled</span></div>
                      <div className={cn('mt-1 font-mono text-xl font-bold tabular-nums', TONE_TEXT[tone])}>{l.avgWaitMin}m <span className="text-xs font-normal text-muted-foreground">avg wait</span></div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}

/* ───────────────────────── request ───────────────────────── */

function RequestModal({ open, onClose, board, prefill, defaultLocation, onDone }: { open: boolean; onClose: () => void; board: TransferBoard; prefill: { ref?: string; label?: string; dealId?: string } | null; defaultLocation?: string; onDone: (t: Transfer) => void }) {
  const [ref, setRef] = React.useState('');
  const [lot, setLot] = React.useState('');
  const [dealId, setDealId] = React.useState<string | undefined>(undefined);
  const [restored, setRestored] = React.useState(false);
  const ready = React.useRef(false);
  const [refType, setRefType] = React.useState<'auto' | 'vin' | 'stock'>('auto');
  const [label, setLabel] = React.useState('');
  const [keys, setKeys] = React.useState('');
  const [location, setLocation] = React.useState('');
  const [notes, setNotes] = React.useState('');
  const [urgent, setUrgent] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const inputRef = React.useRef<HTMLInputElement>(null);

  // Open: pick up where they left off (they often leave to look up the stock #),
  // unless a deal just sent a fresh vehicle in.
  // Only (re)fill the form when it OPENS. It used to also re-run whenever the board
  // reloaded — which happens every time you switch back to this tab — and that
  // wiped what the rep had typed while they were off looking up the stock #.
  const locationsRef = React.useRef(board.locations);
  locationsRef.current = board.locations;
  React.useEffect(() => {
    if (!open) {
      ready.current = false;
      return;
    }
    const locations = locationsRef.current;
    const saved = store.get(REQ_LOC_KEY);
    const draft = requestDraft.load();
    const useDraft = !!draft && (!prefill?.ref || prefill.ref === draft.ref);
    const okLoc = (k?: string | null) => !!k && locations.some((l) => l.key === k);
    const pickLoc = [useDraft ? draft!.location : null, defaultLocation, saved, locations[0]?.key].find(okLoc) || '';
    setRef(prefill?.ref || (useDraft ? draft!.ref : ''));
    setLabel(prefill?.label || (useDraft ? draft!.label : ''));
    setRefType(useDraft ? draft!.refType : 'auto');
    setKeys(useDraft ? draft!.keys : '');
    setLot(useDraft ? draft!.lot : '');
    setNotes(useDraft ? draft!.notes : '');
    setUrgent(useDraft ? draft!.urgent : false);
    setDealId(prefill?.dealId || (useDraft ? draft!.dealId : undefined));
    setLocation(pickLoc);
    setRestored(useDraft);
    setTimeout(() => {
      ready.current = true;
      inputRef.current?.focus();
    }, 50);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, prefill]);

  // keep every keystroke in this browser until it's sent or discarded
  React.useEffect(() => {
    if (!open || !ready.current) return;
    requestDraft.save({ ref, refType, label, keys, lot, location, notes, urgent, dealId });
  }, [open, ref, refType, label, keys, lot, location, notes, urgent, dealId]);

  const discard = () => {
    requestDraft.clear();
    onClose();
  };

  const clean = ref.toUpperCase().replace(/[^A-Z0-9-]/g, '');
  const guess: 'vin' | 'stock' = clean.length === 17 || /^\d{6}$/.test(clean) ? 'vin' : 'stock';
  const kind = refType === 'auto' ? guess : refType;
  const inLine = board.active.filter((t) => t.status === 'waiting' && t.locationKey === location).length;
  const dup = board.active.find((t) => t.vehicleRef === clean && t.locationKey === location);
  const valid = clean.length >= 3 && keys.trim().length >= 2 && !!location && !dup;

  const submit = async () => {
    if (!valid) return;
    setBusy(true);
    store.set(REQ_LOC_KEY, location);
    // ask once so the "someone's on it" ping can reach them on another tab
    try { if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission().catch(() => {}); } catch { /* ignore */ }
    const r = await run(
      transfersApi.request({ vehicleRef: clean, refType: refType === 'auto' ? undefined : refType, vehicleLabel: label.trim() || undefined, keySource: keys.trim(), vehicleLot: lot.trim() || undefined, locationKey: location, notes: notes.trim() || undefined, urgent: urgent || undefined, dealId }),
    );
    setBusy(false);
    if (!r) return;
    onDone(r.transfer);
    const locName = board.locations.find((l) => l.key === location)?.name;
    toast({ title: `#${r.transfer.number} is in line for ${locName}`, body: inLine ? `${inLine} ahead of you. We’ll ping you when a lot tech takes it.` : 'You’re next. We’ll ping you when a lot tech takes it.', tone: 'success' }, 6000);
    requestDraft.clear();
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Request a vehicle"
      description="It goes straight into line for the store you pick. What you type is kept if you leave to look something up."
      footer={
        <>
          <Button variant="outline" onClick={discard} title="Clear this request">Discard</Button>
          <Button variant="ghost" onClick={onClose} className="max-sm:hidden" title="Close and keep what you typed">Keep for later</Button>
          <Button onClick={submit} loading={busy} disabled={!valid} icon={<Plus className="size-4" />}>Put in line</Button>
        </>
      }
    >
      <form onSubmit={(e) => { e.preventDefault(); submit(); }} className="space-y-4">
        {restored && (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-primary/30 bg-primary/5 px-3 py-2 text-xs">
            <span className="inline-flex items-center gap-1.5 font-medium text-primary"><History className="size-3.5" />Picked up where you left off.</span>
            <button type="button" onClick={() => { requestDraft.clear(); setRef(''); setLabel(''); setKeys(''); setLot(''); setNotes(''); setUrgent(false); setRefType('auto'); setDealId(prefill?.dealId); setRestored(false); inputRef.current?.focus(); }} className="font-semibold text-muted-foreground hover:text-foreground">Start over</button>
          </div>
        )}
        <div>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <label htmlFor="tr-ref" className="text-sm font-medium">Last 6 of VIN or stock #</label>
            <div className="flex items-center gap-0.5 rounded-lg bg-muted/60 p-0.5 text-[11px] font-semibold">
              {(['auto', 'vin', 'stock'] as const).map((v) => (
                <button key={v} type="button" onClick={() => setRefType(v)} aria-pressed={refType === v} className={cn('rounded-md px-2 py-0.5 transition', refType === v ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground')}>
                  {v === 'auto' ? 'Auto' : v === 'vin' ? 'VIN' : 'Stock #'}
                </button>
              ))}
            </div>
          </div>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <input
              id="tr-ref"
              ref={inputRef}
              value={ref}
              onChange={(e) => setRef(e.target.value.toUpperCase().replace(/[^A-Za-z0-9-]/g, '').slice(0, 17))}
              placeholder="e.g. 391234 or L2288"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              className="h-14 w-full rounded-xl border border-input bg-background pl-10 pr-24 font-mono text-2xl font-bold tracking-[0.12em] outline-none transition placeholder:text-base placeholder:font-normal placeholder:tracking-normal placeholder:text-muted-foreground/60 focus:border-primary focus:ring-2 focus:ring-primary/20"
            />
            {clean.length >= 3 && <span className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md bg-muted px-2 py-0.5 text-[11px] font-semibold text-muted-foreground">{kind === 'vin' ? 'VIN' : 'Stock #'}</span>}
          </div>
          {dup && <p className="mt-1.5 text-xs font-medium text-amber-600 dark:text-amber-400">Already in line for this store as #{dup.number}.</p>}
        </div>

        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">Vehicle <span className="font-normal text-muted-foreground">(optional)</span></span>
          <Input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="2021 Toyota Tacoma, white" maxLength={120} />
        </label>

        <div>
          <span className="mb-1.5 flex items-center gap-1 text-sm font-medium"><Car className="size-3.5" />Where’s the car now?</span>
          <div className="mb-2 flex flex-wrap gap-1.5">
            {(board.settings.vehicleLots?.length ? board.settings.vehicleLots : DEFAULT_LOTS).map((k) => (
              <button key={k} type="button" onClick={() => setLot(lot === k ? '' : k)} aria-pressed={lot === k} className={cn('rounded-full border px-3 py-1.5 text-xs font-medium transition', lot === k ? 'border-primary bg-primary/10 text-primary' : 'border-border hover:border-primary/40 hover:bg-primary/5')}>{k}</button>
            ))}
          </div>
          <Input value={lot} onChange={(e) => setLot(e.target.value)} placeholder="Or type it — back row, detail bay…" maxLength={80} />
        </div>

        <div>
          <span className="mb-1.5 flex items-center gap-1 text-sm font-medium"><KeyRound className="size-3.5" />Where are the keys?</span>
          <div className="mb-2 flex flex-wrap gap-1.5">
            {board.settings.keySources.map((k) => (
              <button key={k} type="button" onClick={() => setKeys(k)} aria-pressed={keys === k} className={cn('rounded-full border px-3 py-1.5 text-xs font-medium transition', keys === k ? 'border-primary bg-primary/10 text-primary' : 'border-border hover:border-primary/40 hover:bg-primary/5')}>{k}</button>
            ))}
          </div>
          <Input value={keys} onChange={(e) => setKeys(e.target.value)} placeholder="Or type it — Kiosk 3, Jake has them…" maxLength={80} />
        </div>

        <div>
          <span className="mb-1.5 flex items-center gap-1 text-sm font-medium"><MapPin className="size-3.5" />Bring it to</span>
          <div className={cn('grid gap-2', board.locations.length >= 3 ? 'grid-cols-3' : 'grid-cols-2')}>
            {board.locations.map((l) => {
              const n = board.active.filter((t) => t.status === 'waiting' && t.locationKey === l.key).length;
              return (
                <button key={l.key} type="button" onClick={() => setLocation(l.key)} aria-pressed={location === l.key} className={cn('flex flex-col items-start rounded-xl border px-3 py-2.5 text-left transition', location === l.key ? 'border-primary bg-primary/10 ring-2 ring-primary/20' : 'border-border hover:border-primary/40')}>
                  <span className="font-semibold">{l.name}</span>
                  <span className="text-[11px] text-muted-foreground">{n ? `${n} in line` : 'No line'}</span>
                </button>
              );
            })}
          </div>
        </div>

        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">Note for the lot tech <span className="font-normal text-muted-foreground">(optional)</span></span>
          <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Customer waiting in the showroom, park out front…" maxLength={500} />
        </label>

        {board.roles.isManager && <Switch checked={urgent} onChange={setUrgent} label="Urgent" description="Jumps ahead of everything that isn’t urgent." />}
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><Bell className="size-3.5" />You’ll get a heads-up when a lot tech takes it and when it arrives.</p>
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}

/* ───────────────────────── reason modal ───────────────────────── */

function ReasonModal({ open, onClose, title, description, confirm, chips, onConfirm, danger, optional }: { open: boolean; onClose: () => void; title: string; description?: string; confirm: string; chips: string[]; onConfirm: (note?: string) => Promise<boolean>; danger?: boolean; optional?: boolean }) {
  const [note, setNote] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  React.useEffect(() => { if (open) setNote(''); }, [open]);
  return (
    <Modal
      open={open}
      onClose={onClose}
      size="sm"
      title={title}
      description={description}
      footer={<><Button variant="outline" onClick={onClose}>Keep it</Button><Button variant={danger ? 'danger' : 'primary'} loading={busy} disabled={!optional && note.trim().length < 2} onClick={async () => { setBusy(true); const ok = await onConfirm(note.trim() || undefined); setBusy(false); if (ok) onClose(); }}>{confirm}</Button></>}
    >
      <div className="mb-3 flex flex-wrap gap-1.5">
        {chips.map((c) => (
          <button key={c} type="button" onClick={() => setNote(c)} className={cn('rounded-full border px-2.5 py-1 text-xs', note === c ? 'border-primary bg-primary/10 text-primary' : 'border-border hover:border-primary/40 hover:bg-primary/5')}>{c}</button>
        ))}
      </div>
      <Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder={optional ? 'Reason (optional)' : 'What happened?'} rows={2} />
    </Modal>
  );
}

/* ───────────────────────── settings ───────────────────────── */

function SettingsModal({ open, onClose, board, onSaved }: { open: boolean; onClose: () => void; board: TransferBoard; onSaved: () => void }) {
  const [draft, setDraft] = React.useState<TransferSettings>(board.settings);
  const [people, setPeople] = React.useState<{ id: string; name: string; role?: string; department?: string }[] | null>(null);
  const [q, setQ] = React.useState('');
  const [newKey, setNewKey] = React.useState('');
  const [newLot, setNewLot] = React.useState('');
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    setDraft(board.settings);
    setQ('');
    if (!people) transfersApi.people().then((r) => setPeople(r.people)).catch(() => setPeople([]));
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = <K extends keyof TransferSettings>(k: K, v: TransferSettings[K]) => setDraft((d) => ({ ...d, [k]: v }));
  const toggleTech = (id: string) => set('techIds', draft.techIds.includes(id) ? draft.techIds.filter((x) => x !== id) : [...draft.techIds, id]);
  const filtered = (people || []).filter((p) => !q || p.name.toLowerCase().includes(q.toLowerCase()));
  const techs = (people || []).filter((p) => draft.techIds.includes(p.id));
  const canSave = draft.locations.some((l) => l.active && l.name.trim());

  const save = async () => {
    setBusy(true);
    const r = await run(
      transfersApi.saveSettings({
        locations: draft.locations.filter((l) => l.name.trim()).map((l) => ({ key: l.key || undefined, name: l.name.trim(), active: l.active })),
        techIds: draft.techIds,
        keySources: draft.keySources.filter((k) => k.trim()),
        vehicleLots: (draft.vehicleLots || []).filter((k) => k.trim()),
        targetWaitMinutes: draft.targetWaitMinutes,
        targetTransferMinutes: draft.targetTransferMinutes,
      }),
      'Transfer settings saved',
    );
    setBusy(false);
    if (r) {
      onSaved();
      onClose();
    }
  };

  return (
    <Modal open={open} onClose={onClose} size="lg" title="Transfer settings" description="Who the lot techs are, which stores you deliver to, and the coaching targets." footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button onClick={save} loading={busy} disabled={!canSave}>Save</Button></>}>
      <div className="space-y-6">
        <section>
          <h3 className="flex items-center gap-1.5 text-sm font-semibold"><Users className="size-4" />Lot techs <span className="font-normal text-muted-foreground">· {draft.techIds.length} picked</span></h3>
          <p className="mb-2 text-xs text-muted-foreground">Only these people see “Up next” and can take vehicles.</p>
          {techs.length > 0 && (
            <div className="mb-2 flex flex-wrap gap-1.5">
              {techs.map((p) => (
                <span key={p.id} className="inline-flex items-center gap-1.5 rounded-full border border-primary/30 bg-primary/10 py-0.5 pl-1 pr-1.5 text-xs font-medium">
                  <Avatar name={p.name} size="xs" />{p.name}
                  <button type="button" onClick={() => toggleTech(p.id)} aria-label={`Remove ${p.name}`} className="rounded-full p-0.5 hover:bg-primary/20"><X className="size-3" /></button>
                </span>
              ))}
            </div>
          )}
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search people…" />
          <div className="mt-2 max-h-52 overflow-y-auto rounded-xl border border-border">
            {!people ? (
              <div className="p-3"><Skeleton className="h-20" /></div>
            ) : filtered.length ? (
              filtered.slice(0, 200).map((p) => (
                <label key={p.id} className="flex cursor-pointer items-center gap-3 border-b border-border/60 px-3 py-2 last:border-0 hover:bg-muted/40">
                  <input type="checkbox" className="size-4 accent-[var(--primary)]" checked={draft.techIds.includes(p.id)} onChange={() => toggleTech(p.id)} />
                  <Avatar name={p.name} size="xs" />
                  <span className="min-w-0 flex-1 truncate text-sm">{p.name}</span>
                  <span className="truncate text-xs text-muted-foreground">{p.department || p.role}</span>
                </label>
              ))
            ) : (
              <p className="p-3 text-sm text-muted-foreground">No one matches “{q}”.</p>
            )}
          </div>
        </section>

        <section>
          <h3 className="flex items-center gap-1.5 text-sm font-semibold"><MapPin className="size-4" />Locations</h3>
          <p className="mb-2 text-xs text-muted-foreground">Each one gets its own line and its own “Up next” button. Turning one off hides it without losing history.</p>
          <div className="space-y-2">
            {draft.locations.map((l, i) => (
              <div key={l.key || `new-${i}`} className="flex items-center gap-2">
                <Input value={l.name} onChange={(e) => set('locations', draft.locations.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} placeholder="Store name" maxLength={60} />
                <Switch checked={l.active} onChange={(v) => set('locations', draft.locations.map((x, j) => (j === i ? { ...x, active: v } : x)))} label={l.active ? 'On' : 'Off'} />
                {!l.key && (
                  <button type="button" onClick={() => set('locations', draft.locations.filter((_, j) => j !== i))} aria-label="Remove location" className="rounded-lg p-2 text-muted-foreground hover:bg-rose-500/10 hover:text-rose-600"><Trash2 className="size-4" /></button>
                )}
              </div>
            ))}
            <Button variant="outline" size="sm" icon={<Plus className="size-3.5" />} onClick={() => set('locations', [...draft.locations, { key: '', name: '', active: true }])}>Add location</Button>
          </div>
        </section>

        <section>
          <h3 className="flex items-center gap-1.5 text-sm font-semibold"><Car className="size-4" />Vehicle lots</h3>
          <p className="mb-2 text-xs text-muted-foreground">Where cars can be sitting — reps pick one for “Where’s the car now?”.</p>
          <div className="flex flex-wrap gap-1.5">
            {(draft.vehicleLots || []).map((k) => (
              <span key={k} className="inline-flex items-center gap-1 rounded-full border border-border bg-muted/40 py-1 pl-3 pr-1.5 text-xs font-medium">
                {k}
                <button type="button" onClick={() => set('vehicleLots', (draft.vehicleLots || []).filter((x) => x !== k))} aria-label={`Remove ${k}`} className="rounded-full p-0.5 hover:bg-foreground/10"><X className="size-3" /></button>
              </span>
            ))}
          </div>
          <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); const v = newLot.trim(); if (v && !(draft.vehicleLots || []).includes(v)) set('vehicleLots', [...(draft.vehicleLots || []), v]); setNewLot(''); }}>
            <Input value={newLot} onChange={(e) => setNewLot(e.target.value)} placeholder="Add one — e.g. American Fork Overflow" maxLength={80} />
            <Button type="submit" variant="outline" disabled={!newLot.trim()}>Add</Button>
          </form>
        </section>

        <section>
          <h3 className="flex items-center gap-1.5 text-sm font-semibold"><KeyRound className="size-4" />Key locations</h3>
          <p className="mb-2 text-xs text-muted-foreground">Quick picks on the request form. Reps can still type anything.</p>
          <div className="flex flex-wrap gap-1.5">
            {draft.keySources.map((k) => (
              <span key={k} className="inline-flex items-center gap-1 rounded-full border border-border bg-muted/40 py-1 pl-3 pr-1.5 text-xs font-medium">
                {k}
                <button type="button" onClick={() => set('keySources', draft.keySources.filter((x) => x !== k))} aria-label={`Remove ${k}`} className="rounded-full p-0.5 hover:bg-foreground/10"><X className="size-3" /></button>
              </span>
            ))}
          </div>
          <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); const v = newKey.trim(); if (v && !draft.keySources.includes(v)) set('keySources', [...draft.keySources, v]); setNewKey(''); }}>
            <Input value={newKey} onChange={(e) => setNewKey(e.target.value)} placeholder="Add one — e.g. Kiosk 2 (Lehi)" maxLength={80} />
            <Button type="submit" variant="outline" disabled={!newKey.trim()}>Add</Button>
          </form>
        </section>

        <section>
          <h3 className="flex items-center gap-1.5 text-sm font-semibold"><Timer className="size-4" />Coaching targets</h3>
          <div className="mt-2 grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-xs text-muted-foreground">Wait for a tech (minutes)</span>
              <Input type="number" min={1} max={240} value={draft.targetWaitMinutes} onChange={(e) => set('targetWaitMinutes', Math.max(1, Math.min(240, Number(e.target.value) || 1)))} suffix="min" />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs text-muted-foreground">Transfer time (minutes)</span>
              <Input type="number" min={1} max={240} value={draft.targetTransferMinutes} onChange={(e) => set('targetTransferMinutes', Math.max(1, Math.min(240, Number(e.target.value) || 1)))} suffix="min" />
            </label>
          </div>
          <p className="mt-1.5 text-xs text-muted-foreground">Clocks turn amber past the target and red at twice the target.</p>
        </section>
      </div>
    </Modal>
  );
}
