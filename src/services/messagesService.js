import {
    collection,
    addDoc,
    onSnapshot,
    query,
    serverTimestamp,
    where
} from "firebase/firestore";
import { db, auth } from "../config/firebase";

const MESSAGES_COLLECTION_NAME = "messages";

/**
 * Sends a message document to Firebase Firestore if the user is authenticated.
 * Returns { success, id } on success, or { success: false, error } on failure/offline.
 */
export async function sendFirestoreMessage(messageData) {
    const user = auth.currentUser;
    if (!user || !db) {
        return { success: false, reason: "NOT_AUTHENTICATED" };
    }

    try {
        const messagesCollection = collection(db, MESSAGES_COLLECTION_NAME);
        const docRef = await addDoc(messagesCollection, {
            ...messageData,
            senderId: user.uid,
            senderEmail: user.email || "",
            createdAt: serverTimestamp()
        });
        return { success: true, id: docRef.id };
    } catch (error) {
        console.warn("Firestore message delivery failed (offline or permission):", error?.message || error);
        return { success: false, error: error?.message || error };
    }
}

/**
 * Listens for real-time messages from Firebase Firestore when the user is authenticated.
 * Queries without composite-index orderBy and sorts chronologically in memory.
 */
export function subscribeToFirestoreMessages(onMessages, onError) {
    const user = auth.currentUser;
    if (!user || !db) {
        return () => {};
    }

    try {
        const messagesCollection = collection(db, MESSAGES_COLLECTION_NAME);
        const bySender = query(
            messagesCollection,
            where("senderId", "==", user.uid),
        );
        const byRecipient = query(
            messagesCollection,
            where("recipientId", "==", user.uid),
        );
        const messagesById = new Map();
        const ready = new Set();

        const publish = (sourceKey, snapshot) => {
            ready.add(sourceKey);
            snapshot.forEach((document) => {
                const data = document.data();
                messagesById.set(document.id, {
                    id: document.id,
                    ...data,
                    timestamp: data.createdAt?.toDate
                        ? data.createdAt.toDate().toISOString()
                        : (data.timestamp || new Date().toISOString()),
                });
            });
            if (typeof onMessages === "function") {
                onMessages(
                    Array.from(messagesById.values())
                        .sort((left, right) => left.timestamp.localeCompare(right.timestamp)),
                );
            }
        };

        const handleError = (error) => {
            console.warn("Firestore messages subscription warning:", error?.message || error);
            if (typeof onError === "function") {
                onError(error);
            }
        };

        const unsubscribeSender = onSnapshot(bySender, (snap) => publish("sender", snap), handleError);
        const unsubscribeRecipient = onSnapshot(byRecipient, (snap) => publish("recipient", snap), handleError);

        return () => {
            unsubscribeSender();
            unsubscribeRecipient();
        };
    } catch (error) {
        console.warn("Failed to subscribe to Firestore messages:", error);
        return () => {};
    }
}
