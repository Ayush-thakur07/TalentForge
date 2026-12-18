import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  where,
} from "firebase/firestore";
import { db } from "../config/firebase";

export const PROFILE_PROJECT_COLLECTION = "student_profile_projects";
export const PROFILE_EVALUATION_COLLECTION = "student_profile_project_evaluations";

export const PROFILE_EVALUATION_CRITERIA = [
  ["technicalImplementation", "Technical implementation"],
  ["codeQuality", "Code quality"],
  ["problemSolving", "Problem-solving approach"],
  ["functionality", "Project functionality"],
  ["technologyUsage", "Technology usage"],
  ["innovationExecution", "Innovation and overall execution"],
];

export const PROFILE_EVALUATION_STATUSES = [
  "PENDING",
  "UNDER_REVIEW",
  "EVALUATED",
  "CHANGES_REQUESTED",
  "REJECTED",
];

const HISTORY_LIMIT = 20;

function assertApprovedMentor(mentor) {
  if (
    !mentor?.uid
    || String(mentor.role || "").toUpperCase() !== "MENTOR"
    || String(mentor.status || "").toUpperCase() !== "APPROVED"
  ) {
    throw new Error("An approved mentor account is required.");
  }
}

function encodedIdPart(value) {
  return encodeURIComponent(String(value)).replace(/_/g, "%5F");
}

export function profileProjectDocumentId(studentUid, projectId) {
  if (!studentUid || projectId === undefined || projectId === null || String(projectId).trim() === "") {
    throw new Error("A student and project identifier are required.");
  }
  return `${encodedIdPart(studentUid)}__${encodedIdPart(projectId)}`;
}

function optionalText(value, label, maxLength) {
  if (value !== undefined && value !== null && !["string", "number"].includes(typeof value)) {
    throw new Error(`${label} must be plain text.`);
  }
  const text = String(value || "").trim();
  if (text.length > maxLength) {
    throw new Error(`${label} must be ${maxLength.toLocaleString()} characters or fewer.`);
  }
  return text;
}

function normalizeProfileProject(user, project) {
  if (!project || typeof project !== "object" || Array.isArray(project)) {
    throw new Error("Each profile project must be a valid project object.");
  }
  const studentUid = String(user.uid || "");
  const projectId = String(project.id ?? project.projectId ?? "").trim();
  const title = optionalText(project.title, "Project title", 160);
  const description = optionalText(project.description, "Project description", 5000);
  const technologies = Array.isArray(project.technologies)
    ? project.technologies.map((technology) => optionalText(technology, "Technology", 80)).filter(Boolean)
    : [];

  if (!studentUid || !projectId || projectId.length > 200 || !title || !description) {
    throw new Error("Each profile project must have an identifier, title, and description.");
  }
  if (technologies.length > 30) {
    throw new Error("A project can list no more than 30 technologies.");
  }

  const link = optionalText(project.link, "Project link", 2048);
  const repoUrl = optionalText(project.repoUrl || project.githubUrl || "", "Repository link", 2048);
  const demoUrl = optionalText(project.demoUrl || project.demoLink || "", "Demo link", 2048);
  const studentTenantId = optionalText(user.tenantId || user.tenantDomain, "Student tenant", 200);
  const documentId = profileProjectDocumentId(studentUid, projectId);

  if (!studentTenantId) {
    throw new Error("The student account must belong to a tenant before publishing projects to mentors.");
  }

  return {
    documentId,
    data: {
      studentUid,
      studentTenantId,
      projectId,
      studentName: optionalText(user.name || user.fullName || user.displayName, "Student name", 120),
      studentHeadline: optionalText(user.headline, "Student headline", 200),
      studentUniversity: optionalText(user.university || user.college, "Student university", 200),
      studentYear: optionalText(user.year, "Student year", 40),
      title,
      description,
      technologies,
      link,
      repoUrl,
      demoUrl,
      source: "PROFILE",
      updatedAt: serverTimestamp(),
    },
  };
}

export async function syncStudentProfileProjects(user, projects) {
  if (
    !user?.uid
    || String(user.role || "").toUpperCase() !== "STUDENT"
    || String(user.status || "").toUpperCase() !== "ACTIVE"
  ) {
    throw new Error("An active student account is required to sync profile projects.");
  }
  if (!Array.isArray(projects)) {
    throw new Error("Profile projects must be a list.");
  }

  const normalizedProjects = projects.map((project) => normalizeProfileProject(user, project));
  const documentIds = new Set(normalizedProjects.map(({ documentId }) => documentId));
  if (documentIds.size !== normalizedProjects.length) {
    throw new Error("Profile projects must have unique identifiers.");
  }

  const projectCollection = collection(db, PROFILE_PROJECT_COLLECTION);
  const ownedSnapshot = await getDocs(query(
    projectCollection,
    where("studentUid", "==", user.uid),
  ));

  await Promise.all(normalizedProjects.map(({ documentId, data }) => (
    setDoc(doc(db, PROFILE_PROJECT_COLLECTION, documentId), data)
  )));

  const removedDocuments = ownedSnapshot.docs.filter((projectDocument) => (
    !documentIds.has(projectDocument.id)
  ));
  await Promise.all(removedDocuments.map((projectDocument) => deleteDoc(projectDocument.ref)));
}

function normalizeEvaluationDocument(snapshot) {
  const data = snapshot.data();
  return { ...data, id: snapshot.id };
}

export function subscribeStudentProfileProjects(mentor, onUpdate, onError) {
  assertApprovedMentor(mentor);
  const projectsById = new Map();
  const evaluationsByProject = new Map();
  const ready = new Set();
  const emit = () => {
    if (ready.size !== 2) return;
    onUpdate([...projectsById.values()].map((project) => ({
      ...project,
      evaluation: evaluationsByProject.get(project.documentId) || null,
    })));
  };

  const stopProjects = onSnapshot(
    query(
      collection(db, PROFILE_PROJECT_COLLECTION),
      where("studentTenantId", "==", mentor.tenantId || mentor.tenantDomain || ""),
    ),
    (snapshot) => {
      projectsById.clear();
      snapshot.docs.forEach((projectDocument) => {
        const data = projectDocument.data();
        projectsById.set(projectDocument.id, {
          ...data,
          id: String(data.projectId),
          technologies: Array.isArray(data.technologies)
            ? data.technologies.filter((technology) => typeof technology === "string")
            : [],
          documentId: projectDocument.id,
          sourceCollection: PROFILE_PROJECT_COLLECTION,
        });
      });
      ready.add("projects");
      emit();
    },
    onError,
  );
  const stopEvaluations = onSnapshot(
    query(
      collection(db, PROFILE_EVALUATION_COLLECTION),
      where("mentorUid", "==", mentor.uid),
    ),
    (snapshot) => {
      evaluationsByProject.clear();
      snapshot.docs.forEach((evaluationDocument) => {
        const evaluation = normalizeEvaluationDocument(evaluationDocument);
        evaluationsByProject.set(evaluation.projectDocumentId, evaluation);
      });
      ready.add("evaluations");
      emit();
    },
    onError,
  );

  return () => {
    stopProjects();
    stopEvaluations();
  };
}

function validateEvaluation(evaluation) {
  if (!PROFILE_EVALUATION_STATUSES.includes(evaluation?.status)) {
    throw new Error("Choose a valid evaluation status.");
  }
  const scores = {};
  for (const [key] of PROFILE_EVALUATION_CRITERIA) {
    const score = Number(evaluation?.scores?.[key]);
    if (!Number.isInteger(score) || score < 1 || score > 5) {
      throw new Error("Every evaluation criterion must have a score from 1 to 5.");
    }
    scores[key] = score;
  }

  const feedback = optionalText(evaluation.feedback, "Feedback", 3000);
  const strengths = optionalText(evaluation.strengths, "Strengths", 2000);
  const weaknesses = optionalText(evaluation.weaknesses, "Areas to improve", 2000);
  const improvements = optionalText(evaluation.improvements, "Suggested improvements", 2000);
  if (feedback.length < 10 || !strengths || !weaknesses || !improvements) {
    throw new Error("Provide detailed feedback, strengths, weaknesses, and practical improvements.");
  }

  return { scores, feedback, strengths, weaknesses, improvements };
}

export async function saveStudentProfileProjectEvaluation(mentor, project, evaluation) {
  assertApprovedMentor(mentor);
  if (!project?.documentId || !project.studentUid || !project.projectId) {
    throw new Error("The selected student profile project is missing its identity.");
  }
  const validated = validateEvaluation(evaluation);
  const projectRef = doc(db, PROFILE_PROJECT_COLLECTION, project.documentId);
  const evaluationId = `${project.documentId}__${encodedIdPart(mentor.uid)}`;
  const evaluationRef = doc(db, PROFILE_EVALUATION_COLLECTION, evaluationId);
  const savedAt = new Date();
  let savedEvaluation;

  await runTransaction(db, async (transaction) => {
    const [projectSnapshot, existingSnapshot] = await Promise.all([
      transaction.get(projectRef),
      transaction.get(evaluationRef),
    ]);
    if (!projectSnapshot.exists()) {
      throw new Error("This profile project is no longer available.");
    }
    const sourceProject = projectSnapshot.data();
    if (
      sourceProject.studentUid !== project.studentUid
      || String(sourceProject.projectId) !== String(project.projectId)
    ) {
      throw new Error("The selected project identity could not be verified.");
    }

    const existing = existingSnapshot.exists() ? existingSnapshot.data() : null;
    const previousHistory = Array.isArray(existing?.history) ? existing.history : [];
    const priorSnapshot = existing
      ? Object.fromEntries(Object.entries(existing).filter(([key]) => key !== "history"))
      : null;
    const history = priorSnapshot
      ? [...previousHistory, priorSnapshot].slice(-HISTORY_LIMIT)
      : [];
    const createdAt = existing?.createdAt || serverTimestamp();
    const nextEvaluation = {
      projectDocumentId: project.documentId,
      projectId: String(project.projectId),
      studentUid: project.studentUid,
      studentName: sourceProject.studentName || project.studentName || "Student",
      mentorUid: mentor.uid,
      mentorName: String(mentor.name || mentor.displayName || "Mentor").slice(0, 120),
      ...validated,
      status: evaluation.status,
      history,
      createdAt,
      updatedAt: serverTimestamp(),
    };
    transaction.set(evaluationRef, nextEvaluation);
    savedEvaluation = {
      ...nextEvaluation,
      id: evaluationId,
      createdAt: existing?.createdAt || savedAt,
      updatedAt: savedAt,
    };
  });

  return savedEvaluation;
}
