const VALID_DURATIONS = new Set([15, 30, 45, 60]);
const VALID_PROFICIENCIES = new Set(["BEGINNER", "INTERMEDIATE", "ADVANCED"]);
const GAP_STATUSES = new Set(["CHANGES_REQUESTED", "REJECTED"]);
const MAX_TOP_GAPS = 5;

export function sanitizeSessionSlug(input) {
  return String(input || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function isSessionSlugUnique(slug, links = [], excludeId = "") {
  const normalized = sanitizeSessionSlug(slug);
  if (!normalized) return false;
  return !links.some((link) => (
    link.id !== excludeId && sanitizeSessionSlug(link.slug) === normalized
  ));
}

export function createUniqueSessionSlug(input, links = [], excludeId = "") {
  const base = sanitizeSessionSlug(input) || "session";
  if (isSessionSlugUnique(base, links, excludeId)) return base;

  let suffix = 2;
  while (!isSessionSlugUnique(`${base}-${suffix}`, links, excludeId)) suffix += 1;
  return `${base}-${suffix}`;
}

export function createSessionLinkRecord({
  id,
  title,
  durationMinutes,
  mode,
  locationOrUrl,
  visibility,
  enabled,
  mentorSlug,
  slug,
  source = "local",
}) {
  const cleanMentorSlug = sanitizeSessionSlug(mentorSlug) || "mentor";
  const cleanSlug = sanitizeSessionSlug(slug || title);
  const duration = Number(durationMinutes);

  return {
    id: String(id || `${cleanMentorSlug}-${cleanSlug}`),
    title: String(title || "").trim(),
    durationMinutes: VALID_DURATIONS.has(duration) ? duration : 15,
    mode: String(mode || "").toUpperCase() === "ONLINE" ? "ONLINE" : "IN_PERSON",
    locationOrUrl: String(locationOrUrl || "").trim(),
    visibility: String(visibility || "").toUpperCase() === "HIDDEN" ? "HIDDEN" : "DISCOVER",
    enabled: Boolean(enabled),
    mentorSlug: cleanMentorSlug,
    slug: cleanSlug,
    source: source === "demo" ? "demo" : "local",
  };
}

export function createDemoSessionData(mentorSlug, now = new Date()) {
  const cleanMentorSlug = sanitizeSessionSlug(mentorSlug) || "mentor";
  const startsAt = new Date(now);
  startsAt.setHours(16, 15, 0, 0);
  return {
    links: [
      createSessionLinkRecord({
        id: `demo-${cleanMentorSlug}-15min`,
        title: "15 min Unblock Chat",
        durationMinutes: 15,
        mode: "ONLINE",
        locationOrUrl: "Meet link shared on booking",
        visibility: "DISCOVER",
        enabled: true,
        mentorSlug: cleanMentorSlug,
        slug: "15min",
        source: "demo",
      }),
      createSessionLinkRecord({
        id: `demo-${cleanMentorSlug}-30min`,
        title: "30 min Project Review",
        durationMinutes: 30,
        mode: "IN_PERSON",
        locationOrUrl: "Lab 3",
        visibility: "HIDDEN",
        enabled: true,
        mentorSlug: cleanMentorSlug,
        slug: "30min",
        source: "demo",
      }),
    ],
    upcoming: [{
      id: `demo-${cleanMentorSlug}-team-04`,
      title: "Team 04 Demo",
      startsAt: startsAt.toISOString(),
      location: "Lab 3",
      status: "SCHEDULED",
      source: "demo",
    }],
  };
}

function normalizeProficiency(value) {
  const proficiency = String(value || "").toUpperCase();
  return VALID_PROFICIENCIES.has(proficiency) ? proficiency : "";
}

function snapshotDate(snapshot) {
  const value = snapshot?.evaluatedAt || snapshot?.updatedAt || snapshot?.createdAt || snapshot?.timestamp;
  if (value?.toDate) return value.toDate().toISOString();
  if (value instanceof Date) return value.toISOString();
  return typeof value === "string" ? value : "";
}

export function computeSkillProgressions(evaluations = []) {
  const progressions = [];
  (Array.isArray(evaluations) ? evaluations : []).forEach((evaluation) => {
    if (!evaluation || typeof evaluation !== "object") return;
    const history = Array.isArray(evaluation.history) ? evaluation.history : [];
    const currentStatus = String(evaluation.status || "").toUpperCase();
    const hasEvaluatedRecord = history.length > 0
      || evaluation.criteriaRated === true
      || ["CHANGES_REQUESTED", "VERIFIED", "REJECTED"].includes(currentStatus);
    const levels = history
      .map((snapshot) => normalizeProficiency(snapshot?.proficiency || snapshot?.proficiencyLevel))
      .filter(Boolean);
    const currentLevel = evaluation.proficiencyRated === false || !hasEvaluatedRecord
      ? ""
      : normalizeProficiency(evaluation.proficiency || evaluation.proficiencyLevel);

    if (currentLevel && levels[levels.length - 1] !== currentLevel) levels.push(currentLevel);
    if (levels.length === 0) return;

    let transition = null;
    for (let index = 1; index < levels.length; index += 1) {
      if (levels[index - 1] !== levels[index]) {
        transition = {
          previousLevel: levels[index - 1],
          currentLevel: levels[index],
        };
      }
    }

    const latestSnapshot = history[history.length - 1] || {};
    const updatedAt = snapshotDate(latestSnapshot) || snapshotDate(evaluation);
    progressions.push({
      id: String(evaluation.id || `${evaluation.studentId || evaluation.studentName}:${evaluation.skillName}`),
      studentId: String(evaluation.studentId || ""),
      studentName: String(evaluation.studentName || "Student"),
      skillName: String(evaluation.skillName || "Skill"),
      projectTitle: String(evaluation.projectTitle || "Untitled project"),
      previousLevel: transition?.previousLevel || "—",
      currentLevel: transition?.currentLevel || levels[levels.length - 1],
      status: String(evaluation.status || latestSnapshot.status || "PENDING").toUpperCase(),
      updatedAt,
      source: evaluation.source || "firestore",
    });
  });

  return progressions.sort((left, right) => {
    const rightDate = Date.parse(right.updatedAt || "") || 0;
    const leftDate = Date.parse(left.updatedAt || "") || 0;
    return rightDate - leftDate;
  });
}

export function computeTopSkillGaps(evaluations = []) {
  const counts = new Map();
  (Array.isArray(evaluations) ? evaluations : []).forEach((evaluation) => {
    if (!evaluation || typeof evaluation !== "object") return;
    const labels = new Set();
    const taskLabel = String(evaluation.gapTask?.label || "").trim();
    if (taskLabel) labels.add(taskLabel);
    if (GAP_STATUSES.has(String(evaluation.status || "").toUpperCase())) {
      const skillName = String(evaluation.skillName || "").trim();
      if (skillName) labels.add(skillName);
    }
    labels.forEach((label) => {
      const key = label.toLowerCase();
      const existing = counts.get(key);
      counts.set(key, { label: existing?.label || label, count: (existing?.count || 0) + 1 });
    });
  });

  return [...counts.values()]
    .sort((left, right) => right.count - left.count || left.label.localeCompare(right.label))
    .slice(0, MAX_TOP_GAPS);
}

export function mentorPlanningStorageKey(mentorUid) {
  if (!mentorUid) throw new Error("A mentor UID is required to store planning data.");
  return `talentforge:mentor-planning:${mentorUid}`;
}

export function loadMentorPlanningData(mentorUid, storage = globalThis.localStorage) {
  const serialized = storage.getItem(mentorPlanningStorageKey(mentorUid));
  if (!serialized) return { links: [], upcoming: [] };
  const parsed = JSON.parse(serialized);
  if (
    !parsed ||
    typeof parsed !== "object" ||
    !Array.isArray(parsed.links) ||
    !Array.isArray(parsed.upcoming)
  ) {
    throw new Error("Saved mentor planning data has an invalid format.");
  }
  return { links: parsed.links, upcoming: parsed.upcoming };
}

export function saveMentorPlanningData(mentorUid, data, storage = globalThis.localStorage) {
  if (!data || !Array.isArray(data.links) || !Array.isArray(data.upcoming)) {
    throw new Error("Mentor planning data must contain link and upcoming-session lists.");
  }
  storage.setItem(mentorPlanningStorageKey(mentorUid), JSON.stringify(data));
}
