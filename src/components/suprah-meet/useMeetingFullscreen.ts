"use client";

import * as React from "react";

/** Fullscreen the whole meeting shell so controls, chat, menus, and dialogs stay visible. */
export function useMeetingFullscreen(element: HTMLElement | null) {
  const [active, setActive] = React.useState(false);
  const supported = typeof document !== "undefined" && !!document.fullscreenEnabled;

  React.useEffect(() => {
    const sync = () => setActive(!!element && document.fullscreenElement === element);
    sync();
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, [element]);

  const toggle = React.useCallback(async () => {
    if (!element || !document.fullscreenEnabled) return false;
    try {
      if (document.fullscreenElement === element) await document.exitFullscreen();
      else await element.requestFullscreen();
      return true;
    } catch {
      return false;
    }
  }, [element]);

  return { active, toggle, supported };
}
