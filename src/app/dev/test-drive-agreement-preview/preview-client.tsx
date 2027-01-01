"use client";

import * as React from "react";
import { MapPin } from "lucide-react";
import { TestDriveAgreementCard } from "@/components/leads/TestDriveAgreementCard";
import { PublicAddendumForm } from "@/components/test-drive-agreement/PublicAddendumForm";
import { PublicAgreementForm } from "@/components/test-drive-agreement/PublicAgreementForm";
import { PublicPdfCopyView } from "@/components/test-drive-agreement/PublicPdfCopyView";
import { EditUserModal } from "@/components/crm/EditUserModal";
import { LocationEditorSheet } from "@/components/crm/locations/LocationEditorSheet";
import { HubCard } from "@/components/crm/aiHub/ShadowStatusBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  PREVIEW_ADDENDUM,
  PREVIEW_PUBLIC_AGREEMENT,
  PREVIEW_SIGNED_LEAD,
  PREVIEW_UNSIGNED_LEAD,
  PREVIEW_LICENSE_BACK,
  PREVIEW_LICENSE_FRONT,
} from "@/lib/test-drive-agreement-preview";
import {
  PREVIEW_ASSIGNMENT_COUNTS,
  PREVIEW_CRM_LOCATIONS,
  PREVIEW_EDIT_USER,
  PREVIEW_LOCATION_HISTORY,
} from "@/lib/crm-admin-preview";
import { assignmentCountsCopy, locationAddressText } from "@/lib/crmLocations";
import { DealDeskLicenseViewer } from "@/components/deal-desk/DealDeskLicenseViewer";

const SCREENS = [
  { id: "staff-send", label: "Staff send" },
  { id: "staff-signed", label: "Staff signed" },
  { id: "customer-sign", label: "Customer sign" },
  { id: "customer-addendum", label: "Customer addendum" },
  { id: "customer-copy", label: "Customer copy" },
  { id: "customer-invalid", label: "Invalid link" },
  { id: "customer-expired", label: "Expired link" },
  { id: "admin-locations", label: "Admin locations" },
  { id: "admin-location-edit", label: "Admin location edit" },
  { id: "admin-location-view", label: "Manager location view" },
  { id: "admin-edit-user", label: "Admin edit user" },
  { id: "deal-desk-license", label: "Deal Desk license" },
] as const;

export function TestDriveAgreementPreviewClient() {
  const [screen, setScreen] = React.useState<(typeof SCREENS)[number]["id"]>("staff-send");

  const [openSigned, setOpenSigned] = React.useState(false);
  const [openAdd, setOpenAdd] = React.useState(false);

  React.useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const next = params.get("screen");
    if (SCREENS.some((item) => item.id === next)) setScreen(next as (typeof SCREENS)[number]["id"]);
    setOpenSigned(params.get("open") === "view");
    setOpenAdd(params.get("open") === "add");
  }, []);

  React.useEffect(() => {
    if (screen !== "staff-signed") return;
    const timer = window.setTimeout(() => {
      if (openSigned) document.querySelector<HTMLButtonElement>('[data-testid="test-drive-agreement-view"]')?.click();
      if (openAdd) document.querySelector<HTMLButtonElement>('[data-testid="test-drive-agreement-add-vehicle"]')?.click();
    }, 300);
    return () => window.clearTimeout(timer);
  }, [screen, openSigned, openAdd]);

  return (
    <div className="min-h-dvh bg-background text-foreground">
      <div className="border-b border-border/40 bg-background px-3 py-2">
        <p className="text-xs font-semibold">Test drive agreement preview · mocked data only</p>
        <div className="mt-2 flex flex-wrap gap-1">
          {SCREENS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setScreen(item.id)}
              className={`rounded-md border px-2 py-1 text-[11px] ${screen === item.id ? "bg-slate-900 text-white" : ""}`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>
      {screen === "staff-send" ? (
        <div className="mx-auto max-w-md p-3">
          <TestDriveAgreementCard leadId="preview-lead" previewState={PREVIEW_UNSIGNED_LEAD} autoOpenSend />
        </div>
      ) : null}
      {screen === "staff-signed" ? (
        <div className="mx-auto max-w-md p-3">
          <TestDriveAgreementCard leadId="preview-lead" previewState={PREVIEW_SIGNED_LEAD} />
        </div>
      ) : null}
      {screen === "customer-sign" ? (
        <div className="mx-auto w-full max-w-md px-4 py-5">
          <p className="text-xs font-semibold uppercase tracking-widest text-slate-500">{PREVIEW_PUBLIC_AGREEMENT.dealershipName}</p>
          <h1 className="mt-1 text-xl font-semibold">Test drive agreement</h1>
          <ul className="mt-2 space-y-1" data-testid="tda-vehicle">
            {PREVIEW_PUBLIC_AGREEMENT.vehicles.map((vehicle) => (
              <li key={vehicle.label} className="text-base text-slate-700">{vehicle.label}</li>
            ))}
          </ul>
          <div className="mt-4">
            <PublicAgreementForm
              token="preview"
              agreement={PREVIEW_PUBLIC_AGREEMENT}
              previewPhotos={{ front: PREVIEW_LICENSE_FRONT, back: PREVIEW_LICENSE_BACK }}
              onSigned={() => undefined}
            />
          </div>
        </div>
      ) : null}
      {screen === "customer-addendum" ? (
        <div className="mx-auto w-full max-w-md px-4 py-5">
          <p className="text-xs font-semibold uppercase tracking-widest text-slate-500">{PREVIEW_ADDENDUM.dealershipName}</p>
          <h1 className="mt-1 text-xl font-semibold">Test drive addendum</h1>
          <div className="mt-4">
            <PublicAddendumForm token="preview" addendum={PREVIEW_ADDENDUM} preview onSigned={() => undefined} />
          </div>
        </div>
      ) : null}
      {screen === "customer-copy" ? (
        <div className="mx-auto w-full max-w-md px-4 py-5">
          <PublicPdfCopyView
            title="Signed test drive agreement"
            filename="test-drive-agreement.pdf"
            preview
            loadPdf={async () => new Blob(["preview"], { type: "application/pdf" })}
          />
        </div>
      ) : null}
      {screen === "admin-locations" ? (
        <div className="mx-auto max-w-3xl p-4">
          <HubCard
            title="Locations"
            description="Each location has a permanent code and the other names it goes by."
            icon={<MapPin className="h-4 w-4 text-primary" />}
            action={<Button size="sm" className="h-8">New location</Button>}
          >
            <p className="mb-3 rounded-lg border border-border/40 bg-muted/20 px-3 py-2 text-[11px] text-muted-foreground" data-testid="location-assignment-counts">
              {assignmentCountsCopy(PREVIEW_ASSIGNMENT_COUNTS)}
            </p>
            <ul aria-label="Locations" className="space-y-2">
              {PREVIEW_CRM_LOCATIONS.map((location) => (
                <li key={location.id} className="rounded-xl border border-border/40 p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="min-w-0 flex-1 truncate text-sm font-semibold">{location.name}</span>
                    <span className="rounded-md border border-border/60 bg-muted/40 px-1.5 py-0.5 font-mono text-[10px]">{location.code}</span>
                  </div>
                  {locationAddressText(location) ? (
                    <p className="mt-1 text-[11px] text-muted-foreground">{locationAddressText(location)}{location.phone ? ` · ${location.phone}` : ""}</p>
                  ) : (
                    <p className="mt-1 text-[11px] text-amber-700 dark:text-amber-300">No street address yet</p>
                  )}
                  <div className="mt-2 flex flex-wrap gap-1">
                    {location.aliases.map((alias) => (
                      <Badge key={alias} variant="outline" className="text-[10px]">{alias}</Badge>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          </HubCard>
        </div>
      ) : null}
      {screen === "admin-location-edit" || screen === "admin-location-view" ? (
        <LocationEditorSheet
          target={{ mode: screen === "admin-location-view" ? "view" : "edit", location: PREVIEW_CRM_LOCATIONS[0] }}
          canManage={screen !== "admin-location-view"}
          allLocations={PREVIEW_CRM_LOCATIONS}
          getToken={async () => "preview"}
          onClose={() => undefined}
          onSaved={() => undefined}
          previewDetail={{ location: PREVIEW_CRM_LOCATIONS[0], history: PREVIEW_LOCATION_HISTORY }}
        />
      ) : null}
      {screen === "admin-edit-user" ? (
        <EditUserModal
          open
          onClose={() => undefined}
          token="preview"
          user={PREVIEW_EDIT_USER}
          previewLocations={PREVIEW_CRM_LOCATIONS}
        />
      ) : null}
      {screen === "deal-desk-license" ? (
        <DealDeskLicenseViewer dealId="preview-deal" preview={{ frontUrl: PREVIEW_LICENSE_FRONT, backUrl: PREVIEW_LICENSE_BACK }} />
      ) : null}
      {screen === "customer-invalid" || screen === "customer-expired" ? (
        <div className="flex min-h-[70dvh] items-center justify-center px-4 py-10">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white px-5 py-8 text-center" data-testid="tda-public-error">
            <h1 className="text-lg font-semibold">{screen === "customer-expired" ? "This link has expired" : "This link is invalid"}</h1>
            <p className="mt-2 text-base leading-relaxed text-slate-600">
              {screen === "customer-expired"
                ? "Ask the dealership to text you a new addendum."
                : "Ask the dealership to text you a working addendum link."}
            </p>
          </div>
        </div>
      ) : null}
    </div>
  );
}
