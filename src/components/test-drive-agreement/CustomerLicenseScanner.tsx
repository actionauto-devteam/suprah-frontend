"use client";

import * as React from "react";
import { Camera, CameraOff, ImageUp, Loader2, PencilLine, RotateCcw, ScanBarcode, ShieldCheck, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  emptyLicenseIdentityFields,
  parseAamvaLicense,
  type LicenseIdentityField,
  type LicenseIdentityFields,
} from "@/lib/driverLicense/aamva";
import {
  decodeLicenseBarcode,
  imageDataFromFile,
  imageDataFromVideo,
  preloadLicenseDecoder,
} from "@/lib/driverLicense/decodeLicenseBarcode";

type Phase = "intro" | "starting" | "denied" | "unavailable" | "scanning" | "processing" | "no-barcode" | "unsupported" | "error" | "review";

const FIELD_LABELS: Record<LicenseIdentityField, string> = {
  firstName: "First name",
  middleName: "Middle name",
  lastName: "Last name",
  street: "Street address",
  city: "City",
  state: "State",
  postalCode: "ZIP code",
  dateOfBirth: "Date of birth",
  licenseNumber: "License number",
  licenseState: "Issuing state",
  licenseExpiration: "License expiration",
};

const cameraErrorPhase = (error: unknown): Phase => {
  const name = (error as { name?: string } | null)?.name || "";
  if (name === "NotAllowedError" || name === "SecurityError" || name === "PermissionDeniedError") return "denied";
  return "unavailable";
};

export function CustomerLicenseScanner({
  onApply,
  onManual,
}: {
  onApply: (fields: LicenseIdentityFields) => void;
  onManual: () => void;
}) {
  const ids = React.useId();
  const [phase, setPhase] = React.useState<Phase>("intro");
  const [fields, setFields] = React.useState<LicenseIdentityFields>(emptyLicenseIdentityFields);
  const [missing, setMissing] = React.useState<LicenseIdentityField[]>([]);
  const [fromScan, setFromScan] = React.useState(false);
  const [slowHint, setSlowHint] = React.useState(false);
  const [cameraBusy, setCameraBusy] = React.useState(false);
  const [errorText, setErrorText] = React.useState("");
  const videoRef = React.useRef<HTMLVideoElement | null>(null);
  const fileRef = React.useRef<HTMLInputElement | null>(null);
  const cameraFileRef = React.useRef<HTMLInputElement | null>(null);
  const streamRef = React.useRef<MediaStream | null>(null);
  const timerRef = React.useRef<number | null>(null);
  const hintRef = React.useRef<number | null>(null);
  const runRef = React.useRef(0);

  const stopCamera = React.useCallback(() => {
    runRef.current += 1;
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    if (hintRef.current !== null) window.clearTimeout(hintRef.current);
    timerRef.current = null;
    hintRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    const video = videoRef.current;
    if (video) {
      video.pause();
      video.srcObject = null;
    }
  }, []);

  React.useEffect(() => () => stopCamera(), [stopCamera]);

  React.useEffect(() => {
    preloadLicenseDecoder().catch(() => undefined);
  }, []);

  const openReview = React.useCallback((next: LicenseIdentityFields, nextMissing: LicenseIdentityField[], scanned: boolean) => {
    setFields(next);
    setMissing(nextMissing);
    setFromScan(scanned);
    setPhase("review");
  }, []);

  const handlePayload = React.useCallback(
    (payload: string) => {
      const parsed = parseAamvaLicense(payload);
      if (parsed.status === "unsupported") {
        setPhase("unsupported");
        return;
      }
      openReview(parsed.fields, parsed.missing, true);
    },
    [openReview],
  );

  const failDecoder = React.useCallback(() => {
    stopCamera();
    setErrorText("The scanner couldn't start on this phone. Try a photo of the barcode, or type the details.");
    setPhase("error");
  }, [stopCamera]);

  const startCamera = async () => {
    stopCamera();
    setSlowHint(false);
    setCameraBusy(false);
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setPhase("unavailable");
      return;
    }
    const run = runRef.current;
    setPhase("starting");
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } },
      });
    } catch (error) {
      if (run !== runRef.current) return;
      setCameraBusy((error as { name?: string } | null)?.name === "NotReadableError");
      setPhase(cameraErrorPhase(error));
      return;
    }
    if (run !== runRef.current) {
      stream.getTracks().forEach((track) => track.stop());
      return;
    }
    streamRef.current = stream;
    setPhase("scanning");
  };

  React.useEffect(() => {
    if (phase !== "scanning") return;
    const video = videoRef.current;
    const stream = streamRef.current;
    if (!video || !stream) return;
    const run = runRef.current;
    video.srcObject = stream;
    video.play().catch(() => undefined);
    hintRef.current = window.setTimeout(() => setSlowHint(true), 20000);
    const tick = async () => {
      if (run !== runRef.current) return;
      try {
        const frame = video.readyState >= 2 ? imageDataFromVideo(video) : null;
        const text = frame ? await decodeLicenseBarcode(frame) : null;
        if (run !== runRef.current) return;
        if (text) {
          stopCamera();
          handlePayload(text);
          return;
        }
      } catch {
        if (run === runRef.current) failDecoder();
        return;
      }
      timerRef.current = window.setTimeout(tick, 250);
    };
    timerRef.current = window.setTimeout(tick, 400);
  }, [phase, stopCamera, handlePayload, failDecoder]);

  const handleFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] || null;
    event.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/") && !/\.(heic|heif)$/i.test(file.name)) {
      setErrorText("Choose a photo of the back of the license, such as a JPG or PNG.");
      setPhase("error");
      return;
    }
    stopCamera();
    const run = runRef.current;
    setPhase("processing");
    let frames: ImageData[] = [];
    try {
      frames = await imageDataFromFile(file);
    } catch {
      if (run !== runRef.current) return;
      setErrorText("This photo couldn't be opened here. Try a JPG or PNG photo.");
      setPhase("error");
      return;
    }
    try {
      let text: string | null = null;
      for (const frame of frames) {
        text = await decodeLicenseBarcode(frame);
        if (text) break;
      }
      if (run !== runRef.current) return;
      if (text) handlePayload(text);
      else setPhase("no-barcode");
    } catch {
      if (run === runRef.current) failDecoder();
    }
  };

  const enterManually = () => {
    stopCamera();
    onManual();
  };

  const updateField = (field: LicenseIdentityField, value: string) => setFields((previous) => ({ ...previous, [field]: value }));
  const scanning = phase === "starting" || phase === "scanning";
  const actionClass = "h-12 w-full text-base";
  const inputClass = "h-12 text-base";

  return (
    <div className="space-y-4" data-testid="tda-license-scanner">
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(event) => void handleFile(event)}
        data-testid="tda-license-file"
      />
      <input
        ref={cameraFileRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(event) => void handleFile(event)}
        data-testid="tda-license-camera-file"
      />

      {phase === "intro" && (
        <div className="space-y-3">
          <div className="flex gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm leading-snug text-slate-700">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
            <p>
              The barcode is read on this phone only. The photo is not uploaded. You can review and correct every field before signing.
            </p>
          </div>
          <p className="text-sm leading-relaxed text-slate-600">
            Turn the license over and use the barcode on the back. Hold it flat, fill the camera box, and avoid glare.
          </p>
          <Button type="button" className={actionClass} onClick={() => void startCamera()} data-testid="tda-scan-camera">
            <Camera className="h-5 w-5" />
            Scan with camera
          </Button>
          <Button type="button" variant="outline" className={actionClass} onClick={() => cameraFileRef.current?.click()} data-testid="tda-scan-take-photo">
            <Camera className="h-5 w-5" />
            Take a photo of the barcode
          </Button>
          <Button type="button" variant="outline" className={actionClass} onClick={() => fileRef.current?.click()} data-testid="tda-scan-choose-photo">
            <ImageUp className="h-5 w-5" />
            Choose a photo
          </Button>
          <Button type="button" variant="ghost" className="h-12 w-full text-base text-slate-600" onClick={enterManually} data-testid="tda-enter-manually">
            <PencilLine className="h-5 w-5" />
            Type my information instead
          </Button>
        </div>
      )}

      {scanning && (
        <div className="space-y-3">
          <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl bg-black">
            <video ref={videoRef} className="h-full w-full object-cover" playsInline muted autoPlay aria-label="Camera view for the license barcode" />
            <div className="pointer-events-none absolute inset-x-[8%] top-1/2 h-[34%] -translate-y-1/2 rounded-md border-2 border-white/90 shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]" />
            {phase === "starting" && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/70 px-6 text-center text-sm text-white">
                <Loader2 className="h-5 w-5 animate-spin" />
                <span>Opening the camera…</span>
              </div>
            )}
          </div>
          <p role="status" aria-live="polite" className="text-sm leading-snug text-slate-600">
            {phase === "scanning"
              ? slowHint
                ? "Still looking. Move closer so the barcode fills the box, avoid glare, and hold steady."
                : "Point the camera at the barcode on the back of the license and hold it steady inside the box."
              : "Starting the camera…"}
          </p>
          <div className="grid grid-cols-2 gap-2">
            <Button type="button" variant="outline" className="h-12" onClick={() => { stopCamera(); setPhase("intro"); }}>
              Cancel
            </Button>
            <Button type="button" variant="outline" className="h-12" onClick={() => fileRef.current?.click()}>
              Choose photo
            </Button>
          </div>
        </div>
      )}

      {phase === "processing" && (
        <div role="status" aria-live="polite" className="flex flex-col items-center gap-2 py-10 text-center text-sm text-slate-600">
          <Loader2 className="h-6 w-6 animate-spin text-emerald-700" />
          Reading the barcode on this phone…
        </div>
      )}

      {(phase === "denied" || phase === "unavailable" || phase === "no-barcode" || phase === "unsupported" || phase === "error") && (
        <div className="space-y-3">
          <div role="alert" className="flex gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm leading-snug text-slate-700">
            {phase === "denied" || phase === "unavailable" ? (
              <CameraOff className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
            ) : (
              <TriangleAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
            )}
            <p>
              {phase === "denied" && "Camera access is blocked. Allow the camera, take a photo of the barcode, or type the details."}
              {phase === "unavailable" &&
                (cameraBusy
                  ? "The camera is being used by another app. Close it and try again, or take a photo instead."
                  : "No camera is available here. Take or choose a photo of the barcode, or type the details.")}
              {phase === "no-barcode" && "We couldn't read a barcode. Make sure the whole barcode on the back is in the photo, in focus, and free of glare."}
              {phase === "unsupported" && "This barcode isn't a supported driver's license. Type the details from the front of the license."}
              {phase === "error" && errorText}
            </p>
          </div>
          <Button type="button" className={actionClass} onClick={() => (phase === "denied" ? void startCamera() : setPhase("intro"))}>
            <RotateCcw className="h-5 w-5" />
            Try again
          </Button>
          <Button type="button" variant="outline" className={actionClass} onClick={() => fileRef.current?.click()}>
            Choose a photo
          </Button>
          <Button type="button" variant="ghost" className="h-12 w-full text-base" onClick={enterManually}>
            Type my information instead
          </Button>
        </div>
      )}

      {phase === "review" && (
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-sm font-medium text-slate-800">
            <ScanBarcode className="h-5 w-5 text-emerald-700" />
            {fromScan ? "Check the details from your license" : "Enter your details"}
          </div>
          {fromScan && missing.length > 0 && (
            <div role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm leading-snug">
              Some details weren't on the barcode: {missing.map((field) => FIELD_LABELS[field]).join(", ")}. Fill them in before continuing.
            </div>
          )}
          <div className="grid grid-cols-2 gap-2">
            {(["firstName", "lastName"] as LicenseIdentityField[]).map((field) => (
              <div key={field} className="min-w-0 space-y-1">
                <Label htmlFor={`${ids}-${field}`}>{FIELD_LABELS[field]}</Label>
                <Input id={`${ids}-${field}`} value={fields[field]} onChange={(event) => updateField(field, event.target.value)} className={inputClass} autoComplete="off" />
              </div>
            ))}
          </div>
          <div className="space-y-1">
            <Label htmlFor={`${ids}-middleName`}>Middle name</Label>
            <Input id={`${ids}-middleName`} value={fields.middleName} onChange={(event) => updateField("middleName", event.target.value)} className={inputClass} autoComplete="off" />
          </div>
          <div className="space-y-1">
            <Label htmlFor={`${ids}-street`}>Street address</Label>
            <Input id={`${ids}-street`} value={fields.street} onChange={(event) => updateField("street", event.target.value)} className={inputClass} autoComplete="off" />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="col-span-2 space-y-1">
              <Label htmlFor={`${ids}-city`}>City</Label>
              <Input id={`${ids}-city`} value={fields.city} onChange={(event) => updateField("city", event.target.value)} className={inputClass} autoComplete="off" />
            </div>
            <div className="space-y-1">
              <Label htmlFor={`${ids}-state`}>State</Label>
              <Input id={`${ids}-state`} value={fields.state} maxLength={2} onChange={(event) => updateField("state", event.target.value.toUpperCase())} className={`${inputClass} uppercase`} autoComplete="off" />
            </div>
            <div className="space-y-1">
              <Label htmlFor={`${ids}-postalCode`}>ZIP code</Label>
              <Input id={`${ids}-postalCode`} value={fields.postalCode} maxLength={10} inputMode="numeric" onChange={(event) => updateField("postalCode", event.target.value)} className={inputClass} autoComplete="off" />
            </div>
          </div>
          <div className="space-y-1">
            <Label htmlFor={`${ids}-dateOfBirth`}>Date of birth</Label>
            <Input id={`${ids}-dateOfBirth`} type="date" value={fields.dateOfBirth} onChange={(event) => updateField("dateOfBirth", event.target.value)} className={inputClass} />
          </div>
          <div className="space-y-1">
            <Label htmlFor={`${ids}-licenseNumber`}>License number</Label>
            <Input id={`${ids}-licenseNumber`} value={fields.licenseNumber} onChange={(event) => updateField("licenseNumber", event.target.value.toUpperCase())} className={`${inputClass} uppercase`} autoComplete="off" autoCapitalize="characters" />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label htmlFor={`${ids}-licenseState`}>Issuing state</Label>
              <Input id={`${ids}-licenseState`} value={fields.licenseState} maxLength={2} onChange={(event) => updateField("licenseState", event.target.value.toUpperCase())} className={`${inputClass} uppercase`} autoComplete="off" />
            </div>
            <div className="space-y-1">
              <Label htmlFor={`${ids}-licenseExpiration`}>Expiration</Label>
              <Input id={`${ids}-licenseExpiration`} type="date" value={fields.licenseExpiration} onChange={(event) => updateField("licenseExpiration", event.target.value)} className={inputClass} />
            </div>
          </div>
          <Button type="button" className={actionClass} onClick={() => onApply(fields)} data-testid="tda-apply-scan">
            Use these details
          </Button>
          <Button type="button" variant="ghost" className="h-12 w-full" onClick={() => setPhase("intro")}>
            Scan again
          </Button>
        </div>
      )}
    </div>
  );
}

export default CustomerLicenseScanner;
