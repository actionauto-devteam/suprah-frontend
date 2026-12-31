"use client";

import * as React from "react";
import { dealDeskApi } from "@/lib/deal-desk/api";
import { dealLinkedLeadId } from "@/lib/deal-desk/crmConversation";
import { fetchLeadTestDriveAgreement, fetchSignedTestDriveAgreement } from "@/lib/api/testDriveAgreement";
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

  React.useEffect(() => {
    if (preview) {
      setFrontUrl(preview.frontUrl);
      setBackUrl(preview.backUrl);
      setReady(true);
      return;
    }
    let cancelled = false;
    const load = async () => {
      try {
        const bundle = await dealDeskApi.getDeal(dealId);
        const leadId = dealLinkedLeadId(bundle.deal);
        if (!leadId) {
          if (!cancelled) setReady(true);
          return;
        }
        const state = await fetchLeadTestDriveAgreement(leadId);
        const signed = (state.agreements || []).find((row) => row.status === "signed") || (state.latest?.status === "signed" ? state.latest : null);
        if (!signed) {
          if (!cancelled) setReady(true);
          return;
        }
        const detail = await fetchSignedTestDriveAgreement(leadId, signed.id);
        if (!cancelled) {
          setFrontUrl(detail.licenseFrontUrl || "");
          setBackUrl(detail.licenseBackUrl || "");
          setReady(true);
        }
      } catch {
        if (!cancelled) setReady(true);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [dealId, preview]);

  if (!ready || (!frontUrl && !backUrl)) return null;

  return (
    <section className="mx-auto mt-4 w-full max-w-[1500px] px-3 sm:px-6" data-testid="deal-desk-license-viewer">
      <div className="rounded-xl border border-border/50 bg-card p-4">
        <h2 className="text-sm font-semibold">Driver&apos;s license</h2>
        <p className="mt-1 text-xs text-muted-foreground">Front and back photos from the signed test drive agreement. Read only.</p>
        <div className="mt-3">
          <LicensePhotoPair frontUrl={frontUrl} backUrl={backUrl} />
        </div>
      </div>
    </section>
  );
}
