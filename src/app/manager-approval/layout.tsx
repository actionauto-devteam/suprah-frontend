import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Manager Approval",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function ManagerApprovalLayout({ children }: { children: React.ReactNode }) {
  return children;
}
