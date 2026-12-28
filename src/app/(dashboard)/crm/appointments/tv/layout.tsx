import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Appointments TV Board · Suprah",
  robots: { index: false, follow: false },
};

export default function AppointmentsTvLayout({ children }: { children: React.ReactNode }) {
  return children;
}
