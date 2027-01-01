"use client";

import * as React from "react";
import { fetchDealLicenseImages } from "@/lib/api/testDriveAgreement";
import { LicensePhotoPair } from "@/components/test-drive-agreement/LicensePhotoPair";

export function DealDeskLicenseViewer({
  dealId,
  preview,
}: {
  dealId: string;
  preview?: { frontUrl: string; backUrl: string } | null;
}) {
  const [frontUrl, setFrontUrl] = React.useState(preview?.frontUrl || "");
  const [backUrl, setBackUrl] = React.useState(preview?.backUrl || "");
  const [ready, setReady] = React.useState(Boolean(preview));

  const load = React.useCallback(async () => {
    if (preview) {
      setFrontUrl(preview.frontUrl);
      setBackUrl(preview.backUrl);
      setReady(true);
      return;
    }
    try {
      const images = await fetchDealLicenseImages(dealId);
      setFrontUrl(images.licenseFrontUrl || "");
      setBackUrl(images.licenseBackUrl || "");
    } catch {
      setFrontUrl("");
      setBackUrl("");
    } finally {
      setReady(true);
    }
  }, [dealId, preview]);

  React.useEffect(() => {
    void load();
  }, [load]);

  React.useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") void load();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [load]);

  if (!ready || (!frontUrl && !backUrl)) return null;

  return (
    <section className="mx-auto mt-4 w-full max-w-[1500px] px-3 sm:px-6" data-testid="deal-desk-license-viewer">
      <div className="rounded-xl border border-border/50 bg-card p-4">
        <h2 className="text-sm font-semibold">Driver&apos;s license</h2>
        <p className="mt-1 text-xs text-muted-foreground">Front and back photos from the signed test drive agreement. Read only.</p>
        <div className="mt-3">
          <LicensePhotoPair frontUrl={frontUrl} backUrl={backUrl} onExpired={() => void load()} />
        </div>
      </div>
    </section>
  );
}
