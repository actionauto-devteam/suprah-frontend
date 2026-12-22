'use client';

import { ExternalLink } from 'lucide-react';
import { customerConversationHref, type DealCustomerConversationSource } from '@/lib/deal-desk/customerConversation';

/** Compact header link to the salesperson–customer CRM conversation. Hidden when the deal has no lead or phone. */
export function CustomerConversationLink({ customer }: { customer?: DealCustomerConversationSource | null }) {
  const href = customerConversationHref(customer);
  if (!href) return null;
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      data-testid="deal-customer-conversation"
      title="Open the CRM conversation with this customer"
      className="inline-flex min-w-0 max-w-[9.75rem] items-center gap-1 text-xs font-medium text-emerald-700 underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 focus-visible:ring-offset-background sm:max-w-[11.5rem] dark:text-emerald-400"
    >
      <span className="truncate">Customer conversation</span>
      <ExternalLink className="size-3 shrink-0" aria-hidden />
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}
