"use client";

import * as React from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAppSafety } from "@/hooks/useAppSafety";
import { listAdminReports, resolveAdminReport } from "@/lib/api/app-safety";
import {
  REPORT_REASON_LABELS,
  REPORT_SURFACES,
  REPORT_SURFACE_LABELS,
  type ContentReport,
  type ReportReason,
  type ReportSurface,
} from "@/lib/app-safety";
import { userErrorMessage } from "@/lib/user-error";

export function ContentReportsQueue() {
  const { available, unavailable } = useAppSafety();
  const [status, setStatus] = React.useState("open");
  const [surface, setSurface] = React.useState("all");
  const [page, setPage] = React.useState(1);
  const [rows, setRows] = React.useState<ContentReport[]>([]);
  const [totalPages, setTotalPages] = React.useState(1);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [notes, setNotes] = React.useState<Record<string, string>>({});
  const [busyId, setBusyId] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    if (!available) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await listAdminReports({
        status: status === "all" ? undefined : status,
        surface: surface === "all" ? undefined : surface,
        page,
        limit: 20,
      });
      setRows(data.results);
      setTotalPages(data.pagination.totalPages || 1);
    } catch (err) {
      setError(userErrorMessage(err, "load content reports"));
    } finally {
      setLoading(false);
    }
  }, [available, page, status, surface]);

  React.useEffect(() => {
    void load();
  }, [load]);

  const act = async (report: ContentReport, next: "resolved" | "dismissed") => {
    setBusyId(report.id);
    try {
      await resolveAdminReport(report.id, {
        status: next,
        resolution: notes[report.id]?.trim() || undefined,
      });
      toast.success(next === "resolved" ? "Report resolved" : "Report dismissed");
      await load();
    } catch (err) {
      toast.error(userErrorMessage(err, "update this report"));
    } finally {
      setBusyId(null);
    }
  };

  if (unavailable) {
    return (
      <p className="text-sm text-muted-foreground">
        Content reports are not available on this server yet.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row">
        <Select value={status} onValueChange={(value) => { setStatus(value); setPage(1); }}>
          <SelectTrigger className="min-h-11 w-full sm:w-44">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="open">Open</SelectItem>
            <SelectItem value="resolved">Resolved</SelectItem>
            <SelectItem value="dismissed">Dismissed</SelectItem>
            <SelectItem value="all">All statuses</SelectItem>
          </SelectContent>
        </Select>
        <Select value={surface} onValueChange={(value) => { setSurface(value); setPage(1); }}>
          <SelectTrigger className="min-h-11 w-full sm:w-52">
            <SelectValue placeholder="Surface" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All chats</SelectItem>
            {REPORT_SURFACES.map((value) => (
              <SelectItem key={value} value={value}>
                {REPORT_SURFACE_LABELS[value]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {loading ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" /> Loading reports…
        </p>
      ) : error ? (
        <p className="text-sm text-destructive">{error}</p>
      ) : rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">No reports in this view.</p>
      ) : (
        <ul className="space-y-3">
          {rows.map((report) => (
            <li key={report.id} className="space-y-3 rounded-2xl border border-border/60 bg-card p-4">
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <span className="font-semibold text-foreground">
                  {REPORT_SURFACE_LABELS[report.surface as ReportSurface] || report.surface}
                </span>
                <span>·</span>
                <span>{REPORT_REASON_LABELS[report.reason as ReportReason] || report.reason}</span>
                <span>·</span>
                <span className="uppercase">{report.status}</span>
                <span>·</span>
                <span>{new Date(report.createdAt).toLocaleString()}</span>
              </div>
              <p className="text-sm">
                Reported {report.targetKind === "ai_reply" ? "AI reply" : "message"}
                {report.reportedLabel ? ` from ${report.reportedLabel}` : ""}.
              </p>
              {report.messageSnapshot?.body && (
                <blockquote className="rounded-xl bg-muted/50 px-3 py-2 text-sm whitespace-pre-wrap">
                  {report.messageSnapshot.body}
                </blockquote>
              )}
              {report.details && <p className="text-sm text-muted-foreground">{report.details}</p>}
              {report.status === "open" ? (
                <div className="space-y-2">
                  <Textarea
                    value={notes[report.id] || ""}
                    onChange={(event) =>
                      setNotes((prev) => ({ ...prev, [report.id]: event.target.value }))
                    }
                    placeholder="Resolution note (optional)"
                    className="min-h-20"
                  />
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      className="min-h-11"
                      disabled={busyId === report.id}
                      onClick={() => void act(report, "resolved")}
                    >
                      Resolve
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      className="min-h-11"
                      disabled={busyId === report.id}
                      onClick={() => void act(report, "dismissed")}
                    >
                      Dismiss
                    </Button>
                  </div>
                </div>
              ) : (
                report.resolution && (
                  <p className="text-sm text-muted-foreground">Note: {report.resolution}</p>
                )
              )}
            </li>
          ))}
        </ul>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-between">
          <Button type="button" variant="outline" className="min-h-11" disabled={page <= 1} onClick={() => setPage((n) => n - 1)}>
            Previous
          </Button>
          <span className="text-sm text-muted-foreground">
            Page {page} of {totalPages}
          </span>
          <Button
            type="button"
            variant="outline"
            className="min-h-11"
            disabled={page >= totalPages}
            onClick={() => setPage((n) => n + 1)}
          >
            Next
          </Button>
        </div>
      )}
    </div>
  );
}
