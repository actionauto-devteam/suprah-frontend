"use client";

import * as React from "react";
import { ExternalLink, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { fetchAssignmentPdf, fetchTemplatePdf, openBlobInNewTab } from "@/lib/api/employee-documents";

export function PdfFrame({
  token,
  assignmentId,
  templateId,
  kind = "template",
  title = "PDF preview",
  loadBlob,
}: {
  token?: string;
  assignmentId?: string;
  templateId?: string;
  kind?: "template" | "signed";
  title?: string;
  loadBlob?: () => Promise<Blob>;
}) {
  const [url, setUrl] = React.useState<string | null>(null);
  const [error, setError] = React.useState("");
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    let objectUrl: string | null = null;
    let cancelled = false;
    setLoading(true);
    setError("");
    const load = loadBlob
      ? loadBlob()
      : assignmentId && token
        ? fetchAssignmentPdf(token, assignmentId, kind)
        : templateId && token
          ? fetchTemplatePdf(token, templateId)
          : Promise.reject(new Error("Missing PDF id"));
    load
      .then((blob) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
      })
      .catch(() => {
        if (!cancelled) setError("Could not load the PDF preview.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [token, assignmentId, templateId, kind, loadBlob]);

  const openTab = async () => {
    try {
      const blob = loadBlob
        ? await loadBlob()
        : assignmentId && token
          ? await fetchAssignmentPdf(token, assignmentId, kind)
          : templateId && token
            ? await fetchTemplatePdf(token, templateId)
            : null;
      if (blob) openBlobInNewTab(blob);
    } catch {
      setError("Could not open the PDF.");
    }
  };

  return (
    <div className="flex h-full min-h-[280px] flex-col overflow-hidden rounded-2xl border border-border/40 bg-muted/20">
      <div className="flex items-center justify-between gap-2 border-b border-border/30 px-3 py-2">
        <p className="truncate text-[11px] font-semibold text-muted-foreground">{title}</p>
        <Button type="button" variant="ghost" size="sm" className="h-7 gap-1 text-[11px]" onClick={openTab}>
          <ExternalLink className="h-3 w-3" />
          Open PDF in new tab
        </Button>
      </div>
      {loading ? (
        <div className="flex flex-1 items-center justify-center">
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground/40" />
        </div>
      ) : error ? (
        <div className="flex flex-1 items-center justify-center px-4 text-center text-xs text-muted-foreground">{error}</div>
      ) : url ? (
        <iframe title={title} src={url} className="h-full min-h-[320px] w-full flex-1 bg-white" />
      ) : null}
    </div>
  );
}
