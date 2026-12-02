import type { ReactNode } from 'react';

export const metadata = { title: 'Vehicle Transfers · Suprah AI' };

export default function TransfersLayout({ children }: { children: ReactNode }) {
  return <div className="relative min-h-full w-full">{children}</div>;
}
