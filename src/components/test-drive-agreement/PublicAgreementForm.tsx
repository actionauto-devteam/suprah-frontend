"use client";

import * as React from "react";
import { CheckCircle2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CustomerSignaturePad } from "@/components/test-drive-agreement/CustomerSignaturePad";
import { CustomerLicensePhotos } from "@/components/test-drive-agreement/CustomerLicensePhotos";
import type { LicenseIdentityField, LicenseIdentityFields } from "@/lib/driverLicense/aamva";
import {
  PublicTestDriveAgreementError,
  submitPublicTestDriveAgreement,
  uploadPublicLicensePhotos,
} from "@/lib/api/testDriveAgreement";
import {
  buildSubmitPayload,
  customerDetailErrors,
  emptyCustomerForm,
  validateCustomerForm,
  vehicleLabel,
  vehiclesLabel,
  type CustomerAgreementForm,
  type CustomerDetailField,
  type PublicAgreementUnsigned,
} from "@/lib/test-drive-agreement";

type Step = "license" | "details" | "sign" | "done";

const inputClass = "h-12 border-2 border-slate-500 bg-white text-base text-slate-900 shadow-none";

const MISSING_LABELS: Record<LicenseIdentityField, string> = {
  firstName: "first name",
  middleName: "middle name",
  lastName: "last name",
  street: "street address",
  city: "city",
  state: "state",
  postalCode: "ZIP code",
  dateOfBirth: "date of birth",
  licenseNumber: "license number",
  licenseState: "issuing state",
  licenseExpiration: "license expiration",
};

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p role="alert" className="text-sm text-red-700">
      {message}
    </p>
  );
}

export function PublicAgreementForm({
  token,
  agreement,
  onSigned,
  previewPhotos,
}: {
  token: string;
  agreement: PublicAgreementUnsigned;
  onSigned: (signedAt: string | null) => void;
  previewPhotos?: { front: string; back: string };
}) {
  const [step, setStep] = React.useState<Step>("license");
  const [form, setForm] = React.useState<CustomerAgreementForm>(() => ({
    ...emptyCustomerForm(agreement.customerFirstName),
    licenseFrontDataUrl: previewPhotos?.front || "",
    licenseBackDataUrl: previewPhotos?.back || "",
  }));
  const [fieldErrors, setFieldErrors] = React.useState<Partial<Record<CustomerDetailField, string>>>({});
  const [scanMissing, setScanMissing] = React.useState<LicenseIdentityField[]>([]);
  const [error, setError] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const vehicles = agreement.vehicles?.length ? agreement.vehicles : agreement.vehicle ? [agreement.vehicle] : [];
  const vehicle = vehiclesLabel(vehicles) || vehicleLabel(agreement.vehicle);

  const update = (patch: Partial<CustomerAgreementForm>) => {
    setForm((current) => ({ ...current, ...patch }));
    setFieldErrors((current) => {
      const next = { ...current };
      for (const key of Object.keys(patch) as CustomerDetailField[]) delete next[key];
      return next;
    });
  };

  const applyScan = (fields: LicenseIdentityFields, missing: LicenseIdentityField[], aamvaText = "") => {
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
      aamvaText,
    }));
    setScanMissing(missing);
    setFieldErrors({});
    setError("");
    setStep("details");
  };

  const goDetailsManual = () => {
    if (!form.licenseFrontDataUrl || !form.licenseBackDataUrl) {
      setError("Take photos of the front and back of your license first.");
      return;
    }
    setForm((current) => ({ ...current, entryMethod: "manual" }));
    setScanMissing([]);
    setFieldErrors({});
    setError("");
    setStep("details");
  };

  const continueFromDetails = () => {
    const errors = customerDetailErrors(form);
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setError("Check the highlighted fields before continuing.");
      const first = document.querySelector<HTMLElement>("[data-tda-invalid='true']");
      first?.scrollIntoView({ block: "center", behavior: "smooth" });
      return;
    }
    setFieldErrors({});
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
      if (token !== "preview") {
        await uploadPublicLicensePhotos(token, {
          frontDataUrl: form.licenseFrontDataUrl,
          backDataUrl: form.licenseBackDataUrl,
          aamvaText: form.aamvaText,
        });
      }
      const result = await submitPublicTestDriveAgreement(token, buildSubmitPayload(form, agreement.disclosure.version));
      onSigned(result.status === "signed" ? result.signedAt : null);
      setStep("done");
    } catch (err) {
      if (err instanceof PublicTestDriveAgreementError) {
        setError(err.message);
      } else {
        setError("The license photos or agreement couldn't be sent. Check your connection and try again. Your answers are still here.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (step === "done") {
    return (
      <div className="rounded-2xl border-2 border-emerald-300 bg-white px-5 py-8 text-center" data-testid="tda-confirmation">
        <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-700" />
        <h2 className="mt-3 text-xl font-semibold text-slate-900">You&apos;re signed</h2>
        <p className="mt-2 text-base leading-relaxed text-slate-600">
          Thank you. {agreement.dealershipName} has your signed test drive agreement for {vehicle || "the vehicle"}.
        </p>
      </div>
    );
  }

  const invalid = (field: CustomerDetailField) => (fieldErrors[field] ? "true" : undefined);

  return (
    <div className="space-y-4">
      {step === "license" && (
        <div className="space-y-3" data-testid="tda-step-license">
          <p className="text-base leading-relaxed text-slate-700">
            {agreement.customerFirstName ? `Hi ${agreement.customerFirstName}. ` : ""}
            Take a photo of the front of your license, then the back. The barcode on the back fills in your details. You can correct anything before you sign.
          </p>
          {error ? <p role="alert" className="text-sm text-red-700">{error}</p> : null}
          <CustomerLicensePhotos
            frontDataUrl={form.licenseFrontDataUrl}
            backDataUrl={form.licenseBackDataUrl}
            onFront={(licenseFrontDataUrl) => update({ licenseFrontDataUrl })}
            onBack={(licenseBackDataUrl) => update({ licenseBackDataUrl, aamvaText: "" })}
            onDecoded={applyScan}
            onManual={goDetailsManual}
            onContinue={() => setStep("details")}
          />
        </div>
      )}

      {step === "details" && (
        <div className="space-y-3" data-testid="tda-step-details">
          <h2 className="text-lg font-semibold text-slate-900">Your information</h2>
          <p className="text-sm text-slate-700">Check every field. You can correct anything that looks wrong.</p>
          {scanMissing.length > 0 ? (
            <div role="status" className="rounded-xl border-2 border-amber-400 bg-amber-50 p-3 text-sm leading-snug text-slate-800">
              Some details weren&apos;t on the barcode: {scanMissing.map((field) => MISSING_LABELS[field]).join(", ")}. Fill them in before continuing.
            </div>
          ) : null}
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label htmlFor="tda-firstName">First name</Label>
              <Input id="tda-firstName" value={form.firstName} onChange={(event) => update({ firstName: event.target.value })} className={inputClass} autoComplete="given-name" aria-invalid={Boolean(fieldErrors.firstName)} data-tda-invalid={invalid("firstName")} />
              <FieldError message={fieldErrors.firstName} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="tda-lastName">Last name</Label>
              <Input id="tda-lastName" value={form.lastName} onChange={(event) => update({ lastName: event.target.value })} className={inputClass} autoComplete="family-name" aria-invalid={Boolean(fieldErrors.lastName)} data-tda-invalid={invalid("lastName")} />
              <FieldError message={fieldErrors.lastName} />
            </div>
          </div>
          <div className="space-y-1">
            <Label htmlFor="tda-middleName">Middle name</Label>
            <Input id="tda-middleName" value={form.middleName} onChange={(event) => update({ middleName: event.target.value })} className={inputClass} autoComplete="additional-name" />
          </div>
          <div className="space-y-1">
            <Label htmlFor="tda-street">Street address</Label>
            <Input id="tda-street" value={form.street} onChange={(event) => update({ street: event.target.value })} className={inputClass} autoComplete="street-address" aria-invalid={Boolean(fieldErrors.street)} data-tda-invalid={invalid("street")} />
            <FieldError message={fieldErrors.street} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="col-span-2 space-y-1">
              <Label htmlFor="tda-city">City</Label>
              <Input id="tda-city" value={form.city} onChange={(event) => update({ city: event.target.value })} className={inputClass} autoComplete="address-level2" aria-invalid={Boolean(fieldErrors.city)} data-tda-invalid={invalid("city")} />
              <FieldError message={fieldErrors.city} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="tda-state">State</Label>
              <Input id="tda-state" value={form.state} maxLength={2} onChange={(event) => update({ state: event.target.value.toUpperCase() })} className={`${inputClass} uppercase`} autoComplete="address-level1" aria-invalid={Boolean(fieldErrors.state)} data-tda-invalid={invalid("state")} />
              <FieldError message={fieldErrors.state} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="tda-zip">ZIP code</Label>
              <Input id="tda-zip" value={form.postalCode} inputMode="numeric" onChange={(event) => update({ postalCode: event.target.value })} className={inputClass} autoComplete="postal-code" aria-invalid={Boolean(fieldErrors.postalCode)} data-tda-invalid={invalid("postalCode")} />
              <FieldError message={fieldErrors.postalCode} />
            </div>
          </div>
          <div className="space-y-1">
            <Label htmlFor="tda-dob">Date of birth</Label>
            <Input id="tda-dob" type="date" value={form.dateOfBirth} onChange={(event) => update({ dateOfBirth: event.target.value })} className={inputClass} aria-invalid={Boolean(fieldErrors.dateOfBirth)} data-tda-invalid={invalid("dateOfBirth")} />
            <FieldError message={fieldErrors.dateOfBirth} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="tda-license">License number</Label>
            <Input id="tda-license" value={form.licenseNumber} onChange={(event) => update({ licenseNumber: event.target.value.toUpperCase() })} className={`${inputClass} uppercase`} autoCapitalize="characters" autoComplete="off" aria-invalid={Boolean(fieldErrors.licenseNumber)} data-tda-invalid={invalid("licenseNumber")} />
            <FieldError message={fieldErrors.licenseNumber} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label htmlFor="tda-license-state">Issuing state</Label>
              <Input id="tda-license-state" value={form.licenseState} maxLength={2} onChange={(event) => update({ licenseState: event.target.value.toUpperCase() })} className={`${inputClass} uppercase`} aria-invalid={Boolean(fieldErrors.licenseState)} data-tda-invalid={invalid("licenseState")} />
              <FieldError message={fieldErrors.licenseState} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="tda-license-exp">Expiration</Label>
              <Input id="tda-license-exp" type="date" value={form.licenseExpiration} onChange={(event) => update({ licenseExpiration: event.target.value })} className={inputClass} aria-invalid={Boolean(fieldErrors.licenseExpiration)} data-tda-invalid={invalid("licenseExpiration")} />
              <FieldError message={fieldErrors.licenseExpiration} />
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
              aria-invalid={Boolean(fieldErrors.insuranceCarrier)}
              data-tda-invalid={invalid("insuranceCarrier")}
            />
            <FieldError message={fieldErrors.insuranceCarrier} />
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
            className="whitespace-pre-wrap rounded-xl border-2 border-slate-400 bg-white p-4 text-[16px] leading-7 text-slate-800"
            data-testid="tda-disclosure"
          >
            {agreement.disclosure.text}
          </div>
          <label className="flex min-h-12 cursor-pointer items-start gap-3 rounded-xl border-2 border-slate-500 bg-white p-3 text-sm leading-snug text-slate-900">
            <span className="relative mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center">
              <input
                type="checkbox"
                checked={form.disclosureAcknowledged}
                onChange={(event) => update({ disclosureAcknowledged: event.target.checked })}
                className="peer h-6 w-6 appearance-none rounded border-2 border-slate-700 bg-white checked:border-emerald-800 checked:bg-emerald-700"
                data-testid="tda-acknowledge"
              />
              <span className="pointer-events-none absolute hidden text-sm font-bold text-white peer-checked:block">✓</span>
            </span>
            <span>I have read this agreement, I understand it, and I agree to it.</span>
          </label>
          {vehicles.length > 0 ? (
            <div className="rounded-xl border-2 border-slate-400 bg-white p-3" data-testid="tda-sign-vehicle">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                {vehicles.length > 1 ? "Vehicles for this test drive" : "Vehicle for this test drive"}
              </p>
              <ul className="mt-1 space-y-1">
                {vehicles.map((item, index) => (
                  <li key={`${vehicleLabel(item)}-${index}`} className="text-base font-semibold text-slate-900">
                    {vehicleLabel(item)}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          <CustomerSignaturePad value={form.signatureDataUrl} onChange={(signatureDataUrl) => update({ signatureDataUrl })} />
          {error ? <p role="alert" className="text-sm text-red-700">{error}</p> : null}
          <Button type="button" className="h-12 w-full text-base" disabled={submitting} onClick={() => void submit()} data-testid="tda-submit">
            {submitting ? <Loader2 className="h-5 w-5 animate-spin" /> : error ? "Retry upload and submit" : "Sign and submit"}
          </Button>
          <Button type="button" variant="ghost" className="h-12 w-full" disabled={submitting} onClick={() => setStep("details")}>
            Back
          </Button>
        </div>
      )}
    </div>
  );
}
