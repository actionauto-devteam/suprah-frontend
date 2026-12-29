"use client";

import Link from "next/link";
import { ContentReportsQueue } from "@/components/app-safety/ContentReportsQueue";
import { useOrg } from "@/hooks/useOrg";

export default function ContentReportsPage() {
  const { isAdmin, isSuperAdmin, userRole, isLoaded } = useOrg();
  const allowed = isAdmin || isSuperAdmin || userRole === "admin" || userRole === "super_admin";

  if (isLoaded && !allowed) {
    return (
      <div className="p-4 md:p-6">
        <p className="text-sm text-muted-foreground">Only organization admins can review content reports.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4 p-4 md:p-6">
      <div>
        <Link href="/settings" className="text-xs font-medium text-muted-foreground hover:text-foreground">
          ← Settings
        </Link>
        <h1 className="mt-2 text-lg font-bold">Content reports</h1>
        <p className="text-sm text-muted-foreground">
          Review reports of messages and AI replies from people in this organization.
        </p>
      </div>
      <ContentReportsQueue />
    </div>
  );
}
