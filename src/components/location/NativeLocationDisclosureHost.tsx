"use client";

import * as React from "react";
import { MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useUser } from "@/providers/AuthProvider";
import { isNativeApp } from "@/lib/native-app";
import {
  nativeLocationDisclosureParagraphs,
  NATIVE_LOCATION_DISCLOSURE_TITLE,
  requestNativeLocationDisclosure,
  resolveNativeLocationDisclosure,
  setNativeLocationDisclosureUser,
  subscribeNativeLocationDisclosure,
} from "@/lib/native-location-disclosure";

/**
 * Full-screen disclosure shown only in the native apps, before background
 * location sharing starts. Website visitors never see it.
 */
export function NativeLocationDisclosureHost() {
  const { user } = useUser();
  const [open, setOpen] = React.useState(false);
  const paragraphs = nativeLocationDisclosureParagraphs();

  React.useEffect(() => {
    setNativeLocationDisclosureUser(user?.id ?? null);
  }, [user?.id]);

  React.useEffect(() => subscribeNativeLocationDisclosure(setOpen), []);

  React.useEffect(() => {
    if (!isNativeApp()) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("showLocationDisclosure") === "1") {
      void requestNativeLocationDisclosure(user?.id ?? "preview");
    }
  }, [user?.id]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[2147483647] flex items-end justify-center bg-black/75 p-4 pb-[max(env(safe-area-inset-bottom),1rem)] pt-[max(env(safe-area-inset-top),1rem)] sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="native-location-disclosure-title"
      aria-describedby="native-location-disclosure-body"
      data-native-location-disclosure="true"
    >
      <div className="max-h-[min(92dvh,40rem)] w-full max-w-lg overflow-y-auto rounded-3xl border border-border bg-background p-5 shadow-none sm:p-6">
        <div className="mx-auto flex size-12 items-center justify-center rounded-2xl border border-emerald-500/25 bg-emerald-500/10">
          <MapPin className="size-6 text-emerald-600" aria-hidden="true" />
        </div>
        <h2
          id="native-location-disclosure-title"
          className="mt-4 text-center text-xl font-black tracking-tight text-foreground"
        >
          {NATIVE_LOCATION_DISCLOSURE_TITLE}
        </h2>
        <div
          id="native-location-disclosure-body"
          className="mt-3 space-y-3 text-sm leading-relaxed text-muted-foreground"
        >
          {paragraphs.map((paragraph) => (
            <p key={paragraph}>{paragraph}</p>
          ))}
        </div>
        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="outline"
            className="h-11 w-full sm:w-auto"
            onClick={() => resolveNativeLocationDisclosure(false)}
          >
            Not now
          </Button>
          <Button
            type="button"
            className="h-11 w-full sm:w-auto"
            onClick={() => resolveNativeLocationDisclosure(true)}
          >
            Accept
          </Button>
        </div>
      </div>
    </div>
  );
}
