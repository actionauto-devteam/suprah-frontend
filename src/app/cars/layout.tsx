import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Cars you’re pre-qualified for",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function CustomerTurnCarsLayout({ children }: { children: React.ReactNode }) {
  return children;
}
