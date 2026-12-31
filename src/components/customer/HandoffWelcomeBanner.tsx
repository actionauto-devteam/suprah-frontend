'use client';

import * as React from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { CarFront, X } from 'lucide-react';
import { garageWelcomeVisible } from '@/lib/finance-handoff';

/** Brief My Garage welcome after a finance-office invite. Invite codes are never stored here. */
export function HandoffWelcomeBanner({ forceVisible = false }: { forceVisible?: boolean }) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const visible = forceVisible || garageWelcomeVisible(searchParams);

  if (!visible) return null;

  const dismiss = () => {
    const next = new URLSearchParams(searchParams.toString());
    next.delete('welcome');
    const query = next.toString();
    router.replace(query ? `/customer?${query}` : '/customer', { scroll: false });
  };

  return (
    <div className="mb-5 flex items-start gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3">
      <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-300">
        <CarFront className="h-4 w-4" aria-hidden="true" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-foreground">Welcome to My Garage</p>
        <p className="mt-0.5 text-sm text-muted-foreground">
          Your purchased vehicle is here. Open My Vehicles to see it.
        </p>
      </div>
      <button
        type="button"
        onClick={dismiss}
        aria-label="Dismiss welcome"
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-background/60 hover:text-foreground"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
