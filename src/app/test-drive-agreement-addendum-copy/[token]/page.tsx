"use client";

import * as React from "react";
import { useParams } from "next/navigation";
import { AlertCircle } from "lucide-react";
import { PublicPdfCopyView } from "@/components/test-drive-agreement/PublicPdfCopyView";
import { downloadPublicAddendumCopyPdf, PublicTestDriveAgreementError } from "@/lib/api/testDriveAgreement";
import type { PublicAgreementErrorCode } from "@/lib/test-drive-agreement";

function tokenFrom(params: { token?: string | string[] } | null): string {
  const value = params?.token;
  return Array.isArray(value) ? value[0] || "" : value || "";
}

function errorCopy(code: PublicAgreementErrorCode): { title: string; body: string } {
  if (code === "EXPIRED") {
    return {
      title: "This link has expired",
      body: "Ask the dealership to text you a new copy of the signed addendum.",
    };
  }
  if (code === "UNAVAILABLE") {
    return {
      title: "This addendum copy couldn't be opened",
      body: "Check your connection and try again, or ask the dealership to send a new link.",
    };
  }
  return {
    title: "This link is invalid",
    body: "Ask the dealership to text you a working addendum-copy link.",
  };
}

export default function PublicTestDriveAddendumCopyPage() {
  const params = useParams<{ token: string }>();
  const token = tokenFrom(params);
  const [error, setError] = React.useState<{ code: PublicAgreementErrorCode; message: string } | null>(null);

  const loadPdf = React.useCallback(async () => {
    try {
      return await downloadPublicAddendumCopyPdf(token);
    } catch (err) {
      if (err instanceof PublicTestDriveAgreementError) setError({ code: err.code, message: err.message });
      else setError({ code: "UNAVAILABLE", message: "This addendum copy could not be opened." });
      throw err;
    }
  }, [token]);

  React.useEffect(() => {
    if (!token) setError({ code: "INVALID", message: "Missing signing token" });
  }, [token]);

  if (!token || error) {
    const copy = errorCopy(error?.code || "INVALID");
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

  return (
    <div className="min-h-dvh bg-slate-50 px-4 py-6 text-slate-900">
      <main className="mx-auto w-full max-w-md pb-10">
        <PublicPdfCopyView title="Signed test drive addendum" filename="test-drive-addendum.pdf" loadPdf={loadPdf} />
      </main>
    </div>
  );
}
