"use client";

import { useEffect } from "react";
import { unlockAudio } from "@/lib/notification-sound";

/** Create/resume the notification AudioContext only after a real user gesture. */
export function AudioUnlock() {
  useEffect(() => {
    const unlock = () => unlockAudio();
    document.addEventListener("pointerdown", unlock, { once: true });
    document.addEventListener("keydown", unlock, { once: true });
    document.addEventListener("touchstart", unlock, { once: true });
    return () => {
      document.removeEventListener("pointerdown", unlock);
      document.removeEventListener("keydown", unlock);
      document.removeEventListener("touchstart", unlock);
    };
  }, []);
  return null;
}
