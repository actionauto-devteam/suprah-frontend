"use client";

import { useParams } from "next/navigation";
import { SuprahMeetRoom } from "@/components/suprah-meet/SuprahMeetStaffRoom";

/** Standalone staff meeting tab. Auth is enforced by the live-meet layout. */
export default function LiveMeetRoomPage() {
  const params = useParams<{ code: string }>();
  const code = decodeURIComponent(String(params.code || "")).toUpperCase();
  return <SuprahMeetRoom key={code} code={code} />;
}
