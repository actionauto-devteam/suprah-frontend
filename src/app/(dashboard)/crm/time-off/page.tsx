"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, CalendarOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { goBackOr } from "@/lib/navigation";
import { MyTimeOffRequests } from "@/components/hr/MyTimeOffRequests";

export default function TimeOffPage() {
  const router = useRouter();
  const [token] = React.useState(() => (typeof window !== "undefined" ? localStorage.getItem("crm_token") ?? "" : ""));

  React.useEffect(() => {
    if (!token) router.replace("/crm");
  }, [router, token]);

  return (
    <div className="min-h-screen w-full bg-background">
      <main className="mx-auto max-w-3xl space-y-5 px-4 py-6 sm:px-6 sm:py-8">
        <div className="flex items-center gap-3">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => goBackOr(router, "/")}
            aria-label="Back"
            className="h-9 w-9 shrink-0 rounded-xl border border-border/40 p-0 hover:bg-muted/50"
          >
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div className="min-w-0">
            <h1 className="flex items-center gap-2 text-lg font-bold tracking-tight">
              <CalendarOff className="size-4 text-amber-500" />
              Time Off
            </h1>
            <p className="text-xs text-muted-foreground">Request PTO and review your own requests.</p>
          </div>
        </div>
        {token ? <MyTimeOffRequests token={token} /> : null}
      </main>
    </div>
  );
}
