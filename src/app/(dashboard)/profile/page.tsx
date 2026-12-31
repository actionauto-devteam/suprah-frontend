'use client';

import { Suspense } from 'react';
import { ProfileView } from '@/components/profile/ProfileView';
import { StaffDeletionRequestCard } from '@/components/account/StaffDeletionRequestCard';
import { PasskeySettingsCard } from '@/components/auth/PasskeySettingsCard';
import { AppSafetySettingsCard } from '@/components/app-safety/AppSafetySettingsCard';

export default function ProfilePage() {
  return (
    <Suspense>
      <ProfileView />
      {/* Staff ask their dealership admin to delete their account (2026-11-12). */}
      <div className="mx-auto max-w-7xl space-y-6 px-3 pb-8 sm:px-4 md:px-6">
        <PasskeySettingsCard />
        <AppSafetySettingsCard />
        <StaffDeletionRequestCard />
      </div>
    </Suspense>
  );
}
