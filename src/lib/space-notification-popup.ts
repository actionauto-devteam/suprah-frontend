import { isSupraSpaceEmbeddedPath } from '@/lib/supraspace-routing';

const OBJECT_ID = /^[a-f0-9]{24}$/i;

/** ChatPopupManager hides below this width and on the full Space pages. */
export const SPACE_CHAT_POPUP_MIN_WIDTH = 768;

export function getSpaceNotificationConversationId(notification: {
  type?: string;
  metadata?: { conversationId?: unknown; [key: string]: unknown } | null;
}): string | null {
  if (notification.type !== 'crm_message') return null;
  const conversationId = String(notification.metadata?.conversationId ?? '').trim();
  return OBJECT_ID.test(conversationId) ? conversationId : null;
}

export function canOpenSpaceChatPopup(options: {
  pathname?: string | null;
  viewportWidth?: number;
  hasMessenger?: boolean;
}): boolean {
  if (!options.hasMessenger) return false;
  const width = options.viewportWidth ?? (typeof window !== 'undefined' ? window.innerWidth : 0);
  if (width < SPACE_CHAT_POPUP_MIN_WIDTH) return false;
  const pathname = options.pathname || '';
  if (isSupraSpaceEmbeddedPath(pathname)) return false;
  if (pathname === '/supraspace' || pathname.startsWith('/supraspace/')) return false;
  return true;
}
