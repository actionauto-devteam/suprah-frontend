"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { CheckCircle2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CustomerSignaturePad } from "@/components/test-drive-agreement/CustomerSignaturePad";
import type { LicenseIdentityFields } from "@/lib/driverLicense/aamva";
import {
  PublicTestDriveAgreementError,
  submitPublicTestDriveAgreement,
} from "@/lib/api/testDriveAgreement";
import {
  buildSubmitPayload,
  emptyCustomerForm,
  validateCustomerForm,
  vehicleLabel,
  type CustomerAgreementForm,
  type PublicAgreementUnsigned,
} from "@/lib/test-drive-agreement";

const CustomerLicenseScanner = dynamic(() => import("@/components/test-drive-agreement/CustomerLicenseScanner"), {
  ssr: false,
  loading: () => (
    <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-600">
      <Loader2 className="h-5 w-5 animate-spin" />
      Loading the license scanner…
    </div>
  ),
});

type Step = "start" | "license" | "details" | "sign" | "done";

const inputClass = "h-12 text-base";

export function PublicAgreementForm({
  token,
  agreement,
  onSigned,
}: {
  token: string;
  agreement: PublicAgreementUnsigned;
  onSigned: (signedAt: string | null) => void;
}) {
  const [step, setStep] = React.useState<Step>("start");
  const [form, setForm] = React.useState<CustomerAgreementForm>(() => emptyCustomerForm(agreement.customerFirstName));
  const [error, setError] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const vehicle = vehicleLabel(agreement.vehicle);

  const update = (patch: Partial<CustomerAgreementForm>) => setForm((current) => ({ ...current, ...patch }));

  const applyScan = (fields: LicenseIdentityFields) => {
    setForm((current) => ({
      ...current,
      firstName: fields.firstName || current.firstName,
      middleName: fields.middleName,
      lastName: fields.lastName || current.lastName,
      street: fields.street,
      city: fields.city,
      state: fields.state,
      postalCode: fields.postalCode,
      dateOfBirth: fields.dateOfBirth,
      licenseNumber: fields.licenseNumber,
      licenseState: fields.licenseState || fields.state,
      licenseExpiration: fields.licenseExpiration,
      entryMethod: "scan",
    }));
    setStep("details");
  };

  const goDetailsManual = () => {
    setForm((current) => ({ ...current, entryMethod: "manual" }));
    setStep("details");
  };

  const continueFromDetails = () => {
    const problem = validateCustomerForm({ ...form, disclosureAcknowledged: true, signatureDataUrl: "data:image/png;base64,AAAA" });
    if (problem && !/agreement|signature|Sign with/i.test(problem)) {
      setError(problem);
      return;
    }
    setError("");
    setStep("sign");
  };

  const submit = async () => {
    const problem = validateCustomerForm(form);
    if (problem) {
      setError(problem);
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      const result = await submitPublicTestDriveAgreement(token, buildSubmitPayload(form, agreement.disclosure.version));
      onSigned(result.status === "signed" ? result.signedAt : null);
      setStep("done");
    } catch (err) {
      if (err instanceof PublicTestDriveAgreementError) {
        setError(err.message);
      } else {
        setError("The agreement couldn't be sent. Check your connection and try again. Your answers are still here.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (step === "done") {
    return (
      <div className="rounded-2xl border border-emerald-200 bg-white px-5 py-8 text-center" data-testid="tda-confirmation">
        <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-700" />
        <h2 className="mt-3 text-xl font-semibold text-slate-900">You're signed</h2>
        <p className="mt-2 text-base leading-relaxed text-slate-600">
          Thank you. {agreement.dealershipName} has your signed test drive agreement for {vehicle || "the vehicle"}.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {step === "start" && (
        <div className="space-y-4" data-testid="tda-step-start">
          <p className="text-base leading-relaxed text-slate-700">
            {agreement.customerFirstName ? `Hi ${agreement.customerFirstName}. ` : ""}
            Please confirm your driver's license, insurance, and signature before the test drive.
          </p>
          <Button type="button" className="h-12 w-full text-base" onClick={() => setStep("license")} data-testid="tda-start">
            Start
          </Button>
        </div>
      )}

      {step === "license" && (
        <div data-testid="tda-step-license">
          <CustomerLicenseScanner onApply={applyScan} onManual={goDetailsManual} />
        </div>
      )}

      {step === "details" && (
        <div className="space-y-3" data-testid="tda-step-details">
          <h2 className="text-lg font-semibold text-slate-900">Your information</h2>
          <p className="text-sm text-slate-600">Check every field. You can correct anything that looks wrong.</p>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label htmlFor="tda-firstName">First name</Label>
              <Input id="tda-firstName" value={form.firstName} onChange={(event) => update({ firstName: event.target.value })} className={inputClass} autoComplete="given-name" />
            </div>
            <div className="space-y-1">
              <Label htmlFor="tda-lastName">Last name</Label>
              <Input id="tda-lastName" value={form.lastName} onChange={(event) => update({ lastName: event.target.value })} className={inputClass} autoComplete="family-name" />
            </div>
          </div>
          <div className="space-y-1">
            <Label htmlFor="tda-middleName">Middle name</Label>
            <Input id="tda-middleName" value={form.middleName} onChange={(event) => update({ middleName: event.target.value })} className={inputClass} autoComplete="additional-name" />
          </div>
          <div className="space-y-1">
            <Label htmlFor="tda-street">Street address</Label>
            <Input id="tda-street" value={form.street} onChange={(event) => update({ street: event.target.value })} className={inputClass} autoComplete="street-address" />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="col-span-2 space-y-1">
              <Label htmlFor="tda-city">City</Label>
              <Input id="tda-city" value={form.city} onChange={(event) => update({ city: event.target.value })} className={inputClass} autoComplete="address-level2" />
            </div>
            <div className="space-y-1">
              <Label htmlFor="tda-state">State</Label>
              <Input id="tda-state" value={form.state} maxLength={2} onChange={(event) => update({ state: event.target.value.toUpperCase() })} className={`${inputClass} uppercase`} autoComplete="address-level1" />
            </div>
            <div className="space-y-1">
              <Label htmlFor="tda-zip">ZIP code</Label>
              <Input id="tda-zip" value={form.postalCode} inputMode="numeric" onChange={(event) => update({ postalCode: event.target.value })} className={inputClass} autoComplete="postal-code" />
            </div>
          </div>
          <div className="space-y-1">
            <Label htmlFor="tda-dob">Date of birth</Label>
            <Input id="tda-dob" type="date" value={form.dateOfBirth} onChange={(event) => update({ dateOfBirth: event.target.value })} className={inputClass} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="tda-license">License number</Label>
            <Input id="tda-license" value={form.licenseNumber} onChange={(event) => update({ licenseNumber: event.target.value.toUpperCase() })} className={`${inputClass} uppercase`} autoCapitalize="characters" autoComplete="off" />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label htmlFor="tda-license-state">Issuing state</Label>
              <Input id="tda-license-state" value={form.licenseState} maxLength={2} onChange={(event) => update({ licenseState: event.target.value.toUpperCase() })} className={`${inputClass} uppercase`} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="tda-license-exp">Expiration</Label>
              <Input id="tda-license-exp" type="date" value={form.licenseExpiration} onChange={(event) => update({ licenseExpiration: event.target.value })} className={inputClass} />
            </div>
          </div>
          <div className="space-y-1">
            <Label htmlFor="tda-insurance">Insurance carrier</Label>
            <Input
              id="tda-insurance"
              value={form.insuranceCarrier}
              onChange={(event) => update({ insuranceCarrier: event.target.value })}
              className={inputClass}
              autoComplete="organization"
              data-testid="tda-insurance"
            />
          </div>
          {error ? <p role="alert" className="text-sm text-red-700">{error}</p> : null}
          <Button type="button" className="h-12 w-full text-base" onClick={continueFromDetails} data-testid="tda-continue-details">
            Continue to the agreement
          </Button>
          <Button type="button" variant="ghost" className="h-12 w-full" onClick={() => setStep("license")}>
            Back
          </Button>
        </div>
      )}

      {step === "sign" && (
        <div className="space-y-4" data-testid="tda-step-sign">
          <h2 className="text-lg font-semibold text-slate-900">Test drive agreement</h2>
          <div
            className="max-h-[50vh] overflow-y-auto whitespace-pre-wrap rounded-xl border border-slate-200 bg-white p-4 text-[15px] leading-relaxed text-slate-800"
            data-testid="tda-disclosure"
          >
            {agreement.disclosure.text}
          </div>
          <label className="flex min-h-12 cursor-pointer items-start gap-3 rounded-xl border border-slate-200 bg-white p-3 text-sm leading-snug">
            <input
              type="checkbox"
              checked={form.disclosureAcknowledged}
              onChange={(event) => update({ disclosureAcknowledged: event.target.checked })}
              className="mt-1 h-5 w-5 shrink-0 accent-emerald-700"
              data-testid="tda-acknowledge"
            />
            <span>I have read this agreement, I understand it, and I agree to it.</span>
          </label>
          <CustomerSignaturePad value={form.signatureDataUrl} onChange={(signatureDataUrl) => update({ signatureDataUrl })} />
          {error ? <p role="alert" className="text-sm text-red-700">{error}</p> : null}
          <Button type="button" className="h-12 w-full text-base" disabled={submitting} onClick={() => void submit()} data-testid="tda-submit">
            {submitting ? <Loader2 className="h-5 w-5 animate-spin" /> : "Sign and submit"}
          </Button>
          <Button type="button" variant="ghost" className="h-12 w-full" disabled={submitting} onClick={() => setStep("details")}>
            Back
          </Button>
        </div>
      )}
    </div>
  );
}
