"use client"

import { SalesFinanceLeaderboard } from "@/components/dashboard/sales-finance-leaderboard/SalesFinanceLeaderboard"
import {
  FINANCE_LEADERBOARD_FIXTURE,
  ONLINE_LEADERBOARD_FIXTURE,
  SALES_LEADERBOARD_FIXTURE,
} from "@/lib/sales-finance-leaderboard-fixture"

export function LeaderboardPreviewClient() {
  return (
    <div className="min-h-dvh min-w-0 max-w-full overflow-x-hidden bg-background p-3 sm:p-6">
      <div className="mx-auto min-w-0 max-w-7xl">
        <SalesFinanceLeaderboard
          previewBoards={{
            sales: SALES_LEADERBOARD_FIXTURE,
            online: ONLINE_LEADERBOARD_FIXTURE,
            finance: FINANCE_LEADERBOARD_FIXTURE,
          }}
        />
      </div>
    </div>
  )
}
