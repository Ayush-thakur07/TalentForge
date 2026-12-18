
/* eslint-disable react-refresh/only-export-components */

import { createContext, useContext, useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import { useUser } from './UserContext';
import { subscribeUserConnections } from '../services/firebaseConnectionsService';
import { subscribeToFirestoreMessages } from '../services/messagesService';

const NotificationContext = createContext();
const STORAGE_PREFIX = 'talentforge_notifications_v1';

function getUserKey(user) {
    return user?.uid || user?.id || user?.email || 'guest';
}

function normalizeNotifications(value) {
    if (!Array.isArray(value)) return [];

    return value.map((notification) =>
        notification.id === 'n1' && !notification.applicationId
            ? {
                  ...notification,
                  applicationId: 'app_001',
                  actionUrl: undefined,
              }
            : notification
    );
}

function readNotifications(storageKey) {
    try {
        const saved = localStorage.getItem(storageKey);
        return saved ? normalizeNotifications(JSON.parse(saved)) : [];
    } catch (error) {
        console.error('Failed to read notifications from localStorage:', error);
        return [];
    }
}

function createPostNotification(post) {
    const authorName =
        post.author?.name ||
        post.author?.fullName ||
        post.authorName ||
        'A TalentForge student';

    return {
        id: `post_${post.id}`,
        type: 'posts',
        category: 'posts',
        title: 'New community post',
        message: `${authorName} shared a post with the community.`,
        postId: post.id,
        read: false,
        createdAt: post.createdAt || new Date().toISOString(),
        actionUrl: '/dashboard',
    };
}

function NotificationStore({ storageKey, currentUser, children }) {
    const [notifications, setNotifications] = useState(() =>
        readNotifications(storageKey)
    );

    const posts = useSelector((state) => state.posts.items);
    const postStatus = useSelector((state) => state.posts.status);

    // Persist notifications for this user.
    useEffect(() => {
        try {
            localStorage.setItem(storageKey, JSON.stringify(notifications));
        } catch (error) {
            console.error('Failed to save notifications:', error);
        }
    }, [notifications, storageKey]);

    // Generate notifications for newly detected community posts.
    useEffect(() => {
        if (postStatus !== 'succeeded' || !currentUser?.uid) return;

        const seenPostsKey =
            `${STORAGE_PREFIX}_seen_posts_${getUserKey(currentUser)}`;

        const currentPostIds = posts
            .map((post) => post.id)
            .filter(Boolean);

        try {
            const savedIds = localStorage.getItem(seenPostsKey);

            // First successful load: record existing posts without flooding notifications.
            if (savedIds === null) {
                localStorage.setItem(
                    seenPostsKey,
                    JSON.stringify(currentPostIds)
                );
                return;
            }

            const parsedIds = JSON.parse(savedIds);

            if (!Array.isArray(parsedIds)) {
                localStorage.setItem(
                    seenPostsKey,
                    JSON.stringify(currentPostIds)
                );
                return;
            }

            const seenIds = new Set(parsedIds);

            const newPosts = posts.filter((post) => {
                if (!post.id || seenIds.has(post.id)) return false;

                const authorId =
                    post.author?.uid ||
                    post.author?.id ||
                    post.authorId ||
                    post.userId;

                const authorEmail =
                    post.author?.email ||
                    post.authorEmail;

                // Never notify users about their own posts.
                if (authorId && authorId === currentUser.uid) return false;

                if (
                    authorEmail &&
                    currentUser.email &&
                    authorEmail.toLowerCase() === currentUser.email.toLowerCase()
                ) {
                    return false;
                }

                return true;
            });

            // Record all current IDs, including the user's own posts.
            const updatedIds = new Set([...seenIds, ...currentPostIds]);

            localStorage.setItem(
                seenPostsKey,
                JSON.stringify([...updatedIds])
            );

            if (newPosts.length > 0) {
    const additions = newPosts
        .map(createPostNotification);

    // Defer the state update until after the effect finishes.
    queueMicrotask(() => {
        setNotifications((previous) => {
            const existingIds = new Set(
                previous.map((item) => item.id)
            );

            const uniqueAdditions = additions.filter(
                (item) => !existingIds.has(item.id)
            );

            return uniqueAdditions.length > 0
                ? [...uniqueAdditions, ...previous]
                : previous;
        });
    });
}
        } catch (error) {
            console.error('Failed to process post notifications:', error);
        }
    }, [posts, postStatus, currentUser]);

    // Real-time connection request & acceptance notifications from Firebase.
    useEffect(() => {
        if (!currentUser?.uid) return undefined;
        const seenKey = `${STORAGE_PREFIX}_seen_connections_${getUserKey(currentUser)}`;

        const readSeen = () => {
            try {
                const raw = localStorage.getItem(seenKey);
                const parsed = raw ? JSON.parse(raw) : null;
                return Array.isArray(parsed) ? new Set(parsed) : null;
            } catch {
                return null;
            }
        };

        const unsubscribe = subscribeUserConnections(
            currentUser.uid,
            (state) => {
                const incomingIds = state.incomingRequests.map((req) => `conn_req_${req.id}`);
                const acceptedIds = state.activeConnections.map((conn) => `conn_acc_${conn.connectionId || conn.id}`);
                const allEventIds = [...incomingIds, ...acceptedIds];

                let seenSet = readSeen();
                if (seenSet === null) {
                    // Record existing accepted connections on first load; still notify for pending incoming invites.
                    seenSet = new Set(acceptedIds);
                    try {
                        localStorage.setItem(seenKey, JSON.stringify([...seenSet]));
                    } catch {
                        // Ignore storage quota errors
                    }
                }

                const additions = [];
                state.incomingRequests.forEach((req) => {
                    const eventId = `conn_req_${req.id}`;
                    if (!seenSet.has(eventId)) {
                        seenSet.add(eventId);
                        additions.push({
                            id: eventId,
                            type: 'connections',
                            category: 'connections',
                            title: 'New Connection Request',
                            message: `${req.student?.name || 'A student'} sent you a connection request.`,
                            read: false,
                            createdAt: req.timestamp || new Date().toISOString(),
                            actionUrl: '/connections',
                        });
                    }
                });

                state.activeConnections.forEach((conn) => {
                    const eventId = `conn_acc_${conn.connectionId || conn.id}`;
                    if (!seenSet.has(eventId)) {
                        seenSet.add(eventId);
                        additions.push({
                            id: eventId,
                            type: 'connections',
                            category: 'connections',
                            title: 'Connection Accepted',
                            message: `You are now connected with ${conn.name || 'a student'}. You can message each other!`,
                            read: false,
                            createdAt: conn.connectedAt || new Date().toISOString(),
                            actionUrl: `/messages?user=${encodeURIComponent(conn.id)}`,
                        });
                    }
                });

                try {
                    localStorage.setItem(seenKey, JSON.stringify([...seenSet, ...allEventIds]));
                } catch {
                    // Ignore storage quota errors
                }

                if (additions.length > 0) {
                    setNotifications((previous) => {
                        const existingIds = new Set(previous.map((item) => item.id));
                        const unique = additions.filter((item) => !existingIds.has(item.id));
                        return unique.length > 0 ? [...unique, ...previous] : previous;
                    });
                }
            },
            (error) => {
                console.error('Connection notification listener error:', error);
            },
        );

        return unsubscribe;
    }, [currentUser]);

    // Real-time incoming message notifications from Firebase.
    useEffect(() => {
        const accountStatus = String(currentUser?.status || currentUser?.accountStatus || '').toUpperCase();
        const canListen = Boolean(
            currentUser?.uid
            && currentUser?.emailVerified === true
            && ['ACTIVE', 'APPROVED'].includes(accountStatus),
        );
        if (!canListen) return undefined;

        const seenKey = `${STORAGE_PREFIX}_seen_messages_${getUserKey(currentUser)}`;
        const readSeen = () => {
            try {
                const raw = localStorage.getItem(seenKey);
                const parsed = raw ? JSON.parse(raw) : null;
                return Array.isArray(parsed) ? new Set(parsed) : null;
            } catch {
                return null;
            }
        };

        const unsubscribe = subscribeToFirestoreMessages(
            (firestoreList) => {
                if (!Array.isArray(firestoreList)) return;
                const incoming = firestoreList.filter(
                    (msg) => msg.id && msg.senderId && msg.senderId !== currentUser.uid,
                );
                if (incoming.length === 0) return;

                let seenSet = readSeen();
                if (seenSet === null) {
                    // Initial load: record existing message IDs without flooding notifications.
                    seenSet = new Set(incoming.map((msg) => msg.id));
                    try {
                        localStorage.setItem(seenKey, JSON.stringify([...seenSet]));
                    } catch {
                        // Ignore storage quota errors
                    }
                    return;
                }

                const newMessages = incoming.filter((msg) => !seenSet.has(msg.id));
                if (newMessages.length === 0) return;

                newMessages.forEach((msg) => seenSet.add(msg.id));
                try {
                    localStorage.setItem(seenKey, JSON.stringify([...seenSet]));
                } catch {
                    // Ignore storage quota errors
                }

                const additions = newMessages.map((msg) => ({
                    id: `msg_notif_${msg.id}`,
                    type: 'messages',
                    category: 'messages',
                    title: `New message from ${msg.senderName || 'Student'}`,
                    message: String(msg.text || '').slice(0, 120),
                    read: false,
                    createdAt: msg.timestamp || new Date().toISOString(),
                    actionUrl: `/messages?user=${encodeURIComponent(msg.senderId)}`,
                }));

                setNotifications((previous) => {
                    const existingIds = new Set(previous.map((item) => item.id));
                    const unique = additions.filter((item) => !existingIds.has(item.id));
                    return unique.length > 0 ? [...unique, ...previous] : previous;
                });
            },
            (error) => {
                console.error('Message notification listener error:', error);
            },
        );

        return unsubscribe;
    }, [currentUser]);

    const unreadCount = notifications.filter(
        (notification) => !notification.read
    ).length;

    const markAsRead = (id) => {
        setNotifications((previous) =>
            previous.map((item) =>
                item.id === id ? { ...item, read: true } : item
            )
        );
    };

    const toggleReadStatus = (id) => {
        setNotifications((previous) =>
            previous.map((item) =>
                item.id === id ? { ...item, read: !item.read } : item
            )
        );
    };

    const markAllAsRead = () => {
        setNotifications((previous) =>
            previous.map((item) => ({ ...item, read: true }))
        );
    };

    const deleteNotification = (id) => {
        setNotifications((previous) =>
            previous.filter((item) => item.id !== id)
        );
    };

    const clearReadNotifications = () => {
        setNotifications((previous) =>
            previous.filter((item) => !item.read)
        );
    };

    const resetNotifications = () => {
        setNotifications([]);
    };

    const addNotification = (notification) => {
        setNotifications((previous) =>
            previous.some((item) => item.id === notification.id)
                ? previous
                : [notification, ...previous]
        );
    };

    return (
        <NotificationContext.Provider
            value={{
                notifications,
                unreadCount,
                markAsRead,
                toggleReadStatus,
                markAllAsRead,
                deleteNotification,
                clearReadNotifications,
                resetNotifications,
                addNotification,
            }}
        >
            {children}
        </NotificationContext.Provider>
    );
}

export function NotificationProvider({ children }) {
    const { currentUser } = useUser();
    const userKey = getUserKey(currentUser);

    return (
        <NotificationStore
            key={userKey}
            storageKey={`${STORAGE_PREFIX}_${userKey}`}
            currentUser={currentUser}
        >
            {children}
        </NotificationStore>
    );
}

export function useNotifications() {
    const context = useContext(NotificationContext);

    if (!context) {
        throw new Error(
            'useNotifications must be used within a NotificationProvider'
        );
    }

    return context;
}

export default NotificationContext;
