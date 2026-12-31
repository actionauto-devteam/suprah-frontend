'use client';

import * as React from 'react';
import { dealDeskApi } from '@/lib/deal-desk/api';

function minutes(ms: number | null) {
  if (ms == null) return '—';
  return `${Math.round(ms / 60000)} min`;
}

export function FmScoreboardView() {
  const [data, setData] = React.useState<Awaited<ReturnType<typeof dealDeskApi.fmClockScoreboard>> | null>(null);
  const [error, setError] = React.useState('');
  React.useEffect(() => {
    dealDeskApi.fmClockScoreboard().then(setData).catch((err) => setError(err.message || 'Could not load the scoreboard'));
  }, []);
  if (error) return <p className="text-sm text-rose-600">{error}</p>;
  if (!data) return <p className="text-sm text-muted-foreground">Loading today’s FM scoreboard…</p>;
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">{data.hardDealDefinition}</p>
      <div className="overflow-x-auto rounded-2xl border border-border">
        <table className="w-full min-w-[36rem] text-left text-sm">
          <thead className="bg-muted/40 text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-3 py-2">Finance Manager</th>
              <th className="px-3 py-2">Avg first response</th>
              <th className="px-3 py-2">Median</th>
              <th className="px-3 py-2">Deals worked</th>
              <th className="px-3 py-2">Hard deals</th>
              <th className="px-3 py-2">Reassigned away</th>
            </tr>
          </thead>
          <tbody>
            {data.rows.map((row) => (
              <tr key={row.fmId} className="border-t border-border">
                <td className="px-3 py-2 font-medium">{row.name}</td>
                <td className="px-3 py-2 tabular-nums">{minutes(row.averageFirstResponseMs)}</td>
                <td className="px-3 py-2 tabular-nums">{minutes(row.medianFirstResponseMs)}</td>
                <td className="px-3 py-2 tabular-nums">{row.dealsWorked}</td>
                <td className="px-3 py-2 tabular-nums">{row.hardDeals}</td>
                <td className="px-3 py-2 tabular-nums">{row.reassignedAway}</td>
              </tr>
            ))}
            {!data.rows.length && (
              <tr><td className="px-3 py-4 text-muted-foreground" colSpan={6}>No FM clock activity yet today.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
