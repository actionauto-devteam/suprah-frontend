"use client";

import * as React from "react";
import { Camera, ImageUp, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { parseAamvaLicense, type LicenseIdentityField, type LicenseIdentityFields } from "@/lib/driverLicense/aamva";
import { compressLicensePhoto, decodeLicensePhoto } from "@/lib/driverLicense/licensePhoto";

type Side = "front" | "back";

export function CustomerLicensePhotos({
  frontDataUrl,
  backDataUrl,
  onFront,
  onBack,
  onDecoded,
  onManual,
  onContinue,
}: {
  frontDataUrl: string;
  backDataUrl: string;
  onFront: (dataUrl: string) => void;
  onBack: (dataUrl: string) => void;
  onDecoded: (fields: LicenseIdentityFields, missing: LicenseIdentityField[], aamvaText: string) => void;
  onManual: () => void;
  onContinue: () => void;
}) {
  const [busy, setBusy] = React.useState<Side | null>(null);
  const [decodeError, setDecodeError] = React.useState("");
  const cameraRefs = {
    front: React.useRef<HTMLInputElement | null>(null),
    back: React.useRef<HTMLInputElement | null>(null),
  };
  const libraryRefs = {
    front: React.useRef<HTMLInputElement | null>(null),
    back: React.useRef<HTMLInputElement | null>(null),
  };

  const take = async (side: Side, file: File | undefined) => {
    if (!file) return;
    setBusy(side);
    setDecodeError("");
    try {
      const dataUrl = await compressLicensePhoto(file);
      if (side === "front") onFront(dataUrl);
      else {
        onBack(dataUrl);
        const text = await decodeLicensePhoto(file);
        if (!text) {
          setDecodeError("The barcode on the back photo could not be read. Retake the back photo, or type your details.");
          return;
        }
        const parsed = parseAamvaLicense(text);
        if (parsed.status === "unsupported") {
          setDecodeError("That barcode is not a driver's license. Retake the back photo, or type your details.");
          return;
        }
        onDecoded(parsed.fields, parsed.missing, text);
      }
    } catch {
      setDecodeError("That photo could not be read. Try again, or choose a photo from your library.");
    } finally {
      setBusy(null);
    }
  };

  const sideCard = (side: Side, dataUrl: string, title: string, hint: string) => (
    <div className="space-y-2 rounded-xl border-2 border-slate-400 bg-white p-3" data-testid={`tda-license-${side}`}>
      <p className="text-sm font-semibold text-slate-900">{title}</p>
      <p className="text-sm text-slate-700">{hint}</p>
      {dataUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={dataUrl} alt={`${title} preview`} className="h-36 w-full rounded-md border object-contain" />
      ) : null}
      <input
        ref={cameraRefs[side]}
        type="file"
        accept="image/*"
        capture="environment"
        className="sr-only"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          void take(side, file);
        }}
      />
      <input
        ref={libraryRefs[side]}
        type="file"
        accept="image/*"
        className="sr-only"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          void take(side, file);
        }}
      />
      <div className="grid grid-cols-2 gap-2">
        <Button type="button" className="h-12 bg-emerald-700 text-white hover:bg-emerald-800" disabled={busy !== null} onClick={() => cameraRefs[side].current?.click()}>
          {busy === side ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
          {dataUrl ? "Retake" : "Take photo"}
        </Button>
        <Button type="button" variant="outline" className="h-12 border-2 border-slate-700 bg-white text-slate-900 hover:bg-slate-100 hover:text-slate-900" disabled={busy !== null} onClick={() => libraryRefs[side].current?.click()}>
          <ImageUp className="h-4 w-4" />
          Upload
        </Button>
      </div>
    </div>
  );

  return (
    <div className="space-y-3" data-testid="tda-license-photos-capture">
      {sideCard("front", frontDataUrl, "Front of license", "Photograph the front of your driver's license.")}
      {frontDataUrl ? sideCard("back", backDataUrl, "Back of license", "Photograph the back so the barcode can fill in your details.") : null}
      {decodeError ? (
        <p role="alert" className="rounded-xl border-2 border-amber-400 bg-amber-50 p-3 text-sm text-slate-800" data-testid="tda-license-decode-error">
          {decodeError}
        </p>
      ) : null}
      {frontDataUrl && backDataUrl ? (
        <Button type="button" className="h-12 w-full bg-emerald-700 text-base text-white hover:bg-emerald-800" onClick={onContinue} data-testid="tda-license-continue">
          Review your information
        </Button>
      ) : null}
      <Button type="button" variant="outline" className="h-12 w-full border-2 border-slate-700 bg-white text-slate-900 hover:bg-slate-100 hover:text-slate-900" onClick={onManual} data-testid="tda-license-manual">
        Type the details yourself
      </Button>
    </div>
  );
}
