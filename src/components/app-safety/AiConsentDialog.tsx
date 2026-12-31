"use client";

import * as React from "react";
import Link from "next/link";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { displayProviderName, providerNames, type AiProviderInfo } from "@/lib/app-safety";

export function AiConsentDialog({
  open,
  providers,
  busy,
  error,
  onAllow,
  onDecline,
}: {
  open: boolean;
  providers: AiProviderInfo[];
  busy?: boolean;
  error?: string | null;
  onAllow: () => void;
  onDecline: () => void;
}) {
  const names = providerNames(providers);

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) onDecline(); }}>
      <DialogContent className="z-[10050] bg-background sm:max-w-md" overlayClassName="z-[10050]" showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>Share data with AI providers?</DialogTitle>
          <DialogDescription asChild>
            <div className="space-y-3 text-sm text-muted-foreground">
              <p>
                This assistant sends the messages and related details you choose to use
                with it to {names}. Those providers process the content to generate a reply,
                summary, or draft.
              </p>
              {providers.length > 0 && (
                <ul className="list-disc space-y-1 pl-5 text-foreground/80">
                  {providers.map((provider) => (
                    <li key={provider.id}>
                      <span className="font-medium text-foreground">{displayProviderName(provider)}</span>
                      {provider.usedFor?.length ? ` — ${provider.usedFor.join("; ")}` : ""}
                    </li>
                  ))}
                </ul>
              )}
              <p>
                If you choose Don&apos;t allow, chat and the rest of the app stay available.
                AI features stay off until you allow sharing. You can change this later in
                profile or settings. See the{" "}
                <Link href="/privacy-policy" className="text-emerald-600 underline-offset-2 hover:underline">
                  Privacy Policy
                </Link>
                .
              </p>
            </div>
          </DialogDescription>
        </DialogHeader>
        {error && <p className="text-sm text-destructive">{error}</p>}
        <DialogFooter className="gap-2 sm:gap-2">
          <Button type="button" variant="outline" className="min-h-11" onClick={onDecline} disabled={busy}>
            Don&apos;t allow
          </Button>
          <Button type="button" className="min-h-11" onClick={onAllow} disabled={busy}>
            Allow
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
