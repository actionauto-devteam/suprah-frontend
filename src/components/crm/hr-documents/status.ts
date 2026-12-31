import type { DocumentAssignmentStatus } from "@/lib/employee-documents";

export function statusBadgeClass(status: DocumentAssignmentStatus, overdue = false): string {
  if (overdue && status !== "completed" && status !== "voided") {
    return "bg-rose-500/10 text-rose-600 border-rose-500/20";
  }
  if (status === "completed") return "bg-emerald-500/10 text-emerald-600 border-emerald-500/20";
  if (status === "submitted") return "bg-amber-500/10 text-amber-700 border-amber-500/20";
  if (status === "awaiting_i9") return "bg-orange-500/10 text-orange-700 border-orange-500/20";
  if (status === "in_progress") return "bg-sky-500/10 text-sky-600 border-sky-500/20";
  if (status === "voided") return "bg-muted text-muted-foreground border-border/40";
  return "bg-violet-500/10 text-violet-600 border-violet-500/20";
}
