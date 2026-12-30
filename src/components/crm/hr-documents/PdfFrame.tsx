"use client";

import * as React from "react";
import { ChevronLeft, ChevronRight, ExternalLink, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { fetchAssignmentPdf, fetchTemplatePdf, openBlobInNewTab } from "@/lib/api/employee-documents";

type PdfJsModule = typeof import("pdfjs-dist");

async function loadPdfJs(): Promise<PdfJsModule> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;
  return pdfjs;
}

export function PdfFrame({
  token,
  assignmentId,
  templateId,
  kind = "template",
  title = "PDF preview",
  loadBlob,
  page,
  onPageCount,
  onPageChange,
  mobilePager = false,
}: {
  token?: string;
  assignmentId?: string;
  templateId?: string;
  kind?: "template" | "signed";
  title?: string;
  loadBlob?: () => Promise<Blob>;
  page?: number;
  onPageCount?: (count: number) => void;
  onPageChange?: (page: number) => void;
  mobilePager?: boolean;
}) {
  const [url, setUrl] = React.useState<string | null>(null);
  const [blob, setBlob] = React.useState<Blob | null>(null);
  const [error, setError] = React.useState("");
  const [loading, setLoading] = React.useState(true);
  const [pageCount, setPageCount] = React.useState(0);
  const [currentPage, setCurrentPage] = React.useState(page || 1);
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const [useCanvas, setUseCanvas] = React.useState(false);

  React.useEffect(() => {
    if (page) setCurrentPage(page);
  }, [page]);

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
      .then((nextBlob) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(nextBlob);
        setBlob(nextBlob);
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

  React.useEffect(() => {
    const coarse = typeof window !== "undefined" && window.matchMedia("(max-width: 900px), (pointer: coarse)").matches;
    setUseCanvas(Boolean(mobilePager || coarse));
  }, [mobilePager]);

  React.useEffect(() => {
    if (!blob || !useCanvas) return;
    let cancelled = false;
    (async () => {
      try {
        const pdfjs = await loadPdfJs();
        const data = new Uint8Array(await blob.arrayBuffer());
        const doc = await pdfjs.getDocument({ data }).promise;
        if (cancelled) return;
        setPageCount(doc.numPages);
        onPageCount?.(doc.numPages);
        const pageNumber = Math.min(Math.max(currentPage, 1), doc.numPages);
        const pdfPage = await doc.getPage(pageNumber);
        const canvas = canvasRef.current;
        if (!canvas || cancelled) return;
        const viewport = pdfPage.getViewport({ scale: 1 });
        const width = canvas.parentElement?.clientWidth || 360;
        const scale = Math.max(0.6, width / viewport.width);
        const scaled = pdfPage.getViewport({ scale });
        const context = canvas.getContext("2d");
        if (!context) return;
        canvas.width = scaled.width;
        canvas.height = scaled.height;
        await pdfPage.render({ canvasContext: context, viewport: scaled }).promise;
      } catch {
        if (!cancelled) setUseCanvas(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [blob, currentPage, onPageCount, useCanvas]);

  const openTab = async () => {
    try {
      const nextBlob = loadBlob
        ? await loadBlob()
        : assignmentId && token
          ? await fetchAssignmentPdf(token, assignmentId, kind)
          : templateId && token
            ? await fetchTemplatePdf(token, templateId)
            : blob;
      if (nextBlob) openBlobInNewTab(nextBlob);
    } catch {
      setError("Could not open the PDF.");
    }
  };

  return (
    <div className="flex h-full min-h-[280px] flex-col overflow-hidden rounded-2xl border border-border/40 bg-muted/20">
      <div className="flex items-center justify-between gap-2 border-b border-border/30 px-3 py-2">
        <p className="truncate text-[11px] font-semibold text-muted-foreground">{title}</p>
        <Button type="button" variant="ghost" size="sm" className="h-9 gap-1 text-[12px]" onClick={openTab}>
          <ExternalLink className="h-3 w-3" />
          Open PDF
        </Button>
      </div>
      {loading ? (
        <div className="flex flex-1 items-center justify-center">
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground/40" />
        </div>
      ) : error ? (
        <div className="flex flex-1 items-center justify-center px-4 text-center text-xs text-muted-foreground">{error}</div>
      ) : useCanvas ? (
        <div className="flex flex-1 flex-col">
          <div className="flex-1 overflow-auto bg-white p-2">
            <canvas ref={canvasRef} className="mx-auto h-auto w-full" />
          </div>
          <div className="flex items-center justify-between gap-2 border-t border-border/30 px-3 py-2">
            <Button
              type="button"
              variant="outline"
              className="h-11 px-3"
              disabled={currentPage <= 1}
              onClick={() => {
                const next = Math.max(1, currentPage - 1);
                setCurrentPage(next);
                onPageChange?.(next);
              }}
            >
              <ChevronLeft className="h-4 w-4" />
              Previous
            </Button>
            <p className="text-sm font-semibold">
              Page {currentPage}
              {pageCount ? ` of ${pageCount}` : ""}
            </p>
            <Button
              type="button"
              variant="outline"
              className="h-11 px-3"
              disabled={pageCount > 0 && currentPage >= pageCount}
              onClick={() => {
                const next = currentPage + 1;
                setCurrentPage(next);
                onPageChange?.(next);
              }}
            >
              Next
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      ) : url ? (
        <iframe title={title} src={url} className="h-full min-h-[320px] w-full flex-1 bg-white" />
      ) : null}
    </div>
  );
}
