"use client";

import * as React from "react";
import Link from "next/link";
import { Shield, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useAppSafety } from "@/hooks/useAppSafety";
import { useIsNativeApp } from "@/components/mobile/useIsNativeApp";
import {
  fetchAiConsent,
  grantAiConsent,
  listBlocks,
  revokeAiConsent,
  unblockUser,
} from "@/lib/api/app-safety";
import { providerNames, type UserBlock } from "@/lib/app-safety";
import { userErrorMessage } from "@/lib/user-error";
import { requestAiConsentPrompt } from "@/lib/app-safety-runtime";

export function AppSafetySettingsCard({
  reportsHref,
}: {
  reportsHref?: string;
}) {
  const { available, unavailable, consent } = useAppSafety();
  const isNative = useIsNativeApp();
  const [blocks, setBlocks] = React.useState<UserBlock[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [busyId, setBusyId] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!available) return;
    let cancelled = false;
    setLoading(true);
    Promise.all([
      fetchAiConsent().catch(() => null),
      listBlocks().catch(() => [] as UserBlock[]),
    ])
      .then(([, nextBlocks]) => {
        if (!cancelled) setBlocks(nextBlocks);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [available]);

  if (unavailable || !available) return null;

  const granted = Boolean(consent?.granted);
  const names = providerNames(consent?.providers);

  const allow = async () => {
    try {
      if (isNative && !granted) {
        const ok = await requestAiConsentPrompt();
        if (!ok) return;
      } else {
        await grantAiConsent(consent?.textVersion);
      }
      toast.success("AI sharing is allowed");
    } catch (error) {
      toast.error(userErrorMessage(error, "allow AI sharing"));
    }
  };

  const revoke = async () => {
    try {
      await revokeAiConsent();
      toast.success("AI sharing is turned off");
    } catch (error) {
      toast.error(userErrorMessage(error, "turn off AI sharing"));
    }
  };

  const unblock = async (block: UserBlock) => {
    const id = block.blockedUserId || block.blockedCrmUserId || block.blockedActorId;
    setBusyId(block.id);
    try {
      await unblockUser(id);
      const next = await listBlocks();
      setBlocks(next);
      toast.success(`${block.label || "This person"} is unblocked`);
    } catch (error) {
      toast.error(userErrorMessage(error, "unblock this person"));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <Shield className="size-4" />
          Safety and AI sharing
        </CardTitle>
        <CardDescription>
          Control AI sharing, review blocked people, and report harmful messages from chat.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="space-y-2">
          <p className="text-sm font-medium">AI providers</p>
          <p className="text-sm text-muted-foreground">
            Assistants can send the content you use with them to {names}.
            {isNative
              ? " On this app, AI features wait for your permission."
              : " Desktop use of these features does not require this prompt."}
          </p>
          <p className="text-sm">
            Status:{" "}
            <span className="font-medium">{granted ? "Allowed" : "Not allowed"}</span>
          </p>
          <div className="flex flex-wrap gap-2">
            {granted ? (
              <Button type="button" variant="outline" className="min-h-11" onClick={() => void revoke()}>
                Revoke AI consent
              </Button>
            ) : (
              <Button type="button" className="min-h-11" onClick={() => void allow()}>
                Allow AI sharing
              </Button>
            )}
          </div>
        </div>

        <div className="space-y-2">
          <p className="text-sm font-medium">Blocked people</p>
          {loading ? (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" /> Loading blocked people…
            </p>
          ) : blocks.length === 0 ? (
            <p className="text-sm text-muted-foreground">You have not blocked anyone.</p>
          ) : (
            <ul className="space-y-2">
              {blocks.map((block) => (
                <li
                  key={block.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-border/60 px-3 py-2"
                >
                  <span className="min-w-0 truncate text-sm">{block.label || "Blocked person"}</span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="min-h-11"
                    disabled={busyId === block.id}
                    onClick={() => void unblock(block)}
                  >
                    Unblock
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {reportsHref && (
          <p className="text-sm">
            <Link href={reportsHref} className="font-medium text-emerald-600 hover:underline">
              Review content reports
            </Link>
          </p>
        )}
      </CardContent>
    </Card>
  );
}
