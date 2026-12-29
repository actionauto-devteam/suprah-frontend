"use client";

import { useEffect } from "react";
import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";

const APP_HOSTS = new Set([
  "www.suprah-app.com",
  "suprah-app.com",
  "space.suprah-app.com",
]);

function navigateToDeepLink(rawUrl: string) {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === "com.suprah.app:" || parsed.protocol === "com.suprahai.app:") {
      const path = `${parsed.pathname || "/"}${parsed.search}${parsed.hash}`;
      window.location.assign(path.startsWith("/") ? path : `/${path}`);
      return;
    }
    if (parsed.protocol === "https:" && APP_HOSTS.has(parsed.hostname)) {
      window.location.assign(parsed.toString());
    }
  } catch {
    // Ignore malformed launch URLs; the WebView stays on the current page.
  }
}

/** Routes Capacitor Android/iOS deep links into the live Suprah WebView. */
export function NativeDeepLinkHandler() {
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    let removed = false;
    const listener = App.addListener("appUrlOpen", ({ url }) => {
      if (url) navigateToDeepLink(url);
    });

    void App.getLaunchUrl()
      .then((launch) => {
        if (!removed && launch?.url) navigateToDeepLink(launch.url);
      })
      .catch(() => {});

    return () => {
      removed = true;
      void listener.then((handle) => handle.remove());
    };
  }, []);

  return null;
}
