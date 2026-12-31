"use client";

import * as React from "react";
import { useParams } from "next/navigation";
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import { PublicAgreementForm } from "@/components/test-drive-agreement/PublicAgreementForm";
import { getPublicTestDriveAgreement, PublicTestDriveAgreementError } from "@/lib/api/testDriveAgreement";
import { storeAddressText, vehicleLabel, vehiclesLabel, type PublicAgreement, type PublicAgreementErrorCode } from "@/lib/test-drive-agreement";

type Screen =
  | { kind: "loading" }
  | { kind: "error"; code: PublicAgreementErrorCode; message: string }
  | { kind: "ready"; agreement: PublicAgreement };

function tokenFrom(params: { token?: string | string[] } | null): string {
  const value = params?.token;
  return Array.isArray(value) ? value[0] || "" : value || "";
}

function errorCopy(code: PublicAgreementErrorCode): { title: string; body: string } {
  if (code === "EXPIRED") {
    return {
      title: "This link has expired",
      body: "Ask the dealership to text you a new test drive agreement.",
    };
  }
  if (code === "SIGNED") {
    return {
      title: "This agreement is already signed",
      body: "You can close this page. The dealership already has the signed copy.",
    };
  }
  if (code === "UNAVAILABLE") {
    return {
      title: "This agreement couldn't be opened",
      body: "Check your connection and try again, or ask the dealership to send a new link.",
    };
  }
  return {
    title: "This link is invalid",
    body: "Ask the dealership to text you a working test drive agreement link.",
  };
}

export default function PublicTestDriveAgreementPage() {
  const params = useParams<{ token: string }>();
  const token = tokenFrom(params);
  const [screen, setScreen] = React.useState<Screen>({ kind: "loading" });

  const load = React.useCallback(() => {
    if (!token) {
      setScreen({ kind: "error", code: "INVALID", message: "Missing signing token" });
      return;
    }
    setScreen({ kind: "loading" });
    getPublicTestDriveAgreement(token)
      .then((agreement) => {
        setScreen({ kind: "ready", agreement });
        if (agreement.dealershipName) document.title = `${agreement.dealershipName} · Test drive agreement`;
      })
      .catch((error) => {
        if (error instanceof PublicTestDriveAgreementError) {
          setScreen({ kind: "error", code: error.code, message: error.message });
          return;
        }
        setScreen({ kind: "error", code: "UNAVAILABLE", message: "This agreement could not be opened." });
      });
  }, [token]);

  React.useEffect(() => {
    load();
  }, [load]);

  if (screen.kind === "loading") {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-slate-50 px-4">
        <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
      </div>
    );
  }

  if (screen.kind === "error") {
    const copy = errorCopy(screen.code);
    return (
      <div className="flex min-h-dvh items-center justify-center bg-slate-50 px-4 py-10">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white px-5 py-8 text-center" data-testid="tda-public-error">
          <AlertCircle className="mx-auto h-8 w-8 text-amber-600" />
          <h1 className="mt-3 text-lg font-semibold text-slate-900">{copy.title}</h1>
          <p className="mt-2 text-base leading-relaxed text-slate-600">{copy.body}</p>
        </div>
      </div>
    );
  }

  const { agreement } = screen;
  const vehicles = agreement.vehicles?.length ? agreement.vehicles : agreement.vehicle ? [agreement.vehicle] : [];
  const vehicle = vehiclesLabel(vehicles) || vehicleLabel(agreement.vehicle);

  if (agreement.status === "signed") {
    return (
      <div className="min-h-dvh bg-slate-50 px-4 py-8">
        <div className="mx-auto w-full max-w-md rounded-2xl border border-emerald-200 bg-white px-5 py-8 text-center" data-testid="tda-already-signed">
          <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-700" />
          <h1 className="mt-3 text-xl font-semibold text-slate-900">Already signed</h1>
          <p className="mt-2 text-base leading-relaxed text-slate-600">
            {agreement.dealershipName} already has the signed test drive agreement
            {vehicle ? ` for ${vehicle}` : ""}.
          </p>
          <p className="mt-3 text-sm text-slate-500">If the dealership texted you a copy link, open that text to view or download the PDF.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white px-4 py-4">
        <div className="mx-auto max-w-md">
          <p className="text-xs font-semibold uppercase tracking-widest text-slate-500">{agreement.dealershipName}</p>
          <h1 className="mt-1 text-xl font-semibold">Test drive agreement</h1>
          {vehicles.length > 0 ? (
            <ul className="mt-2 space-y-1" data-testid="tda-vehicle">
              {vehicles.map((item, index) => (
                <li key={`${vehicleLabel(item)}-${index}`} className="text-base text-slate-700">
                  {vehicleLabel(item)}
                </li>
              ))}
            </ul>
          ) : null}
          {agreement.store ? (
            <p className="mt-1 text-sm text-slate-600" data-testid="tda-store">{storeAddressText(agreement.store)}</p>
          ) : null}
          <p className="mt-1 text-sm text-slate-500">No account needed. Takes a few minutes on your phone.</p>
        </div>
      </header>
      <main className="mx-auto w-full max-w-md px-4 py-5 pb-10">
        <PublicAgreementForm
          token={token}
          agreement={agreement}
          onSigned={() => undefined}
        />
      </main>
    </div>
  );
}
