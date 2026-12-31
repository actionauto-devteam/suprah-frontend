import { notFound } from "next/navigation";
import { PaymentDifferencePreviewClient } from "./preview-client";

export default function PaymentDifferencePreviewPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return <PaymentDifferencePreviewClient />;
}
