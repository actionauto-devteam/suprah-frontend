'use client';

import * as React from 'react';
import { usePathname } from 'next/navigation';
import { useEmbedMode } from '@/components/layout/useEmbedMode';
import { isAxiosError } from 'axios';
import type { Socket } from 'socket.io-client';
import { useSupraSpaceSocket } from '@/hooks/useSupraSpaceSocket';
import { toast } from 'sonner';
import { apiClient } from '@/lib/api-client';
import { useCrmToken } from '@/hooks/useCrmToken';
import { recoverCrmToken } from '@/lib/crm-token';
import { resolveImageUrl } from '@/lib/utils';
import { stripSupraSpaceFormattingForPreview } from '@/lib/supra-space-message-formatting';
import { createNotificationAvatarFallback, playMessageSound, requestNotifPermission, showNotificationViaSW, unlockAudio } from '@/lib/notification-sound';
import { DEFAULT_SUPRASPACE_MESSAGE_TEXT_SIZE, isSupraSpaceMessageTextSize, type SupraSpaceMessageTextSize } from '@/lib/supraspace-message-text-size';
import { mergeConversationUpdate } from '@/lib/supraspace-grok';

// ─── Minimal types (full types live in useSupraSpaceSocket.ts) ─────────────────

export interface SSMember {
  _id: string;
  fullName: string;
  username: string;
  avatar?: string;
  role: string;
  displayNickname?: string;
}

export interface SSLastMessage {
  _id: string;
  conversationId: string;
  sender: { _id: string; fullName: string; username: string; avatar?: string | null; isBot?: boolean };
  content: string;
  type: string;
  readBy: string[];
  isDeleted: boolean;
  createdAt: string;
  attachments?: unknown[];
  poll?: { question?: string } | null;
  event?: { title?: string } | null;
}

export interface SSLastReaction {
  messageId: string;
  userId: string;
  userName: string;
  emoji: string;
  targetUserId?: string;
  createdAt: string;
}

export interface SSConv {
  _id: string;
  type: 'direct' | 'group';
  name?: string;
  avatar?: string;
  members: SSMember[];
  admins?: string[];
  lastMessage?: SSLastMessage;
  lastMessageAt?: string;
  lastReaction?: SSLastReaction | null;
  unreadCount?: number;
  mentionCount?: number;
  unreadMentionCount?: number;
  theme?: { accent?: string | null; emoji?: string | null };
  pinnedBy?: string[];
  archivedBy?: string[];
  leftBy?: string[];
  manualUnread?: boolean;
  deletedFor?: string[];
  notificationPreference?: NotifPref;
  viewerQuickReactions?: string[];
  createdBy: string;
  spaceId?: string | null;
  grokEnabled?: boolean;
  canToggleGrok?: boolean;
}

export interface SSSpace {
  _id: string;
  name: string;
  emoji?: string | null;
  members: SSMember[];
  admins: string[];
  createdBy: string;
  createdAt: string;
}

// ─── Context shape ─────────────────────────────────────────────────────────────

export type NotifPref = { type: 'all' | 'main' | 'foryou' | 'none'; muted: boolean; muteUntil?: string | null };
type SupraSpaceRequestConfig = {
  headers: { Authorization: string };
  _skipAuthRefresh?: boolean;
};

const SUPRASPACE_CONTEXT_CONVERSATION_LIMIT = 80;

interface MessengerCtxValue {
  conversations: SSConv[];
  spaces: SSSpace[];
  totalUnread: number;
  crmUserId: string | null;
  crmToken: string | null;
  myFullName: string;
  isLoadingConversations: boolean;
  conversationError: boolean;
  isConnected: boolean;
  openChats: string[];
  minimizedChats: Set<string>;
  socket: Socket | null;
  myAvatar: string | undefined;
  notifPrefs: Record<string, NotifPref>;
  setNotifPrefs: React.Dispatch<React.SetStateAction<Record<string, NotifPref>>>;
  prioritySenders: string[];
  setPrioritySenders: React.Dispatch<React.SetStateAction<string[]>>;
  messageTextSize: SupraSpaceMessageTextSize;
  updateMessageTextSize: (size: SupraSpaceMessageTextSize) => Promise<void>;
  openChatPopup: (convId: string) => void;
  openSpaceChatPopup: (convId: string) => Promise<boolean>;
  openDirectChat: (targetUserId: string) => Promise<SSConv>;
  closeChatPopup: (convId: string) => void;
  toggleMinimize: (convId: string) => void;
  markAsRead: (convId: string) => void;
  markConversationRead: (convId: string) => Promise<boolean>;
  markAllAsRead: () => void;
  markConversationUnread: (convId: string, unread: boolean) => Promise<boolean>;
  archiveConversation: (convId: string, archived: boolean) => Promise<void>;
  deleteConversation: (convId: string) => Promise<{ permanent: boolean; left: boolean }>;
  patchConversation: (update: Partial<SSConv> & { _id: string }) => void;
  refreshConversations: () => void;
  refreshSpaces: () => void;
}

const RealtimeContext = React.createContext<ReturnType<typeof useSupraSpaceSocket> | null>(null);
export function useSupraSpaceRealtime() {
  const realtime = React.useContext(RealtimeContext);
  if (!realtime) throw new Error('SupraSpace realtime provider is missing');
  return realtime;
}

const MessengerContext = React.createContext<MessengerCtxValue | null>(null);

export function useSupraSpaceMessenger(): MessengerCtxValue {
  const ctx = React.useContext(MessengerContext);
  if (!ctx) throw new Error('useSupraSpaceMessenger must be inside SupraSpaceMessengerProvider');
  return ctx;
}

export function useOptionalSupraSpaceMessenger(): MessengerCtxValue | null {
  return React.useContext(MessengerContext);
}

// ─── Helpers ───────────────────────────────────────────────────────────────────

function decodeCrmUserId(token: string): string | null {
  try {
    const payload = JSON.parse(atob(token.split('.')[1]));
    return payload.id || null;
  } catch { return null; }
}

function reactionAppliesToViewer(reaction: SSLastReaction | null | undefined, viewerId?: string | null): boolean {
  if (!reaction || !viewerId) return false;
  // A reaction changes list recency only for the author of the reacted-to
  // message. The reactor still sees the reaction on the message itself.
  return String(reaction.targetUserId) === String(viewerId);
}

function conversationActivityAt(conv: SSConv, viewerId?: string | null): number {
  const messageAt = new Date(conv.lastMessageAt || conv.lastMessage?.createdAt || 0).getTime();
  if (!reactionAppliesToViewer(conv.lastReaction, viewerId)) return messageAt;
  return Math.max(messageAt, new Date(conv.lastReaction!.createdAt).getTime());
}

function sortByLastMessage(convs: SSConv[], viewerId?: string | null): SSConv[] {
  return [...convs].sort(
    (a, b) => conversationActivityAt(b, viewerId) - conversationActivityAt(a, viewerId)
  );
}

function readConversationPayload(payload: unknown): SSConv[] {
  if (Array.isArray(payload)) return payload as SSConv[];
  const data = payload as { conversations?: unknown } | null;
  return Array.isArray(data?.conversations) ? data.conversations as SSConv[] : [];
}

function applyReactionActivityToConversations(
  convs: SSConv[],
  payload: {
    conversationId: string;
    reactionActivity?: SSLastReaction | null;
    reactionTargetUserId?: string;
  },
  viewerId?: string | null,
): SSConv[] {
  if (payload.reactionActivity === undefined) return convs;
  let changed = false;
  const updated = convs.map((conv) => {
    if (conv._id !== payload.conversationId) return conv;
    const affectsViewer = payload.reactionActivity
      ? reactionAppliesToViewer(payload.reactionActivity, viewerId)
      : String(payload.reactionTargetUserId) === String(viewerId);
    if (!affectsViewer) return conv;
    changed = true;
    if (payload.reactionActivity === null) {
      return {
        ...conv,
        lastReaction: null,
      };
    }
    if (payload.reactionActivity) {
      return {
        ...conv,
        lastReaction: payload.reactionActivity,
      };
    }
    return conv;
  });
  return changed ? sortByLastMessage(updated, viewerId) : convs;
}

function mentionBoundaryRegex(alias: string): RegExp | null {
  const normalized = alias.trim().replace(/\s+/g, ' ');
  if (!normalized) return null;
  return new RegExp(`(^|[^\\w@])@${normalized.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=$|[^\\w])`, 'i');
}

function mentionAliasesForName(fullName: string): string[] {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  const aliases = new Set<string>();
  if (parts.length) aliases.add(parts[0]);
  if (parts.length >= 2) aliases.add(`${parts[0]} ${parts[parts.length - 1]}`);
  if (fullName.trim()) aliases.add(fullName.trim());
  return [...aliases];
}

function isUserMentioned(content: string, fullName: string): boolean {
  if (/(^|[^\w@])@all(?=$|[^\w])/i.test(content)) return true;
  return mentionAliasesForName(fullName).some((alias) => mentionBoundaryRegex(alias)?.test(content));
}

function shouldNotify(pref: NotifPref, isMentioned: boolean): boolean {
  if (pref.muted || pref.type === 'none') return false;
  if (pref.type === 'foryou') return isMentioned;
  return true;
}

function defaultNotifPref(): NotifPref {
  return { type: 'all', muted: false };
}

// Strips chat markdown syntax so raw **bold**/`code`/{color:#...} tags never
// leak into OS/browser push notification text (mirrors MessengerDropdown's
// cleanPreviewContent — kept local since this file has no shared chat-text util).
function stripChatFormatting(content?: string | null): string {
  return stripSupraSpaceFormattingForPreview(content);
}

function notificationMessagePreview(message: SSLastMessage): string {
  const text = stripChatFormatting(message.content).slice(0, 120);
  if (text) return text;
  if (message.type === 'image') return 'Sent an image';
  if (message.type === 'file') return 'Sent an attachment';
  if (message.type === 'gif') return 'Sent a GIF';
  if (message.type === 'poll') return 'Started a poll';
  if (message.type === 'event') return 'Created an event';
  return 'New message';
}

// In-app "pop up" for a new message while the tab is focused but the user
// isn't on Suprah Space at all — showNotificationViaSW() above already
// covers the unfocused/hidden case via the OS, so this only needs to catch
// the gap where the user is elsewhere in the dashboard with the tab open.
function showInAppMessageToast(opts: {
  conversationId: string;
  title: string;
  body: string;
  avatar?: string;
  onOpen: (conversationId: string) => void;
}) {
  const avatarUrl = resolveImageUrl(opts.avatar);
  toast.custom(
    (t) => (
      <button
        onClick={() => { toast.dismiss(t); opts.onOpen(opts.conversationId); }}
        className="flex w-full max-w-sm items-start gap-3 rounded-lg border border-border bg-popover p-3 text-left text-popover-foreground shadow-lg transition-colors hover:bg-accent"
      >
        {avatarUrl ? (
          <img src={avatarUrl} alt="" className="h-9 w-9 shrink-0 rounded-full object-cover" />
        ) : (
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/15 text-sm font-semibold text-primary">
            {opts.title.charAt(0).toUpperCase()}
          </div>
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{opts.title}</p>
          <p className="truncate text-xs text-muted-foreground">{opts.body}</p>
        </div>
      </button>
    ),
    { id: `ss-msg-${opts.conversationId}`, duration: 6000 }
  );
}

function authConfig(token: string, skipAuthRefresh = false): SupraSpaceRequestConfig {
  return {
    headers: { Authorization: `Bearer ${token}` },
    ...(skipAuthRefresh ? { _skipAuthRefresh: true } : {}),
  };
}

// ─── Provider ──────────────────────────────────────────────────────────────────

export function SupraSpaceMessengerProvider({ children }: { children: React.ReactNode }) {
  const pathname                          = usePathname();
  const crmToken                          = useCrmToken();
  const embedded                          = useEmbedMode();
  const embeddedRef                       = React.useRef(embedded);
  React.useEffect(() => {
    embeddedRef.current = embedded;
  }, [embedded]);
  const crmUserId                         = crmToken ? decodeCrmUserId(crmToken) : null;
  const [conversations, setConversations] = React.useState<SSConv[]>([]);
  const [spaces, setSpaces]               = React.useState<SSSpace[]>([]);
  const [isLoadingConversations, setIsLoadingConversations] = React.useState(false);
  const [conversationError, setConversationError] = React.useState(false);
  const conversationsRef                  = React.useRef<SSConv[]>([]);
  const conversationsFetchInFlightRef     = React.useRef(false);
  // Conversation-list requests are snapshots.  Keep a small per-row revision
  // ledger so a response that started before a local/socket change cannot put
  // that row back into its former unread state when it arrives.
  const conversationActivityRevisionRef   = React.useRef(0);
  const conversationActivityRevisionByIdRef = React.useRef(new Map<string, number>());
  const markConversationActivity = React.useCallback((conversationId: string) => {
    const revision = ++conversationActivityRevisionRef.current;
    conversationActivityRevisionByIdRef.current.set(conversationId, revision);
  }, []);
  const tokenRecoveryAttemptedRef         = React.useRef(false);
  const realtime = useSupraSpaceSocket(crmToken);
  const { socket, isConnected, markRead: queueReadReceipt, markAllRead: queueAllReadReceipts } = realtime;
  const [openChats, setOpenChats]         = React.useState<string[]>([]);
  const [minimizedChats, setMinimizedChats] = React.useState<Set<string>>(new Set());
  const openChatsRef                      = React.useRef<string[]>([]);
  const openChatPopupRef = React.useRef<(conversationId: string) => void>(() => undefined);
  React.useEffect(() => { openChatsRef.current = openChats; }, [openChats]);
  const [myAvatar, setMyAvatar]           = React.useState<string | undefined>(undefined);
  const [myFullName, setMyFullName]       = React.useState('');
  const [notifPrefs, setNotifPrefs]       = React.useState<Record<string, NotifPref>>({});
  // People this viewer wants to always be notified by, bypassing per-conversation
  // mute — see PrioritySendersModal (supraspace/page.tsx) for where it's set.
  const [prioritySenders, setPrioritySenders] = React.useState<string[]>([]);
  const [messageTextSize, setMessageTextSize] = React.useState<SupraSpaceMessageTextSize>(DEFAULT_SUPRASPACE_MESSAGE_TEXT_SIZE);
  const resumeRefreshTimerRef             = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  // Refs so socket handlers always see current values (stale-closure safety)
  const notifPrefsRef  = React.useRef<Record<string, NotifPref>>({});
  const myFullNameRef  = React.useRef('');
  const prioritySendersRef = React.useRef<string[]>([]);
  React.useEffect(() => { notifPrefsRef.current = notifPrefs; }, [notifPrefs]);
  React.useEffect(() => { myFullNameRef.current = myFullName; }, [myFullName]);
  React.useEffect(() => { prioritySendersRef.current = prioritySenders; }, [prioritySenders]);

  const resolveNotifPref = React.useCallback((conversationId: string): NotifPref => {
    const serverPref = conversationsRef.current.find(c => c._id === conversationId)?.notificationPreference;
    return (
      serverPref ||
      notifPrefsRef.current[conversationId] ||
      defaultNotifPref()
    );
  }, []);

  // Load persisted prefs when we know who the user is
  React.useEffect(() => {
    if (!crmUserId) return;
    try {
      const saved = localStorage.getItem(`ss4_notif_prefs_${crmUserId}`);
      if (!saved) return;
      const parsed = JSON.parse(saved) as Record<string, NotifPref>;
      setNotifPrefs(parsed);
      const migrationKey = `ss4_notif_prefs_migrated_${crmUserId}`;
      if (crmToken && !localStorage.getItem(migrationKey)) {
        Object.entries(parsed).forEach(([conversationId, pref]) => {
          apiClient
            .patch(`/api/supraspace/conversations/${conversationId}/notifications`, pref, {
              ...authConfig(crmToken, true),
            })
            .catch(() => {});
        });
        localStorage.setItem(migrationKey, '1');
      }
    } catch {}
  }, [crmUserId, crmToken]);

  // Persist whenever prefs change
  React.useEffect(() => {
    if (!crmUserId) return;
    try {
      localStorage.setItem(`ss4_notif_prefs_${crmUserId}`, JSON.stringify(notifPrefs));
    } catch {}
  }, [notifPrefs, crmUserId]);

  // Keep ref in sync so socket handlers can read current conversations
  React.useEffect(() => { conversationsRef.current = conversations; }, [conversations]);

  // Request OS notification permission once on mount
  React.useEffect(() => { requestNotifPermission(); }, []);

  // Unlock AudioContext on first user gesture so playMessageSound() works
  // inside socket event handlers (which have no user gesture of their own).
  React.useEffect(() => {
    const unlock = () => unlockAudio();
    document.addEventListener('click', unlock, { once: true });
    document.addEventListener('keydown', unlock, { once: true });
    document.addEventListener('touchstart', unlock, { once: true });
    return () => {
      document.removeEventListener('click', unlock);
      document.removeEventListener('keydown', unlock);
      document.removeEventListener('touchstart', unlock);
    };
  }, []);

  // ── Fetch current user's own profile (for up-to-date avatar) ─────────────────
  React.useEffect(() => {
    if (!crmToken) return;
    apiClient.get('/api/crm/me', { headers: { Authorization: `Bearer ${crmToken}` } })
      .then(r => { const d = r.data?.data || r.data; if (d?.avatar) setMyAvatar(d.avatar); if (d?.fullName) setMyFullName(d.fullName); })
      .catch(() => {});
  }, [crmToken]);

  React.useEffect(() => {
    if (!crmToken) {
      setMessageTextSize(DEFAULT_SUPRASPACE_MESSAGE_TEXT_SIZE);
      return;
    }
    let cancelled = false;
    apiClient.get('/api/crm/me/supraspace-preferences', authConfig(crmToken, true))
      .then(response => {
        const savedSize = response.data?.data?.messageTextSize;
        if (!cancelled && isSupraSpaceMessageTextSize(savedSize)) setMessageTextSize(savedSize);
      })
      .catch(() => {
        if (!cancelled) setMessageTextSize(DEFAULT_SUPRASPACE_MESSAGE_TEXT_SIZE);
      });
    return () => { cancelled = true; };
  }, [crmToken]);

  const updateMessageTextSize = React.useCallback(async (size: SupraSpaceMessageTextSize) => {
    if (!crmToken) throw new Error('Sign in to save your message text size.');
    const previousSize = messageTextSize;
    setMessageTextSize(size);
    try {
      const response = await apiClient.patch(
        '/api/crm/me/supraspace-preferences',
        { messageTextSize: size },
        authConfig(crmToken, true),
      );
      const savedSize = response.data?.data?.messageTextSize;
      if (isSupraSpaceMessageTextSize(savedSize)) setMessageTextSize(savedSize);
    } catch (error) {
      setMessageTextSize(previousSize);
      throw error;
    }
  }, [crmToken, messageTextSize]);

  React.useEffect(() => {
    if (!crmToken) return;
    apiClient.get('/api/crm/notifications/preferences', { headers: { Authorization: `Bearer ${crmToken}` } })
      .then(r => setPrioritySenders(r.data?.data?.preferences?.prioritySenders || []))
      .catch(() => {});
  }, [crmToken]);

  // ── Fetch conversations when CRM token is available ──────────────────────────
  const fetchConversations = React.useCallback(() => {
    if (!crmToken || conversationsFetchInFlightRef.current) return;
    conversationsFetchInFlightRef.current = true;
    const activityRevisionAtRequestStart = conversationActivityRevisionRef.current;
    setIsLoadingConversations(true);
    setConversationError(false);
    Promise.all([
      apiClient.get('/api/supraspace/conversations', {
        ...authConfig(crmToken, true),
        params: { limit: SUPRASPACE_CONTEXT_CONVERSATION_LIMIT, offset: 0 },
      }),
      apiClient.get('/api/supraspace/conversations', {
        ...authConfig(crmToken, true),
        params: { archived: true },
      }),
    ])
      .then(([activeResponse, archivedResponse]) => {
        const byId = new Map<string, SSConv>();
        for (const conversation of [
          ...readConversationPayload(activeResponse.data?.data),
          ...readConversationPayload(archivedResponse.data?.data),
        ]) {
          byId.set(conversation._id, conversation);
        }
        const next = sortByLastMessage([...byId.values()], crmUserId);
        setConversations((current) => {
          const currentById = new Map(current.map((conversation) => [conversation._id, conversation]));
          const merged = next.map((snapshot) => {
            const local = currentById.get(snapshot._id);
            const localRevision = conversationActivityRevisionByIdRef.current.get(snapshot._id) || 0;
            if (!local || localRevision <= activityRevisionAtRequestStart) return snapshot;

            // Preserve activity that happened after this request began.  The
            // remaining fields still come from the server's fresh snapshot.
            return {
              ...snapshot,
              lastMessage: local.lastMessage,
              lastMessageAt: local.lastMessageAt,
              lastReaction: local.lastReaction,
              unreadCount: local.unreadCount,
              mentionCount: local.mentionCount,
              unreadMentionCount: local.unreadMentionCount,
              manualUnread: local.manualUnread,
            };
          });
          const snapshotIds = new Set(next.map((conversation) => conversation._id));
          const localOnly = current.filter((conversation) =>
            !snapshotIds.has(conversation._id) &&
            (conversationActivityRevisionByIdRef.current.get(conversation._id) || 0) > activityRevisionAtRequestStart,
          );
          const keptIds = new Set(localOnly.map((conversation) => conversation._id));
          // Keep chats that are open in the bottom dock even when they sit
          // outside the latest conversation page, so a refresh cannot close them.
          const openKept = current.filter((conversation) =>
            openChatsRef.current.includes(conversation._id) &&
            !snapshotIds.has(conversation._id) &&
            !keptIds.has(conversation._id),
          );
          return sortByLastMessage([...merged, ...localOnly, ...openKept], crmUserId);
        });
        const serverPrefs = next.reduce<Record<string, NotifPref>>((acc, conv) => {
          if (conv.notificationPreference) acc[conv._id] = conv.notificationPreference;
          return acc;
        }, {});
        if (Object.keys(serverPrefs).length) {
          setNotifPrefs(prev => ({ ...prev, ...serverPrefs }));
        }
        if (next.length > 0) tokenRecoveryAttemptedRef.current = false;
        if (next.length === 0 && !tokenRecoveryAttemptedRef.current && typeof window !== 'undefined') {
          tokenRecoveryAttemptedRef.current = true;
          void recoverCrmToken(crmToken);
        }
      })
      .catch(() => {
        setConversationError(true);
        if (!tokenRecoveryAttemptedRef.current && typeof window !== 'undefined') {
          tokenRecoveryAttemptedRef.current = true;
          void recoverCrmToken(crmToken);
        }
      })
      .finally(() => {
        conversationsFetchInFlightRef.current = false;
        setIsLoadingConversations(false);
      });
  }, [crmToken, crmUserId]);

  // ── Fetch spaces ─────────────────────────────────────────────────────────────
  const fetchSpaces = React.useCallback(() => {
    if (!crmToken) return;
    apiClient
      .get('/api/supraspace/spaces', {
        ...authConfig(crmToken, true),
      })
      .then((r) => { setSpaces(r.data?.data || []); })
      .catch(() => {});
  }, [crmToken]);

  const refreshAfterResume = React.useCallback(() => {
    if (resumeRefreshTimerRef.current) clearTimeout(resumeRefreshTimerRef.current);
    resumeRefreshTimerRef.current = setTimeout(() => {
      resumeRefreshTimerRef.current = null;
      fetchConversations();
      fetchSpaces();
    }, 450);
  }, [fetchConversations, fetchSpaces]);

  React.useEffect(() => { fetchConversations(); }, [fetchConversations]);
  React.useEffect(() => { fetchSpaces(); }, [fetchSpaces]);

  // Re-fetch on window focus AND on page visibility (covers PWA foreground transitions).
  React.useEffect(() => {
    const onFocus = () => refreshAfterResume();
    const onVisible = () => { if (document.visibilityState === 'visible') refreshAfterResume(); };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisible);
      if (resumeRefreshTimerRef.current) clearTimeout(resumeRefreshTimerRef.current);
    };
  }, [refreshAfterResume]);

  // ── Socket connection ─────────────────────────────────────────────────────────
  React.useEffect(() => {
    if (!socket || !crmUserId) return;
    const subscriptions: Array<[string, Parameters<Socket['on']>[1]]> = [];
    const listen = (event: string, handler: Parameters<Socket['on']>[1]) => {
      subscriptions.push([event, handler]);
      socket.on(event, handler);
    };
    const seenMessages = new Set<string>();
    // New message → update conversation lastMessage + re-sort + sound
    listen('message:new', ({ conversationId, message }: { conversationId: string; message: SSLastMessage }) => {
      if (seenMessages.has(message._id)) return;
      const archivedConversation = conversationsRef.current.find((conversation) => conversation._id === conversationId);
      if ((archivedConversation?.archivedBy || []).map(String).includes(crmUserId)) return;
      seenMessages.add(message._id);
      if (seenMessages.size > 1000) seenMessages.delete(seenMessages.values().next().value!);
      markConversationActivity(conversationId);
      setConversations((prev) => {
        const updated = prev.map((conv) => {
          if (conv._id !== conversationId) return conv;
          const isIncomingUnread = message.sender?._id !== crmUserId && !message.readBy?.includes(crmUserId || '');
          return {
            ...conv,
            lastMessage: message,
            lastMessageAt: message.createdAt,
            unreadCount: isIncomingUnread ? (conv.unreadCount || 0) + 1 : 0,
          };
        });
        return sortByLastMessage(updated, crmUserId);
      });
      if (message.sender?._id !== crmUserId && !embeddedRef.current) {
        const pref = resolveNotifPref(conversationId);
        const isMentioned = isUserMentioned(message.content || '', myFullNameRef.current);
        const isPrioritySender = !!message.sender?._id && prioritySendersRef.current.includes(message.sender._id);
        if (isPrioritySender || shouldNotify(pref, isMentioned)) {
          playMessageSound();
          // visibilityState alone misses the common desktop case of the
          // browser window sitting unfocused behind other apps (or on
          // another macOS Space) while its active tab still happens to be
          // this one — the document reports 'visible' even though the user
          // isn't looking at it, so the popup silently never showed (only
          // the sound did). hasFocus() catches that: it reflects real OS
          // window focus, not just tab-within-browser visibility.
          if (typeof document !== 'undefined' && (document.visibilityState !== 'visible' || !document.hasFocus())) {
            const conv = conversationsRef.current.find(c => c._id === conversationId);
            const isGroup = conv?.type === 'group';
            const nextUnreadCount = (conv?.unreadCount || 0) + 1;
            const title = isGroup ? (conv?.name || 'New message') : (message.sender?.fullName || 'New message');
            const senderName = message.sender?.fullName || 'Someone';
            const preview = notificationMessagePreview(message);
            const body = isGroup
              ? `${senderName}\n${nextUnreadCount >= 2 ? `${nextUnreadCount} new messages\n` : ''}${preview}`
              : `${nextUnreadCount >= 2 ? `${nextUnreadCount} new messages\n` : ''}${preview}`;
            showNotificationViaSW(title, {
              body,
              tag: conversationId,
              url: `/crm/supra-space?conversationId=${encodeURIComponent(conversationId)}&messageId=${encodeURIComponent(message._id)}`,
              conversationId,
              messageId: message._id,
              icon: isGroup
                ? (conv?.avatar || message.sender?.avatar || createNotificationAvatarFallback(message.sender?._id, senderName))
                : (message.sender?.avatar || createNotificationAvatarFallback(message.sender?._id, senderName)),
            });
          } else if (typeof window !== 'undefined' && !['/crm/supra-space', '/supraspace', '/'].includes(window.location.pathname)) {
            // Tab is focused but the user is on a different dashboard page —
            // the OS notification path above never fires here, so this is
            // the only signal they'd otherwise get until they happen to open
            // Suprah Space themselves.
            const conv = conversationsRef.current.find(c => c._id === conversationId);
            const isGroup = conv?.type === 'group';
            const senderName = message.sender?.fullName || 'Someone';
            const preview = notificationMessagePreview(message);
            showInAppMessageToast({
              conversationId,
              title: isGroup ? (conv?.name || 'New message') : (message.sender?.fullName || 'New message'),
              body: isGroup ? `${senderName}: ${preview}` : preview,
              avatar: message.sender?.avatar || createNotificationAvatarFallback(message.sender?._id, senderName),
              onOpen: (conversationId) => openChatPopupRef.current(conversationId),
            });
          }
        }
      }
    });

    listen('message:reaction', (payload: {
      conversationId: string;
      reactionActivity?: SSLastReaction | null;
      reactionTargetUserId?: string;
    }) => {
      const affectsViewer = payload.reactionActivity
        ? reactionAppliesToViewer(payload.reactionActivity, crmUserId)
        : String(payload.reactionTargetUserId) === String(crmUserId);
      if (affectsViewer) markConversationActivity(payload.conversationId);
      setConversations(prev => applyReactionActivityToConversations(prev, payload, crmUserId));
    });

    listen('message:edited', ({ conversationId, messageId, content, attachments, type }: {
      conversationId: string;
      messageId: string;
      content: string;
      attachments?: unknown[];
      type?: string;
    }) => {
      markConversationActivity(conversationId);
      setConversations(prev => prev.map(conv => {
        if (conv._id !== conversationId || conv.lastMessage?._id !== messageId) return conv;
        return {
          ...conv,
          lastMessage: {
            ...conv.lastMessage,
            content,
            ...(Array.isArray(attachments) ? { attachments } : {}),
            ...(type ? { type } : {}),
          },
        };
      }));
    });

    listen('message:deleted', ({ conversationId, unreadUserIds = [] }: { conversationId: string; unreadUserIds?: string[] }) => {
      if (!unreadUserIds.includes(crmUserId)) return;
      markConversationActivity(conversationId);
      setConversations(prev => prev.map(conv =>
        conv._id === conversationId ? { ...conv, unreadCount: Math.max(0, (conv.unreadCount || 0) - 1) } : conv
      ));
    });

    listen('conversation:updated', (update: Partial<SSConv> & { _id: string }) => {
      markConversationActivity(update._id);
      setConversations(prev => sortByLastMessage(mergeConversationUpdate(prev, update), crmUserId));
    });

    listen('conversation:deleted', ({ conversationId }: { conversationId: string }) => {
      setConversations(prev => prev.filter(conv => conv._id !== conversationId));
      setOpenChats(prev => prev.filter(id => id !== conversationId));
      setMinimizedChats(prev => {
        const next = new Set(prev);
        next.delete(conversationId);
        return next;
      });
    });

    listen('conversation:left', ({ conversationId }: { conversationId: string }) => {
      setConversations(prev => prev.map(conv => {
        if (conv._id !== conversationId || !crmUserId) return conv;
        return {
          ...conv,
          members: conv.members.filter(member => member._id !== crmUserId),
          archivedBy: [...new Set([...(conv.archivedBy || []), crmUserId])],
          leftBy: [...new Set([...(conv.leftBy || []), crmUserId])],
          unreadCount: 0,
          manualUnread: false,
        };
      }));
      setOpenChats(prev => prev.filter(id => id !== conversationId));
      setMinimizedChats(prev => {
        const next = new Set(prev);
        next.delete(conversationId);
        return next;
      });
    });

    // New conversation was created → prepend if not already in list
    listen('conversation:new', (conv: SSConv) => {
      markConversationActivity(conv._id);
      if (conv.notificationPreference) {
        setNotifPrefs(prev => ({ ...prev, [conv._id]: conv.notificationPreference! }));
      }
      setConversations((prev) =>
        prev.find((c) => c._id === conv._id) ? prev : [conv, ...prev]
      );
    });

    listen('conversation:manual-unread', ({ conversationId, unread }: { conversationId: string; unread: boolean }) => {
      markConversationActivity(conversationId);
      setConversations(prev => prev.map(conv =>
        conv._id === conversationId ? { ...conv, manualUnread: unread, unreadCount: unread ? Math.max(conv.unreadCount || 0, 1) : conv.unreadCount } : conv
      ));
    });

    listen('conversation:archive', ({ conversationId, archived }: { conversationId: string; archived: boolean }) => {
      setConversations(prev => prev.map(conv => {
        if (conv._id !== conversationId) return conv;
        const archivedBy = (conv.archivedBy || []).filter(id => String(id) !== crmUserId);
        return {
          ...conv,
          archivedBy: archived ? [...archivedBy, crmUserId] : archivedBy,
        };
      }));
    });

    listen('conversation:notification-preference', ({ conversationId, preference }: { conversationId: string; preference: NotifPref }) => {
      setNotifPrefs(prev => ({ ...prev, [conversationId]: preference }));
      setConversations(prev => prev.map(conv =>
        conv._id === conversationId ? { ...conv, notificationPreference: preference } : conv
      ));
    });

    // Conversation moved to/from a space
    listen('conversation:moved', ({ conversationId, spaceId }: { conversationId: string; spaceId: string | null }) => {
      setConversations((prev) =>
        prev.map((c) => c._id === conversationId ? { ...c, spaceId: spaceId || null } : c)
      );
    });

    // New space created
    listen('space:new', ({ space }: { space: SSSpace }) => {
      setSpaces((prev) => prev.find(sp => sp._id === space._id) ? prev : [...prev, space]);
    });

    // Space updated
    listen('space:updated', ({ space }: { space: SSSpace }) => {
      setSpaces((prev) => prev.map(sp => sp._id === space._id ? space : sp));
    });

    // Space deleted → remove from list, unlink conversations
    listen('space:deleted', ({ spaceId }: { spaceId: string }) => {
      setSpaces((prev) => prev.filter(sp => sp._id !== spaceId));
      setConversations((prev) =>
        prev.map((c) => c.spaceId === spaceId ? { ...c, spaceId: null } : c)
      );
    });

    // All conversations marked read (bulk) → zero every unread badge locally
    listen('conversations:all-read', ({ conversationIds }: { conversationIds: string[] }) => {
      if (!crmUserId) return;
      const idSet = new Set(conversationIds);
      conversationIds.forEach(markConversationActivity);
      setConversations((prev) =>
        prev.map((conv) => {
          if (!idSet.has(conv._id)) return conv;
          return {
            ...conv,
            unreadCount: 0,
            lastMessage: conv.lastMessage
              ? { ...conv.lastMessage, readBy: [...new Set([...(conv.lastMessage.readBy || []), crmUserId])] }
              : conv.lastMessage,
          };
        })
      );
    });

    // Profile updated → patch member avatars in all conversations
    listen('user:profile:updated', ({ userId, avatar, fullName }: { userId: string; avatar?: string; fullName?: string }) => {
      if (userId === crmUserId && avatar) setMyAvatar(avatar);
      setConversations((prev) =>
        prev.map((conv) => ({
          ...conv,
          members: conv.members.map((m) =>
            m._id === userId
              ? { ...m, ...(avatar ? { avatar } : {}), ...(fullName ? { fullName } : {}) }
              : m
          ),
        }))
      );
    });

    return () => { subscriptions.forEach(([event, handler]) => socket.off(event, handler)); };
  }, [socket, crmUserId, resolveNotifPref, markConversationActivity]);

  // ── Derived unread count ──────────────────────────────────────────────────────
  const totalUnread = React.useMemo(() => {
    if (!crmUserId) return 0;
    return conversations.filter((conv) => {
      if (conv.manualUnread) return true;
      if ((conv.unreadCount || 0) > 0) return true;
      const msg = conv.lastMessage;
      if (!msg || msg.isDeleted) return false;
      return msg.sender?._id !== crmUserId && !msg.readBy?.includes(crmUserId);
    }).length;
  }, [conversations, crmUserId]);

  // App icon badge, scoped to this provider — needed because the standalone
  // SupraSpace PWA ((chat) route group) doesn't mount NotificationContext
  // (the general one, which badges on ALL notification types), so without
  // this, installing/using SupraSpace as its own dedicated app would leave
  // its home-screen icon's badge permanently stuck/stale. Also more correct
  // for a focused chat app anyway — the badge shows unread CHATS, the same
  // way WhatsApp/Google Chat's own icon badge works, not unrelated CRM
  // notification counts.
  //
  // Gated to only the standalone SupraSpace route: this provider is ALSO
  // mounted inside the main dashboard (for the header dropdown/popup chat
  // feature), where NotificationContext already owns the badge for ALL
  // notification types — without this gate, both effects would fight over
  // setAppBadge() on every dashboard page, with the SupraSpace-only count
  // sometimes winning and stomping the general one.
  React.useEffect(() => {
    if (typeof navigator === 'undefined') return;
    const appBadgeNavigator = navigator as Navigator & {
      setAppBadge?: (contents?: number) => Promise<void>;
      clearAppBadge?: () => Promise<void>;
    };
    if (!appBadgeNavigator.setAppBadge || !appBadgeNavigator.clearAppBadge) return;
    // Standalone SupraSpace app only (/supraspace) — the /crm/supra-space
    // dashboard-embedded page has NotificationProvider mounted above it and
    // already owns the badge for all notification types there; this only
    // takes over where that provider isn't present.
    if (!pathname?.startsWith('/supraspace')) return;
    try {
      if (totalUnread > 0) {
        appBadgeNavigator.setAppBadge(totalUnread).catch(() => {});
      } else {
        appBadgeNavigator.clearAppBadge().catch(() => {});
      }
    } catch {
      // Best-effort — App Badge API support is inconsistent across browsers.
    }
  }, [totalUnread, pathname]);

  // ── Chat popup controls ───────────────────────────────────────────────────────
  const openChatPopup = React.useCallback((convId: string) => {
    setOpenChats((prev) => {
      if (prev.includes(convId)) {
        setMinimizedChats((m) => { const n = new Set(m); n.delete(convId); return n; });
        return [convId, ...prev.filter((id) => id !== convId)];
      }
      const next = [convId, ...prev];
      return next;
    });
    setMinimizedChats((m) => { const n = new Set(m); n.delete(convId); return n; });
  }, []);
  React.useEffect(() => {
    openChatPopupRef.current = openChatPopup;
  }, [openChatPopup]);

  const ensureConversationLoaded = React.useCallback(async (convId: string): Promise<boolean> => {
    if (conversationsRef.current.some((conversation) => conversation._id === convId)) return true;
    if (!crmToken) return false;
    try {
      const response = await apiClient.get('/api/supraspace/conversations', {
        ...authConfig(crmToken, true),
        params: { limit: 1, offset: 0, includeConversationId: convId },
      });
      const found = readConversationPayload(response.data?.data).find((conversation) => conversation._id === convId);
      if (!found) return false;
      setConversations((prev) => {
        if (prev.some((conversation) => conversation._id === found._id)) {
          return prev.map((conversation) => conversation._id === found._id ? { ...conversation, ...found } : conversation);
        }
        return sortByLastMessage([found, ...prev], crmUserId);
      });
      return true;
    } catch {
      return false;
    }
  }, [crmToken, crmUserId]);

  const openSpaceChatPopup = React.useCallback(async (convId: string): Promise<boolean> => {
    const loaded = await ensureConversationLoaded(convId);
    if (!loaded) return false;
    openChatPopup(convId);
    return true;
  }, [ensureConversationLoaded, openChatPopup]);

  const openDirectChat = React.useCallback(async (targetUserId: string): Promise<SSConv> => {
    if (!crmToken) {
      const unavailableError = new Error(
        'Suprah Space is still connecting or is unavailable for this account.',
      ) as Error & { code?: string; status?: number };
      unavailableError.code = 'SUPRASPACE_TOKEN_UNAVAILABLE';
      unavailableError.status = 409;
      throw unavailableError;
    }

    let response;
    try {
      response = await apiClient.post(
        '/api/supraspace/conversations/direct',
        { targetUserId },
        authConfig(crmToken, true),
      );
    } catch (error: unknown) {
      const status = isAxiosError<{ message?: string }>(error) ? error.response?.status : undefined;
      if (status === 404 || status === 409) {
        const unavailableError = new Error(
          (isAxiosError<{ message?: string }>(error) ? error.response?.data?.message : undefined) ||
            'This user does not have an active Suprah Space account.',
        ) as Error & { code?: string; status?: number };
        unavailableError.name = 'SupraSpaceUnavailableError';
        unavailableError.code = 'SUPRASPACE_ACCOUNT_UNAVAILABLE';
        unavailableError.status = status;
        throw unavailableError;
      }
      throw error;
    }

    const conversation = response.data?.data as SSConv | undefined;
    if (!conversation?._id) {
      throw new Error('Could not open a direct conversation.');
    }

    setConversations((prev) => {
      const exists = prev.some((item) => item._id === conversation._id);
      const next = exists
        ? prev.map((item) => item._id === conversation._id ? { ...item, ...conversation } : item)
        : [conversation, ...prev];
      return sortByLastMessage(next, crmUserId);
    });

    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      window.location.assign(`/crm/supra-space?conversationId=${conversation._id}`);
    } else {
      openChatPopup(conversation._id);
    }

    return conversation;
  }, [crmToken, openChatPopup]);

  const closeChatPopup = React.useCallback((convId: string) => {
    setOpenChats((prev) => prev.filter((id) => id !== convId));
    setMinimizedChats((m) => { const n = new Set(m); n.delete(convId); return n; });
  }, []);

  const toggleMinimize = React.useCallback((convId: string) => {
    setMinimizedChats((prev) => {
      const n = new Set(prev);
      if (n.has(convId)) n.delete(convId);
      else n.add(convId);
      return n;
    });
  }, []);

  // Emit mark:read and optimistically clear unread in local state.
  // Also clears manualUnread — the backend already clears manualUnreadBy as
  // part of the same "open this conversation" flow (getMessages / mark:read
  // socket handler), so the local flag has to follow or a chat you just
  // opened would keep showing as unread until the next full refetch.
  const markAsRead = React.useCallback(
    (convId: string) => {
      markConversationActivity(convId);
      queueReadReceipt(convId);
      if (!crmUserId) return;
      setConversations((prev) =>
        prev.map((conv) => {
          if (conv._id !== convId) return conv;
          return {
            ...conv,
            unreadCount: 0,
            manualUnread: false,
            lastMessage: conv.lastMessage
              ? { ...conv.lastMessage, readBy: [...new Set([...(conv.lastMessage.readBy || []), crmUserId])] }
              : conv.lastMessage,
          };
        })
      );
    },
    [crmUserId, markConversationActivity, queueReadReceipt]
  );

  const markConversationRead = React.useCallback((convId: string) => {
    if (!socket?.connected || !crmUserId) return Promise.resolve(false);
    return new Promise<boolean>((resolve) => {
      let settled = false;
      const finish = (ok: boolean) => {
        if (settled) return;
        settled = true;
        clearTimeout(timeout);
        if (ok) {
          markConversationActivity(convId);
          setConversations(prev => prev.map(conv => conv._id !== convId ? conv : {
            ...conv,
            unreadCount: 0,
            manualUnread: false,
            lastMessage: conv.lastMessage
              ? { ...conv.lastMessage, readBy: [...new Set([...(conv.lastMessage.readBy || []), crmUserId])] }
              : conv.lastMessage,
          }));
        }
        resolve(ok);
      };
      const timeout = setTimeout(() => finish(false), 5000);
      socket.emit('mark:read', { conversationId: convId }, (result: { ok?: boolean }) => finish(result?.ok === true));
    });
  }, [socket, crmUserId, markConversationActivity]);

  // Emit mark:all:read and optimistically clear every conversation's unread state
  const markAllAsRead = React.useCallback(() => {
    queueAllReadReceipts();
    if (!crmUserId) return;
    conversationsRef.current.forEach((conversation) => markConversationActivity(conversation._id));
    setConversations((prev) =>
      prev.map((conv) => ({
        ...conv,
        unreadCount: 0,
        manualUnread: false,
        lastMessage: conv.lastMessage
          ? { ...conv.lastMessage, readBy: [...new Set([...(conv.lastMessage.readBy || []), crmUserId])] }
          : conv.lastMessage,
      }))
    );
  }, [crmUserId, markConversationActivity, queueAllReadReceipts]);

  // Toggle a conversation's manual unread flag (Messenger-style "Mark as unread")
  const markConversationUnread = React.useCallback((convId: string, unread: boolean) => {
    markConversationActivity(convId);
    setConversations((prev) =>
      prev.map((conv) =>
        conv._id === convId
          ? { ...conv, manualUnread: unread, unreadCount: unread ? Math.max(conv.unreadCount || 0, 1) : 0 }
          : conv
      )
    );
    if (!crmToken) return Promise.resolve(false);
    return apiClient
      .post(`/api/supraspace/conversations/${convId}/mark-unread`, { unread }, authConfig(crmToken, true))
      .then(() => true)
      .catch(() => {
        // Revert on failure — refetch is the simplest source of truth.
        fetchConversations();
        return false;
      });
  }, [crmToken, fetchConversations, markConversationActivity]);

  // Toggle a conversation's archived state for the current user
  const archiveConversation = React.useCallback(async (convId: string, archived: boolean) => {
    // Callers optimistically update their own list state. Treat a missing
    // session as a failure so they can roll back instead of showing an archive
    // change that was never persisted.
    if (!crmToken || !crmUserId) throw new Error('You must be signed in to update archive state');
    setConversations((prev) => prev.map((conv) => {
      if (conv._id !== convId) return conv;
      const archivedBy = (conv.archivedBy || []).filter(id => String(id) !== crmUserId);
      return {
        ...conv,
        archivedBy: archived ? [...archivedBy, crmUserId] : archivedBy,
      };
    }));
    try {
      await apiClient.post(`/api/supraspace/conversations/${convId}/archive`, { archived }, authConfig(crmToken, true));
    } catch {
      setConversations((prev) => prev.map((conv) => {
        if (conv._id !== convId) return conv;
        const archivedBy = (conv.archivedBy || []).filter(id => String(id) !== crmUserId);
        return {
          ...conv,
          archivedBy: archived ? archivedBy : [...archivedBy, crmUserId],
        };
      }));
      fetchConversations();
      throw new Error('Could not update archive state');
    }
  }, [crmToken, crmUserId, fetchConversations]);

  // Delete/leave a conversation — permanent for group admins, otherwise just hides it for this user
  const deleteConversation = React.useCallback(async (convId: string) => {
    const conversation = conversationsRef.current.find(conv => conv._id === convId);
    if (conversation?.type !== 'group') setConversations(prev => prev.filter(conv => conv._id !== convId));
    if (!crmToken) return { permanent: false, left: false };
    try {
      const r = await apiClient.delete(`/api/supraspace/conversations/${convId}`, authConfig(crmToken, true));
      const permanent = Boolean(r.data?.data?.permanent);
      const left = Boolean(r.data?.data?.left);
      if (permanent) setConversations(prev => prev.filter(conv => conv._id !== convId));
      if (left && crmUserId) {
        setConversations(prev => prev.map(conv => conv._id === convId ? {
          ...conv,
          members: conv.members.filter(member => member._id !== crmUserId),
          archivedBy: [...new Set([...(conv.archivedBy || []), crmUserId])],
          leftBy: [...new Set([...(conv.leftBy || []), crmUserId])],
          unreadCount: 0,
          manualUnread: false,
        } : conv));
      }
      return { permanent, left };
    } catch (err) {
      fetchConversations();
      throw err;
    }
  }, [crmToken, crmUserId, fetchConversations]);

  const patchConversation = React.useCallback((update: Partial<SSConv> & { _id: string }) => {
    setConversations((prev) => sortByLastMessage(prev.map((conversation) =>
      conversation._id === update._id ? { ...conversation, ...update } : conversation
    ), crmUserId));
  }, [crmUserId]);

  const value = React.useMemo(() => ({
        conversations,
        spaces,
        totalUnread,
        crmUserId,
        crmToken,
        myFullName,
        isLoadingConversations,
        conversationError,
        isConnected,
        openChats,
        minimizedChats,
        socket,
        myAvatar,
        notifPrefs,
        setNotifPrefs,
        prioritySenders,
        setPrioritySenders,
        messageTextSize,
        updateMessageTextSize,
        openChatPopup,
        openSpaceChatPopup,
        openDirectChat,
        closeChatPopup,
        toggleMinimize,
        markAsRead,
        markConversationRead,
        markAllAsRead,
        markConversationUnread,
        archiveConversation,
        deleteConversation,
        patchConversation,
        refreshConversations: fetchConversations,
        refreshSpaces: fetchSpaces,

  }), [conversations, spaces, totalUnread, crmUserId, crmToken, myFullName, isLoadingConversations, conversationError, isConnected, openChats, minimizedChats, socket, myAvatar, notifPrefs, setNotifPrefs, prioritySenders, setPrioritySenders, messageTextSize, updateMessageTextSize, openChatPopup, openSpaceChatPopup, openDirectChat, closeChatPopup, toggleMinimize, markAsRead, markConversationRead, markAllAsRead, markConversationUnread, archiveConversation, deleteConversation, patchConversation, fetchConversations, fetchSpaces]);
  return (
    <RealtimeContext.Provider value={realtime}>
      <MessengerContext.Provider value={value}>
        {children}
      </MessengerContext.Provider>
    </RealtimeContext.Provider>
  );
}
