"use client";

import * as React from "react";
import { useParams } from "next/navigation";
import { SuprahMeetRoom } from "@/components/suprah-meet/SuprahMeetStaffRoom";
import { shouldOpenMeetInStandaloneTab, standaloneMeetRoomHref } from "@/lib/meet-open-room";

export default function SuprahMeetRoomPage() {
  const params = useParams<{ code: string }>();
  const code = decodeURIComponent(String(params.code || "")).toUpperCase();
  const [stayInApp, setStayInApp] = React.useState(false);
  React.useEffect(() => {
    if (shouldOpenMeetInStandaloneTab()) {
      window.location.replace(standaloneMeetRoomHref(code));
      return;
    }
    setStayInApp(true);
  }, [code]);
  if (!stayInApp) {
    return (
      <div className="grid min-h-dvh place-items-center bg-[#0a1410] text-sm text-emerald-100">
        Opening the meeting…
      </div>
    );
  }
  return <SuprahMeetRoom key={code} code={code} />;
}
