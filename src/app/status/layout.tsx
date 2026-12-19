import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Your deal status",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function CustomerStatusLayout({ children }: { children: React.ReactNode }) {
  return children;
}
