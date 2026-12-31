import { Users } from "lucide-react"
import { Button } from "@/components/ui/button"
import { clashLine, type EditClash } from "@/lib/appointment-edit"

/** Someone else changed the same detail first (2026-12-22): nothing is saved until one is chosen. */
export function EditClashNotice({
  clashes,
  busy,
  onKeepTheirs,
  onSaveMine,
}: {
  clashes: EditClash[]
  busy: boolean
  onKeepTheirs: () => void
  onSaveMine: () => void
}) {
  // Saving over a cancelled appointment starts with seeing it cancelled.
  const canSaveMine = clashes.every((clash) => clash.same)
  return (
    <div
      role="alert"
      data-testid="appointment-clash"
      className="flex items-start gap-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-amber-900 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-100"
    >
      <Users className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" />
      <div className="min-w-0 flex-1 space-y-2 text-sm">
        <p className="font-semibold">Someone changed this while you were editing</p>
        <ul className="space-y-1">
          {clashes.map((clash) => <li key={clash.field} className="line-clamp-4 [overflow-wrap:anywhere]">{clashLine(clash)}</li>)}
        </ul>
        <p className="text-xs">Your change isn&apos;t saved yet, and the customer hasn&apos;t been told.</p>
        <div className="flex flex-wrap gap-2 pt-1">
          <Button type="button" size="sm" className="h-11 sm:h-9" disabled={busy} onClick={onKeepTheirs}>
            {canSaveMine ? "Keep their change" : "Show the latest"}
          </Button>
          {canSaveMine && (
            <Button type="button" variant="outline" size="sm" className="h-11 sm:h-9" disabled={busy} onClick={onSaveMine}>
              Save mine instead
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}
