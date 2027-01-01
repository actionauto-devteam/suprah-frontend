import { notFound } from "next/navigation";
import { TestDriveAgreementPreviewClient } from "./preview-client";

export default function TestDriveAgreementPreviewPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return <TestDriveAgreementPreviewClient />;
}
