"use client";

import React, { createContext, useContext } from "react";
import { useNativePush, type NativePushController } from "@/hooks/useNativePush";

const NativePushContext = createContext<NativePushController | null>(null);

const inactive: NativePushController = {
  active: false,
  permission: "unknown",
  registered: false,
  checking: false,
  syncing: false,
  requestAndRegister: async () => "failed",
};

/**
 * Owns the single Capacitor iOS push registration. Web push prompts stay
 * outside this provider's native path and remain hidden in the app shell.
 */
export function NativePushManager({ children }: { children: React.ReactNode }) {
  const controller = useNativePush();
  return <NativePushContext.Provider value={controller}>{children}</NativePushContext.Provider>;
}

export function useNativePushController(): NativePushController {
  return useContext(NativePushContext) ?? inactive;
}
