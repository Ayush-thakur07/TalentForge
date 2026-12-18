/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, useEffect, useState, useCallback, useMemo } from 'react';
import { useUser } from './UserContext';
import { sendFirestoreMessage, subscribeToFirestoreMessages } from '../services/messagesService';

const MessageContext = createContext();
const READ_STORAGE_PREFIX = 'talentforge_read_messages_v1';

function getUserKey(user) {
    return user?.uid || user?.id || user?.email || 'guest';
}

function readIdSet(storageKey) {
    try {
        const saved = localStorage.getItem(storageKey);
        const parsed = saved ? JSON.parse(saved) : [];
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
}

function peerIdForMessage(msg, myId) {
    if (!msg) return '';
    if (msg.senderId === myId) return msg.recipientId || msg.conversationId || '';
    if (msg.recipientId === myId) return msg.senderId || msg.conversationId || '';
    return msg.conversationId || '';
}

function MessageStore({ readStorageKey, currentUser, children }) {
    const myId = currentUser?.uid || currentUser?.id || '';
    const accountStatus = String(currentUser?.status || currentUser?.accountStatus || '').toUpperCase();
    const canSubscribeToMessages = Boolean(
        currentUser?.uid
        && currentUser?.emailVerified === true
        && ['ACTIVE', 'APPROVED'].includes(accountStatus),
    );

    const [firestoreMessages, setFirestoreMessages] = useState([]);
    const [readMessageIds, setReadMessageIds] = useState(() => readIdSet(readStorageKey));
    const [hiddenConversations, setHiddenConversations] = useState(() => new Set());

    useEffect(() => {
        try {
            localStorage.setItem(readStorageKey, JSON.stringify(readMessageIds));
        } catch (error) {
            console.error('Failed to save read message IDs:', error);
        }
    }, [readMessageIds, readStorageKey]);

    useEffect(() => {
        if (!canSubscribeToMessages) return undefined;

        const unsubscribe = subscribeToFirestoreMessages((firestoreList) => {
            if (!Array.isArray(firestoreList)) return;
            setFirestoreMessages(firestoreList);
        });

        return () => {
            if (typeof unsubscribe === 'function') {
                unsubscribe();
            }
        };
    }, [canSubscribeToMessages]);

    const readIdSetMemo = useMemo(() => new Set(readMessageIds), [readMessageIds]);

    const messages = useMemo(() => {
        return firestoreMessages
            .map((msg) => {
                const peerId = peerIdForMessage(msg, myId);
                const isMine = msg.senderId === myId;
                return {
                    ...msg,
                    conversationId: peerId,
                    read: isMine || readIdSetMemo.has(msg.id),
                };
            })
            .filter((msg) => msg.conversationId && !hiddenConversations.has(msg.conversationId));
    }, [firestoreMessages, myId, readIdSetMemo, hiddenConversations]);

    const unreadCount = useMemo(() => {
        return messages.filter((m) => !m.read && m.senderId !== myId).length;
    }, [messages, myId]);

    const markAllAsRead = useCallback(() => {
        setReadMessageIds((previous) => {
            const next = new Set(previous);
            firestoreMessages.forEach((m) => {
                if (m.id) next.add(m.id);
            });
            return Array.from(next);
        });
    }, [firestoreMessages]);

    const markConversationAsRead = useCallback((conversationId) => {
        if (!conversationId) return;
        setReadMessageIds((previous) => {
            const next = new Set(previous);
            let changed = false;
            firestoreMessages.forEach((m) => {
                if (peerIdForMessage(m, myId) === conversationId && m.id && !next.has(m.id)) {
                    next.add(m.id);
                    changed = true;
                }
            });
            return changed ? Array.from(next) : previous;
        });
    }, [firestoreMessages, myId]);

    const clearConversation = useCallback((conversationId) => {
        if (!conversationId) return;
        setHiddenConversations((previous) => {
            const next = new Set(previous);
            next.add(conversationId);
            return next;
        });
    }, []);

    const sendMessage = useCallback(
        async (newMessage) => {
            const recipientId = newMessage.recipientId || newMessage.conversationId || '';
            if (!recipientId || !myId) return null;

            const entry = {
                id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
                conversationId: recipientId,
                senderId: myId,
                senderName: currentUser?.name || currentUser?.displayName || 'You',
                senderAvatar: currentUser?.avatar || currentUser?.photoURL || '',
                recipientId,
                recipientName: newMessage.recipientName || '',
                recipientAvatar: newMessage.recipientAvatar || '',
                text: newMessage.text || newMessage.content || '',
                timestamp: new Date().toISOString(),
                read: true
            };

            setHiddenConversations((previous) => {
                if (!previous.has(recipientId)) return previous;
                const next = new Set(previous);
                next.delete(recipientId);
                return next;
            });

            setFirestoreMessages((previous) => [...previous, entry]);

            const result = await sendFirestoreMessage({
                conversationId: recipientId,
                recipientId: entry.recipientId,
                recipientName: entry.recipientName,
                recipientAvatar: entry.recipientAvatar,
                text: entry.text,
                senderAvatar: entry.senderAvatar,
                senderName: entry.senderName
            });

            if (result?.success && result.id) {
                setFirestoreMessages((previous) => {
                    const alreadyHasReal = previous.some((item) => item.id === result.id);
                    if (alreadyHasReal) {
                        return previous.filter((item) => item.id !== entry.id);
                    }
                    return previous.map((item) => (item.id === entry.id ? { ...item, id: result.id } : item));
                });
            }

            return entry;
        },
        [currentUser, myId]
    );

    return (
        <MessageContext.Provider
            value={{
                messages,
                unreadCount,
                markAllAsRead,
                markConversationAsRead,
                clearConversation,
                sendMessage
            }}
        >
            {children}
        </MessageContext.Provider>
    );
}

export function MessageProvider({ children }) {
    const { currentUser } = useUser();
    const userKey = getUserKey(currentUser);
    return (
        <MessageStore key={userKey} readStorageKey={`${READ_STORAGE_PREFIX}_${userKey}`} currentUser={currentUser}>
            {children}
        </MessageStore>
    );
}

export function useMessages() {
    const context = useContext(MessageContext);
    if (!context) throw new Error('useMessages must be used within a MessageProvider');
    return context;
}
