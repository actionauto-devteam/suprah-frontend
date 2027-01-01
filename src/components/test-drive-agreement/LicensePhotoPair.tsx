"use client";

import * as React from "react";
import { fetchLeadLicenseImageBlob } from "@/lib/api/testDriveAgreement";

function useLicenseImageSrc(url: string | null | undefined, reloadKey: number) {
  const [src, setSrc] = React.useState("");

  React.useEffect(() => {
    if (!url) {
      setSrc("");
      return;
    }
    if (!url.startsWith("/api/")) {
      setSrc(url);
      return;
    }
    let objectUrl = "";
    let cancelled = false;
    fetchLeadLicenseImageBlob(url)
      .then((blob) => {
        objectUrl = URL.createObjectURL(blob);
        if (!cancelled) setSrc(objectUrl);
      })
      .catch(() => {
        if (!cancelled) setSrc("");
      });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [url, reloadKey]);

  return src;
}

function LicenseImage({
  url,
  alt,
  reloadKey,
  onExpired,
}: {
  url: string;
  alt: string;
  reloadKey: number;
  onExpired?: () => void;
}) {
  const src = useLicenseImageSrc(url, reloadKey);
  if (!src) return <p className="text-[11px] text-muted-foreground">Loading photo…</p>;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      className="h-28 w-full rounded-md border bg-white object-contain"
      onError={() => onExpired?.()}
    />
  );
}

export function LicensePhotoPair({
  frontUrl,
  backUrl,
  onExpired,
}: {
  frontUrl?: string | null;
  backUrl?: string | null;
  onExpired?: () => void;
}) {
  const [reloadKey, setReloadKey] = React.useState(0);
  const refresh = () => {
    setReloadKey((value) => value + 1);
    onExpired?.();
  };

  if (!frontUrl && !backUrl) {
    return <p className="text-xs text-muted-foreground">No license photos were saved with this agreement.</p>;
  }
  return (
    <div className="grid grid-cols-2 gap-2" data-testid="tda-license-photos">
      <figure className="space-y-1">
        <figcaption className="text-[11px] font-semibold">Front</figcaption>
        {frontUrl ? (
          <LicenseImage url={frontUrl} alt="Front of driver's license" reloadKey={reloadKey} onExpired={refresh} />
        ) : (
          <p className="text-[11px] text-muted-foreground">Front photo missing</p>
        )}
      </figure>
      <figure className="space-y-1">
        <figcaption className="text-[11px] font-semibold">Back</figcaption>
        {backUrl ? (
          <LicenseImage url={backUrl} alt="Back of driver's license" reloadKey={reloadKey} onExpired={refresh} />
        ) : (
          <p className="text-[11px] text-muted-foreground">Back photo missing</p>
        )}
      </figure>
    </div>
  );
}
