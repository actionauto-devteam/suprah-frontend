"use client";

import * as React from "react";
import { FileText, IdCard, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { canViewEmployeeFile, formatDocDate } from "@/lib/employee-documents";
import { downloadBlob, fetchAssignmentPdf } from "@/lib/api/employee-documents";
import {
  fetchAssignmentLicenseImage,
  getAssignmentLicense,
  getEmployeeFile,
  type DriverLicenseRecord,
  type EmployeeFileChecklistSummary,
  type EmployeeFilePacket,
} from "@/lib/api/onboarding-packet-v2";
import { PdfFrame } from "./PdfFrame";

export function EmployeeOnboardingFile({
  token,
  employeeId,
  viewerRole,
  viewerDepartment,
  viewerPayrollAccess,
}: {
  token: string;
  employeeId: string;
  viewerRole?: string;
  viewerDepartment?: string;
  viewerPayrollAccess?: boolean;
}) {
  const allowed = canViewEmployeeFile(viewerRole, viewerDepartment, viewerPayrollAccess);
  const [license, setLicense] = React.useState<DriverLicenseRecord | null>(null);
  const [licenseImageUrl, setLicenseImageUrl] = React.useState<string | null>(null);
  const [packets, setPackets] = React.useState<EmployeeFilePacket[]>([]);
  const [checklists, setChecklists] = React.useState<EmployeeFileChecklistSummary[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [previewId, setPreviewId] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!allowed || !token || !employeeId) return;
    let cancelled = false;
    let objectUrl: string | null = null;
    setLoading(true);
    getEmployeeFile(token, employeeId)
      .then(async (file) => {
        if (cancelled) return;
        setPackets(file?.packets || []);
        setChecklists(file?.checklists || []);
        const masked = file?.license || null;
        setLicense(masked);
        const assignmentId = masked?.assignmentId;
        if (!assignmentId) return;
        const record = await getAssignmentLicense(token, assignmentId);
        if (cancelled || !record) return;
        setLicense({ ...masked, ...record.license, assignmentId, hasImage: record.hasImage });
        if (record.hasImage) {
          const blob = await fetchAssignmentLicenseImage(token, assignmentId);
          if (!cancelled && blob) {
            objectUrl = URL.createObjectURL(blob);
            setLicenseImageUrl(objectUrl);
          }
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [allowed, employeeId, token]);

  if (!allowed) return null;

  return (
    <div className="space-y-4" data-testid="employee-onboarding-file">
      <div className="rounded-xl border border-border/30 bg-card overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-border/30">
          <h3 className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground/50">
            Driver&apos;s license on file
          </h3>
        </div>
        <div className="px-4 sm:px-5 py-4 text-sm">
          {loading ? (
            <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
          ) : license ? (
            <div className="space-y-3">
              <dl className="grid gap-2 sm:grid-cols-2">
                <LicenseRow label="Name" value={[license.firstName, license.middleName, license.lastName].filter(Boolean).join(" ")} />
                <LicenseRow
                  label="License number"
                  value={license.licenseNumber || (license.licenseNumberLast4 ? `••••${license.licenseNumberLast4}` : undefined)}
                />
                <LicenseRow label="Issuing state" value={license.licenseState || license.state} />
                <LicenseRow label="Expiration" value={license.licenseExpiration} />
                <LicenseRow label="Date of birth" value={license.dateOfBirth} />
                <LicenseRow
                  label="Address"
                  value={[license.street, license.city, license.state, license.postalCode].filter(Boolean).join(", ")}
                />
              </dl>
              {licenseImageUrl && (
                // License images stay on this authenticated employee-file view.
                // eslint-disable-next-line @next/next/no-img-element
                <img src={licenseImageUrl} alt="Stored driver's license" className="max-h-56 rounded-lg border border-border/40" />
              )}
            </div>
          ) : (
            <p className="text-muted-foreground">No stored driver&apos;s license is on file for this employee yet.</p>
          )}
        </div>
      </div>

      <div className="rounded-xl border border-border/30 bg-card overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-border/30">
          <h3 className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground/50">
            Completed onboarding packet
          </h3>
        </div>
        <div className="divide-y divide-border/20">
          {packets.length === 0 ? (
            <p className="px-4 sm:px-5 py-4 text-sm text-muted-foreground">
              No completed packet is stored in this employee file yet.
            </p>
          ) : (
            packets.map((packet) => (
              <div key={packet.assignmentId} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">{packet.templateTitle}</p>
                  <p className="text-xs text-muted-foreground">Filed {formatDocDate(packet.filedAt)}</p>
                </div>
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" className="h-8 gap-1 text-xs" onClick={() => setPreviewId(packet.assignmentId)}>
                    <FileText className="h-3.5 w-3.5" />
                    View
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-8 text-xs"
                    onClick={async () => {
                      const blob = await fetchAssignmentPdf(token, packet.assignmentId, "signed");
                      downloadBlob(blob, `${packet.templateTitle}.pdf`);
                    }}
                  >
                    Download
                  </Button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {checklists.length > 0 && (
        <div className="rounded-xl border border-border/30 bg-card overflow-hidden">
          <div className="px-4 sm:px-5 py-3.5 border-b border-border/30">
            <h3 className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground/50">
              Onboarding checklist
            </h3>
          </div>
          <div className="divide-y divide-border/20">
            {checklists.map((checklist) => (
              <p key={checklist.id} className="px-4 py-3 text-sm">
                {checklist.doneCount} of {checklist.itemCount} items checked
                {checklist.status ? ` · ${checklist.status}` : ""}
                {checklist.reviewItemCount ? ` · ${checklist.reviewItemCount} need review` : ""}
              </p>
            ))}
          </div>
        </div>
      )}

      {previewId && (
        <div className="h-[70vh]">
          <PdfFrame token={token} assignmentId={previewId} kind="signed" title="Completed packet" forceCanvas fitPage />
        </div>
      )}
      <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
        <IdCard className="h-3.5 w-3.5" />
        License details are visible to admin and HR manager only.
      </p>
    </div>
  );
}

function LicenseRow({ label, value }: { label: string; value?: string }) {
  return (
    <div>
      <dt className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</dt>
      <dd className="font-medium">{value || "—"}</dd>
    </div>
  );
}
