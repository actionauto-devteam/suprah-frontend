"use client";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

export function BlockUserDialog({
  open,
  name,
  busy,
  error,
  onClose,
  onConfirm,
}: {
  open: boolean;
  name?: string | null;
  busy?: boolean;
  error?: string | null;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const label = name?.trim() || "this person";
  return (
    <AlertDialog open={open} onOpenChange={(next) => { if (!next) onClose(); }}>
      <AlertDialogContent className="z-[10050] bg-background" overlayClassName="z-[10050]">
        <AlertDialogHeader>
          <AlertDialogTitle>Block {label}?</AlertDialogTitle>
          <AlertDialogDescription>
            You will stop seeing messages from {label}. Direct messages between you will
            not be delivered. You can unblock them later in profile or settings.
            Blocking does not cancel a load or change who is assigned to it.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {error && <p className="text-sm text-destructive">{error}</p>}
        <AlertDialogFooter>
          <AlertDialogCancel className="min-h-11" disabled={busy}>Cancel</AlertDialogCancel>
          <AlertDialogAction className="min-h-11" disabled={busy} onClick={onConfirm}>
            Block
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
