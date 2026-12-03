"use client";

import { Suspense } from "react";
import { OneRoomView } from "@/components/one-room/OneRoomView";

export default function OneRoomPage() {
  return (
    <Suspense fallback={null}>
      <OneRoomView />
    </Suspense>
  );
}
