import { notFound } from "next/navigation"
import { LeaderboardPreviewClient } from "./preview-client"

export default function LeaderboardPreviewPage() {
  if (process.env.NODE_ENV === "production") notFound()
  return <LeaderboardPreviewClient />
}
