"use client";

import * as React from "react";
import { Download, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { downloadBlob } from "@/lib/api/employee-documents";

export function PublicPdfCopyView({
  title,
  filename,
  loadPdf,
  preview = false,
}: {
  title: string;
  filename: string;
  loadPdf: () => Promise<Blob>;
  preview?: boolean;
}) {
  const [url, setUrl] = React.useState("");
  const [blob, setBlob] = React.useState<Blob | null>(null);
  const [error, setError] = React.useState("");
  const [loading, setLoading] = React.useState(!preview);

  React.useEffect(() => {
    if (preview) return;
    let objectUrl = "";
    let cancelled = false;
    setLoading(true);
    loadPdf()
      .then((next) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(next);
        setBlob(next);
        setUrl(objectUrl);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "This copy couldn't be opened.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [loadPdf, preview]);

  if (loading) {
    return (
      <div className="flex min-h-[50dvh] items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white px-5 py-8 text-center" data-testid="tda-public-error">
        <h1 className="text-lg font-semibold text-slate-900">This copy couldn&apos;t be opened</h1>
        <p className="mt-2 text-base leading-relaxed text-slate-600">{error}</p>
      </div>
    );
  }

  return (
    <div className="space-y-4" data-testid="tda-signed-copy">
      <div className="rounded-2xl border border-slate-200 bg-white px-4 py-5">
        <h1 className="text-xl font-semibold text-slate-900">{title}</h1>
        <p className="mt-1 text-sm text-slate-600">This copy is read-only. You can download the PDF to keep it.</p>
      </div>
      {preview ? (
        <div className="rounded-2xl border border-slate-200 bg-white px-4 py-10 text-center text-sm text-slate-600">
          Mocked signed agreement PDF preview.
        </div>
      ) : url ? (
        <iframe title={title} src={url} className="h-[70dvh] w-full rounded-2xl border border-slate-200 bg-white" />
      ) : null}
      <Button
        type="button"
        className="h-12 w-full text-base"
        disabled={!blob && !preview}
        onClick={() => {
          if (blob) downloadBlob(blob, filename);
        }}
        data-testid="tda-signed-copy-pdf"
      >
        <Download className="h-4 w-4" />
        Download PDF
      </Button>
    </div>
  );
}
