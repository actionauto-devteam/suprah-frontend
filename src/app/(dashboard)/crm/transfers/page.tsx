'use client';

import { Suspense } from 'react';
import { TransfersView } from '@/components/deal-desk/TransfersView';

export default function VehicleTransfersPage() {
  return (
    <Suspense fallback={null}>
      <TransfersView />
    </Suspense>
  );
}
