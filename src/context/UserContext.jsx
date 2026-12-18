/* eslint-disable react-refresh/only-export-components */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { getIdToken, onAuthStateChanged, reload } from "firebase/auth";
import { auth } from "../config/firebase";
import {
  ensureLegacyStudentAccount,
  finalizeVerifiedAccountTenant,
  loadAccountRecord,
} from "../services/accountService";

const UserContext = createContext(null);
const AUTHORITY_FIELDS = new Set([
  "accessRole",
  "accountStatus",
  "authClaims",
  "email",
  "emailVerified",
  "id",
  "role",
  "status",
  "tenantDomain",
  "tenantId",
  "uid",
]);

function proStorageKey(user) {
  const userKey = user?.uid || user?.id || user?.email;
  return userKey ? `talentforge_pro_active_${encodeURIComponent(userKey)}` : null;
}

function readProStatus(user) {
  const key = proStorageKey(user);
  return key ? localStorage.getItem(key) === "true" : false;
}

function readStoredProfile(user) {
  const userKey = user?.uid || user?.id || user?.email;
  if (!userKey) return {};

  try {
    const storedProfile = localStorage.getItem(`talentforge_profile_${userKey}`);
    const profile = storedProfile ? JSON.parse(storedProfile) : {};
    if (!profile || typeof profile !== "object" || Array.isArray(profile)) return {};

    return Object.fromEntries(
      Object.entries(profile).filter(([key]) => !AUTHORITY_FIELDS.has(key)),
    );
  } catch {
    return {};
  }
}

export function normalizeUser(user, accountRecord = {}) {
  if (!user || typeof user !== "object") return null;
  const uid = user.uid || user.id || user.email;
  if (!uid) return null;

  const name = user.name || user.fullName || user.displayName || "";
  const avatar = user.avatar || user.profileImage || user.photoURL || "";
  const isProStored = readProStatus(user);
  const isPro = Boolean(user.isPro || user.plan === "pro" || isProStored);
  const role = typeof accountRecord.role === "string" ? accountRecord.role.toUpperCase() : null;
  const status = typeof accountRecord.status === "string" ? accountRecord.status.toUpperCase() : null;

  return {
    ...user,
    uid,
    id: uid,
    name,
    fullName: user.fullName || name,
    avatar,
    profileImage: user.profileImage || avatar,
    email: user.email || null,
    emailVerified: Boolean(user.emailVerified),
    role,
    accessRole: role,
    status,
    accountStatus: status,
    tenantId: typeof accountRecord.tenantId === "string" ? accountRecord.tenantId : null,
    tenantDomain: typeof accountRecord.tenantDomain === "string" ? accountRecord.tenantDomain : null,
    isPro,
    plan: isPro ? "pro" : (user.plan || "free"),
  };
}

function firebaseIdentity(user) {
  return {
    uid: user.uid,
    id: user.uid,
    email: user.email || null,
    emailVerified: Boolean(user.emailVerified),
    displayName: user.displayName || "",
    photoURL: user.photoURL || "",
  };
}

function profileSnapshot(user) {
  return {
    name: user.name,
    fullName: user.fullName,
    avatar: user.avatar,
    profileImage: user.profileImage,
    bio: user.bio,
    major: user.major,
    year: user.year,
    skills: user.skills,
    github: user.github,
    linkedin: user.linkedin,
    portfolio: user.portfolio,
    availability: user.availability,
  };
}

export function UserProvider({ children }) {
  const [currentUser, setCurrentUserState] = useState(null);
  const [loading, setLoading] = useState(true);
  const [upgradeModalOpen, setUpgradeModalOpen] = useState(false);
  const [upgradeModalFeature, setUpgradeModalFeature] = useState(null);
  const [upgradeModalPlan, setUpgradeModalPlan] = useState({ billingCycle: "monthly" });
  const hydrationVersion = useRef(0);
  const mounted = useRef(false);

  const hydrateUser = useCallback(async (firebaseUser) => {
    if (!firebaseUser?.uid) {
      hydrationVersion.current += 1;
      if (mounted.current) setCurrentUserState(null);
      return null;
    }

    const version = ++hydrationVersion.current;
    let accountRecord = await loadAccountRecord(firebaseUser);
    if (!accountRecord) {
      accountRecord = await ensureLegacyStudentAccount(firebaseUser);
    }
    if (firebaseUser.emailVerified) {
      const verifiedAccount = await finalizeVerifiedAccountTenant(firebaseUser);
      if (verifiedAccount) accountRecord = verifiedAccount;
    }
    if (version !== hydrationVersion.current) return null;

    const identity = firebaseIdentity(firebaseUser);
    const storedProfile = readStoredProfile(identity);
    const canonicalUser = normalizeUser(
      {
        ...identity,
        ...storedProfile,
        ...accountRecord,
        uid: identity.uid,
        id: identity.uid,
        email: identity.email,
        emailVerified: identity.emailVerified,
        displayName: identity.displayName,
        photoURL: identity.photoURL,
        isPro: Boolean(storedProfile.isPro || readProStatus(identity)),
        plan: storedProfile.isPro || readProStatus(identity) ? "pro" : "free",
      },
      accountRecord || {},
    );

    if (mounted.current && version === hydrationVersion.current) {
      setCurrentUserState(canonicalUser);
    }
    return canonicalUser;
  }, []);

  useEffect(() => {
    mounted.current = true;
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (!firebaseUser) {
        hydrationVersion.current += 1;
        if (mounted.current) {
          setCurrentUserState(null);
          setLoading(false);
        }
        return;
      }

      setLoading(true);
      try {
        await hydrateUser(firebaseUser);
      } catch (error) {
        console.error("Failed to load the authoritative account record:", error);
        if (mounted.current) setCurrentUserState(null);
      } finally {
        if (mounted.current) setLoading(false);
      }
    });

    return () => {
      mounted.current = false;
      hydrationVersion.current += 1;
      unsubscribe();
    };
  }, [hydrateUser]);

  const setCurrentUser = useCallback(async (user) => {
    if (!user) {
      hydrationVersion.current += 1;
      setCurrentUserState(null);
      return null;
    }
    return hydrateUser(user);
  }, [hydrateUser]);

  const refreshCurrentUser = useCallback(async () => {
    const user = auth.currentUser;
    if (!user) {
      setCurrentUserState(null);
      return null;
    }

    await reload(user);
    await getIdToken(user, true);
    return hydrateUser(user);
  }, [hydrateUser]);

  const updateCurrentUser = useCallback((changes) => {
    setCurrentUserState((previousUser) => {
      if (!previousUser) return null;
      const safeChanges = Object.fromEntries(
        Object.entries(changes || {}).filter(([key]) => !AUTHORITY_FIELDS.has(key)),
      );
      const updatedUser = normalizeUser(
        { ...previousUser, ...safeChanges },
        previousUser,
      );
      const userKey = updatedUser.uid;
      if (userKey) {
        try {
          localStorage.setItem(
            `talentforge_profile_${userKey}`,
            JSON.stringify(profileSnapshot(updatedUser)),
          );
        } catch (error) {
          console.error("Failed to save profile changes:", error);
        }
      }
      return updatedUser;
    });
  }, []);

  const isPro = Boolean(currentUser?.isPro || currentUser?.plan === "pro");

  const upgradeToPro = useCallback(() => {
    if (!currentUser) {
      throw new Error("A signed-in user is required to activate Pro.");
    }
    const proKey = proStorageKey(currentUser);
    if (!proKey) {
      throw new Error("The signed-in user is missing an account identifier.");
    }
    localStorage.setItem(proKey, "true");
    setCurrentUserState((previousUser) => {
      if (!previousUser) return null;
      const updated = normalizeUser(
        { ...previousUser, isPro: true, plan: "pro" },
        previousUser,
      );
      const userKey = updated.uid;
      try {
        localStorage.setItem(`talentforge_profile_${userKey}`, JSON.stringify(profileSnapshot(updated)));
      } catch (error) {
        console.error("Failed to save profile changes:", error);
      }
      return updated;
    });
    window.dispatchEvent(new Event("proStatusChanged"));
  }, [currentUser]);

  const downgradeToFree = useCallback(() => {
    const proKey = proStorageKey(currentUser);
    if (proKey) localStorage.removeItem(proKey);
    setCurrentUserState((previousUser) => {
      if (!previousUser) return null;
      const updated = normalizeUser(
        { ...previousUser, isPro: false, plan: "free" },
        previousUser,
      );
      try {
        localStorage.setItem(`talentforge_profile_${updated.uid}`, JSON.stringify(profileSnapshot(updated)));
      } catch (error) {
        console.error("Failed to save profile changes:", error);
      }
      return updated;
    });
    window.dispatchEvent(new Event("proStatusChanged"));
  }, [currentUser]);

  const openUpgradeModal = useCallback((featureName = null, plan = null) => {
    setUpgradeModalFeature(featureName);
    setUpgradeModalPlan(plan || { billingCycle: "monthly" });
    setUpgradeModalOpen(true);
  }, []);

  const closeUpgradeModal = useCallback(() => {
    setUpgradeModalOpen(false);
    setUpgradeModalFeature(null);
    setUpgradeModalPlan({ billingCycle: "monthly" });
  }, []);

  const value = useMemo(
    () => ({
      currentUser,
      setCurrentUser,
      updateCurrentUser,
      refreshCurrentUser,
      loading,
      isPro,
      upgradeToPro,
      downgradeToFree,
      upgradeModalOpen,
      upgradeModalFeature,
      upgradeModalPlan,
      openUpgradeModal,
      closeUpgradeModal,
    }),
    [
      currentUser,
      setCurrentUser,
      updateCurrentUser,
      refreshCurrentUser,
      loading,
      isPro,
      upgradeToPro,
      downgradeToFree,
      upgradeModalOpen,
      upgradeModalFeature,
      upgradeModalPlan,
      openUpgradeModal,
      closeUpgradeModal,
    ],
  );

  return <UserContext.Provider value={value}>{children}</UserContext.Provider>;
}

export function useUser() {
  const context = useContext(UserContext);
  if (!context) throw new Error("useUser must be used within a UserProvider");
  return context;
}
