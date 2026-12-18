import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import { db } from "../config/firebase";
import {
  isInstitutionalEmail,
  normalizeInstitutionalEmail,
} from "./accountService";

function assertAdmin(admin) {
  if (
    !admin?.uid ||
    String(admin.role || "").toUpperCase() !== "ADMIN" ||
    String(admin.status || "").toUpperCase() !== "ACTIVE"
  ) {
    throw new Error("An administrator account is required for this action.");
  }
}

export async function listMentorApplications(status, admin) {
  assertAdmin(admin);
  const applications = await getDocs(query(
    collection(db, "mentor_applications"),
    where("status", "==", status),
  ));
  return applications.docs
    .map((snapshot) => ({ id: snapshot.id, ...snapshot.data() }))
    .sort((left, right) => {
      const leftTime = left.createdAt?.toMillis?.() || 0;
      const rightTime = right.createdAt?.toMillis?.() || 0;
      return rightTime - leftTime;
    });
}

export async function approveMentorApplication(application, admin, assignment = {}) {
  assertAdmin(admin);
  if (!application?.uid || !application.tenantDomain) {
    throw new Error("The applicant must verify their institutional email before approval.");
  }
  if (application.status !== "PENDING_APPROVAL") {
    throw new Error("Only pending mentor applications can be approved.");
  }

  const reviewedAt = serverTimestamp();
  const cohortId = String(assignment.cohortId || "").trim();
  const department = String(assignment.department || application.department || "").trim();
  const batch = writeBatch(db);
  batch.update(doc(db, "users", application.uid), {
    role: "MENTOR",
    status: "APPROVED",
    reviewedBy: admin.uid,
    reviewedAt,
    cohortId,
    department,
  });
  batch.update(doc(db, "mentor_applications", application.uid), {
    status: "APPROVED",
    reviewedBy: admin.uid,
    reviewedAt,
    cohortId,
    department,
    rejectionReason: "",
  });
  await batch.commit();
}

export async function rejectMentorApplication(application, admin, rejectionReason) {
  assertAdmin(admin);
  const reason = String(rejectionReason || "").trim();
  if (reason.length < 3 || reason.length > 300) {
    throw new Error("Enter a rejection reason between 3 and 300 characters.");
  }
  if (!application?.uid || application.status !== "PENDING_APPROVAL") {
    throw new Error("Only pending mentor applications can be rejected.");
  }

  const reviewedAt = serverTimestamp();
  const batch = writeBatch(db);
  batch.update(doc(db, "users", application.uid), {
    status: "REJECTED",
    reviewedBy: admin.uid,
    reviewedAt,
    rejectionReason: reason,
  });
  batch.update(doc(db, "mentor_applications", application.uid), {
    status: "REJECTED",
    reviewedBy: admin.uid,
    reviewedAt,
    rejectionReason: reason,
  });
  await batch.commit();
}

function toBase64Url(bytes) {
  let binary = "";
  bytes.forEach((byte) => { binary += String.fromCharCode(byte); });
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

async function hashInviteToken(token) {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(token),
  );
  return toBase64Url(new Uint8Array(digest));
}

export async function createFacultyInvite(admin, email) {
  assertAdmin(admin);
  const recipientEmail = normalizeInstitutionalEmail(email);
  if (!recipientEmail || !isInstitutionalEmail(recipientEmail)) {
    throw new Error("Enter the invited faculty member's official institutional email.");
  }
  const randomToken = new Uint8Array(32);
  crypto.getRandomValues(randomToken);
  const token = toBase64Url(randomToken);
  const tokenHash = await hashInviteToken(token);
  await setDoc(doc(db, "faculty_invites", tokenHash), {
    status: "AVAILABLE",
    recipientEmail,
    createdBy: admin.uid,
    createdAt: serverTimestamp(),
    expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
  });
  return `${window.location.origin}/invite/${token}`;
}

export async function readFacultyInvite(token) {
  const tokenHash = await hashInviteToken(token);
  const snapshot = await getDoc(doc(db, "faculty_invites", tokenHash));
  if (!snapshot.exists()) return null;
  const invite = snapshot.data();
  const recipientEmail = normalizeInstitutionalEmail(invite.recipientEmail);
  if (
    invite.status !== "AVAILABLE" ||
    !recipientEmail ||
    !isInstitutionalEmail(recipientEmail) ||
    (invite.expiresAt?.toMillis?.() || invite.expiresAt?.getTime?.() || 0) <= Date.now()
  ) {
    return null;
  }
  return { tokenHash, ...invite, recipientEmail };
}

export async function redeemFacultyInvite(user, invite, details) {
  const email = normalizeInstitutionalEmail(user?.email);
  if (!user?.uid || !email || !invite?.tokenHash || !user.emailVerified) {
    throw new Error("Sign in with the invited institutional email to continue.");
  }
  if (!isInstitutionalEmail(email)) {
    throw new Error("Use an official college or university email address.");
  }
  if (normalizeInstitutionalEmail(invite.recipientEmail) !== email) {
    throw new Error("The signed-in email does not match the invited email.");
  }
  const cleanedDetails = {
    fullName: String(details.fullName || "").trim(),
    institutionName: String(details.institutionName || "").trim(),
    department: String(details.department || "").trim(),
    designation: String(details.designation || "").trim(),
  };
  if (Object.values(cleanedDetails).some((value) => !value) || cleanedDetails.fullName.length > 120) {
    throw new Error("Complete the required faculty details before accepting the invitation.");
  }

  const accountRef = doc(db, "users", user.uid);
  const applicationRef = doc(db, "mentor_applications", user.uid);
  const inviteRef = doc(db, "faculty_invites", invite.tokenHash);
  const batch = writeBatch(db);
  const accountData = {
    uid: user.uid,
    email,
    name: cleanedDetails.fullName || String(user.displayName || "").trim(),
    role: "MENTOR",
    status: "APPROVED",
    tenantDomain: user.emailVerified ? email.split("@")[1] : null,
    tenantId: user.emailVerified ? email.split("@")[1] : null,
    institutionName: cleanedDetails.institutionName,
    department: cleanedDetails.department,
    designation: cleanedDetails.designation,
    verificationReference: "Faculty invitation",
    mentoringFocus: "",
    invited: true,
    inviteTokenHash: invite.tokenHash,
    createdAt: serverTimestamp(),
  };
  batch.set(accountRef, accountData);
  batch.set(applicationRef, accountData);
  batch.update(inviteRef, {
    status: "CLAIMED",
    claimedBy: user.uid,
    claimedEmail: email,
    claimedAt: serverTimestamp(),
  });
  await batch.commit();
}

export async function resubmitMentorApplication(user, changes) {
  if (!user?.uid || !user.emailVerified) {
    throw new Error("Verify your institutional email before resubmitting.");
  }
  const requiredValues = [
    changes.fullName,
    changes.institutionName,
    changes.department,
    changes.designation,
    changes.verificationReference,
  ].map((value) => String(value || "").trim());
  if (requiredValues.some((value) => !value) || requiredValues[0].length > 120) {
    throw new Error("Complete all required faculty details before resubmitting.");
  }
  if (String(changes.mentoringFocus || "").length > 300) {
    throw new Error("Mentoring focus must be 300 characters or fewer.");
  }
  const accountRef = doc(db, "users", user.uid);
  const applicationRef = doc(db, "mentor_applications", user.uid);
  const updates = {
    status: "PENDING_APPROVAL",
    name: String(changes.fullName || "").trim(),
    institutionName: String(changes.institutionName || "").trim(),
    department: String(changes.department || "").trim(),
    designation: String(changes.designation || "").trim(),
    verificationReference: String(changes.verificationReference || "").trim(),
    mentoringFocus: String(changes.mentoringFocus || "").trim(),
    resubmittedAt: serverTimestamp(),
    rejectionReason: "",
  };
  const batch = writeBatch(db);
  batch.update(accountRef, updates);
  batch.update(applicationRef, updates);
  await batch.commit();
  return { ...updates, role: "MENTOR" };
}
