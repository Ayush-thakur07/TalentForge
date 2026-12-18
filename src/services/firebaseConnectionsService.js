import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import { db } from "../config/firebase";
import { getWeekStart } from "./connectionsService";

export const CONNECTIONS_COLLECTION = "connections";

export function connectionDocumentId(uidA, uidB) {
  const first = String(uidA || "").trim();
  const second = String(uidB || "").trim();
  if (!first || !second || first === second) {
    throw new Error("Two distinct user IDs are required to form a connection.");
  }
  return [first, second].sort().join("__");
}

function buildUserSnapshot(user) {
  const uid = String(user?.uid || user?.id || "").trim();
  return {
    id: uid,
    uid,
    name: String(user?.name || user?.fullName || user?.displayName || "Student").trim(),
    role: user?.major ? `${user.major} (${user.year || "Student"})` : "Student Collaborator",
    email: String(user?.email || "").trim(),
    avatar: String(user?.avatar || user?.profileImage || user?.photoURL || "").trim(),
    college: String(user?.college || user?.university || "Campus Member").trim(),
    major: String(user?.major || "Computer Science").trim(),
    year: String(user?.year || "Student").trim(),
    skills: Array.isArray(user?.skills) ? user.skills.slice(0, 20) : [],
    availability: String(user?.availability || "open_to_collaborate").trim(),
  };
}

function toIsoString(timestamp) {
  if (!timestamp) return new Date().toISOString();
  if (typeof timestamp === "string") return timestamp;
  if (typeof timestamp?.toDate === "function") return timestamp.toDate().toISOString();
  if (timestamp instanceof Date) return timestamp.toISOString();
  return new Date().toISOString();
}

export function deriveConnectionState(records, currentUserUid) {
  const activeConnections = [];
  const incomingRequests = [];
  const outgoingRequests = [];
  const statusByUserId = {};
  const currentWeek = getWeekStart();
  let weeklyCount = 0;

  for (const record of records) {
    const isRequester = record.requesterId === currentUserUid;
    const otherUid = isRequester ? record.recipientId : record.requesterId;
    if (!otherUid || otherUid === currentUserUid) continue;
    const otherProfile = isRequester
      ? (record.recipientSnapshot || { id: otherUid, name: "Student" })
      : (record.requesterSnapshot || { id: otherUid, name: "Student" });

    if (isRequester && record.weekStart === currentWeek) {
      weeklyCount += 1;
    }

    if (record.status === "ACCEPTED") {
      statusByUserId[otherUid] = "connected";
      activeConnections.push({
        ...otherProfile,
        id: otherUid,
        uid: otherUid,
        connectionId: record.id,
        connectedAt: toIsoString(record.acceptedAt || record.updatedAt || record.createdAt),
      });
    } else if (record.status === "PENDING") {
      if (isRequester) {
        statusByUserId[otherUid] = "pending_outgoing";
        outgoingRequests.push({
          ...otherProfile,
          id: otherUid,
          uid: otherUid,
          connectionId: record.id,
          weekStart: record.weekStart || "",
          timestamp: toIsoString(record.createdAt),
        });
      } else {
        statusByUserId[otherUid] = "pending_incoming";
        incomingRequests.push({
          id: record.id,
          connectionId: record.id,
          studentId: otherUid,
          student: {
            ...otherProfile,
            id: otherUid,
            uid: otherUid,
          },
          message: record.message || "Would like to connect and collaborate on TalentForge.",
          timestamp: toIsoString(record.createdAt),
        });
      }
    }
  }

  return {
    activeConnections,
    incomingRequests,
    outgoingRequests,
    statusByUserId,
    weeklyCount,
  };
}

export function subscribeUserConnections(currentUserUid, onUpdate, onError) {
  if (!currentUserUid) {
    onUpdate(deriveConnectionState([], ""));
    return () => {};
  }

  const connectionsQuery = query(
    collection(db, CONNECTIONS_COLLECTION),
    where("participantIds", "array-contains", currentUserUid),
  );

  return onSnapshot(
    connectionsQuery,
    (snapshot) => {
      const records = snapshot.docs.map((document) => ({
        id: document.id,
        ...document.data(),
      }));
      onUpdate(deriveConnectionState(records, currentUserUid));
    },
    onError,
  );
}

export async function sendFirebaseConnectionRequest(
  currentUser,
  targetStudent,
  { isPro = false, weeklyCount = 0, message = "" } = {},
) {
  const requesterUid = currentUser?.uid || currentUser?.id;
  const recipientUid = targetStudent?.uid || targetStudent?.id;

  if (!requesterUid || !recipientUid) {
    throw new Error("Both student accounts are required to send a connection request.");
  }
  if (requesterUid === recipientUid) {
    throw new Error("You cannot send a connection request to yourself.");
  }
  if (!isPro && weeklyCount >= 5) {
    return { success: false, reason: "QUOTA_EXCEEDED" };
  }

  const docId = connectionDocumentId(requesterUid, recipientUid);
  const connectionRef = doc(db, CONNECTIONS_COLLECTION, docId);
  const existing = await getDoc(connectionRef);

  if (existing.exists()) {
    const data = existing.data();
    if (data.status === "ACCEPTED") {
      return { success: false, reason: "ALREADY_CONNECTED" };
    }
    return { success: false, reason: "ALREADY_REQUESTED" };
  }

  await setDoc(connectionRef, {
    participantIds: [requesterUid, recipientUid].sort(),
    requesterId: requesterUid,
    recipientId: recipientUid,
    status: "PENDING",
    message: String(message || "").trim().slice(0, 500),
    requesterSnapshot: buildUserSnapshot(currentUser),
    recipientSnapshot: buildUserSnapshot(targetStudent),
    weekStart: getWeekStart(),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  return { success: true, connectionId: docId };
}

export async function acceptFirebaseConnectionRequest(currentUserUid, connectionId) {
  if (!currentUserUid || !connectionId) {
    throw new Error("Connection ID is required to accept a request.");
  }
  await updateDoc(doc(db, CONNECTIONS_COLLECTION, connectionId), {
    status: "ACCEPTED",
    acceptedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

export async function removeOrDeclineFirebaseConnection(connectionId) {
  if (!connectionId) {
    throw new Error("Connection ID is required.");
  }
  await deleteDoc(doc(db, CONNECTIONS_COLLECTION, connectionId));
}
