import { beforeEach, describe, expect, jest, test } from "@jest/globals";
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  runTransaction,
  setDoc,
} from "firebase/firestore";
import {
  profileProjectDocumentId,
  saveStudentProfileProjectEvaluation,
  subscribeStudentProfileProjects,
  syncStudentProfileProjects,
} from "./studentProfileProjectService";

jest.mock("firebase/firestore", () => ({
  collection: jest.fn((_db, name) => ({ name })),
  deleteDoc: jest.fn(),
  doc: jest.fn((_db, collectionName, id) => ({ collectionName, id })),
  getDocs: jest.fn(),
  onSnapshot: jest.fn(),
  query: jest.fn((...parts) => parts),
  runTransaction: jest.fn(),
  serverTimestamp: jest.fn(() => "SERVER_TIMESTAMP"),
  setDoc: jest.fn(),
  where: jest.fn((...args) => args),
}));
jest.mock("../config/firebase", () => ({ db: {} }));

const student = {
  uid: "student-1",
  role: "STUDENT",
  status: "ACTIVE",
  tenantId: "northcampus.edu",
  name: "Student One",
  headline: "Computer science student",
  university: "TalentForge University",
  year: "Third year",
  location: "Chandigarh",
};
const mentor = {
  uid: "mentor-1",
  role: "MENTOR",
  status: "APPROVED",
  name: "Mentor One",
  tenantId: "northcampus.edu",
};
const profileProject = {
  id: 1700000000000,
  title: "Queue Engine",
  description: "A resilient queue implementation.",
  technologies: ["React", "Node.js"],
  link: "https://github.com/student/queue",
};
const scores = {
  technicalImplementation: 4,
  codeQuality: 4,
  problemSolving: 3,
  functionality: 5,
  technologyUsage: 4,
  innovationExecution: 3,
};

describe("student profile project sharing and evaluation", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    getDocs.mockResolvedValue({ docs: [] });
    setDoc.mockResolvedValue(undefined);
    deleteDoc.mockResolvedValue(undefined);
  });

  test("uses a stable student/project identity and mirrors existing Profile fields", async () => {
    expect(profileProjectDocumentId(student.uid, profileProject.id)).toBe(
      "student-1__1700000000000",
    );
    await syncStudentProfileProjects(student, [profileProject]);

    expect(collection).toHaveBeenCalledWith({}, "student_profile_projects");
    expect(setDoc).toHaveBeenCalledWith(
      expect.objectContaining({
        collectionName: "student_profile_projects",
        id: "student-1__1700000000000",
      }),
      expect.objectContaining({
        studentUid: student.uid,
        studentTenantId: student.tenantId,
        projectId: "1700000000000",
        studentName: "Student One",
        studentUniversity: "TalentForge University",
        title: "Queue Engine",
        description: "A resilient queue implementation.",
        technologies: ["React", "Node.js"],
        link: "https://github.com/student/queue",
        source: "PROFILE",
        updatedAt: "SERVER_TIMESTAMP",
      }),
    );
  });

  test("removes Firestore mirrors when their Profile project is deleted", async () => {
    getDocs.mockResolvedValue({
      docs: [
        { id: "student-1__1700000000000", ref: "keep-ref" },
        { id: "student-1__deleted-project", ref: "delete-ref" },
      ],
    });
    await syncStudentProfileProjects(student, [profileProject]);
    expect(deleteDoc).toHaveBeenCalledWith("delete-ref");
  });

  test("rejects malformed or duplicate projects before writing", async () => {
    await expect(syncStudentProfileProjects(mentor, [profileProject])).rejects.toThrow("active student");
    await expect(syncStudentProfileProjects(student, [{
      ...profileProject,
      description: "x".repeat(5001),
    }])).rejects.toThrow("5,000 characters");
    await expect(syncStudentProfileProjects(student, [profileProject, profileProject]))
      .rejects.toThrow("unique identifiers");
    expect(setDoc).not.toHaveBeenCalled();
  });

  test("subscribes approved mentors to shared Profile projects and their own evaluations", () => {
    const listeners = [];
    const stop = jest.fn();
    onSnapshot.mockImplementation((_query, onUpdate) => {
      listeners.push(onUpdate);
      return stop;
    });
    const onUpdate = jest.fn();
    const unsubscribe = subscribeStudentProfileProjects(mentor, onUpdate, jest.fn());
    const projectDoc = {
      id: "student-1__1700000000000",
      data: () => ({
        studentUid: student.uid,
        projectId: "1700000000000",
        title: "Queue Engine",
      }),
    };
    const evaluationDoc = {
      id: "evaluation-1",
      data: () => ({
        projectDocumentId: "student-1__1700000000000",
        status: "EVALUATED",
        feedback: "Clear and robust implementation.",
      }),
    };

    listeners[0]({ docs: [projectDoc] });
    expect(onUpdate).not.toHaveBeenCalled();
    listeners[1]({ docs: [evaluationDoc] });
    expect(onUpdate).toHaveBeenCalledWith([
      expect.objectContaining({
        id: "1700000000000",
        documentId: "student-1__1700000000000",
        sourceCollection: "student_profile_projects",
        evaluation: expect.objectContaining({ status: "EVALUATED" }),
      }),
    ]);

    unsubscribe();
    expect(stop).toHaveBeenCalledTimes(2);
  });

  test("saves a validated evaluation and records the prior version on update", async () => {
    const existingEvaluation = {
      status: "UNDER_REVIEW",
      scores: { ...scores, codeQuality: 3 },
      feedback: "First detailed evaluation.",
      strengths: "Good functionality",
      weaknesses: "Needs stronger tests",
      improvements: "Add automated tests",
      history: [],
      createdAt: "FIRST_CREATED",
    };
    const transactionSet = jest.fn();
    runTransaction.mockImplementationOnce(async (_db, callback) => callback({
      get: async (reference) => ({
        exists: () => reference.collectionName === "student_profile_projects"
          || reference.collectionName === "student_profile_project_evaluations",
        data: () => reference.collectionName === "student_profile_projects"
          ? {
            studentUid: student.uid,
            projectId: "1700000000000",
            studentName: student.name,
          }
          : existingEvaluation,
      }),
      set: transactionSet,
    }));

    const saved = await saveStudentProfileProjectEvaluation(
      mentor,
      {
        documentId: "student-1__1700000000000",
        projectId: "1700000000000",
        studentUid: student.uid,
        studentName: student.name,
      },
      {
        status: "EVALUATED",
        scores,
        feedback: "The implementation is well explained.",
        strengths: "Good functionality",
        weaknesses: "Needs stronger tests",
        improvements: "Add automated tests",
      },
    );

    expect(saved.status).toBe("EVALUATED");
    expect(saved.history).toHaveLength(1);
    expect(saved.history[0]).toEqual(expect.objectContaining({
      status: "UNDER_REVIEW",
      feedback: "First detailed evaluation.",
    }));
    expect(transactionSet).toHaveBeenCalledWith(
      expect.objectContaining({
        collectionName: "student_profile_project_evaluations",
      }),
      expect.objectContaining({
        mentorUid: mentor.uid,
        studentUid: student.uid,
        status: "EVALUATED",
        scores,
        history: [expect.objectContaining({ status: "UNDER_REVIEW" })],
        createdAt: "FIRST_CREATED",
        updatedAt: "SERVER_TIMESTAMP",
      }),
    );
    expect(doc).toHaveBeenCalledWith(
      {},
      "student_profile_project_evaluations",
      "student-1__1700000000000__mentor-1",
    );
  });

  test("rejects invalid scores and incomplete feedback before starting a transaction", async () => {
    await expect(saveStudentProfileProjectEvaluation(
      mentor,
      {
        documentId: "student-1__1700000000000",
        projectId: "1700000000000",
        studentUid: student.uid,
      },
      {
        status: "EVALUATED",
        scores: { ...scores, functionality: 6 },
        feedback: "Long enough feedback.",
        strengths: "Strong work",
        weaknesses: "Needs review",
        improvements: "Add tests",
      },
    )).rejects.toThrow("score from 1 to 5");
    expect(runTransaction).not.toHaveBeenCalled();
  });
});
