"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Download, FileText, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { goBackOr } from "@/lib/navigation";
import { userErrorMessage } from "@/lib/user-error";
import {
  employeeStatusLabel,
  formatDocDate,
  type DocumentAssignment,
} from "@/lib/employee-documents";
import { downloadBlob, fetchAssignmentPdf, listMyDocuments } from "@/lib/api/employee-documents";
import { statusBadgeClass } from "@/components/crm/hr-documents/status";

export default function MyDocumentsPage() {
  const router = useRouter();
  const [token] = React.useState(() => (typeof window !== "undefined" ? localStorage.getItem("crm_token") ?? "" : ""));
  const [assignments, setAssignments] = React.useState<DocumentAssignment[]>([]);
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    if (!token) {
      router.replace("/crm");
      return;
    }
    listMyDocuments(token)
      .then(setAssignments)
      .catch((error) => {
        toast.error(userErrorMessage(error, "load your documents"));
        setAssignments([]);
      })
      .finally(() => setLoading(false));
  }, [router, token]);

  return (
    <div className="min-h-screen w-full bg-background">
      <main className="mx-auto max-w-3xl space-y-5 px-4 py-6 sm:px-6 sm:py-8">
        <div className="flex items-center gap-3">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => goBackOr(router, "/crm/dashboard")}
            aria-label="Back"
            className="h-9 w-9 shrink-0 rounded-xl border border-border/40 p-0 hover:bg-muted/50"
          >
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div>
            <h1 className="text-lg font-bold tracking-tight sm:text-xl">My Documents</h1>
            <p className="text-xs text-muted-foreground/70">Fill and sign packets assigned to you.</p>
          </div>
        </div>

        <div className="overflow-hidden rounded-2xl border border-border/40 bg-card">
          {loading ? (
            <div className="flex justify-center py-16">
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground/30" />
            </div>
          ) : assignments.length === 0 ? (
            <div className="flex flex-col items-center px-5 py-16 text-center">
              <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-muted/30">
                <FileText className="h-6 w-6 text-muted-foreground/40" />
              </div>
              <p className="text-sm font-semibold text-muted-foreground/80">No documents assigned</p>
              <p className="mt-1 text-xs text-muted-foreground/60">When HR sends a packet, it will show up here.</p>
            </div>
          ) : (
            <div className="divide-y divide-border/20">
              {assignments.map((assignment) => {
                const pending = assignment.status === "assigned" || assignment.status === "in_progress";
                return (
                  <div key={assignment._id} className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">{assignment.templateTitle}</p>
                      <p className="mt-0.5 text-[11px] text-muted-foreground">
                        Due {formatDocDate(assignment.dueDate)}
                        {assignment.overdue ? " · Overdue" : ""}
                      </p>
                    </div>
                    <Badge variant="outline" className={`h-6 w-fit rounded-full px-2 text-[10px] font-bold ${statusBadgeClass(assignment.status, assignment.overdue)}`}>
                      {employeeStatusLabel(assignment.status)}
                    </Badge>
                    {pending ? (
                      <Button size="sm" className="h-8 text-xs" onClick={() => router.push(`/crm/my-documents/${assignment._id}`)}>
                        Fill & Sign
                      </Button>
                    ) : assignment.status === "voided" ? null : (
                      <div className="flex gap-1.5">
                        <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => router.push(`/crm/my-documents/${assignment._id}`)}>
                          View
                        </Button>
                        <Button
                          size="sm"
                          className="h-8 gap-1 text-xs"
                          onClick={async () => {
                            try {
                              const blob = await fetchAssignmentPdf(token, assignment._id, "signed");
                              downloadBlob(blob, `${assignment.templateTitle}-signed.pdf`);
                            } catch (error) {
                              toast.error(userErrorMessage(error, "download the signed PDF"));
                            }
                          }}
                        >
                          <Download className="h-3.5 w-3.5" />
                          View Signed PDF
                        </Button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
