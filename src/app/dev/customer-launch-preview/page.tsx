import { Suspense } from "react"
import { notFound } from "next/navigation"
import { CustomerLaunchPreviewClient } from "./preview-client"

export default function CustomerLaunchPreviewPage() {
  if (process.env.NODE_ENV === "production") notFound()
  return (
    <Suspense fallback={<p className="p-6 text-sm">Loading sample preview…</p>}>
      <CustomerLaunchPreviewClient />
    </Suspense>
  )
}
