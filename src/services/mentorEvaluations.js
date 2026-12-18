export const EVALUATION_CRITERIA = [
  ["technical", "Technical"],
  ["implementation", "Implementation"],
  ["codeQuality", "Code Quality"],
  ["problemSolving", "Problem Solving"],
  ["understanding", "Understanding"],
];

const VALID_STATUSES = new Set([
  "PENDING",
  "CHANGES_REQUESTED",
  "VERIFIED",
  "REJECTED",
]);
const VALID_PROFICIENCIES = new Set(["BEGINNER", "INTERMEDIATE", "ADVANCED"]);

function normalizeStatus(value) {
  const status = String(value || "PENDING").toUpperCase();
  if (status === "SUBMITTED" || status === "PENDING_REVIEW") return "PENDING";
  return VALID_STATUSES.has(status) ? status : "PENDING";
}

function normalizeProficiency(value) {
  const proficiency = String(value || "INTERMEDIATE").toUpperCase();
  return VALID_PROFICIENCIES.has(proficiency) ? proficiency : "INTERMEDIATE";
}

function normalizeScore(value) {
  const score = Number(value);
  return Number.isFinite(score) ? Math.min(5, Math.max(1, Math.round(score))) : 3;
}

function normalizeCriteria(criteria = {}) {
  return Object.fromEntries(EVALUATION_CRITERIA.map(([key]) => [key, normalizeScore(criteria[key])]));
}

function skillNameOf(skill) {
  if (typeof skill === "string") return skill.trim();
  return String(skill?.skillName || skill?.name || skill?.skill || "").trim();
}

function normalizedDueDate(value) {
  if (value?.toDate) return value.toDate().toISOString().slice(0, 10);
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return typeof value === "string" ? value : "";
}

function findMember(members, claim) {
  const studentId = claim.studentId || claim.studentUid || claim.uid;
  return members.find((member) => (
    (studentId && (member.uid === studentId || member.id === studentId))
    || (claim.studentName && member.name === claim.studentName)
  )) || {};
}

function commitContext(project, claim, member) {
  const supplied = claim.commitShare ?? member.commitShare;
  if (typeof supplied === "number" || (supplied && typeof supplied === "object")) return supplied;
  const memberId = claim.studentId || claim.studentUid || member.uid || member.id;
  const contribution = (Array.isArray(project.commits) ? project.commits : []).find((entry) => (
    (memberId && (entry.uid === memberId || entry.studentId === memberId))
    || (member.name && entry.name === member.name)
  ));
  if (!contribution) return null;
  return {
    percentage: Number.isFinite(Number(contribution.percentage)) ? Number(contribution.percentage) : null,
    count: Number.isFinite(Number(contribution.count)) ? Number(contribution.count) : null,
  };
}

export function shouldRequirePeerCheck(explicitFlag, proficiency) {
  return Boolean(explicitFlag) || normalizeProficiency(proficiency) === "ADVANCED";
}

function normalizeEvaluation(project, claim, member, skillName, index, source) {
  const proficiencyValue = claim.proficiency || claim.selfReportedProficiency || member.proficiency || project.proficiency;
  const proficiency = normalizeProficiency(proficiencyValue);
  const explicitPeerCheck = Boolean(
    claim.peerCheckRequired ?? member.peerCheckRequired ?? project.peerCheckRequired,
  );
  const peerCheckRequired = shouldRequirePeerCheck(explicitPeerCheck, proficiency);
  const peerCheckReason = peerCheckRequired
    ? claim.peerCheckReason || member.peerCheckReason || project.peerCheckReason
      || (proficiency === "ADVANCED" ? "Advanced claim" : "Peer check required")
    : null;
  const studentId = claim.studentId || claim.studentUid || claim.uid || member.uid || member.id || "";
  const studentName = claim.studentName || member.name || member.displayName || project.studentName || "Student";
  const projectId = String(project.id || project.projectId || "unknown-project");
  const normalizedSkillName = skillNameOf(skillName || claim);
  const criteriaValue = claim.criteria || member.criteria || project.criteria;
  const historyValue = claim.history || member.history || project.history;
  const gapTaskValue = claim.gapTask || member.gapTask || project.gapTask;
  const teamLabel = project.teamLabel || project.teamName || project.cohort || "Assigned team";
  const slug = normalizedSkillName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

  return {
    id: String(claim.id || `${projectId}:${studentId || studentName}:${slug || index}`),
    source,
    projectId,
    projectTitle: String(project.title || project.projectTitle || "Untitled project"),
    receivedAt: claim.receivedAt || claim.createdAt || project.receivedAt || project.createdAt || project.submittedAt || null,
    evaluatedAt: claim.evaluatedAt || claim.updatedAt || project.evaluatedAt || project.updatedAt || null,
    teamLabel: String(teamLabel),
    cohort: String(project.cohort || ""),
    semester: String(project.semester || ""),
    studentName: String(studentName),
    studentId: String(studentId),
    skillName: normalizedSkillName,
    repoUrl: String(claim.repoUrl || project.repoUrl || ""),
    demoUrl: String(claim.demoUrl || project.demoUrl || project.deploymentUrl || ""),
    commitShare: commitContext(project, claim, member),
    projectSummary: String(
      claim.projectSummary || project.projectSummary || project.summary || project.description || "",
    ).trim().slice(0, 280),
    status: normalizeStatus(claim.status || project.status),
    proficiency,
    proficiencyRated: VALID_PROFICIENCIES.has(String(proficiencyValue || "").toUpperCase()),
    criteria: normalizeCriteria(criteriaValue),
    criteriaRated: Boolean(criteriaValue && EVALUATION_CRITERIA.every(([key]) => (
      Number.isFinite(Number(criteriaValue[key])) && Number(criteriaValue[key]) >= 1 && Number(criteriaValue[key]) <= 5
    ))),
    peerCheckRequired,
    peerCheckExplicit: explicitPeerCheck,
    peerCheckReason,
    gapTask: gapTaskValue && typeof gapTaskValue === "object"
      ? {
        label: String(gapTaskValue.label || ""),
        dueDate: normalizedDueDate(gapTaskValue.dueDate),
      }
      : null,
    note: String(claim.note || project.changeFeedback || ""),
    history: Array.isArray(historyValue) ? historyValue.map((item) => ({ ...item })) : [],
  };
}

function explicitSkillClaims(project) {
  const candidates = project.skillClaims || project.skillEvaluations || project.skillItems;
  return Array.isArray(candidates) ? candidates : [];
}

export function normalizeEvaluationRows(projects = []) {
  return projects.flatMap((project) => {
    if (!project || typeof project !== "object") return [];
    const source = project.sourceCollection
      ? "firestore"
      : project.source === "demo" || project.isDemo
        ? "demo"
        : "firestore";
    const members = Array.isArray(project.teamMembers) ? project.teamMembers : [];
    const claims = explicitSkillClaims(project);

    if (claims.length > 0) {
      return claims.flatMap((claim, index) => {
        if (!claim || typeof claim !== "object") return [];
        const member = findMember(members, claim);
        const skillName = skillNameOf(claim);
        return skillName
          ? [normalizeEvaluation(project, claim, member, skillName, index, source)]
          : [];
      });
    }

    return members.flatMap((member, memberIndex) => {
      const memberSkills = member.skillClaims || member.skills || member.skillTags;
      const skills = Array.isArray(memberSkills) && memberSkills.length > 0
        ? memberSkills
        : (Array.isArray(project.skillTags) ? project.skillTags : []);
      return skills.flatMap((skill, skillIndex) => {
        const skillName = skillNameOf(skill);
        if (!skillName) return [];
        const claim = skill && typeof skill === "object" ? skill : {};
        return [normalizeEvaluation(
          project,
          claim,
          member,
          skillName,
          `${memberIndex}-${skillIndex}`,
          source,
        )];
      });
    });
  });
}

export function averageCriteriaScore(criteria) {
  const values = EVALUATION_CRITERIA
    .map(([key]) => Number(criteria?.[key]))
    .filter((value) => Number.isFinite(value) && value >= 1 && value <= 5);
  return values.length
    ? Number((values.reduce((sum, value) => sum + value, 0) / values.length).toFixed(1))
    : null;
}

export function validateEvaluationNote(outcome, note) {
  if (outcome !== "REJECTED") return "";
  const cleanNote = String(note || "").trim();
  if (cleanNote.length < 3) return "Add a short reason so the student knows why this claim was rejected.";
  if (cleanNote.length > 300) return "Keep the rejection reason to 300 characters or fewer.";
  return "";
}

function csvCell(value) {
  let text = String(value ?? "");
  if (/^[\s]*[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

export function createEvaluationCsv(rows) {
  const header = [
    "Student",
    "Skill",
    "Project",
    "Proficiency",
    "Status",
    "Average Criteria Score",
    "Peer Check Required",
    "Gap Task",
  ];
  const records = (Array.isArray(rows) ? rows : []).map((row) => [
    row.studentName,
    row.skillName,
    row.projectTitle,
    row.proficiency,
    row.status,
    row.criteriaRated ? averageCriteriaScore(row.criteria) : "",
    row.peerCheckRequired ? "Yes" : "No",
    [row.gapTask?.label, row.gapTask?.dueDate].filter(Boolean).join(" · "),
  ]);
  return [header, ...records].map((record) => record.map(csvCell).join(",")).join("\r\n");
}
