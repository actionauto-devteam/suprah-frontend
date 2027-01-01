"use client";

import * as React from "react";
import { useParams } from "next/navigation";
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import { PublicAddendumForm } from "@/components/test-drive-agreement/PublicAddendumForm";
import { getPublicTestDriveAddendum, PublicTestDriveAgreementError } from "@/lib/api/testDriveAgreement";
import { vehicleLabel, type PublicAddendum, type PublicAgreementErrorCode } from "@/lib/test-drive-agreement";

type Screen =
  | { kind: "loading" }
  | { kind: "error"; code: PublicAgreementErrorCode; message: string }
  | { kind: "ready"; addendum: PublicAddendum };

function tokenFrom(params: { token?: string | string[] } | null): string {
  const value = params?.token;
  return Array.isArray(value) ? value[0] || "" : value || "";
}

function errorCopy(code: PublicAgreementErrorCode): { title: string; body: string } {
  if (code === "EXPIRED") {
    return {
      title: "This link has expired",
      body: "Ask the dealership to text you a new addendum.",
    };
  }
  if (code === "SIGNED") {
    return {
      title: "This addendum is already signed",
      body: "You can close this page. The dealership already has the signed copy.",
    };
  }
  if (code === "UNAVAILABLE") {
    return {
      title: "This addendum couldn't be opened",
      body: "Check your connection and try again, or ask the dealership to send a new link.",
    };
  }
  return {
    title: "This link is invalid",
    body: "Ask the dealership to text you a working addendum link.",
  };
}

export default function PublicTestDriveAddendumPage() {
  const params = useParams<{ token: string }>();
  const token = tokenFrom(params);
  const [screen, setScreen] = React.useState<Screen>({ kind: "loading" });

  const load = React.useCallback(() => {
    if (!token) {
      setScreen({ kind: "error", code: "INVALID", message: "Missing signing token" });
      return;
    }
    setScreen({ kind: "loading" });
    getPublicTestDriveAddendum(token)
      .then((addendum) => {
        setScreen({ kind: "ready", addendum });
        if (addendum.dealershipName) document.title = `${addendum.dealershipName} · Test drive addendum`;
      })
      .catch((error) => {
        if (error instanceof PublicTestDriveAgreementError) {
          setScreen({ kind: "error", code: error.code, message: error.message });
          return;
        }
        setScreen({ kind: "error", code: "UNAVAILABLE", message: "This addendum could not be opened." });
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

  const { addendum } = screen;
  const vehicle = vehicleLabel(addendum.vehicle);

  if (addendum.status === "signed") {
    return (
      <div className="min-h-dvh bg-slate-50 px-4 py-8">
        <div className="mx-auto w-full max-w-md rounded-2xl border border-emerald-200 bg-white px-5 py-8 text-center" data-testid="tda-addendum-already-signed">
          <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-700" />
          <h1 className="mt-3 text-xl font-semibold text-slate-900">Already signed</h1>
          <p className="mt-2 text-base leading-relaxed text-slate-600">
            {addendum.dealershipName} already has the signed addendum
            {vehicle ? ` for ${vehicle}` : ""}.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white px-4 py-4">
        <div className="mx-auto max-w-md">
          <p className="text-xs font-semibold uppercase tracking-widest text-slate-500">{addendum.dealershipName}</p>
          <h1 className="mt-1 text-xl font-semibold">Test drive addendum</h1>
          <p className="mt-1 text-sm text-slate-500">No account needed. Sign on your phone.</p>
        </div>
      </header>
      <main className="mx-auto w-full max-w-md px-4 py-5 pb-10">
        <PublicAddendumForm token={token} addendum={addendum} onSigned={() => undefined} />
      </main>
    </div>
  );
}
