'use client';

import { Suspense } from 'react';
import { useParams } from 'next/navigation';
import { DealWorkspace } from '@/components/deal-desk/DealWorkspace';
import { DealDeskLicenseViewer } from '@/components/deal-desk/DealDeskLicenseViewer';

export default function DealPage() {
  const params = useParams<{ id: string }>();
  return (
    <Suspense fallback={null}>
      <DealWorkspace key={params.id} id={params.id} />
      <DealDeskLicenseViewer dealId={params.id} />
    </Suspense>
  );
}
