'use client';

import * as React from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useOptionalSupraSpaceMessenger } from '@/context/SupraSpaceMessengerContext';
import { getNotificationRoute } from '@/components/notifications/notification-utils';
import {
  canOpenSpaceChatPopup,
  getSpaceNotificationConversationId,
} from '@/lib/space-notification-popup';
import type { Notification } from '@/types/notification';

/**
 * Opens a Suprah Space notification in the bottom chat dock when that dock
 * can show. Returns true when the click is handled here so the caller does
 * not also navigate. Other notifications, phones, and the full Space pages
 * keep the existing route.
 */
export function useOpenSpaceNotificationChat() {
  const messenger = useOptionalSupraSpaceMessenger();
  const pathname = usePathname();
  const router = useRouter();

  return React.useCallback((notification: Notification): boolean => {
    const conversationId = getSpaceNotificationConversationId(notification);
    if (!conversationId) return false;
    if (!canOpenSpaceChatPopup({
      pathname,
      hasMessenger: Boolean(messenger),
    })) {
      return false;
    }

    void messenger!.openSpaceChatPopup(conversationId).then((opened) => {
      if (opened) return;
      const route = getNotificationRoute(notification, pathname);
      if (route) router.push(route);
    });
    return true;
  }, [messenger, pathname, router]);
}
