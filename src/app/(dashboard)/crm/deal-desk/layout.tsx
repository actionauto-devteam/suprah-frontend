import type { ReactNode } from 'react';

export const metadata = { title: 'Deal Desk · Suprah AI' };

export default function DealDeskLayout({ children }: { children: ReactNode }) {
  return <div className="relative min-h-full w-full pb-[calc(var(--mobile-bottom-nav-offset,6.25rem)+2.75rem)] md:pb-0">{children}</div>;
}
