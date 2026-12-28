"use client";

import * as React from "react";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { goBackOr } from "@/lib/navigation";
import { userErrorMessage } from "@/lib/user-error";
import { getDocumentAssignment } from "@/lib/api/employee-documents";
import type { AssignmentDetail } from "@/lib/employee-documents";
import { FillSignWizard } from "@/components/crm/hr-documents/FillSignWizard";
import { PdfFrame } from "@/components/crm/hr-documents/PdfFrame";

export default function MyDocumentFillPage() {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const id = params?.id;
  const [token] = React.useState(() => (typeof window !== "undefined" ? localStorage.getItem("crm_token") ?? "" : ""));
  const [detail, setDetail] = React.useState<AssignmentDetail | null>(null);
  const [loading, setLoading] = React.useState(true);

  const load = React.useCallback(() => {
    if (!token || !id) return;
    setLoading(true);
    getDocumentAssignment(token, id)
      .then(setDetail)
      .catch((error) => {
        toast.error(userErrorMessage(error, "open this document"));
        setDetail(null);
      })
      .finally(() => setLoading(false));
  }, [id, token]);

  React.useEffect(() => {
    if (!token) {
      router.replace("/crm");
      return;
    }
    load();
  }, [load, router, token]);

  const submitted = detail?.assignment.status === "submitted" || detail?.assignment.status === "completed";

  return (
    <div className="min-h-screen w-full bg-background">
      <main className="mx-auto max-w-6xl space-y-5 px-4 py-6 sm:px-6 sm:py-8">
        <div className="flex items-center gap-3">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => goBackOr(router, "/crm/my-documents")}
            aria-label="Back"
            className="h-9 w-9 shrink-0 rounded-xl border border-border/40 p-0 hover:bg-muted/50"
          >
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div>
            <h1 className="text-lg font-bold tracking-tight sm:text-xl">Fill & Sign</h1>
            <p className="text-xs text-muted-foreground/70">Four short steps. Your info and signature fill the whole packet.</p>
          </div>
        </div>

        {loading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground/30" />
          </div>
        ) : !detail ? (
          <p className="py-10 text-center text-sm text-muted-foreground">This document could not be opened.</p>
        ) : submitted ? (
          <div className="space-y-4">
            <FillSignWizard token={token} detail={detail} onSubmitted={load} />
            <div className="h-[60vh]">
              <PdfFrame token={token} assignmentId={detail.assignment._id} kind="signed" title="Signed PDF" />
            </div>
          </div>
        ) : (
          <FillSignWizard token={token} detail={detail} onSubmitted={load} />
        )}
      </main>
    </div>
  );
}
