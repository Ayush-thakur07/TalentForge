import {
  collection,
  doc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from "firebase/firestore";
import { db } from "../config/firebase";

function assertApprovedMentor(mentor) {
  if (
    !mentor?.uid ||
    String(mentor.role || "").toUpperCase() !== "MENTOR" ||
    String(mentor.status || "").toUpperCase() !== "APPROVED"
  ) {
    throw new Error("An approved mentor account is required.");
  }
}

function normalizeSubmission(snapshot, sourceCollection) {
  const data = snapshot.data();
  return {
    id: snapshot.id,
    title: data.title || data.projectTitle || "Untitled project",
    status: data.status || "PENDING",
    teamMembers: Array.isArray(data.teamMembers) ? data.teamMembers : [],
    commits: Array.isArray(data.commits) ? data.commits : [],
    skillTags: Array.isArray(data.skillTags) ? data.skillTags : [],
    vivaQuestions: Array.isArray(data.vivaQuestions) ? data.vivaQuestions : [],
    ...data,
    sourceCollection,
  };
}

export async function listAssignedSubmissions(mentor) {
  assertApprovedMentor(mentor);
  const loadCollection = async (name) => {
    const snapshot = await getDocs(query(
      collection(db, name),
      where("assignedMentorUid", "==", mentor.uid),
    ));
    return snapshot.docs.map((snapshotDocument) => normalizeSubmission(snapshotDocument, name));
  };
  const [submissionDocs, projectDocs] = await Promise.all([
    loadCollection("project_submissions"),
    loadCollection("projects"),
  ]);
  const byId = new Map();
  [...projectDocs, ...submissionDocs].forEach((project) => byId.set(project.id, project));
  return [...byId.values()];
}

export function subscribeAssignedSubmissions(mentor, onUpdate, onError) {
  assertApprovedMentor(mentor);
  const collections = ["projects", "project_submissions"];
  const collectionResults = new Map();
  const readyCollections = new Set();
  const unsubscriptions = collections.map((name) => onSnapshot(
    query(collection(db, name), where("assignedMentorUid", "==", mentor.uid)),
    (snapshot) => {
      collectionResults.set(name, snapshot.docs.map((document) => normalizeSubmission(document, name)));
      readyCollections.add(name);
      if (readyCollections.size !== collections.length) return;
      const byId = new Map();
      collections.forEach((collectionName) => {
        collectionResults.get(collectionName).forEach((project) => byId.set(project.id, project));
      });
      onUpdate([...byId.values()]);
    },
    onError,
  ));
  return () => unsubscriptions.forEach((unsubscribe) => unsubscribe());
}

function stableValue(value) {
  if (Array.isArray(value)) return value.map(stableValue);
  if (!value || typeof value !== "object") return value;
  return Object.keys(value).sort().reduce((result, key) => {
    result[key] = stableValue(value[key]);
    return result;
  }, {});
}

export async function createSnapshotHash(payload) {
  if (!globalThis.crypto?.subtle) {
    throw new Error("This browser does not support SHA-256 snapshots.");
  }
  const canonicalPayload = JSON.stringify(stableValue(payload));
  const digest = await globalThis.crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(canonicalPayload),
  );
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

export async function requestSubmissionChanges(mentor, project, feedback) {
  assertApprovedMentor(mentor);
  const cleanFeedback = String(feedback || "").trim();
  if (!cleanFeedback || cleanFeedback.length > 1000) {
    throw new Error("Feedback is required and must be 1,000 characters or fewer.");
  }
  if (project?.isDemo) {
    return { ...project, status: "CHANGES_REQUESTED", changeFeedback: cleanFeedback };
  }
  const collectionName = project.sourceCollection || "project_submissions";
  await updateDoc(doc(db, collectionName, project.id), {
    status: "CHANGES_REQUESTED",
    changeFeedback: cleanFeedback,
    changesRequestedBy: mentor.uid,
    changesRequestedAt: serverTimestamp(),
  });
  return { ...project, status: "CHANGES_REQUESTED", changeFeedback: cleanFeedback };
}

export async function verifySubmission(mentor, project, endorsedSkills) {
  assertApprovedMentor(mentor);
  if (!Array.isArray(project?.vivaQuestions) || project.vivaQuestions.length < 3) {
    throw new Error("Complete all three viva question checks before verification.");
  }
  if (project.vivaQuestions.some((question) => !question.passed)) {
    throw new Error("Mark all three viva questions as passed before verification.");
  }

  const verifiedAt = new Date();
  const payload = {
    projectId: project.id,
    title: project.title,
    teamMembers: project.teamMembers || [],
    repoUrl: project.repoUrl || "",
    skillTags: project.skillTags || [],
    commits: project.commits || [],
    vivaQuestions: project.vivaQuestions,
    endorsedSkills: [...endorsedSkills].sort(),
    verifiedBy: mentor.uid,
    verifiedAt: verifiedAt.toISOString(),
  };
  const snapshotHash = await createSnapshotHash(payload);
  const verifiedFields = {
    status: "VERIFIED",
    vivaPassed: true,
    vivaQuestions: project.vivaQuestions,
    verifiedBy: mentor.uid,
    verifiedAt: project.isDemo ? verifiedAt : serverTimestamp(),
    endorsedSkills: payload.endorsedSkills,
    snapshotHash,
  };
  if (!project.isDemo) {
    await updateDoc(doc(db, project.sourceCollection || "project_submissions", project.id), verifiedFields);
  }
  return { ...project, ...verifiedFields };
}

export function createDemoSubmissions(mentor) {
  const assignedMentorUid = mentor.uid;
  return [
    {
      id: `demo-${assignedMentorUid}-distributed-queue-t04`,
      isDemo: true,
      assignedMentorUid,
      title: "Distributed Queue Engine",
      teamLabel: "T04",
      cohort: "CSE 2026",
      semester: "Semester 6",
      summary: "A student-built queue service with a retry-safe worker and a small React monitoring view.",
      repoUrl: "https://github.com/example/distributed-queue",
      demoUrl: "https://example.com/distributed-queue",
      repoStatus: "Connected",
      skillTags: ["React", "MySQL", "Distributed Systems"],
      teamMembers: [
        { uid: "student-demo-aarav", name: "Aarav Sharma", role: "Backend", skills: ["MySQL"] },
        { uid: "student-demo-mira", name: "Mira Kapoor", role: "Frontend", skills: ["React"] },
      ],
      commits: [
        { uid: "student-demo-aarav", name: "Aarav Sharma", count: 48, percentage: 68 },
        { uid: "student-demo-mira", name: "Mira Kapoor", count: 23, percentage: 32 },
      ],
      vivaQuestions: [
        { id: "q1", member: "Aarav Sharma", text: "How do you prevent duplicate job processing?", passed: false },
        { id: "q2", member: "Mira Kapoor", text: "How does the UI handle a retry after a timeout?", passed: false },
        { id: "q3", member: "Aarav Sharma", text: "What database constraint guarantees queue ordering?", passed: false },
      ],
      status: "PENDING",
      skillClaims: [
        {
          id: "demo-aarav-mysql",
          studentId: "student-demo-aarav",
          skillName: "MySQL",
          status: "PENDING",
          proficiency: "ADVANCED",
          criteria: {
            technical: 4,
            implementation: 5,
            codeQuality: 4,
            problemSolving: 5,
            understanding: 4,
          },
          peerCheckRequired: true,
          peerCheckReason: "Advanced claim",
          history: [],
        },
        {
          id: "demo-mira-react",
          studentId: "student-demo-mira",
          skillName: "React",
          status: "PENDING",
          proficiency: "INTERMEDIATE",
          criteria: {
            technical: 3,
            implementation: 4,
            codeQuality: 3,
            problemSolving: 3,
            understanding: 4,
          },
          peerCheckRequired: false,
          history: [],
        },
      ],
    },
    {
      id: `demo-${assignedMentorUid}-campus-lab-scheduler-t12`,
      isDemo: true,
      assignedMentorUid,
      title: "Campus Lab Scheduler",
      teamLabel: "T12",
      cohort: "CSE 2026",
      semester: "Semester 5",
      summary: "A lab booking API with conflict checks and a student-facing schedule view.",
      repoUrl: "https://github.com/example/campus-lab-scheduler",
      repoStatus: "Connected",
      skillTags: ["REST APIs"],
      teamMembers: [
        { uid: "student-demo-rohan", name: "Rohan Verma", role: "Backend", skills: ["REST APIs"] },
      ],
      commits: [
        { uid: "student-demo-rohan", name: "Rohan Verma", count: 19, percentage: 100 },
      ],
      vivaQuestions: [
        { id: "q4", member: "Rohan Verma", text: "How does the API prevent two bookings for the same lab slot?", passed: false },
        { id: "q5", member: "Rohan Verma", text: "How are invalid time ranges handled?", passed: false },
        { id: "q6", member: "Rohan Verma", text: "What response does a client receive for a booking conflict?", passed: false },
      ],
      status: "CHANGES_REQUESTED",
      changeFeedback: "Add evidence for conflict handling and validation.",
      skillClaims: [
        {
          id: "demo-rohan-rest-apis",
          studentId: "student-demo-rohan",
          skillName: "REST APIs",
          status: "CHANGES_REQUESTED",
          proficiency: "BEGINNER",
          criteria: {
            technical: 2,
            implementation: 3,
            codeQuality: 2,
            problemSolving: 3,
            understanding: 3,
          },
          peerCheckRequired: false,
          note: "Add evidence for conflict handling and validation.",
          history: [],
        },
      ],
    },
  ];
}

function csvCell(value) {
  let text = Array.isArray(value) ? value.join(", ") : String(value ?? "");
  if (/^[\s]*[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

export function downloadVerifiedProjects(projects, mentorName) {
  const rows = [
    ["Project Title", "Team Members", "Repo URL", "Verified Skills", "Viva Passed", "Mentor Name", "Verified Date", "Snapshot Hash"],
    ...projects
      .filter((project) => project.status === "VERIFIED")
      .map((project) => [
        project.title,
        project.teamMembers.map((member) => member.name).join("; "),
        project.repoUrl,
        project.endorsedSkills,
        project.vivaPassed ? "Yes" : "No",
        mentorName,
        project.verifiedAt?.toDate?.()?.toISOString?.() || project.verifiedAt?.toISOString?.() || "",
        project.snapshotHash,
      ]),
  ];
  const csv = rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "talentforge-verified-projects.csv";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
