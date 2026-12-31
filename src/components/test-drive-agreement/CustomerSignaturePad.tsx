"use client";

import * as React from "react";
import { Eraser } from "lucide-react";
import { Button } from "@/components/ui/button";

const MIN_INK_PIXELS = 40;
const MAX_DATA_URL_CHARS = 300_000;
const MAX_PNG_BYTES = 180_000;

function dataUrlBytes(dataUrl: string): number {
  const comma = dataUrl.indexOf(",");
  if (comma < 0) return dataUrl.length;
  return Math.floor(((dataUrl.length - comma - 1) * 3) / 4);
}

function canvasHasInk(canvas: HTMLCanvasElement): boolean {
  const context = canvas.getContext("2d");
  if (!context) return false;
  const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
  let ink = 0;
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] > 12) {
      ink += 1;
      if (ink >= MIN_INK_PIXELS) return true;
    }
  }
  return false;
}

function exportSignature(canvas: HTMLCanvasElement): string | null {
  if (!canvasHasInk(canvas)) return null;
  let qualityCanvas = canvas;
  let dataUrl = qualityCanvas.toDataURL("image/png");
  let scale = 1;
  while ((dataUrl.length > MAX_DATA_URL_CHARS || dataUrlBytes(dataUrl) > MAX_PNG_BYTES) && scale > 0.35) {
    scale -= 0.15;
    const next = document.createElement("canvas");
    next.width = Math.max(1, Math.round(canvas.width * scale));
    next.height = Math.max(1, Math.round(canvas.height * scale));
    const context = next.getContext("2d");
    if (!context) break;
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, next.width, next.height);
    context.drawImage(canvas, 0, 0, next.width, next.height);
    qualityCanvas = next;
    dataUrl = qualityCanvas.toDataURL("image/png");
  }
  if (!dataUrl.startsWith("data:image/png;base64,")) return null;
  if (dataUrl.length > MAX_DATA_URL_CHARS || dataUrlBytes(dataUrl) > MAX_PNG_BYTES) return null;
  return dataUrl;
}

export function CustomerSignaturePad({
  value,
  onChange,
}: {
  value: string;
  onChange: (dataUrl: string) => void;
}) {
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const drawingRef = React.useRef(false);
  const lastPointRef = React.useRef<{ x: number; y: number } | null>(null);
  const [emptyHint, setEmptyHint] = React.useState(false);

  const prepareCanvas = React.useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
    canvas.width = Math.max(1, Math.round(rect.width * dpr));
    canvas.height = Math.max(1, Math.round(rect.height * dpr));
    const context = canvas.getContext("2d");
    if (!context) return;
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, rect.width, rect.height);
    context.lineWidth = 2.4;
    context.lineCap = "round";
    context.lineJoin = "round";
    context.strokeStyle = "#0f172a";
  }, []);

  React.useEffect(() => {
    prepareCanvas();
    const onResize = () => prepareCanvas();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [prepareCanvas]);

  const pointFromEvent = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };

  const commit = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dataUrl = exportSignature(canvas);
    if (!dataUrl) {
      setEmptyHint(true);
      onChange("");
      return;
    }
    setEmptyHint(false);
    onChange(dataUrl);
  };

  const clear = () => {
    prepareCanvas();
    setEmptyHint(false);
    onChange("");
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-medium">Sign with your finger</p>
        <Button type="button" variant="outline" className="h-11 px-3 text-sm" onClick={clear} data-testid="tda-signature-clear">
          <Eraser className="h-4 w-4" />
          Clear
        </Button>
      </div>
      <canvas
        ref={canvasRef}
        className="h-40 w-full touch-none rounded-xl border-2 border-slate-500 bg-white"
        aria-label="Signature pad"
        data-testid="tda-signature-pad"
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          drawingRef.current = true;
          lastPointRef.current = pointFromEvent(event);
        }}
        onPointerMove={(event) => {
          if (!drawingRef.current) return;
          const context = event.currentTarget.getContext("2d");
          const last = lastPointRef.current;
          if (!context || !last) return;
          const point = pointFromEvent(event);
          context.beginPath();
          context.moveTo(last.x, last.y);
          context.lineTo(point.x, point.y);
          context.stroke();
          lastPointRef.current = point;
        }}
        onPointerUp={() => {
          drawingRef.current = false;
          lastPointRef.current = null;
          commit();
        }}
        onPointerCancel={() => {
          drawingRef.current = false;
          lastPointRef.current = null;
        }}
      />
      {emptyHint && !value ? (
        <p role="alert" className="text-sm text-amber-700">
          Draw your signature in the box. A tap is not enough.
        </p>
      ) : (
        <p className="text-sm text-slate-500">Use your finger or a stylus. Press Clear to start over.</p>
      )}
    </div>
  );
}
