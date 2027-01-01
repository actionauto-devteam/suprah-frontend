'use client';

import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { Notification } from '@/types/notification';
import { useAuth } from "@/providers/AuthProvider";
import type { Socket } from 'socket.io-client';
import { initializeSocket, onSocketChange } from '@/lib/socket.client';
import { dismissDeviceNotifications } from '@/lib/web-push-subscription';
import { playShiftAlertSound, playPingSound } from '@/lib/notification-sound';
import { resolveNotificationCategory } from '@/components/notifications/notification-utils';
import { createNotificationRefreshController, rememberNotificationId } from '@/lib/notification-refresh';
import { fetchWithLatestStoredTokenRetry } from '@/lib/notification-auth-retry';
import { readPersistedAccessToken, readWindowAccessToken } from '@/lib/auth-session';

interface FetchNotificationsOptions {
    limit?: number;
    skip?: number;
    isRead?: boolean;
}

interface NotificationContextType {
    notifications: Notification[];
    unreadCount: number;
    /** Unread CRM-category notifications (the CRM badge counts these). */
    unreadCrmCount: number;
    totalCount: number;
    isLoading: boolean;
    error: string | null;
    fetchNotifications: (options?: FetchNotificationsOptions) => Promise<void>;
    markAsRead: (id: string) => Promise<void>;
    markAllAsRead: () => Promise<void>;
    deleteNotification: (id: string) => Promise<void>;
    deleteAllRead: () => Promise<void>;
}

const NotificationContext = createContext<NotificationContextType | undefined>(undefined);

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';
const POLL_INTERVAL = 20000;
const MAX_BACKOFF = 300000;
const DEFAULT_FETCH_OPTIONS: FetchNotificationsOptions = { limit: 50, skip: 0 };

export function NotificationProvider({ children }: { children: React.ReactNode }) {
    const [notifications, setNotifications] = useState<Notification[]>([]);
    const [unreadCount, setUnreadCount] = useState(0);
    const [unreadCrmCount, setUnreadCrmCount] = useState(0);
    const [totalCount, setTotalCount] = useState(0);
    // Timed refreshes, live events and the drawer (which loads every
    // notification) can overlap. Only the newest request may apply its result,
    // otherwise the list and counts flip between an older and a newer answer.
    const fetchSeqRef = useRef(0);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const seenIdsRef = useRef(new Set<string>());
    const backoffRef = useRef(POLL_INTERVAL);
    const fetchRef = useRef<((options?: FetchNotificationsOptions) => Promise<void>) | undefined>(undefined);
    const activeFetchOptionsRef = useRef<FetchNotificationsOptions>(DEFAULT_FETCH_OPTIONS);
    const { getToken, isLoaded, isSignedIn, userId, orgId } = useAuth();
    const accountRef = useRef({ userId, orgId });
    const userIdRef = useRef<string | null>(userId);

    useEffect(() => {
        userIdRef.current = userId;
    }, [userId]);

    const fetchNotifications = useCallback(async (options?: FetchNotificationsOptions) => {
        const nextOptions: FetchNotificationsOptions = { ...activeFetchOptionsRef.current };

        if (options?.limit !== undefined) nextOptions.limit = options.limit;
        if (options?.skip !== undefined) nextOptions.skip = options.skip;
        if (options?.isRead !== undefined) nextOptions.isRead = options.isRead;

        activeFetchOptionsRef.current = nextOptions;
        const seq = ++fetchSeqRef.current;

        if (!isSignedIn) {
            setNotifications([]);
            setUnreadCount(0);
            setUnreadCrmCount(0);
            setTotalCount(0);
            setIsLoading(false);
            return;
        }

        try {
            const token = await getToken();
            if (seq !== fetchSeqRef.current) return;
            if (!token) {
                setNotifications([]);
                setUnreadCount(0);
                setUnreadCrmCount(0);
                setTotalCount(0);
                setIsLoading(false);
                return;
            }

            const params = new URLSearchParams();
            if (nextOptions.limit !== undefined) params.set('limit', String(nextOptions.limit));
            if (nextOptions.skip !== undefined && nextOptions.skip > 0) params.set('skip', String(nextOptions.skip));
            if (nextOptions.isRead !== undefined) params.set('isRead', String(nextOptions.isRead));

            const endpoint = params.toString()
                ? `${API_URL}/api/notifications?${params.toString()}`
                : `${API_URL}/api/notifications`;

            const res = await fetchWithLatestStoredTokenRetry({
                initialToken: token,
                readLatestToken: () => readWindowAccessToken() || readPersistedAccessToken(),
                fetchOnce: (bearer) => fetch(endpoint, {
                    headers: {
                        'Content-Type': 'application/json',
                        Authorization: `Bearer ${bearer}`,
                    },
                }),
            });

            if (seq !== fetchSeqRef.current) return;
            if (res.ok) {
                const data = await res.json();
                if (seq !== fetchSeqRef.current) return;
                const payload = data?.data ?? {};
                const nextNotifications = Array.isArray(payload.notifications) ? payload.notifications : [];
                nextNotifications.slice(0, 1000).forEach((notice: Notification) => rememberNotificationId(seenIdsRef.current, notice._id));
                const nextUnreadCount = typeof payload.unreadCount === 'number'
                    ? payload.unreadCount
                    : nextNotifications.filter((n: Notification) => !n.isRead).length;
                const nextTotalCount = typeof payload.total === 'number'
                    ? payload.total
                    : nextNotifications.length;

                const nextUnreadCrmCount = typeof payload.unreadCrmCount === 'number'
                    ? payload.unreadCrmCount
                    : nextNotifications.filter((n: Notification) => !n.isRead && resolveNotificationCategory(n) === 'crm').length;

                setNotifications(nextNotifications);
                setUnreadCount(nextUnreadCount);
                setUnreadCrmCount(nextUnreadCrmCount);
                setTotalCount(nextTotalCount);
                setError(null);
                backoffRef.current = POLL_INTERVAL;
            } else if (res.status === 401) {
                setError(null);
            } else if (res.status === 404) {
                setNotifications([]);
                setUnreadCount(0);
                setUnreadCrmCount(0);
                setTotalCount(0);
                setError(null);
            } else {
                throw new Error(`HTTP ${res.status}`);
            }
        } catch {
            if (seq !== fetchSeqRef.current) return;
            setError('Failed to load notifications');
            backoffRef.current = Math.min(backoffRef.current * 2, MAX_BACKOFF);
        } finally {
            if (seq === fetchSeqRef.current) setIsLoading(false);
        }
    }, [getToken, isSignedIn]);

    fetchRef.current = fetchNotifications;

    const markAsRead = useCallback(async (id: string) => {
        const target = notifications.find(n => n._id === id);
        if (!target || target.isRead) return;

        setNotifications(prev => prev.map(n => n._id === id ? { ...n, isRead: true } : n));
        setUnreadCount(prev => Math.max(0, prev - 1));
        if (resolveNotificationCategory(target) === 'crm') setUnreadCrmCount(prev => Math.max(0, prev - 1));

        try {
            const token = await getToken();
            const res = await fetch(`${API_URL}/api/notifications/${id}/read`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
            });
            if (!res.ok) throw new Error();
        } catch {
            fetchRef.current?.();
        }
    }, [notifications, getToken]);

    const markAllAsRead = useCallback(async () => {
        const snapshot = [...notifications];
        const prevCount = unreadCount;
        const prevCrmCount = unreadCrmCount;
        setNotifications(prev => prev.map(n => ({ ...n, isRead: true })));
        setUnreadCount(0);
        setUnreadCrmCount(0);

        try {
            const token = await getToken();
            const res = await fetch(`${API_URL}/api/notifications/read-all`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
            });
            if (!res.ok) throw new Error();
        } catch {
            setNotifications(snapshot);
            setUnreadCount(prevCount);
            setUnreadCrmCount(prevCrmCount);
        }
    }, [notifications, unreadCount, unreadCrmCount, getToken]);

    const deleteNotification = useCallback(async (id: string) => {
        const target = notifications.find(n => n._id === id);
        if (!target) return;

        const snapshot = [...notifications];
        const prevCount = unreadCount;
        const prevTotal = totalCount;
        const prevCrmCount = unreadCrmCount;
        const wasUnread = !target.isRead;
        const wasUnreadCrm = wasUnread && resolveNotificationCategory(target) === 'crm';

        setNotifications(prev => prev.filter(n => n._id !== id));
        if (wasUnread) setUnreadCount(prev => Math.max(0, prev - 1));
        if (wasUnreadCrm) setUnreadCrmCount(prev => Math.max(0, prev - 1));
        setTotalCount(prev => Math.max(0, prev - 1));

        try {
            const token = await getToken();
            const res = await fetch(`${API_URL}/api/notifications/${id}`, {
                method: 'DELETE',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
            });
            if (!res.ok) throw new Error();
        } catch {
            setNotifications(snapshot);
            setUnreadCount(prevCount);
            setUnreadCrmCount(prevCrmCount);
            setTotalCount(prevTotal);
        }
    }, [notifications, unreadCount, unreadCrmCount, totalCount, getToken]);

    const deleteAllRead = useCallback(async () => {
        const snapshot = [...notifications];
        const prevCount = unreadCount;
        const prevTotal = totalCount;
        setNotifications(prev => prev.filter(n => !n.isRead));

        try {
            const token = await getToken();
            const res = await fetch(`${API_URL}/api/notifications/read/all`, {
                method: 'DELETE',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
            });
            if (!res.ok) throw new Error();

            const data = await res.json().catch(() => null);
            const deletedCount = data?.data?.deletedCount;

            if (typeof deletedCount === 'number') {
                setTotalCount(Math.max(0, prevTotal - deletedCount));
            } else {
                const deletedInView = snapshot.length - snapshot.filter(n => !n.isRead).length;
                setTotalCount(Math.max(0, prevTotal - deletedInView));
            }
        } catch {
            setNotifications(snapshot);
            setUnreadCount(prevCount);
            setTotalCount(prevTotal);
        }
    }, [notifications, unreadCount, totalCount, getToken]);

    useEffect(() => {
        const invalidateFetch = () => { ++fetchSeqRef.current; };
        invalidateFetch();
        seenIdsRef.current.clear();
        if (accountRef.current.userId !== userId || accountRef.current.orgId !== orgId) {
            accountRef.current = { userId, orgId };
            setNotifications([]);
            setUnreadCount(0);
            setUnreadCrmCount(0);
            setTotalCount(0);
            setError(null);
            backoffRef.current = POLL_INTERVAL;
        }
        if (!isLoaded || !isSignedIn) {
            setNotifications([]);
            setUnreadCount(0);
            setUnreadCrmCount(0);
            setTotalCount(0);
            activeFetchOptionsRef.current = DEFAULT_FETCH_OPTIONS;
            setIsLoading(false);
            return;
        }

        activeFetchOptionsRef.current = DEFAULT_FETCH_OPTIONS;
        const refreshController = createNotificationRefreshController({
            refresh: async () => { await fetchRef.current?.(); },
            getDelay: () => backoffRef.current,
            isVisible: () => !document.hidden,
        });

        const onVisibilityChange = () => {
            if (document.hidden) {
                refreshController.pause();
            } else {
                refreshController.resume();
            }
        };

        refreshController.resume();
        document.addEventListener('visibilitychange', onVisibilityChange);

        const cleanups: Array<() => void> = [];
        let cancelled = false;

        const attachSocketListeners = async () => {
            const token = await getToken();
            if (!token || cancelled) return;
            const socket = initializeSocket(token);

            const isForAnotherAccount = (notification: Notification) => Boolean(
                userIdRef.current
                && notification.userId
                && String(notification.userId) !== String(userIdRef.current),
            );

            const onNew = (notification: Notification) => {
                if (isForAnotherAccount(notification)) return;
                if (!rememberNotificationId(seenIdsRef.current, notification._id)) return;
                ++fetchSeqRef.current;
                setNotifications(prev => {
                    if (prev.some(n => n._id === notification._id)) return prev;
                    return [notification, ...prev];
                });
                if (notification.type === 'driver_dispatch_alert') {
                    // Schema-v2 Dispatch Alerts distinguish a short attention
                    // ping from an urgent warning. Legacy alerts do not carry
                    // soundProfile, so keep their historical warning sound.
                    const soundProfile = notification.metadata?.soundProfile;
                    const isVisible = typeof document === 'undefined' || document.visibilityState === 'visible';
                    if (isVisible && soundProfile === 'attention') {
                        playPingSound(notification.metadata?.soundFile);
                    } else if (isVisible && (soundProfile === 'urgent' || !soundProfile)) {
                        playShiftAlertSound(notification.metadata?.soundFile);
                    }
                } else if (notification.type === 'driver_dispatch_message') {
                    // Messenger-style chat cue while Suprah is already visible.
                    // The service worker/OS owns background and lock-screen sound.
                    const isVisible =
                        typeof document === 'undefined' ||
                        document.visibilityState === 'visible';
                    if (isVisible) {
                        playPingSound(notification.metadata?.soundFile);
                    }
                } else if (notification.type === 'ping') {
                    playPingSound();
                }
                refreshController.request();
            };

            const onRead = ({ notificationId }: { notificationId: string }) => {
                ++fetchSeqRef.current;
                setNotifications(prev =>
                    prev.map(n => n._id === notificationId ? { ...n, isRead: true } : n)
                );
                refreshController.request();
            };

            const onReadAll = () => {
                ++fetchSeqRef.current;
                setNotifications(prev => prev.map(n => ({ ...n, isRead: true })));
                setUnreadCount(0);
                setUnreadCrmCount(0);
                refreshController.request();
            };

            const onUpdated = (notification: Notification) => {
                if (isForAnotherAccount(notification)) return;
                ++fetchSeqRef.current;
                setNotifications(prev => {
                    const exists = prev.some(n => n._id === notification._id);
                    return exists
                        ? prev.map(n => n._id === notification._id ? notification : n)
                        : [notification, ...prev];
                });
                refreshController.request();
            };

            const onDeleted = ({ notificationId }: { notificationId: string }) => {
                ++fetchSeqRef.current;
                setNotifications(prev => prev.filter(notice => notice._id !== notificationId));
                refreshController.request();
            };
            const onDeleteAllRead = () => {
                ++fetchSeqRef.current;
                setNotifications(prev => prev.filter(notice => !notice.isRead));
                refreshController.request();
            };
            const onConnect = () => refreshController.request();
            let boundSocket: Socket | null = null;
            const unbind = () => {
                if (!boundSocket) return;
                boundSocket.off('notification:new', onNew);
                boundSocket.off('notification:read', onRead);
                boundSocket.off('notification:readAll', onReadAll);
                boundSocket.off('notification:updated', onUpdated);
                boundSocket.off('notification:deleted', onDeleted);
                boundSocket.off('notification:deleteAllRead', onDeleteAllRead);
                boundSocket.off('notification:dismiss', dismissDeviceNotifications);
                boundSocket.off('connect', onConnect);
                boundSocket = null;
            };
            const bind = (next: Socket) => {
                if (boundSocket === next) return;
                unbind();
                next.on('notification:new', onNew);
                next.on('notification:read', onRead);
                next.on('notification:readAll', onReadAll);
                next.on('notification:updated', onUpdated);
                next.on('notification:deleted', onDeleted);
                next.on('notification:deleteAllRead', onDeleteAllRead);
                next.on('notification:dismiss', dismissDeviceNotifications);
                next.on('connect', onConnect);
                boundSocket = next;
            };

            bind(socket);
            const stopWatching = onSocketChange(next => {
                bind(next);
                refreshController.request();
            });

            cleanups.push(stopWatching, unbind);
        };

        attachSocketListeners().catch(() => {});

        return () => {
            cancelled = true;
            invalidateFetch();
            refreshController.dispose();
            document.removeEventListener('visibilitychange', onVisibilityChange);
            cleanups.forEach(fn => fn());
        };
    }, [fetchNotifications, getToken, isLoaded, isSignedIn, userId, orgId]);

    // Support for App Badge API (PWA)
    useEffect(() => {
        if (typeof navigator !== 'undefined' && 'setAppBadge' in navigator) {
            const badges = navigator as Navigator & { setAppBadge(count: number): Promise<void>; clearAppBadge(): Promise<void> };
            try {
                if (unreadCount > 0) {
                    badges.setAppBadge(unreadCount).catch((err: unknown) =>
                        console.error('[BadgeAPI] Error setting badge:', err)
                    );
                } else {
                    badges.clearAppBadge().catch((err: unknown) =>
                        console.error('[BadgeAPI] Error clearing badge:', err)
                    );
                }
            } catch (error) {
                console.error('[BadgeAPI] Fatal error:', error);
            }
        }
    }, [unreadCount]);

    return (
        <NotificationContext.Provider
            value={{
                notifications,
                unreadCount,
                unreadCrmCount,
                totalCount,
                isLoading,
                error,
                fetchNotifications,
                markAsRead,
                markAllAsRead,
                deleteNotification,
                deleteAllRead,
            }}
        >
            {children}
        </NotificationContext.Provider>
    );
}

export function useNotifications() {
    const context = useContext(NotificationContext);
    if (!context) throw new Error('useNotifications must be used within NotificationProvider');
    return context;
}
