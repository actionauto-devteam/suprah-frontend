'use client';

import * as React from 'react';
import { io, Socket } from 'socket.io-client';
import { getDeviceType } from '@/lib/device';
import { resolveSocketBaseUrl } from '@/lib/socket-url';

export interface SSAttachment {
  url: string;
  fileKey?: string;
  originalName: string;
  mimeType: string;
  size: number;
  thumbnailUrl?: string;
  duration?: number;        // seconds (voice notes)
  width?: number;
  height?: number;
}

export interface SSReaction { emoji: string; users: string[] }
export interface SSGif { url: string; width?: number; height?: number; title?: string }
export interface SSPollOption { id: string; text: string; votes: string[] }
export interface SSPoll { question: string; options: SSPollOption[]; allowMultiple: boolean; closed: boolean }
export interface SSEvent {
  title: string; description?: string; location?: string;
  startTime: string; endTime?: string | null;
  going: string[]; maybe: string[]; declined: string[];
}

export interface SSMessage {
  _id: string;
  conversationId: string;
  sender: { _id: string; fullName: string; username: string; avatar?: string | null; isBot?: boolean };
  content: string;
  type: 'text' | 'image' | 'file' | 'system' | 'voice' | 'gif' | 'poll' | 'event';
  attachments: SSAttachment[];
  gif?: SSGif | null;
  poll?: SSPoll | null;
  event?: SSEvent | null;
  replyTo?: SSMessage | null;
  reactions: SSReaction[];
  readBy: string[];
  pinnedBy?: string[];
  pinnedAt?: string | null;
  metadata?: {
    source?: string | null;
    dayPulseReportId?: string | null;
    activityType?: 'message_pinned' | 'message_unpinned' | null;
    activityTargetMessageId?: string | null;
  } | null;
  isEdited: boolean;
  isDeleted: boolean;
  createdAt: string;
}

export interface SSTheme {
  accent?: string | null;
  bubble?: string | null;
  wallpaper?: string | null;
  emoji?: string | null;
}

export interface SSLastReaction {
  messageId: string;
  userId: string;
  userName: string;
  emoji: string;
  targetUserId?: string;
  createdAt: string;
}

export interface SSConversation {
  _id: string;
  type: 'direct' | 'group';
  name?: string;
  emoji?: string | null;
  avatar?: string;
  members: Array<{ _id: string; fullName: string; username: string; avatar?: string; role: string; displayNickname?: string }>;
  admins: string[];
  pinnedBy?: string[];
  archivedBy?: string[];
  leftBy?: string[];
  deletedFor?: string[];
  theme?: SSTheme;
  lastMessage?: SSMessage;
  lastMessageAt?: string;
  lastReaction?: SSLastReaction | null;
  unreadCount?: number;
  mentionCount?: number;
  unreadMentionCount?: number;
  notificationPreference?: { type: 'all' | 'main' | 'foryou' | 'none'; muted: boolean; muteUntil?: string | null };
  viewerQuickReactions?: string[];
  createdBy: string;
  spaceId?: string | null;
  grokEnabled?: boolean;
  canToggleGrok?: boolean;
}

export type SSOnlineStatus = 'online' | 'idle' | 'away' | 'busy' | 'offline' | 'do_not_disturb';
export interface SSPresenceEntry {
  onlineStatus: SSOnlineStatus;
  customStatus?: string | null;
  lastDeviceType?: 'mobile' | 'desktop' | null;
}
export interface PresenceMap { [userId: string]: SSPresenceEntry }
export interface TypingMap { [conversationId: string]: Array<{ userId: string; fullName: string }> }
type TypingStartEvent = { conversationId: string; userId: string; fullName: string };
type TypingStopEvent = { conversationId: string; userId: string };

function resolveSupraSpaceSocketUrl(): string {
  const configuredUrl = process.env.NEXT_PUBLIC_API_URL || '';
  if (typeof window === 'undefined') return configuredUrl;

  const host = window.location.hostname;
  const isLocalBrowser = host === 'localhost' || host === '127.0.0.1';
  const configuredIsLocalhost = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/?$/i.test(configuredUrl);

  // When testing from a phone/PWA via LAN IP, "localhost" means the phone,
  // not the dev machine. Keep desktop local behavior, but use the current
  // network host for mobile/LAN testing.
  if (configuredIsLocalhost && !isLocalBrowser) {
    return `${window.location.protocol}//${host}:5000`;
  }

  return configuredUrl || resolveSocketBaseUrl();
}

interface UseSupraSpaceReturn {
  socket: Socket | null;
  isConnected: boolean;
  presence: PresenceMap;
  typing: TypingMap;
  joinConversation: (conversationId: string) => void;
  leaveConversation: (conversationId: string) => void;
  sendTypingStart: (conversationId: string) => void;
  sendTypingStop: (conversationId: string) => void;
  markRead: (conversationId: string) => void;
  markAllRead: () => void;
}

export function useSupraSpaceSocket(token: string | null): UseSupraSpaceReturn {
  const socketRef = React.useRef<Socket | null>(null);
  // A chat can be opened while a phone/PWA is reconnecting.  Keep the read
  // receipt until the authenticated socket is actually available so the
  // optimistic unread badge cannot return after the next refresh.
  const pendingReadConversationIdsRef = React.useRef<Set<string>>(new Set());
  const pendingMarkAllReadRef = React.useRef(false);
  const typingStartLastSentRef = React.useRef<Record<string, number>>({});
  const presenceActivityRef = React.useRef(true);
  // Watchdog per conversationId:userId — self-heals a stuck "is typing..."
  // if a typing:stop is ever missed (crashed tab, dropped packet, etc.),
  // independent of the server-side disconnect cleanup.
  const typingExpiryTimersRef = React.useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const [socketState, setSocketState] = React.useState<Socket | null>(null);
  const [isConnected, setIsConnected] = React.useState(false);
  const [presence, setPresence] = React.useState<PresenceMap>({});
  const [typing, setTyping] = React.useState<TypingMap>({});

  React.useEffect(() => {
    if (!token) return;

    const socket = io(resolveSupraSpaceSocketUrl(), {
      path: '/socket/supraspace',
      auth: { token },
      transports: ['polling', 'websocket'],
      upgrade: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 30000,
      timeout: 20000,
      forceNew: true,
    });

    socketRef.current = socket;
    setSocketState(socket);

    const flushPendingReadReceipts = () => {
      if (!socket.connected) return;
      if (pendingMarkAllReadRef.current) {
        pendingMarkAllReadRef.current = false;
        pendingReadConversationIdsRef.current.clear();
        socket.emit('mark:all:read');
        return;
      }
      const pendingConversationIds = Array.from(pendingReadConversationIdsRef.current);
      pendingReadConversationIdsRef.current.clear();
      pendingConversationIds.forEach(conversationId => {
        socket.emit('mark:read', { conversationId });
      });
    };

    const emitPresenceHeartbeat = (activeOverride?: boolean) => {
      if (!socket.connected) return;
      const isActive = typeof activeOverride === 'boolean' ? activeOverride : presenceActivityRef.current;
      presenceActivityRef.current = false;
      socket.emit('presence:heartbeat', { isActive, deviceType: getDeviceType() });
    };

    socket.on('connect', () => {
      setIsConnected(true);
      setSocketState(socket);
      presenceActivityRef.current = true;
      emitPresenceHeartbeat(true);
      socket.emit('presence:status_request'); // ask for the whole org's real online/away/busy/DND status
      flushPendingReadReceipts();
    });

    socket.on('disconnect', () => {
      setIsConnected(false);
      setTyping({});
      Object.values(typingExpiryTimersRef.current).forEach(clearTimeout);
      typingExpiryTimersRef.current = {};
    });

    socket.on('connect_error', (err) => {
      if (process.env.NODE_ENV !== 'production') console.warn('[SupraSpace] Connection warning:', err.message);
    });

    // Full org roster's real status, seeded on connect (see presenceBridge.ts on the backend —
    // resolved from each CrmUser's linked main-site User account).
    socket.on('presence:status_sync', (entries: Array<{ userId: string; onlineStatus: SSOnlineStatus; customStatus?: string | null; lastDeviceType?: 'mobile' | 'desktop' | null }>) => {
      const next: PresenceMap = {};
      (entries || []).forEach(({ userId, onlineStatus, customStatus, lastDeviceType }) => {
        next[userId] = { onlineStatus, customStatus, lastDeviceType };
      });
      setPresence((previous) => {
        const previousIds = Object.keys(previous);
        const nextIds = Object.keys(next);
        if (previousIds.length === nextIds.length && nextIds.every((userId) => {
          const current = previous[userId];
          const updated = next[userId];
          return current?.onlineStatus === updated.onlineStatus
            && current?.customStatus === updated.customStatus
            && current?.lastDeviceType === updated.lastDeviceType;
        })) return previous;
        return next;
      });
    });

    const applyPresenceUpdate = ({ userId, onlineStatus, customStatus, lastDeviceType }: {
      userId: string; onlineStatus?: SSOnlineStatus; customStatus?: string | null; lastDeviceType?: 'mobile' | 'desktop' | null;
    }) => {
      if (!onlineStatus) return;
      setPresence((prev) => {
        const nextEntry = {
          onlineStatus,
          customStatus: customStatus ?? prev[userId]?.customStatus ?? null,
          lastDeviceType: lastDeviceType ?? prev[userId]?.lastDeviceType ?? null,
        };
        const current = prev[userId];
        if (current?.onlineStatus === nextEntry.onlineStatus
          && current?.customStatus === nextEntry.customStatus
          && current?.lastDeviceType === nextEntry.lastDeviceType) return prev;
        return { ...prev, [userId]: nextEntry };
      });
    };

    // Live relay of the same system-wide presence_update TeamPulse/profile use, translated
    // to this user's CrmUser id server-side.
    socket.on('presence_update', applyPresenceUpdate);

    socket.on('presence:update', ({ userId, status }: { userId: string; status?: SSOnlineStatus }) => {
      if (status !== 'online') return;
      applyPresenceUpdate({ userId, onlineStatus: 'online' });
    });

    const clearTypingWatchdog = (key: string) => {
      const timer = typingExpiryTimersRef.current[key];
      if (timer) {
        clearTimeout(timer);
        delete typingExpiryTimersRef.current[key];
      }
    };

    socket.on('typing:start', ({ conversationId, userId, fullName }: TypingStartEvent) => {
      setTyping((prev) => {
        const existing = prev[conversationId] || [];
        if (existing.find((t) => t.userId === userId)) return prev;
        return { ...prev, [conversationId]: [...existing, { userId, fullName }] };
      });

      const key = `${conversationId}:${userId}`;
      clearTypingWatchdog(key);
      typingExpiryTimersRef.current[key] = setTimeout(() => {
        delete typingExpiryTimersRef.current[key];
        setTyping((prev) => {
          const existing = prev[conversationId] || [];
          const updated = existing.filter((t) => t.userId !== userId);
          if (updated.length === existing.length) return prev;
          if (updated.length) return { ...prev, [conversationId]: updated };
          const next = { ...prev };
          delete next[conversationId];
          return next;
        });
      }, 6000);
    });

    socket.on('typing:stop', ({ conversationId, userId }: TypingStopEvent) => {
      clearTypingWatchdog(`${conversationId}:${userId}`);
      setTyping((prev) => {
        const existing = prev[conversationId] || [];
        const updated = existing.filter((t) => t.userId !== userId);
        if (updated.length === existing.length) return prev;
        if (updated.length) return { ...prev, [conversationId]: updated };
        const next = { ...prev };
        delete next[conversationId];
        return next;
      });
    });

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        presenceActivityRef.current = true;
        if (!socket.connected) {
          socket.connect();
        } else {
          emitPresenceHeartbeat(true);
          socket.emit('presence:status_request');
        }
      }
    };
    const presenceHeartbeatInterval = window.setInterval(() => emitPresenceHeartbeat(), 30000);
    const onActivity = () => {
      presenceActivityRef.current = true;
    };
    const presenceActivityEvents = ['mousemove', 'mousedown', 'keydown', 'touchstart', 'scroll', 'click'] as const;
    presenceActivityEvents.forEach((eventName) => document.addEventListener(eventName, onActivity, { passive: true }));
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      clearInterval(presenceHeartbeatInterval);
      presenceActivityEvents.forEach((eventName) => document.removeEventListener(eventName, onActivity));
      document.removeEventListener('visibilitychange', onVisibilityChange);
      socket.removeAllListeners();
      socket.disconnect();
      socketRef.current = null;
      typingStartLastSentRef.current = {};
      setPresence({});
      setTyping({});
      setSocketState(null);
      setIsConnected(false);
      Object.values(typingExpiryTimersRef.current).forEach(clearTimeout);
      typingExpiryTimersRef.current = {};
    };
  }, [token]);

  const joinConversation = React.useCallback((conversationId: string) => {
    socketRef.current?.emit('join:conversation', { conversationId });
  }, []);
  const leaveConversation = React.useCallback((conversationId: string) => {
    socketRef.current?.emit('leave:conversation', { conversationId });
  }, []);
  const sendTypingStart = React.useCallback((conversationId: string) => {
    const socket = socketRef.current;
    if (!socket?.connected) return;
    const now = Date.now();
    const lastSentAt = typingStartLastSentRef.current[conversationId] || 0;
    if (now - lastSentAt < 1200) return;
    typingStartLastSentRef.current[conversationId] = now;
    socket.emit('typing:start', { conversationId });
  }, []);
  const sendTypingStop = React.useCallback((conversationId: string) => {
    delete typingStartLastSentRef.current[conversationId];
    const socket = socketRef.current;
    if (socket?.connected) socket.emit('typing:stop', { conversationId });
  }, []);
  const markRead = React.useCallback((conversationId: string) => {
    if (!conversationId) return;
    const socket = socketRef.current;
    if (!socket?.connected) {
      pendingReadConversationIdsRef.current.add(conversationId);
      return;
    }
    socket.emit('mark:read', { conversationId });
  }, []);
  const markAllRead = React.useCallback(() => {
    const socket = socketRef.current;
    if (!socket?.connected) {
      pendingMarkAllReadRef.current = true;
      pendingReadConversationIdsRef.current.clear();
      return;
    }
    socket.emit('mark:all:read');
  }, []);

  return React.useMemo(() => ({ socket: socketState, isConnected, presence, typing, joinConversation, leaveConversation, sendTypingStart, sendTypingStop, markRead, markAllRead }), [socketState, isConnected, presence, typing, joinConversation, leaveConversation, sendTypingStart, sendTypingStop, markRead, markAllRead]);
}
