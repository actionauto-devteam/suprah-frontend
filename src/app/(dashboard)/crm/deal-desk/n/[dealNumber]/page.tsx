'use client';

/**
 * Short link /crm/deal-desk/n/:dealNumber.
 * Looks the deal up and opens the workspace. A missing deal stays on this page
 * with a plain not-found message.
 */
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { dealDeskApi } from '@/lib/deal-desk/api';
import { DealDeskError } from '@/lib/deal-desk/http';
import { dealIdFromLookup } from '@/lib/deal-desk/dcHandoff';

export default function DealNumberPage() {
  const params = useParams<{ dealNumber: string }>();
  const router = useRouter();
  const dealNumber = decodeURIComponent(params.dealNumber || '').trim();
  const [state, setState] = useState<'loading' | 'missing' | 'error'>('loading');
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!dealNumber) {
      setState('missing');
      return;
    }
    let cancelled = false;
    dealDeskApi
      .dealByNumber(dealNumber)
      .then((data) => {
        if (cancelled) return;
        const id = dealIdFromLookup(data);
        if (!id) {
          setState('missing');
          return;
        }
        router.replace(`/crm/deal-desk/${id}`);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (err instanceof DealDeskError && err.status === 404) {
          setState('missing');
          return;
        }
        setMessage(err instanceof Error ? err.message : 'Couldn’t open that deal.');
        setState('error');
      });
    return () => {
      cancelled = true;
    };
  }, [dealNumber, router]);

  if (state === 'missing') {
    return (
      <div className="mx-auto max-w-lg px-6 py-16 text-center">
        <h1 className="text-lg font-semibold">Deal not found</h1>
        <p className="mt-2 text-sm text-muted-foreground">No deal with number {dealNumber || 'that'}.</p>
        <Link href="/crm/deal-desk" className="mt-4 inline-block text-sm font-medium text-primary hover:underline">
          Back to the Deal Queue
        </Link>
      </div>
    );
  }

  if (state === 'error') {
    return (
      <div className="mx-auto max-w-lg px-6 py-16 text-center">
        <h1 className="text-lg font-semibold">Couldn’t open the deal</h1>
        <p className="mt-2 text-sm text-muted-foreground">{message}</p>
      </div>
    );
  }

  return <p className="px-6 py-16 text-center text-sm text-muted-foreground">Opening deal {dealNumber ? `#${dealNumber}` : ''}…</p>;
}
