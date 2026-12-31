'use client';

import { Suspense } from 'react';
import { NotificationPage } from '@/components/notifications';

export default function CustomerNotificationsPage() {
  return (
    <Suspense fallback={<p className="p-8 text-center text-sm text-muted-foreground">Loading notifications...</p>}>
      <NotificationPage />
    </Suspense>
  );
}
