"use client";

import * as React from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  REPORT_REASONS,
  REPORT_REASON_LABELS,
  type ReportReason,
} from "@/lib/app-safety";

export function ReportMessageDialog({
  open,
  busy,
  error,
  isAi,
  onClose,
  onSubmit,
}: {
  open: boolean;
  busy?: boolean;
  error?: string | null;
  isAi?: boolean;
  onClose: () => void;
  onSubmit: (input: { reason: ReportReason; details: string }) => void;
}) {
  const [reason, setReason] = React.useState<ReportReason>(isAi ? "ai_harmful" : "harassment");
  const [details, setDetails] = React.useState("");

  React.useEffect(() => {
    if (open) {
      setReason(isAi ? "ai_harmful" : "harassment");
      setDetails("");
    }
  }, [open, isAi]);

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) onClose(); }}>
      <DialogContent className="z-[10050] bg-background sm:max-w-md" overlayClassName="z-[10050]">
        <DialogHeader>
          <DialogTitle>Report this {isAi ? "AI reply" : "message"}</DialogTitle>
          <DialogDescription>
            Organization admins and the Suprah team review reports. Include enough detail for them to act.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="report-reason">Reason</Label>
            <Select value={reason} onValueChange={(value) => setReason(value as ReportReason)}>
              <SelectTrigger id="report-reason" className="min-h-11 w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="z-[10060]">
                {REPORT_REASONS.map((value) => (
                  <SelectItem key={value} value={value}>
                    {REPORT_REASON_LABELS[value]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="report-details">Details (optional)</Label>
            <Textarea
              id="report-details"
              value={details}
              maxLength={2000}
              onChange={(event) => setDetails(event.target.value)}
              placeholder="What happened?"
              className="min-h-24"
            />
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" className="min-h-11" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button
            type="button"
            className="min-h-11"
            disabled={busy}
            onClick={() => onSubmit({ reason, details: details.trim() })}
          >
            Submit report
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
