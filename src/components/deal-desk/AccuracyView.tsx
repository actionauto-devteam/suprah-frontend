'use client';

/**
 * Approval accuracy — how often DealersCloud matched the desk’s prediction.
 * Hidden (a short note) when the server says the flag is off.
 */
import * as React from 'react';
import Link from 'next/link';
import { ArrowLeft, Target } from 'lucide-react';
import { Button, Card, CardHeader, ErrorBanner, Input, PageHeader, Pill, Select, Skeleton, StatTile } from './ui';
import { dealDeskApi } from '@/lib/deal-desk/api';
import { formatShare, formatPaymentGap, accuracyFromPayload, dateInputValue, reasonLabel, weekAccuracyLine, type AccuracyReport, type ScoreCounts } from '@/lib/deal-desk/approvalAccuracy';
import { formatTurnCarHitRate, shareMethodLabel } from '@/lib/deal-desk/turnCars';
import { shortTime } from '@/lib/deal-desk/format';

type ReportState = AccuracyReport | 'off' | null;

export function AccuracyView() {
  const [from, setFrom] = React.useState('');
  const [to, setTo] = React.useState('');
  const [lenderId, setLenderId] = React.useState('');
  const [lenders, setLenders] = React.useState<{ id: string; name: string }[]>([]);
  const [report, setReport] = React.useState<ReportState>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(true);
  const seeded = React.useRef(false);

  const load = React.useCallback(async (range: { from?: string; to?: string; lenderId?: string }, rememberLenders: boolean) => {
    setLoading(true);
    setError(null);
    try {
      const data = await dealDeskApi.approvalAccuracy(range);
      const parsed = accuracyFromPayload(data);
      if (!parsed) {
        setReport('off');
        return;
      }
      setReport(parsed);
      if (rememberLenders) {
        setLenders(parsed.byLender.filter((row) => row.lenderId).map((row) => ({ id: row.lenderId, name: row.lenderName })));
      }
    } catch (e: any) {
      setError(e?.message || 'Couldn’t load approval accuracy');
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    let cancel = false;
    dealDeskApi
      .approvalAccuracySummary('week')
      .then((summary) => {
        if (cancel) return;
        if (!summary || (summary as { enabled?: boolean }).enabled === false) {
          setReport('off');
          setLoading(false);
          return;
        }
        const nextFrom = dateInputValue((summary as { from?: string }).from);
        const nextTo = dateInputValue((summary as { to?: string }).to);
        setFrom(nextFrom);
        setTo(nextTo);
        seeded.current = true;
        return load({ from: (summary as { from?: string }).from || nextFrom, to: (summary as { to?: string }).to || nextTo }, true);
      })
      .catch((e: any) => {
        if (cancel) return;
        setError(e?.message || 'Couldn’t load approval accuracy');
        setLoading(false);
      });
    return () => {
      cancel = true;
    };
  }, [load]);

  const apply = () => {
    load({ from: from || undefined, to: to || undefined, lenderId: lenderId || undefined }, !lenderId);
  };

  return (
    <div className="mx-auto w-full max-w-[1200px] px-3 pb-24 sm:px-6">
      <PageHeader
        back={
          <Link href="/crm/deal-desk" className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
            <ArrowLeft className="size-3.5" /> Deal Queue
          </Link>
        }
        kicker="Deal Desk"
        title="Approval accuracy"
        subtitle="How often DealersCloud approved the deal the way the desk predicted."
      />

      {report === 'off' ? (
        <Card className="p-8 text-center text-sm text-muted-foreground">Approval tracking isn’t turned on.</Card>
      ) : (
        <>
          <div className="mb-4 flex flex-wrap items-end gap-2">
            <label className="flex flex-col gap-1 text-xs font-medium text-foreground/80">
              From
              <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium text-foreground/80">
              To
              <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
            </label>
            <label className="flex min-w-[12rem] flex-col gap-1 text-xs font-medium text-foreground/80">
              Lender
              <Select value={lenderId} onChange={(e) => setLenderId(e.target.value)} aria-label="Lender">
                <option value="">All lenders</option>
                {lenders.map((lender) => (
                  <option key={lender.id} value={lender.id}>{lender.name}</option>
                ))}
              </Select>
            </label>
            <Button type="button" variant="outline" onClick={apply}>Apply</Button>
          </div>

          {error && <ErrorBanner message={error} onRetry={apply} />}
          {loading && report == null ? (
            <div className="grid gap-3 sm:grid-cols-3">
              <Skeleton className="h-24" />
              <Skeleton className="h-24" />
              <Skeleton className="h-24" />
            </div>
          ) : report ? (
            <ReportBody report={report} />
          ) : null}
        </>
      )}
    </div>
  );
}

function ReportBody({ report }: { report: AccuracyReport }) {
  const totals = report.totals;
  return (
    <div className="space-y-4">
      <div className="flex gap-3 overflow-x-auto pb-1 [scrollbar-width:none] sm:grid sm:grid-cols-3 xl:grid-cols-6">
        <StatTile label="Outcomes" value={totals.outcomes} sub={`${totals.unscored} unscored`} icon={<Target className="size-3.5" />} />
        <StatTile label="Scored" value={totals.scored} sub={`${totals.hits} hits`} />
        <StatTile label="Hit rate" value={formatShare(report.hitRate)} sub={`${totals.hits} of ${totals.scored}`} tone="good" />
        <StatTile label="Partial rate" value={formatShare(report.partialRate)} sub={`${totals.partials} partials`} tone="warn" />
        <StatTile label="Miss rate" value={formatShare(report.missRate)} sub={`${totals.misses} misses`} tone="bad" />
        <StatTile label="Walked" value={report.walkedCount} sub="customer walked" />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <ScoreTable title="By lender" kicker="Lenders" rows={report.byLender.map((row) => ({ key: row.lenderId || row.lenderName, name: row.lenderName, score: row }))} />
        <ScoreTable title="By finance manager" kicker="F&I" rows={report.byFm.map((row) => ({ key: row.fmId || row.fmName, name: row.fmName, score: row }))} />
        <ScoreTable
          title="By approver"
          kicker="Who predicted"
          rows={report.byApprover.map((row) => ({
            key: `${row.type}-${row.userId || row.userName}`,
            name: row.userName,
            hint: row.type,
            score: row,
          }))}
        />
        <ScoreTable
          title="By rule"
          kicker="Lender rules"
          rows={report.byRule.map((row) => ({
            key: `${row.ruleId}-${row.version ?? ''}`,
            name: row.ruleId || 'Rule',
            hint: row.version != null ? `v${row.version}` : '',
            score: row,
          }))}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader kicker="Dollars" title="Payment gap" />
          <div className="grid grid-cols-3 gap-2 px-4 py-4 sm:px-5">
            <Mini k="Average" v={formatPaymentGap(report.paymentGap?.average)} />
            <Mini k="Median" v={formatPaymentGap(report.paymentGap?.median)} />
            <Mini k="Count" v={report.paymentGap ? String(report.paymentGap.count) : '—'} />
          </div>
          <p className="px-4 pb-4 text-xs text-muted-foreground sm:px-5">Actual payment minus the predicted payment.</p>
        </Card>
        <Card>
          <CardHeader kicker="Why it missed" title="Top miss reasons" />
          {report.topMissReasons.length ? (
            <ul className="divide-y divide-border/70">
              {report.topMissReasons.map((row) => (
                <li key={row.reasonCode || row.label} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm sm:px-5">
                  <span>{row.label || reasonLabel(row.reasonCode) || 'Other'}</span>
                  <span className="font-semibold tabular-nums">{row.count}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-5 py-8 text-center text-sm text-muted-foreground">No misses in this range.</p>
          )}
        </Card>
      </div>

      <Card>
        <CardHeader kicker="Recent" title="Recent misses" />
        {report.recentMisses.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="text-[11px] uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-4 py-2 font-medium sm:px-5">Deal</th>
                  <th className="px-3 py-2 font-medium">Lender</th>
                  <th className="px-3 py-2 font-medium">Reason</th>
                  <th className="px-3 py-2 text-right font-medium">Payment gap</th>
                  <th className="px-3 py-2 font-medium">Predicted</th>
                  <th className="px-4 py-2 font-medium sm:px-5">Recorded</th>
                </tr>
              </thead>
              <tbody>
                {report.recentMisses.map((row) => (
                  <tr key={`${row.dealId}-${row.recordedAt}`} className="border-t border-border/70">
                    <td className="px-4 py-2.5 sm:px-5">
                      <Link href={row.href} className="font-medium text-primary hover:underline">#{row.dealNumber || row.dealId}</Link>
                    </td>
                    <td className="px-3 py-2.5">{row.lenderName || '—'}</td>
                    <td className="px-3 py-2.5">
                      <div>{row.reasonLabel || '—'}</div>
                      {row.reason && <div className="text-xs text-muted-foreground">{row.reason}</div>}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{formatPaymentGap(row.paymentGap)}</td>
                    <td className="px-3 py-2.5 text-xs text-muted-foreground">{row.predictedAt ? shortTime(row.predictedAt) : '—'}</td>
                    <td className="px-4 py-2.5 text-xs text-muted-foreground sm:px-5">{row.recordedAt ? shortTime(row.recordedAt) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="px-5 py-8 text-center text-sm text-muted-foreground">No recent misses.</p>
        )}
      </Card>

      {report.turnCars && <TurnCarsAccuracy report={report.turnCars} />}
    </div>
  );
}

function TurnCarsAccuracy({ report }: { report: NonNullable<AccuracyReport['turnCars']> }) {
  return (
    <div className="space-y-4" data-testid="turn-cars-accuracy">
      <div className="flex gap-3 overflow-x-auto pb-1 [scrollbar-width:none] sm:grid sm:grid-cols-4">
        <StatTile label="Turn cars offered" value={report.offered} sub="deals with options" />
        <StatTile label="Chosen" value={report.chosen} sub="switched to a turn car" />
        <StatTile label="Sold" value={report.sold} sub="signed or funded" tone="good" />
        <StatTile label="Hit rate" value={formatTurnCarHitRate(report.rate)} sub={`${report.sold} of ${report.offered}`} tone="good" />
      </div>
      <Card>
        <CardHeader kicker="Turn cars" title="By lender" />
        {report.byLender.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-left text-sm">
              <thead className="text-[11px] uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-4 py-2 font-medium sm:px-5">Lender</th>
                  <th className="px-2 py-2 text-right font-medium">Offered</th>
                  <th className="px-2 py-2 text-right font-medium">Chosen</th>
                  <th className="px-2 py-2 text-right font-medium">Sold</th>
                  <th className="px-4 py-2 text-right font-medium sm:px-5">Hit rate</th>
                </tr>
              </thead>
              <tbody>
                {report.byLender.map((row) => (
                  <tr key={row.lenderId || row.lenderName} className="border-t border-border/70">
                    <td className="px-4 py-2.5 sm:px-5">{row.lenderName}</td>
                    <td className="px-2 py-2.5 text-right tabular-nums">{row.offered}</td>
                    <td className="px-2 py-2.5 text-right tabular-nums">{row.chosen}</td>
                    <td className="px-2 py-2.5 text-right tabular-nums">{row.sold}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums sm:px-5">{formatTurnCarHitRate(row.rate)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="px-5 py-8 text-center text-sm text-muted-foreground">No turn-car lender results in this range.</p>
        )}
      </Card>
      <Card>
        <CardHeader kicker="Customer link" title="Share method" />
        <div className="grid grid-cols-2 gap-2 px-4 py-4 sm:grid-cols-4 sm:px-5">
          <Mini k="Links" v={String(report.customerLink.created)} />
          <Mini k="Views" v={String(report.customerLink.views)} />
          <Mini k="Picks" v={String(report.customerLink.picks)} />
          <Mini k="Sold after pick" v={String(report.customerLink.soldAfterPick)} />
        </div>
        <ul className="divide-y divide-border/70">
          {(['text', 'copy', 'in_person', 'unshared'] as const).map((method) => (
            <li key={method} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm sm:px-5">
              <span>{shareMethodLabel(method)}</span>
              <span className="font-semibold tabular-nums">{report.customerLink.byMethod[method]}</span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

function ScoreTable({ title, kicker, rows }: { title: string; kicker: string; rows: { key: string; name: string; hint?: string; score: ScoreCounts }[] }) {
  return (
    <Card>
      <CardHeader kicker={kicker} title={title} />
      {rows.length ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] text-left text-sm">
            <thead className="text-[11px] uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-4 py-2 font-medium sm:px-5">Name</th>
                <th className="px-2 py-2 text-right font-medium">Hits</th>
                <th className="px-2 py-2 text-right font-medium">Partial</th>
                <th className="px-2 py-2 text-right font-medium">Miss</th>
                <th className="px-2 py-2 text-right font-medium">Walked</th>
                <th className="px-2 py-2 text-right font-medium">Scored</th>
                <th className="px-2 py-2 text-right font-medium">Hit</th>
                <th className="px-2 py-2 text-right font-medium">Partial</th>
                <th className="px-4 py-2 text-right font-medium sm:px-5">Miss</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.key} className="border-t border-border/70">
                  <td className="px-4 py-2.5 sm:px-5">
                    <div className="font-medium">{row.name}</div>
                    {row.hint && <div className="text-[11px] text-muted-foreground">{row.hint}</div>}
                  </td>
                  <td className="px-2 py-2.5 text-right tabular-nums">{row.score.hits}</td>
                  <td className="px-2 py-2.5 text-right tabular-nums">{row.score.partials}</td>
                  <td className="px-2 py-2.5 text-right tabular-nums">{row.score.misses}</td>
                  <td className="px-2 py-2.5 text-right tabular-nums">{row.score.walked}</td>
                  <td className="px-2 py-2.5 text-right tabular-nums">{row.score.scored}</td>
                  <td className="px-2 py-2.5 text-right tabular-nums">{formatShare(row.score.hitRate)}</td>
                  <td className="px-2 py-2.5 text-right tabular-nums">{formatShare(row.score.partialRate)}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums sm:px-5">{formatShare(row.score.missRate)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="px-5 py-8 text-center text-sm text-muted-foreground">Nothing in this range.</p>
      )}
    </Card>
  );
}

function Mini({ k, v }: { k: string; v: string }) {
  return (
    <div className="rounded-lg bg-muted/60 px-2.5 py-2">
      <div className="text-[10px] uppercase tracking-wide text-muted-foreground">{k}</div>
      <div className="text-sm font-semibold tabular-nums">{v}</div>
    </div>
  );
}

export function AccuracyWeekLink() {
  const [line, setLine] = React.useState<string | null>(null);
  React.useEffect(() => {
    let cancel = false;
    dealDeskApi
      .approvalAccuracySummary('week')
      .then((summary) => {
        if (cancel) return;
        setLine(weekAccuracyLine(summary));
      })
      .catch(() => {
        if (!cancel) setLine(null);
      });
    return () => {
      cancel = true;
    };
  }, []);
  if (!line) return null;
  return (
    <Link href="/crm/deal-desk/accuracy" className="mt-5 flex items-center justify-between gap-3 rounded-2xl border border-black/[0.07] bg-card/70 px-4 py-3 text-sm font-medium shadow-sm transition hover:-translate-y-0.5 hover:border-primary/40 dark:border-white/[0.08]">
      <span>{line}</span>
      <Pill className="border-primary/30 bg-primary/10 text-primary">Accuracy</Pill>
    </Link>
  );
}
