"use client";

import * as React from "react";
import { Loader2, UserRound, X } from "lucide-react";
import { useTeamMembers } from "@/hooks/useTeamPulse";
import { useAuth } from "@/providers/AuthProvider";

type PendingAssign = {
  userId: string | null;
  holderId: string | null;
  holderName: string;
  resolve: () => void;
  reject: (error: unknown) => void;
};

export function assigneeIdOf(value: unknown): string | null {
  if (!value) return null;
  if (typeof value === "object") {
    const id = (value as { _id?: unknown })._id;
    return id ? String(id) : null;
  }
  return String(value);
}

function capitalize(text: string): string {
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : text;
}

export function useConfirmedAssign(
  holder: unknown,
  onAssign: (userId: string | null) => Promise<void>,
  slot: "sales" | "online",
) {
  const { userId: me } = useAuth();
  const { data: team = [] } = useTeamMembers();
  const owner = assigneeIdOf(holder);
  const titleId = React.useId();
  const [pending, setPending] = React.useState<PendingAssign | null>(null);
  const [saving, setSaving] = React.useState(false);

  const nameOf = React.useCallback(
    (id: string | null) => {
      if (!id) return "";
      if (id === me) return "you";
      return team.find((member) => member._id === id)?.name || "another teammate";
    },
    [me, team],
  );

  const assign = React.useCallback(
    async (userId: string | null) => {
      const target = userId || null;
      if (target === owner) return;
      if (!owner || owner === me) {
        await onAssign(target);
        return;
      }
      const holderName = capitalize(nameOf(owner));
      await new Promise<void>((resolve, reject) => setPending({ userId: target, holderId: owner, holderName, resolve, reject }));
    },
    [owner, me, onAssign, nameOf],
  );

  React.useEffect(() => {
    if (!pending || saving || pending.holderId === owner) return;
    pending.resolve();
    setPending(null);
  }, [owner, pending, saving]);

  const cancel = () => {
    if (saving || !pending) return;
    pending.resolve();
    setPending(null);
  };

  const confirm = async () => {
    if (!pending) return;
    setSaving(true);
    try {
      await onAssign(pending.userId);
      pending.resolve();
    } catch (error) {
      pending.reject(error);
    } finally {
      setSaving(false);
      setPending(null);
    }
  };

  const ownerName = pending?.holderName || capitalize(nameOf(owner));
  const target = pending?.userId ?? null;
  const step = target && target === me ? "take" : target ? "move" : "remove";
  const wording = {
    sales: {
      take: { title: "Take this lead?", body: "It will move to you.", button: "Take this lead" },
      move: { title: "Move this lead?", body: `It will move to ${nameOf(target)}.`, button: "Move lead" },
      remove: { title: "Remove the sales rep?", body: "The lead will have no sales rep.", button: "Unassign" },
    },
    online: {
      take: { title: "Take this lead?", body: "You will be the online rep instead.", button: "Take this lead" },
      move: { title: "Change the online rep?", body: `${capitalize(nameOf(target))} will be the online rep instead.`, button: "Change" },
      remove: { title: "Remove the online rep?", body: "The lead will have no online rep.", button: "Remove" },
    },
  }[slot][step];
  const title = wording.title;
  const question = `${ownerName} is the ${slot === "online" ? "online" : "sales"} rep on this lead. ${wording.body}`;
  const confirmLabel = wording.button;

  const dialog = pending ? (
    <div
      className="fixed inset-0 z-[2147483000] flex items-center justify-center bg-black/60 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) cancel();
      }}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="w-full max-w-sm rounded-xl border p-5"
        style={{ background: "var(--bg-elevated)", borderColor: "var(--border-2)", boxShadow: "var(--shadow-lg)" }}
        data-testid="assign-confirm"
        data-slot={slot}
      >
        <div className="mb-3 flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-300">
              <UserRound className="h-4 w-4" />
            </span>
            <h3 id={titleId} className="text-base font-semibold">{title}</h3>
          </div>
          <button type="button" onClick={cancel} disabled={saving} className="ss4-icon-btn h-8 w-8 max-lg:h-11 max-lg:w-11" aria-label="Cancel">
            <X className="h-4 w-4" />
          </button>
        </div>
        <p className="text-sm leading-relaxed [overflow-wrap:anywhere]" style={{ color: "var(--text-secondary)" }}>{question}</p>
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <button type="button" onClick={cancel} disabled={saving} className="ss4-pill-btn h-9 px-4 text-sm font-medium max-lg:h-11">
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void confirm()}
            disabled={saving}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-600 px-4 text-sm font-semibold text-white disabled:opacity-50 max-lg:h-11"
            data-testid="assign-confirm-yes"
          >
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  ) : null;

  return { assign, dialog, me: me || null, isMine: Boolean(me && owner === me) };
}
