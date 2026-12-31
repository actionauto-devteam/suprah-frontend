"use client";

import * as React from "react";
import { FileText, IdCard, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { canViewEmployeeFile, formatDocDate } from "@/lib/employee-documents";
import { downloadBlob, fetchAssignmentPdf, listDocumentAssignments } from "@/lib/api/employee-documents";
import {
  getEmployeeFile,
  type EmployeeFileRecord,
} from "@/lib/api/onboarding-packet-v2";
import { PdfFrame } from "./PdfFrame";

export function EmployeeOnboardingFile({
  token,
  employeeId,
  viewerRole,
  viewerDepartment,
}: {
  token: string;
  employeeId: string;
  viewerRole?: string;
  viewerDepartment?: string;
}) {
  const allowed = canViewEmployeeFile(viewerRole, viewerDepartment);
  const [file, setFile] = React.useState<EmployeeFileRecord | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [previewId, setPreviewId] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!allowed || !token || !employeeId) return;
    setLoading(true);
    getEmployeeFile(token, employeeId)
      .then(async (record) => {
        if (record && (record.driverLicense || record.completedPackets.length > 0)) {
          setFile(record);
          return;
        }
        const listed = await listDocumentAssignments(token, { employeeId }).catch(() => ({ assignments: [], stats: null }));
        const completed = listed.assignments.filter((assignment) => assignment.status === "completed" || assignment.status === "submitted");
        const licenseFromPacket = completed
          .map((assignment) => {
            const values = assignment.values || {};
            const numberKey = Object.keys(values).find((key) => /dl.?number|license number/i.test(key));
            const stateKey = Object.keys(values).find((key) => /dl.?state|license state/i.test(key));
            if (!numberKey && !assignment.canonicalValues?.dob) return null;
            return {
              firstName: assignment.canonicalValues?.firstName,
              lastName: assignment.canonicalValues?.lastName,
              dateOfBirth: assignment.canonicalValues?.dob,
              street: assignment.canonicalValues?.streetAddress || assignment.canonicalValues?.address,
              city: assignment.canonicalValues?.city,
              state: assignment.canonicalValues?.state,
              postalCode: assignment.canonicalValues?.zip,
              licenseNumber: numberKey ? values[numberKey] : undefined,
              licenseState: stateKey ? values[stateKey] : undefined,
              source: "packet",
            };
          })
          .find(Boolean);
        setFile({
          employeeId,
          driverLicense: record?.driverLicense || licenseFromPacket || null,
          completedPackets:
            record?.completedPackets?.length
              ? record.completedPackets
              : completed.map((assignment) => ({
                  assignmentId: assignment._id,
                  title: assignment.templateTitle,
                  completedAt: assignment.completedAt || assignment.submittedAt,
                  signedPdfAvailable: assignment.signedPdfAvailable,
                })),
        });
      })
      .finally(() => setLoading(false));
  }, [allowed, employeeId, token]);

  if (!allowed) return null;

  const license = file?.driverLicense;
  const packets = file?.completedPackets || [];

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
            <dl className="grid gap-2 sm:grid-cols-2">
              <LicenseRow label="Name" value={[license.firstName, license.middleName, license.lastName].filter(Boolean).join(" ")} />
              <LicenseRow label="License number" value={license.licenseNumber} />
              <LicenseRow label="Issuing state" value={license.licenseState || license.state} />
              <LicenseRow label="Expiration" value={license.licenseExpiration} />
              <LicenseRow label="Date of birth" value={license.dateOfBirth} />
              <LicenseRow
                label="Address"
                value={[license.street, license.city, license.state, license.postalCode].filter(Boolean).join(", ")}
              />
            </dl>
          ) : (
            <p className="text-muted-foreground">
              No stored driver&apos;s license is available yet. After the backend employee-file API is live, the scanned license will appear here for admin and HR manager review.
            </p>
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
                  <p className="truncate text-sm font-semibold">{packet.title}</p>
                  <p className="text-xs text-muted-foreground">Completed {formatDocDate(packet.completedAt)}</p>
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
                      downloadBlob(blob, `${packet.title}.pdf`);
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
