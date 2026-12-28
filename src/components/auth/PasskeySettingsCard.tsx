"use client";

import * as React from "react";
import { Fingerprint, Loader2, ScanFace, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  defaultPasskeyDeviceName,
  deletePasskey,
  isPasskeyCancellation,
  isPasskeyUnsupported,
  listPasskeys,
  platformPasskeysAvailable,
  registerPasskey,
  type PasskeyRecord,
} from "@/lib/passkey";

function formatWhen(value?: string | null): string {
  if (!value) return "Never used";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Never used";
  return date.toLocaleString();
}

export function PasskeySettingsCard() {
  const [supported, setSupported] = React.useState(false);
  const [loading, setLoading] = React.useState(true);
  const [enrolling, setEnrolling] = React.useState(false);
  const [unavailable, setUnavailable] = React.useState(false);
  const [passkeys, setPasskeys] = React.useState<PasskeyRecord[]>([]);
  const [removingId, setRemovingId] = React.useState<string | null>(null);

  const refresh = React.useCallback(async () => {
    setLoading(true);
    try {
      const items = await listPasskeys();
      setPasskeys(items);
      setUnavailable(false);
    } catch (err) {
      if (isPasskeyUnsupported(err)) {
        setUnavailable(true);
        setPasskeys([]);
      } else {
        toast.error("Could not load Face ID / passkey devices.");
      }
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void platformPasskeysAvailable().then(setSupported);
    void refresh();
  }, [refresh]);

  const handleEnroll = async () => {
    setEnrolling(true);
    try {
      await registerPasskey(defaultPasskeyDeviceName());
      toast.success("Face ID / passkey is ready on this device.");
      await refresh();
    } catch (err) {
      if (isPasskeyCancellation(err)) return;
      if (isPasskeyUnsupported(err)) {
        setUnavailable(true);
        toast.message("Face ID sign-in is not available on this server yet.");
        return;
      }
      toast.error("Could not enable Face ID / passkey on this device.");
    } finally {
      setEnrolling(false);
    }
  };

  const handleRemove = async (credentialId: string) => {
    setRemovingId(credentialId);
    try {
      await deletePasskey(credentialId);
      setPasskeys((current) => current.filter((item) => item.credentialId !== credentialId));
      toast.success("Passkey removed.");
    } catch (err) {
      if (isPasskeyUnsupported(err)) {
        setUnavailable(true);
        return;
      }
      toast.error("Could not remove that passkey.");
    } finally {
      setRemovingId(null);
    }
  };

  return (
    <Card className="border-border/60">
      <CardHeader>
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600">
            <ScanFace className="h-5 w-5" />
          </div>
          <div>
            <CardTitle>Face ID & Passkeys</CardTitle>
            <CardDescription>
              Sign in with Face ID, Touch ID, or Windows Hello on this device.
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {!supported && (
          <p className="text-sm text-muted-foreground">
            This browser does not support Face ID, Touch ID, or Windows Hello passkeys.
          </p>
        )}
        {unavailable && (
          <p className="text-sm text-muted-foreground">
            Passkey sign-in is not available on the server yet. Password sign-in still works.
          </p>
        )}
        {supported && !unavailable && (
          <Button
            type="button"
            onClick={() => void handleEnroll()}
            disabled={enrolling}
            className="w-full sm:w-auto"
          >
            {enrolling ? <Loader2 className="h-4 w-4 animate-spin" /> : <Fingerprint className="h-4 w-4" />}
            Enable Face ID / Biometrics on this device
          </Button>
        )}

        {loading ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading registered devices…
          </div>
        ) : passkeys.length === 0 ? (
          <p className="text-sm text-muted-foreground">No passkeys registered yet.</p>
        ) : (
          <ul className="space-y-2">
            {passkeys.map((passkey) => (
              <li
                key={passkey.credentialId}
                className="flex items-center justify-between gap-3 rounded-lg border border-border/50 px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">
                    {passkey.deviceName || "Passkey"}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Added {formatWhen(passkey.createdAt)} · Last used {formatWhen(passkey.lastUsedAt)}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => void handleRemove(passkey.credentialId)}
                  disabled={removingId === passkey.credentialId}
                  aria-label={`Remove ${passkey.deviceName || "passkey"}`}
                >
                  {removingId === passkey.credentialId ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Trash2 className="h-4 w-4" />
                  )}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
