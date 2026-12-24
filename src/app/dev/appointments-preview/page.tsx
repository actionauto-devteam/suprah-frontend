import { notFound } from "next/navigation"
import { AppointmentsPreviewClient } from "./preview-client"

export default function AppointmentsPreviewPage() {
  if (process.env.NODE_ENV === "production") notFound()
  return <AppointmentsPreviewClient />
}
