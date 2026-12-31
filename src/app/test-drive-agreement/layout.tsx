import type { Metadata, Viewport } from "next";

export const metadata: Metadata = {
  title: "Test drive agreement",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
};

export default function TestDriveAgreementLayout({ children }: { children: React.ReactNode }) {
  return children;
}
