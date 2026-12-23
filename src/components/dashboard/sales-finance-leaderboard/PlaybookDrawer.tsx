"use client"

import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { playbookFromWeights, type PlaybookSection } from "@/lib/sales-finance-playbook"
import type { RuleMetaItem, ScoringWeights } from "@/lib/sales-finance-leaderboard"
import { StatusChip } from "./StatusChip"

function PlaybookTable({ sections }: { sections: PlaybookSection[] }) {
  return (
    <div className="space-y-4">
      {sections.map((section) => (
        <section key={section.title} className="overflow-hidden rounded-2xl border border-border/50">
          <h3 className="border-b border-border/40 bg-muted/30 px-3 py-2 text-xs font-black uppercase tracking-[0.14em]">
            {section.title}
          </h3>
          <table className="w-full text-sm">
            <tbody>
              {section.rows.map((row) => (
                <tr key={row.label} className="border-t border-border/30 first:border-t-0">
                  <td className="px-3 py-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-medium">{row.label}</span>
                      <StatusChip status={row.status} />
                    </div>
                    {row.note ? <p className="mt-0.5 text-xs text-muted-foreground">{row.note}</p> : null}
                  </td>
                  <td className="px-3 py-2 text-right font-bold tabular-nums">{row.points}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ))}
    </div>
  )
}

export function PlaybookDrawer({
  open,
  onOpenChange,
  weights,
  ruleMeta,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  weights: ScoringWeights
  ruleMeta?: RuleMetaItem[]
}) {
  const playbook = playbookFromWeights(weights, ruleMeta)

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>Playbook & Recognition</SheetTitle>
          <SheetDescription>
            Official scoring rules and recognition tiers. Standings refresh at 3 PM MT. Pay periods run the 1st–15th and 16th–end of month, Mountain Time.
          </SheetDescription>
        </SheetHeader>
        <div className="px-4 pb-6">
          {weights.dealDeskPenaltiesPaused ? (
            <p className="mb-3 inline-flex rounded-full border border-amber-500/25 bg-amber-500/10 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-amber-700 dark:text-amber-300">
              Deal Desk Penalties: PAUSED
            </p>
          ) : null}
          <Tabs defaultValue="playbook">
            <TabsList className="mb-4 w-full">
              <TabsTrigger value="playbook">Scoring Playbook</TabsTrigger>
              <TabsTrigger value="recognition">Recognition & Club</TabsTrigger>
            </TabsList>
            <TabsContent value="playbook" className="space-y-5">
              <div>
                <h3 className="mb-2 text-sm font-black">Sales & Online</h3>
                <PlaybookTable sections={playbook.sales} />
              </div>
              <div>
                <h3 className="mb-2 text-sm font-black">F&I</h3>
                <PlaybookTable sections={playbook.finance} />
              </div>
            </TabsContent>
            <TabsContent value="recognition" className="space-y-3">
              {playbook.recognition.map((tier) => (
                <section key={tier.title} className="rounded-2xl border border-border/50 bg-card/40 p-3">
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="text-sm font-black">{tier.title}</h3>
                    <p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">{tier.cadence}</p>
                  </div>
                  <ul className="mt-2 space-y-1 text-sm text-muted-foreground">
                    {tier.items.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </section>
              ))}
            </TabsContent>
          </Tabs>
        </div>
      </SheetContent>
    </Sheet>
  )
}
