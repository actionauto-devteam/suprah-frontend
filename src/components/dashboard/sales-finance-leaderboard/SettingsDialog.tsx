"use client"

import * as React from "react"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import type { PreferredLane, ScoringWeights } from "@/lib/sales-finance-leaderboard"
import { DefaultViewPicker } from "./DefaultViewPicker"
import { WeightsEditor } from "./WeightsDialog"

export function SettingsDialog({
  open,
  onOpenChange,
  canEditWeights,
  preferredLane,
  preferenceSaving,
  preferenceError,
  onPreferredLaneChange,
  weights,
  onSaveWeights,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  canEditWeights: boolean
  preferredLane: PreferredLane
  preferenceSaving?: boolean
  preferenceError?: string
  onPreferredLaneChange: (next: PreferredLane) => void
  weights?: ScoringWeights
  onSaveWeights: (weights: ScoringWeights) => Promise<void>
}) {
  const [tab, setTab] = React.useState("default")

  React.useEffect(() => {
    if (open) setTab("default")
  }, [open])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto bg-card sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Settings</DialogTitle>
          <DialogDescription>
            Choose which dashboard opens first.
          </DialogDescription>
        </DialogHeader>

        {canEditWeights && weights ? (
          <Tabs value={tab} onValueChange={setTab}>
            <TabsList>
              <TabsTrigger value="default">Default view</TabsTrigger>
              <TabsTrigger value="weights">Scoring weights</TabsTrigger>
            </TabsList>
            <TabsContent value="default">
              <DefaultViewPicker
                value={preferredLane}
                saving={preferenceSaving}
                error={preferenceError}
                onChange={onPreferredLaneChange}
              />
            </TabsContent>
            <TabsContent value="weights">
              <WeightsEditor
                open={open && tab === "weights"}
                weights={weights}
                onSave={onSaveWeights}
                onSaved={() => onOpenChange(false)}
              />
            </TabsContent>
          </Tabs>
        ) : (
          <DefaultViewPicker
            value={preferredLane}
            saving={preferenceSaving}
            error={preferenceError}
            onChange={onPreferredLaneChange}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}
