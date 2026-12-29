"use client";

import { CrmSettingsNav } from "@/components/crm/settings/CrmSettingsNav";
import { ContentReportsQueue } from "@/components/app-safety/ContentReportsQueue";
import { useCrmToken } from "@/hooks/useCrmToken";
import * as React from "react";
import { apiClient } from "@/lib/api-client";

export default function CrmContentReportsPage() {
  const crmToken = useCrmToken();
  const [role, setRole] = React.useState<string | undefined>();

  React.useEffect(() => {
    if (!crmToken) return;
    apiClient
      .get("/api/crm/me", {
        headers: { Authorization: `Bearer ${crmToken}` },
        _skipAuthRefresh: true,
      } as never)
      .then((res) => setRole(res.data?.data?.user?.role || res.data?.data?.role))
      .catch(() => setRole(undefined));
  }, [crmToken]);

  return (
    <div className="mx-auto grid max-w-6xl gap-4 p-4 lg:grid-cols-12">
      <div className="lg:col-span-3">
        <CrmSettingsNav role={role} />
      </div>
      <div className="space-y-4 lg:col-span-9">
        <div>
          <h1 className="text-lg font-bold">Content reports</h1>
          <p className="text-sm text-muted-foreground">
            Review reports of messages and AI replies from people in this organization.
          </p>
        </div>
        <ContentReportsQueue />
      </div>
    </div>
  );
}
