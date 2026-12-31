import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { FinanceHandoffPreviewClient } from './preview-client';
import { financeHandoffPreviewAllowed } from '@/lib/finance-handoff';

export default function FinanceHandoffPreviewPage() {
  if (!financeHandoffPreviewAllowed(process.env.NODE_ENV)) notFound();
  return (
    <Suspense fallback={null}>
      <FinanceHandoffPreviewClient />
    </Suspense>
  );
}
