import { doc, getDoc, serverTimestamp, setDoc, writeBatch } from "firebase/firestore";
import { db } from "../config/firebase";

const FREE_EMAIL_DOMAINS = new Set([
  "gmail.com",
  "yahoo.com",
  "outlook.com",
  "hotmail.com",
  "icloud.com",
  "proton.me",
]);

const LEGACY_STUDENT_EMAIL = /^[a-z]+[0-9]{4}\.[a-z]+(23|24|25|26)@chitkara\.edu\.in$/;

export function normalizeInstitutionalEmail(value) {
  return String(value || "").trim().toLowerCase();
}

export function getEmailDomain(email) {
  const normalizedEmail = normalizeInstitutionalEmail(email);
  const separator = normalizedEmail.lastIndexOf("@");
  return separator > 0 ? normalizedEmail.slice(separator + 1) : "";
}

export function isInstitutionalEmail(email) {
  const normalizedEmail = normalizeInstitutionalEmail(email);
  const domain = getEmailDomain(normalizedEmail);
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail) &&
    !FREE_EMAIL_DOMAINS.has(domain);
}

export function suggestInstitutionName(email) {
  const domain = getEmailDomain(email);
  if (!domain) return "";

  const labels = domain.split(".");
  while (labels.length > 1 && ["ac", "edu", "org", "com", "net", "in", "uk"].includes(labels[labels.length - 1])) {
    labels.pop();
  }

  const name = labels[labels.length - 1] || "";
  return name
    .split(/[-_]/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export async function loadAccountRecord(user) {
  if (!user?.uid) {
    throw new Error("A signed-in account is required.");
  }

  const accountSnapshot = await getDoc(doc(db, "users", user.uid));
  return accountSnapshot.exists() ? accountSnapshot.data() : null;
}

export async function ensureLegacyStudentAccount(user) {
  const email = normalizeInstitutionalEmail(user?.email);
  if (!user?.uid || !LEGACY_STUDENT_EMAIL.test(email)) {
    return null;
  }

  const accountRef = doc(db, "users", user.uid);
  const accountSnapshot = await getDoc(accountRef);
  if (accountSnapshot.exists()) {
    return accountSnapshot.data();
  }

  const tenantDomain = user.emailVerified ? getEmailDomain(email) : null;
  const account = {
    uid: user.uid,
    email,
    name: user.displayName || "",
    role: "STUDENT",
    status: "ACTIVE",
    tenantDomain,
    tenantId: tenantDomain,
    createdAt: serverTimestamp(),
  };
  await setDoc(accountRef, account);
  return account;
}

export async function finalizeVerifiedAccountTenant(user) {
  const email = normalizeInstitutionalEmail(user?.email);
  if (!user?.uid || !user.emailVerified || !email) return null;

  const userRef = doc(db, "users", user.uid);
  const applicationRef = doc(db, "mentor_applications", user.uid);
  const [userSnapshot, applicationSnapshot] = await Promise.all([
    getDoc(userRef),
    getDoc(applicationRef),
  ]);
  if (!userSnapshot.exists()) return null;

  const account = userSnapshot.data();
  if (account.email !== email) {
    throw new Error("The verified email does not match the stored TalentForge account.");
  }
  if (account.tenantDomain) return account;

  const tenantDomain = getEmailDomain(email);
  const batch = writeBatch(db);
  batch.update(userRef, { tenantDomain, tenantId: tenantDomain });
  if (applicationSnapshot.exists()) {
    const application = applicationSnapshot.data();
    if (application.email !== email || application.tenantDomain) {
      throw new Error("The mentor application does not match the verified email.");
    }
    batch.update(applicationRef, { tenantDomain, tenantId: tenantDomain });
  }
  await batch.commit();
  return { ...account, tenantDomain, tenantId: tenantDomain };
}

export async function submitMentorApplication(user, details) {
  const email = normalizeInstitutionalEmail(details.email);
  const authenticatedEmail = normalizeInstitutionalEmail(user?.email);

  if (!user?.uid || !authenticatedEmail || email !== authenticatedEmail) {
    throw new Error("The signed-in email must match the institutional email in the request.");
  }
  if (!isInstitutionalEmail(email)) {
    throw new Error("Please use your official college or university email address.");
  }

  const tenantDomain = user.emailVerified ? getEmailDomain(email) : null;
  const userRef = doc(db, "users", user.uid);
  const applicationRef = doc(db, "mentor_applications", user.uid);
  const [userSnapshot, applicationSnapshot] = await Promise.all([
    getDoc(userRef),
    getDoc(applicationRef),
  ]);

  if (userSnapshot.exists() || applicationSnapshot.exists()) {
    const existingAccount = userSnapshot.exists() ? userSnapshot.data() : null;
    if (
      existingAccount?.role === "MENTOR" &&
      existingAccount?.status === "PENDING_APPROVAL" &&
      applicationSnapshot.exists()
    ) {
      return applicationSnapshot.data();
    }
    throw new Error("This TalentForge account already has an assigned role or mentor request.");
  }

  const createdAt = serverTimestamp();
  const account = {
    uid: user.uid,
    email,
    name: details.fullName.trim(),
    role: "MENTOR",
    status: "PENDING_APPROVAL",
    tenantDomain,
    tenantId: tenantDomain,
    institutionName: details.institutionName.trim(),
    department: details.department,
    designation: details.designation,
    verificationReference: details.verificationReference.trim(),
    mentoringFocus: details.mentoringFocus.trim(),
    createdAt,
  };
  const application = {
    ...account,
    createdAt: serverTimestamp(),
  };

  const batch = writeBatch(db);
  batch.set(userRef, account);
  batch.set(applicationRef, application);
  await batch.commit();

  return application;
}
