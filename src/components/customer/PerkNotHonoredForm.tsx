"use client"

import * as React from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { reportPerkNotHonored } from "@/lib/api/customer-launch"
import { isLaunchApiMissing, type LaunchPerk } from "@/lib/customer-launch"
import { userErrorMessage } from "@/lib/user-error"

export function PerkNotHonoredForm({
  perks,
  defaultLocationName,
  defaultLocationId,
}: {
  perks?: LaunchPerk[]
  defaultLocationName?: string
  defaultLocationId?: string
}) {
  const [locationName, setLocationName] = React.useState(defaultLocationName ?? "")
  const [perkId, setPerkId] = React.useState("")
  const [details, setDetails] = React.useState("")
  const [busy, setBusy] = React.useState(false)
  const [done, setDone] = React.useState(false)

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!locationName.trim()) {
      toast.error("Enter the location name.")
      return
    }
    setBusy(true)
    try {
      await reportPerkNotHonored({
        locationName: locationName.trim(),
        locationId: defaultLocationId,
        perkId: perkId || undefined,
        details: details.trim() || undefined,
      })
      setDone(true)
      toast.success("Your dealership received the report.")
    } catch (error) {
      if (isLaunchApiMissing(error)) {
        toast.error("Perk reports are not available yet. Contact your dealership.")
      } else {
        toast.error(userErrorMessage(error, "send this report"))
      }
    } finally {
      setBusy(false)
    }
  }

  if (done) {
    return (
      <div className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
        <p className="text-sm font-semibold">Thanks, we got it</p>
        <p className="mt-1 text-sm text-muted-foreground">
          Your dealership will follow up. You can also message them from Support.
        </p>
      </div>
    )
  }

  return (
    <form onSubmit={submit} className="space-y-3 rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
      <div>
        <p className="text-sm font-semibold">A perk wasn&apos;t honored</p>
        <p className="mt-1 text-xs text-muted-foreground">
          Tell us which location turned down a perk, and we&apos;ll pass it along.
        </p>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="perk-location">Location name</Label>
        <Input
          id="perk-location"
          value={locationName}
          onChange={(event) => setLocationName(event.target.value)}
          placeholder="Participating location"
          required
        />
      </div>
      {(perks?.length ?? 0) > 0 && (
        <div className="space-y-1.5">
          <Label htmlFor="perk-id">Perk</Label>
          <select
            id="perk-id"
            value={perkId}
            onChange={(event) => setPerkId(event.target.value)}
            className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
          >
            <option value="">Not sure / general</option>
            {perks!.map((perk) => (
              <option key={perk.id} value={perk.id}>
                {perk.name}
              </option>
            ))}
          </select>
        </div>
      )}
      <div className="space-y-1.5">
        <Label htmlFor="perk-details">What happened</Label>
        <textarea
          id="perk-details"
          value={details}
          onChange={(event) => setDetails(event.target.value)}
          rows={3}
          className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
          placeholder="Optional details"
        />
      </div>
      <Button type="submit" disabled={busy} className="w-full rounded-xl">
        {busy ? "Sending…" : "Send report"}
      </Button>
    </form>
  )
}
