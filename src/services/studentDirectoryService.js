import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
} from "firebase/firestore";
import { db } from "../config/firebase";

export const STUDENT_PROFILES_COLLECTION = "student_profiles";
export const USERS_COLLECTION = "users";
export const PROFILE_PROJECTS_COLLECTION = "student_profile_projects";

function cleanString(value, maxLength = 240) {
  return String(value || "").trim().slice(0, maxLength);
}

function cleanStringArray(values, maxItems = 40) {
  if (!Array.isArray(values)) return [];
  const seen = new Set();
  const result = [];
  for (const item of values) {
    const label = cleanString(typeof item === "string" ? item : item?.name || item?.title, 80);
    if (!label) continue;
    const key = label.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(label);
    if (result.length >= maxItems) break;
  }
  return result;
}

function cleanProjects(projects) {
  if (!Array.isArray(projects)) return [];
  return projects
    .slice(0, 20)
    .map((project) => ({
      title: cleanString(project?.title, 160),
      description: cleanString(project?.description, 2000),
      stack: Array.isArray(project?.technologies)
        ? project.technologies.slice(0, 5).join(" + ")
        : cleanString(project?.stack, 120),
      technologies: cleanStringArray(project?.technologies, 20),
      link: cleanString(project?.link, 1024),
      repoUrl: cleanString(project?.repoUrl || project?.githubUrl, 1024),
      demoUrl: cleanString(project?.demoUrl || project?.demoLink, 1024),
    }))
    .filter((project) => project.title);
}

function cleanObjectList(items, allowedKeys, maxItems = 20) {
  if (!Array.isArray(items)) return [];
  return items
    .slice(0, maxItems)
    .filter((item) => item && typeof item === "object")
    .map((item) => {
      const cleaned = {};
      for (const key of allowedKeys) {
        if (item[key] !== undefined && item[key] !== null) {
          cleaned[key] = cleanString(item[key], 400);
        }
      }
      return cleaned;
    })
    .filter((item) => Object.keys(item).length > 0);
}

function resolveAvatar(profileDoc = {}, userDoc = {}) {
  return cleanString(
    profileDoc.avatar
    || profileDoc.profileImage
    || profileDoc.photoURL
    || userDoc.avatar
    || userDoc.profileImage
    || userDoc.photoURL
    || "",
    2048,
  );
}

export function normalizeStudentDirectoryPayload(user, overrides = {}) {
  const uid = cleanString(user?.uid || user?.id, 128);
  if (!uid) {
    throw new Error("A signed-in user ID is required to sync student profile.");
  }

  const name = cleanString(
    overrides.name || user?.name || user?.fullName || user?.displayName || user?.email?.split("@")[0] || "Student",
    120,
  );
  const avatar = resolveAvatar(overrides, user);
  const college = cleanString(
    overrides.university || overrides.college || user?.university || user?.college || user?.campus || "Campus Member",
    160,
  );
  const major = cleanString(
    overrides.major || overrides.headline || user?.major || user?.department || "Computer Science",
    120,
  );
  const year = cleanString(overrides.year || user?.year || "Student", 40);
  const availability = cleanString(overrides.availability || user?.availability || "open_to_collaborate", 40);
  const lookingFor = cleanString(
    overrides.lookingFor || overrides.headline || user?.lookingFor || "Open to project collaborations and hackathons",
    240,
  );
  const bio = cleanString(overrides.about || overrides.bio || user?.about || user?.bio || "", 2000);

  return {
    uid,
    id: uid,
    name,
    email: cleanString(user?.email, 200),
    avatar,
    profileImage: avatar,
    coverImage: cleanString(overrides.coverImage || user?.coverImage || "", 2048),
    location: cleanString(overrides.location || user?.location || "", 120),
    college,
    major,
    year,
    headline: cleanString(overrides.headline || user?.headline || "", 200),
    about: bio,
    bio,
    lookingFor,
    availability,
    skills: cleanStringArray(overrides.skills ?? user?.skills),
    interests: cleanStringArray(overrides.interests ?? user?.interests),
    tags: cleanStringArray(overrides.tags ?? user?.tags, 20),
    education: cleanObjectList(
      overrides.education ?? user?.education,
      ["school", "institution", "degree", "field", "major", "year", "startYear", "endYear", "grade", "description"],
    ),
    experiences: cleanObjectList(
      overrides.experiences ?? user?.experiences,
      ["role", "title", "company", "organization", "duration", "startDate", "endDate", "location", "description"],
    ),
    projects: cleanProjects(overrides.projects ?? user?.projects),
    github: cleanString(overrides.github || user?.github || "", 512),
    linkedin: cleanString(overrides.linkedin || user?.linkedin || "", 512),
    portfolio: cleanString(overrides.portfolio || user?.portfolio || "", 512),
    tenantId: cleanString(user?.tenantId || user?.tenantDomain || "", 120),
    role: cleanString(user?.role || "STUDENT", 32).toUpperCase(),
  };
}

export async function syncOwnStudentProfile(user, overrides = {}) {
  if (!user?.uid) return null;
  const role = String(user.role || "STUDENT").toUpperCase();
  if (role !== "STUDENT") return null;

  const payload = normalizeStudentDirectoryPayload(user, overrides);
  await setDoc(
    doc(db, STUDENT_PROFILES_COLLECTION, user.uid),
    {
      ...payload,
      updatedAt: serverTimestamp(),
    },
    { merge: true },
  );
  return payload;
}

export function subscribeStudentDirectory(currentUserOrUid, onUpdate, onError) {
  const currentUserUid = typeof currentUserOrUid === "string"
    ? currentUserOrUid
    : String(currentUserOrUid?.uid || currentUserOrUid?.id || "").trim();
  const currentUserEmail = typeof currentUserOrUid === "object"
    ? String(currentUserOrUid?.email || "").trim().toLowerCase()
    : "";

  const usersQuery = query(collection(db, USERS_COLLECTION));
  const profilesQuery = query(collection(db, STUDENT_PROFILES_COLLECTION));

  const usersByUid = new Map();
  const profilesByUid = new Map();
  let usersReady = false;
  let profilesReady = false;

  const isCurrentUser = (uid, docA = {}, docB = {}) => {
    if (currentUserUid) {
      if (uid === currentUserUid) return true;
      if (docA.uid === currentUserUid || docA.id === currentUserUid) return true;
      if (docB.uid === currentUserUid || docB.id === currentUserUid) return true;
    }
    if (currentUserEmail) {
      const emailA = String(docA.email || "").trim().toLowerCase();
      const emailB = String(docB.email || "").trim().toLowerCase();
      if ((emailA && emailA === currentUserEmail) || (emailB && emailB === currentUserEmail)) {
        return true;
      }
    }
    return false;
  };

  const publish = () => {
    if (!usersReady && !profilesReady) return;
    const allUids = new Set([
      ...usersByUid.keys(),
      ...profilesByUid.keys(),
    ]);
    const directory = [];

    allUids.forEach((uid) => {
      const userDoc = usersByUid.get(uid) || {};
      const profileDoc = profilesByUid.get(uid) || {};
      if (isCurrentUser(uid, userDoc, profileDoc)) return;

      const role = String(userDoc.role || profileDoc.role || "STUDENT").trim().toUpperCase();
      const status = String(userDoc.status || "ACTIVE").trim().toUpperCase();

      if (role === "ADMIN") return;
      if (["SUSPENDED", "DISABLED", "REJECTED"].includes(status)) return;
      if (role === "MENTOR" && status !== "APPROVED") return;

      const isMentor = role === "MENTOR";
      const mentorSkills = userDoc.mentoringFocus
        ? String(userDoc.mentoringFocus).split(/[,;]+/).map((s) => s.trim()).filter(Boolean)
        : [];

      const merged = {
        ...userDoc,
        ...profileDoc,
        id: uid,
        uid,
        isMentor,
        role: isMentor ? "MENTOR" : "STUDENT",
        avatar: resolveAvatar(profileDoc, userDoc),
        name: profileDoc.name || userDoc.name || userDoc.email?.split("@")[0] || (isMentor ? "Mentor" : "Student"),
        college: profileDoc.college || userDoc.institutionName || userDoc.campus || userDoc.tenantDomain || "Campus Member",
        major: profileDoc.major || userDoc.department || userDoc.designation || (isMentor ? "Mentor" : "Computer Science"),
        year: isMentor ? (userDoc.designation || "Approved Mentor") : (profileDoc.year || "Student"),
        availability: profileDoc.availability || (isMentor ? "open" : "open_to_collaborate"),
        lookingFor: profileDoc.lookingFor || (isMentor ? (userDoc.mentoringFocus || "Mentoring & project evaluations") : "Open to project collaborations"),
        skills: Array.isArray(profileDoc.skills) && profileDoc.skills.length > 0
          ? profileDoc.skills
          : mentorSkills,
        interests: Array.isArray(profileDoc.interests) ? profileDoc.interests : [],
        tags: Array.isArray(profileDoc.tags) ? profileDoc.tags : [],
        projects: Array.isArray(profileDoc.projects) ? profileDoc.projects : [],
      };
      directory.push(merged);
    });

    directory.sort((a, b) => (a.name || "").localeCompare(b.name || ""));
    onUpdate(directory);
  };

  const stopUsers = onSnapshot(
    usersQuery,
    (snapshot) => {
      usersByUid.clear();
      snapshot.docs.forEach((document) => {
        const data = document.data();
        const uid = String(data.uid || document.id).trim();
        usersByUid.set(uid, { ...data, uid, id: uid });
      });
      usersReady = true;
      publish();
    },
    (error) => {
      usersReady = true;
      if (typeof onError === "function") onError(error);
    },
  );

  const stopProfiles = onSnapshot(
    profilesQuery,
    (snapshot) => {
      profilesByUid.clear();
      snapshot.docs.forEach((document) => {
        const data = document.data();
        const uid = String(data.uid || document.id).trim();
        profilesByUid.set(uid, { ...data, uid, id: uid });
      });
      profilesReady = true;
      publish();
    },
    (error) => {
      profilesReady = true;
      if (typeof onError === "function") onError(error);
    },
  );

  return () => {
    stopUsers();
    stopProfiles();
  };
}

export async function fetchPublicProfile(targetUid) {
  const uid = String(targetUid || "").trim();
  if (!uid) {
    throw new Error("A user ID is required to view a profile.");
  }

  const [userSnap, profileSnap, projectsSnap] = await Promise.all([
    getDoc(doc(db, USERS_COLLECTION, uid)),
    getDoc(doc(db, STUDENT_PROFILES_COLLECTION, uid)),
    getDocs(query(collection(db, PROFILE_PROJECTS_COLLECTION), where("studentUid", "==", uid)))
      .catch(() => ({ docs: [] })),
  ]);

  if (!userSnap.exists() && !profileSnap.exists()) {
    throw new Error("Profile not found in Firebase.");
  }

  const userDoc = userSnap.exists() ? userSnap.data() : {};
  const profileDoc = profileSnap.exists() ? profileSnap.data() : {};
  const isMentor = String(userDoc.role || profileDoc.role || "").toUpperCase() === "MENTOR";
  const mentorSkills = userDoc.mentoringFocus
    ? String(userDoc.mentoringFocus).split(/[,;]+/).map((s) => s.trim()).filter(Boolean)
    : [];

  const firestoreProjects = projectsSnap.docs.map((document) => ({
    id: document.id,
    ...document.data(),
  }));

  const mergedProjects = firestoreProjects.length > 0
    ? firestoreProjects
    : (Array.isArray(profileDoc.projects) ? profileDoc.projects : []);

  return {
    ...userDoc,
    ...profileDoc,
    id: uid,
    uid,
    isMentor,
    role: isMentor ? "MENTOR" : "STUDENT",
    avatar: resolveAvatar(profileDoc, userDoc),
    coverImage: profileDoc.coverImage || userDoc.coverImage || "",
    location: profileDoc.location || userDoc.location || "",
    name: profileDoc.name || userDoc.name || userDoc.email?.split("@")[0] || (isMentor ? "Mentor" : "Student"),
    college: profileDoc.college || userDoc.institutionName || userDoc.campus || userDoc.tenantDomain || "Campus Member",
    major: profileDoc.major || userDoc.department || userDoc.designation || (isMentor ? "Mentor" : "Computer Science"),
    year: isMentor ? (userDoc.designation || "Approved Mentor") : (profileDoc.year || "Student"),
    availability: profileDoc.availability || (isMentor ? "open" : "open_to_collaborate"),
    lookingFor: profileDoc.lookingFor || (isMentor ? (userDoc.mentoringFocus || "Mentoring & project evaluations") : ""),
    bio: profileDoc.bio || profileDoc.about || userDoc.bio || "",
    about: profileDoc.about || profileDoc.bio || userDoc.about || userDoc.bio || "",
    headline: profileDoc.headline || "",
    skills: Array.isArray(profileDoc.skills) && profileDoc.skills.length > 0
      ? profileDoc.skills
      : mentorSkills,
    interests: Array.isArray(profileDoc.interests) ? profileDoc.interests : [],
    tags: Array.isArray(profileDoc.tags) ? profileDoc.tags : [],
    education: Array.isArray(profileDoc.education) ? profileDoc.education : [],
    experiences: Array.isArray(profileDoc.experiences) ? profileDoc.experiences : [],
    github: profileDoc.github || userDoc.github || "",
    linkedin: profileDoc.linkedin || userDoc.linkedin || "",
    portfolio: profileDoc.portfolio || userDoc.portfolio || "",
    projects: mergedProjects,
  };
}
