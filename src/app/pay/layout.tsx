import type { Metadata } from "next";

// SuprahPay pay links (2026-12-09): private pages, kept out of search results,
// and the address is never passed on to other websites.
export const metadata: Metadata = {
  title: "Pay your invoice · SuprahPay",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function PayLayout({ children }: { children: React.ReactNode }) {
  return children;
}
