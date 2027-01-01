"use client";

import * as React from "react";
import { ChevronLeft, ChevronRight, ExternalLink, Loader2, ZoomIn, ZoomOut } from "lucide-react";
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
  forceCanvas = false,
  fitPage = false,
  allowedPages,
  loadPageBlob,
  pageCountHint,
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
  forceCanvas?: boolean;
  fitPage?: boolean;
  allowedPages?: number[];
  loadPageBlob?: (page: number) => Promise<Blob>;
  pageCountHint?: number;
}) {
  const [url, setUrl] = React.useState<string | null>(null);
  const [blob, setBlob] = React.useState<Blob | null>(null);
  const [error, setError] = React.useState("");
  const [loading, setLoading] = React.useState(true);
  const [pageCount, setPageCount] = React.useState(0);
  const [currentPage, setCurrentPage] = React.useState(page || 1);
  const [zoom, setZoom] = React.useState(fitPage ? 1 : 1.6);
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const scrollerRef = React.useRef<HTMLDivElement | null>(null);
  const dragRef = React.useRef<{ x: number; y: number; left: number; top: number } | null>(null);
  const [useCanvas, setUseCanvas] = React.useState(false);
  const pdfDocRef = React.useRef<{ numPages: number; getPage: (n: number) => Promise<any> } | null>(null);
  const onPageCountRef = React.useRef(onPageCount);
  const onPageChangeRef = React.useRef(onPageChange);
  onPageCountRef.current = onPageCount;
  onPageChangeRef.current = onPageChange;
  const allowedPagesKey = allowedPages && allowedPages.length > 0 ? allowedPages.join(",") : "";
  const pageList = React.useMemo(
    () => (allowedPagesKey ? allowedPagesKey.split(",").map((value) => Number(value)).filter((value) => value >= 1) : null),
    [allowedPagesKey],
  );

  React.useEffect(() => {
    if (page) setCurrentPage(page);
  }, [page]);

  React.useEffect(() => {
    let objectUrl: string | null = null;
    let cancelled = false;
    setLoading(true);
    setError("");
    const load = loadPageBlob
      ? loadPageBlob(currentPage)
      : loadBlob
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
  }, [token, assignmentId, templateId, kind, loadBlob, loadPageBlob, currentPage]);

  React.useEffect(() => {
    const coarse = typeof window !== "undefined" && window.matchMedia("(max-width: 900px), (pointer: coarse)").matches;
    setUseCanvas(Boolean(forceCanvas || fitPage || mobilePager || coarse));
  }, [mobilePager, forceCanvas, fitPage]);

  React.useEffect(() => {
    if (!blob || !useCanvas || loading) return;
    let cancelled = false;
    (async () => {
      try {
        const pdfjs = await loadPdfJs();
        if (!pdfDocRef.current || loadPageBlob) {
          const data = new Uint8Array(await blob.arrayBuffer());
          pdfDocRef.current = await pdfjs.getDocument({ data }).promise;
        }
        const doc = pdfDocRef.current;
        if (!doc || cancelled) return;
        const nextCount = pageCountHint || (pageList ? Math.max(...pageList, doc.numPages) : doc.numPages);
        setPageCount(nextCount);
        onPageCountRef.current?.(nextCount);
        const requested = pageList?.includes(currentPage) ? currentPage : pageList?.[0] || currentPage;
        const pageNumber = loadPageBlob ? 1 : Math.min(Math.max(requested, 1), doc.numPages);
        if (!loadPageBlob && pageNumber !== currentPage) {
          setCurrentPage(pageNumber);
          onPageChangeRef.current?.(pageNumber);
        }
        const pdfPage = await doc.getPage(pageNumber);
        const canvas = canvasRef.current;
        const scroller = scrollerRef.current;
        if (!canvas || cancelled) return;
        const base = pdfPage.getViewport({ scale: 1 });
        const width = scroller?.clientWidth || canvas.parentElement?.clientWidth || 360;
        const height = scroller?.clientHeight || canvas.parentElement?.clientHeight || 480;
        const fitWidth = Math.max(0.35, (width - 8) / base.width);
        const fitHeight = Math.max(0.35, (height - 8) / base.height);
        const fit = fitPage ? Math.min(fitWidth, fitHeight) : Math.max(0.8, fitWidth);
        const scaled = pdfPage.getViewport({ scale: fit * zoom });
        const context = canvas.getContext("2d");
        if (!context) return;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.floor(scaled.width * dpr);
        canvas.height = Math.floor(scaled.height * dpr);
        canvas.style.width = `${Math.floor(scaled.width)}px`;
        canvas.style.height = `${Math.floor(scaled.height)}px`;
        context.setTransform(dpr, 0, 0, dpr, 0, 0);
        await pdfPage.render({ canvasContext: context, viewport: scaled }).promise;
      } catch (error) {
        console.error("PDF page render failed", error);
        if (!cancelled) setUseCanvas(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [blob, currentPage, loadPageBlob, loading, pageCountHint, pageList, useCanvas, zoom, fitPage]);

  const openTab = async () => {
    try {
      const nextBlob = blob
        ? blob
        : loadBlob
          ? await loadBlob()
          : assignmentId && token
            ? await fetchAssignmentPdf(token, assignmentId, kind)
            : templateId && token
              ? await fetchTemplatePdf(token, templateId)
              : null;
      if (nextBlob) openBlobInNewTab(nextBlob);
    } catch {
      setError("Could not open the PDF.");
    }
  };

  const goToPage = (next: number) => {
    const max = pageCount || next;
    let target = Math.min(Math.max(next, 1), max);
    if (pageList) {
      if (next > currentPage) target = pageList.find((item) => item > currentPage) || currentPage;
      else if (next < currentPage) target = [...pageList].reverse().find((item) => item < currentPage) || currentPage;
      else target = pageList.includes(next) ? next : pageList[0];
    }
    setCurrentPage(target);
    onPageChangeRef.current?.(target);
    scrollerRef.current?.scrollTo({ top: 0, left: 0 });
  };

  const atFirst = pageList ? currentPage <= pageList[0] : currentPage <= 1;
  const atLast = pageList ? currentPage >= pageList[pageList.length - 1] : pageCount > 0 && currentPage >= pageCount;
  const visibleIndex = pageList ? Math.max(1, pageList.indexOf(currentPage) + 1) : currentPage;
  const visibleTotal = pageList ? pageList.length : pageCount;

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    dragRef.current = { x: event.clientX, y: event.clientY, left: scroller.scrollLeft, top: scroller.scrollTop };
    scroller.setPointerCapture(event.pointerId);
  };
  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const scroller = scrollerRef.current;
    const drag = dragRef.current;
    if (!scroller || !drag) return;
    scroller.scrollLeft = drag.left - (event.clientX - drag.x);
    scroller.scrollTop = drag.top - (event.clientY - drag.y);
  };
  const onPointerUp = () => {
    dragRef.current = null;
  };

  return (
    <div className="flex h-full min-h-[280px] flex-col overflow-hidden rounded-2xl border border-border/40 bg-muted/20">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/30 px-3 py-2">
        <p className="min-w-0 flex-1 truncate text-[11px] font-semibold text-muted-foreground">{title}</p>
        <div className="flex flex-wrap items-center gap-1">
          {useCanvas && (
            <>
              <Button type="button" variant="outline" size="sm" className="h-9 px-2" disabled={atFirst} onClick={() => goToPage(currentPage - 1)}>
                Prev
              </Button>
              <Button type="button" variant="outline" size="sm" className="h-9 px-2" disabled={atLast} onClick={() => goToPage(currentPage + 1)}>
                Next
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-9 px-2"
                onClick={() => setZoom((value) => Math.max(0.4, Number((value - 0.2).toFixed(1))))}
                aria-label="Zoom out"
              >
                <ZoomOut className="h-4 w-4" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-9 px-2"
                onClick={() => setZoom(1)}
                aria-label="Fit page"
              >
                Fit
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-9 px-2"
                onClick={() => setZoom((value) => Math.min(3, Number((value + 0.2).toFixed(1))))}
                aria-label="Zoom in"
              >
                <ZoomIn className="h-4 w-4" />
              </Button>
            </>
          )}
          <Button type="button" variant="ghost" size="sm" className="h-9 gap-1 text-[12px]" onClick={openTab}>
            <ExternalLink className="h-3 w-3" />
            Open PDF
          </Button>
        </div>
      </div>
      {loading ? (
        <div className="flex flex-1 items-center justify-center">
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground/40" />
        </div>
      ) : error ? (
        <div className="flex flex-1 items-center justify-center px-4 text-center text-xs text-muted-foreground">{error}</div>
      ) : useCanvas ? (
        <div className="flex min-h-0 flex-1 flex-col">
          <div
            ref={scrollerRef}
            className="min-h-0 flex-1 cursor-grab overflow-auto bg-white p-1 active:cursor-grabbing"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
          >
            <canvas ref={canvasRef} className="mx-auto block" />
          </div>
          <p className="px-3 pt-1 text-center text-[11px] text-muted-foreground">
            The full page is shown. Zoom in to read small print, then drag or scroll to move around.
          </p>
          <div className="sticky bottom-0 z-10 flex shrink-0 items-center justify-between gap-2 border-t border-border/30 bg-background px-3 py-2">
            <Button type="button" variant="outline" className="h-11 px-3" disabled={atFirst} onClick={() => goToPage(currentPage - 1)}>
              <ChevronLeft className="h-4 w-4" />
              Previous
            </Button>
            <p className="text-sm font-semibold">
              Page {visibleIndex}
              {visibleTotal ? ` of ${visibleTotal}` : ""}
            </p>
            <Button type="button" variant="outline" className="h-11 px-3" disabled={atLast} onClick={() => goToPage(currentPage + 1)}>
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
