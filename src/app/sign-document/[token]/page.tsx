"use client";

import * as React from "react";
import { useParams, useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2, Loader2, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { FillSignWizard } from "@/components/crm/hr-documents/FillSignWizard";
import {
  fetchPublicDocumentPdf,
  fetchPublicTemplatePdf,
  getPublicEmployeeDocument,
  PublicDocumentError,
  savePublicDocumentDraft,
  submitPublicDocument,
} from "@/lib/api/employee-documents";
import {
  nextIncompleteSibling,
  packetProgress,
  type PublicAssignmentDetail,
  type PublicDocumentErrorCode,
  type SiblingAssignment,
} from "@/lib/employee-documents";

type Screen =
  | { kind: "loading" }
  | { kind: "error"; code: PublicDocumentErrorCode; message: string }
  | { kind: "ready"; detail: PublicAssignmentDetail };

function tokenFrom(params: { token?: string | string[] } | null): string {
  const value = params?.token;
  return Array.isArray(value) ? value[0] || "" : value || "";
}

function errorCopy(code: PublicDocumentErrorCode): { title: string; body: string } {
  if (code === "EXPIRED") {
    return {
      title: "This signing link has expired",
      body: "Ask your manager or HR to send you a fresh onboarding link.",
    };
  }
  if (code === "VOIDED") {
    return {
      title: "This document packet is no longer available",
      body: "HR voided this packet. Contact your manager or HR if you still need to complete onboarding.",
    };
  }
  return {
    title: "This signing link is invalid",
    body: "Contact your manager or HR for a new email or text with a working onboarding link.",
  };
}

export default function PublicSignDocumentPage() {
  const router = useRouter();
  const params = useParams<{ token: string }>();
  const token = tokenFrom(params);
  const [screen, setScreen] = React.useState<Screen>({ kind: "loading" });
  const [siblings, setSiblings] = React.useState<SiblingAssignment[]>([]);
  const [justSubmitted, setJustSubmitted] = React.useState(false);

  const load = React.useCallback(() => {
    if (!token) {
      setScreen({ kind: "error", code: "INVALID", message: "Missing signing token" });
      return;
    }
    setScreen({ kind: "loading" });
    getPublicEmployeeDocument(token)
      .then((detail) => {
        setSiblings(detail.siblingAssignments);
        setScreen({ kind: "ready", detail });
        if (detail.dealershipName) {
          document.title = `${detail.dealershipName} · Sign documents`;
        }
      })
      .catch((error) => {
        if (error instanceof PublicDocumentError) {
          setScreen({ kind: "error", code: error.code, message: error.message });
          return;
        }
        setScreen({
          kind: "error",
          code: "INVALID",
          message: "This signing link could not be opened.",
        });
      });
  }, [token]);

  React.useEffect(() => {
    setJustSubmitted(false);
    load();
  }, [load]);

  const previewPdf = React.useRef<Promise<Blob> | null>(null);
  const runtime = React.useMemo(
    () => ({
      saveDraft: (values: Record<string, string>, canonicalValues: Record<string, string>, extras?: Record<string, unknown>) =>
        savePublicDocumentDraft(token, values, canonicalValues, extras),
      submit: (input: {
        values: Record<string, string>;
        canonicalValues: Record<string, string>;
        signatureDataUrl: string;
        signerName: string;
        consentAccepted: boolean;
        policiesAcknowledged?: boolean;
      }) => submitPublicDocument(token, input),
      downloadSignedPdf: () => fetchPublicDocumentPdf(token),
      loadPreviewPdf: () => {
        if (!previewPdf.current) previewPdf.current = fetchPublicTemplatePdf(token);
        return previewPdf.current;
      },
    }),
    [token],
  );

  if (screen.kind === "loading") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-4">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground/40" />
      </div>
    );
  }

  if (screen.kind === "error") {
    const copy = errorCopy(screen.code);
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-4 py-10">
        <div className="w-full max-w-md rounded-2xl border border-border/40 bg-card px-5 py-8 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-500/10">
            <AlertCircle className="h-6 w-6 text-amber-600" />
          </div>
          <h1 className="text-lg font-bold">{copy.title}</h1>
          <p className="mt-2 text-sm text-muted-foreground">{copy.body}</p>
        </div>
      </div>
    );
  }

  const { detail } = screen;
  const progress = packetProgress(siblings, detail.assignment._id);
  const nextSibling = nextIncompleteSibling(siblings, token);
  const alreadyDone =
    detail.assignment.status === "submitted" || detail.assignment.status === "completed" || justSubmitted;
  const allDone = alreadyDone && !nextSibling;

  return (
    <div className="min-h-screen w-full bg-background">
      <header className="border-b border-border/30 bg-card/80 px-4 py-4 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/10">
            <ShieldCheck className="h-5 w-5 text-emerald-600" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground">
              {detail.dealershipName}
            </p>
            <h1 className="truncate text-lg font-bold tracking-tight">{detail.template.title}</h1>
            <p className="text-xs text-muted-foreground">Fill once, sign once. No account needed.</p>
          </div>
        </div>
        {siblings.length > 1 && (
          <div className="mx-auto mt-3 max-w-3xl">
            <div className="mb-1 flex items-center justify-between text-[11px] font-semibold text-muted-foreground">
              <span>
                Packet {progress.current} of {progress.total}
              </span>
              <span>{detail.assignment.recipientName || detail.assignment.employeeName}</span>
            </div>
            <Progress
              value={Math.round((progress.current / progress.total) * 100)}
              className="h-1.5"
              indicatorClassName="bg-emerald-500"
            />
          </div>
        )}
      </header>

      <main className="mx-auto max-w-3xl space-y-4 px-4 py-5 pb-10">
        {alreadyDone ? (
          <div className="rounded-2xl border border-border/40 bg-card px-5 py-10 text-center">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/10">
              <CheckCircle2 className="h-6 w-6 text-emerald-500" />
            </div>
            <h2 className="text-lg font-bold">
              {allDone ? "All signed! Your copy has been sent to HR & management." : "Packet submitted"}
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
              {nextSibling
                ? `Next up: ${nextSibling.templateName}`
                : "You can download your signed copy below."}
            </p>
            <div className="mt-5 flex flex-col items-center gap-2">
              {nextSibling?.token && (
                <Button
                  className="h-12 w-full max-w-sm text-base"
                  onClick={() => router.push(`/sign-document/${encodeURIComponent(nextSibling.token)}`)}
                >
                  Continue to Next Document
                </Button>
              )}
              <Button
                variant={nextSibling ? "outline" : "default"}
                className="h-12 w-full max-w-sm text-base"
                onClick={async () => {
                  try {
                    const blob = await fetchPublicDocumentPdf(token);
                    const url = URL.createObjectURL(blob);
                    const link = document.createElement("a");
                    link.href = url;
                    link.download = `${detail.template.title}-signed.pdf`;
                    link.click();
                    setTimeout(() => URL.revokeObjectURL(url), 1500);
                  } catch {
                    // The confirmation screen stays put; HR still has the signed copy.
                  }
                }}
              >
                Download My Signed Copy
              </Button>
            </div>
          </div>
        ) : (
          <FillSignWizard
            token=""
            detail={detail}
            runtime={runtime}
            touchFriendly
            saveSignatureToProfile={false}
            downloadLabel="Download My Signed Copy"
            completionTitle={
              nextSibling
                ? "Packet submitted"
                : "All signed! Your copy has been sent to HR & management."
            }
            completionBody={
              nextSibling
                ? `Continue to ${nextSibling.templateName} when you are ready.`
                : "HR and management now have your signed onboarding documents."
            }
            nextAction={
              nextSibling?.token
                ? {
                    label: "Continue to Next Document",
                    onClick: () => router.push(`/sign-document/${encodeURIComponent(nextSibling.token)}`),
                  }
                : null
            }
            onSubmitted={(result) => {
              if (result?.siblingAssignments?.length) setSiblings(result.siblingAssignments);
              setJustSubmitted(true);
            }}
          />
        )}
      </main>
    </div>
  );
}
