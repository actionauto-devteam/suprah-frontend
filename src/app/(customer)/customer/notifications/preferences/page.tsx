'use client';

import { Suspense } from 'react';
import { NotificationPreferencesPage } from '@/components/notifications/NotificationPreferencesPage';

export default function CustomerNotificationsPreferencesRoute() {
  return (
    <Suspense fallback={<p className="p-8 text-center text-sm text-muted-foreground">Loading notification preferences...</p>}>
      <NotificationPreferencesPage />
    </Suspense>
  );
}
