import type { Metadata, Viewport } from "next";

export const metadata: Metadata = {
  title: "Signed test drive agreement",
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

export default function TestDriveCopyLayout({ children }: { children: React.ReactNode }) {
  return children;
}
