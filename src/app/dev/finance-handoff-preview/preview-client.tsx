'use client';

import { Building2 } from 'lucide-react';
import { FinanceHandoffPanel } from '@/components/deal-desk/FinanceHandoffPanel';
import { HandoffWelcomeBanner } from '@/components/customer/HandoffWelcomeBanner';
import {
  PREVIEW_HANDOFF_STATUS,
  handoffJoinNote,
} from '@/lib/finance-handoff';

/** Fictional Sample Motors / Alex Rivera screens for local preview only. */
export function FinanceHandoffPreviewClient() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="mx-auto flex max-w-5xl flex-col gap-10 px-4 py-8">
        <header>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">Preview · fictional data</p>
          <h1 className="mt-1 text-2xl font-bold">Finance-office handoff</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Sample Motors · Deal 1042 · Alex Rivera · 2022 Honda Civic. No invite is created and no message is sent.
          </p>
        </header>

        <section aria-labelledby="preview-staff">
          <h2 id="preview-staff" className="mb-3 text-sm font-semibold">Staff · signed deal</h2>
          <FinanceHandoffPanel
            deal={{ id: PREVIEW_HANDOFF_STATUS.dealId, stage: 'signed' }}
            previewStatus={PREVIEW_HANDOFF_STATUS}
          />
        </section>

        <section aria-labelledby="preview-join" className="rounded-2xl bg-[#050505] p-6 text-white">
          <h2 id="preview-join" className="mb-4 text-sm font-semibold text-white/70">Buyer · /join</h2>
          <div className="mx-auto w-full max-w-md rounded-2xl border border-white/10 bg-white/5 p-8">
            <div className="mb-6 flex flex-col items-center gap-3">
              <div className="flex h-16 w-16 items-center justify-center rounded-xl bg-emerald-500/10">
                <Building2 className="h-8 w-8 text-emerald-400" />
              </div>
              <div className="text-center">
                <p className="text-xs uppercase tracking-widest text-white/40">You&apos;ve been invited by</p>
                <h3 className="mt-0.5 text-xl font-bold">Sample Motors</h3>
              </div>
            </div>
            <p className="mb-4 rounded-lg border border-white/10 bg-white/5 p-3 text-sm text-white/70">
              {handoffJoinNote('Sample Motors', 'a***@example.com')}
            </p>
            <p className="text-sm text-white/60">This invite is for a***@example.com. Enter that email to continue.</p>
          </div>
        </section>

        <section aria-labelledby="preview-garage">
          <h2 id="preview-garage" className="mb-3 text-sm font-semibold">Buyer · My Garage</h2>
          <HandoffWelcomeBanner forceVisible />
          <div className="rounded-2xl border border-border bg-card p-5">
            <p className="text-xs font-black uppercase tracking-[0.25em] text-primary/80">Member Portal</p>
            <h3 className="mt-2 text-3xl font-black uppercase">My <span className="text-primary">Garage</span></h3>
            <p className="mt-2 text-sm text-muted-foreground">2022 Honda Civic Sport · stock H1234 · fictional preview</p>
          </div>
        </section>
      </div>
    </div>
  );
}
