"use client";

import * as React from "react";
import { CheckCircle2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CustomerSignaturePad } from "@/components/test-drive-agreement/CustomerSignaturePad";
import { PublicTestDriveAgreementError, submitPublicTestDriveAddendum } from "@/lib/api/testDriveAgreement";
import { storeAddressText, vehicleLabel, type PublicAddendumUnsigned } from "@/lib/test-drive-agreement";

export function PublicAddendumForm({
  token,
  addendum,
  preview = false,
  onSigned,
}: {
  token: string;
  addendum: PublicAddendumUnsigned;
  preview?: boolean;
  onSigned: (signedAt: string | null) => void;
}) {
  const [signatureDataUrl, setSignatureDataUrl] = React.useState("");
  const [sameTerms, setSameTerms] = React.useState(false);
  const [sameInfo, setSameInfo] = React.useState(false);
  const [insurance, setInsurance] = React.useState(false);
  const [error, setError] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [done, setDone] = React.useState(false);
  const vehicle = vehicleLabel(addendum.vehicle);

  const submit = async () => {
    if (!sameTerms || !sameInfo || !insurance) {
      setError("Check each box before signing.");
      return;
    }
    if (!signatureDataUrl.startsWith("data:image/png;base64,")) {
      setError("Sign with your finger in the box.");
      return;
    }
    if (preview) {
      setDone(true);
      onSigned(new Date().toISOString());
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      const result = await submitPublicTestDriveAddendum(token, {
        sameTermsAcknowledged: true,
        sameInfoAcknowledged: true,
        insuranceAcknowledged: true,
        signatureDataUrl,
      });
      onSigned(result.status === "signed" ? result.signedAt : null);
      setDone(true);
    } catch (err) {
      if (err instanceof PublicTestDriveAgreementError) setError(err.message);
      else setError("The addendum couldn't be sent. Check your connection and try again.");
    } finally {
      setSubmitting(false);
    }
  };

  if (done) {
    return (
      <div className="rounded-2xl border-2 border-emerald-300 bg-white px-5 py-8 text-center" data-testid="tda-addendum-confirmation">
        <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-700" />
        <h2 className="mt-3 text-xl font-semibold text-slate-900">You&apos;re signed</h2>
        <p className="mt-2 text-base leading-relaxed text-slate-600">
          Thank you. {addendum.dealershipName} has your signed addendum for {vehicle || "the vehicle"}.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4" data-testid="tda-addendum-form">
      <div className="rounded-xl border-2 border-slate-400 bg-white p-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">Vehicle added to your agreement</p>
        <p className="mt-1 text-lg font-semibold text-slate-900" data-testid="tda-addendum-vehicle">
          {vehicle || "Vehicle"}
        </p>
        {addendum.store ? (
          <p className="mt-2 text-sm text-slate-600">{storeAddressText(addendum.store)}</p>
        ) : null}
      </div>
      <p className="text-base leading-relaxed text-slate-800" data-testid="tda-addendum-statement">
        {addendum.statement}
      </p>
      <label className="flex min-h-12 cursor-pointer items-start gap-3 rounded-xl border-2 border-slate-500 bg-white p-3 text-sm leading-snug text-slate-900">
        <input type="checkbox" checked={sameTerms} onChange={(event) => setSameTerms(event.target.checked)} className="mt-0.5 h-5 w-5" data-testid="tda-addendum-terms" />
        <span>The same terms as my signed test drive agreement apply to this vehicle.</span>
      </label>
      <label className="flex min-h-12 cursor-pointer items-start gap-3 rounded-xl border-2 border-slate-500 bg-white p-3 text-sm leading-snug text-slate-900">
        <input type="checkbox" checked={sameInfo} onChange={(event) => setSameInfo(event.target.checked)} className="mt-0.5 h-5 w-5" data-testid="tda-addendum-info" />
        <span>My same information from the signed agreement applies to this vehicle.</span>
      </label>
      <label className="flex min-h-12 cursor-pointer items-start gap-3 rounded-xl border-2 border-slate-500 bg-white p-3 text-sm leading-snug text-slate-900">
        <input type="checkbox" checked={insurance} onChange={(event) => setInsurance(event.target.checked)} className="mt-0.5 h-5 w-5" data-testid="tda-addendum-insurance" />
        <span>
          My insurance carrier{addendum.insuranceCarrier ? ` (${addendum.insuranceCarrier})` : ""} still applies to this vehicle.
        </span>
      </label>
      <CustomerSignaturePad value={signatureDataUrl} onChange={setSignatureDataUrl} />
      {error ? <p role="alert" className="text-sm text-red-700">{error}</p> : null}
      <Button type="button" className="h-12 w-full text-base" disabled={submitting} onClick={() => void submit()} data-testid="tda-addendum-submit">
        {submitting ? <Loader2 className="h-5 w-5 animate-spin" /> : "Sign addendum"}
      </Button>
    </div>
  );
}
