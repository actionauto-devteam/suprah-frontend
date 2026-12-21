"use client";

import { useEffect } from "react";
import { installBlobNavigationGuard } from "@/lib/blob-navigation-guard";

/** Installs once so a blob: URL can never replace the signed-in app shell. */
export function BlobNavigationGuard() {
  useEffect(() => {
    installBlobNavigationGuard();
  }, []);
  return null;
}
