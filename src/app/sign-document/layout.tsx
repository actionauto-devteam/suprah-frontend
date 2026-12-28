import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Sign onboarding documents",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function SignDocumentLayout({ children }: { children: React.ReactNode }) {
  return children;
}
