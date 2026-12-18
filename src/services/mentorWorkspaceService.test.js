import { beforeEach, describe, expect, jest, test } from "@jest/globals";
import { webcrypto } from "node:crypto";
import { onSnapshot, serverTimestamp, updateDoc } from "firebase/firestore";
import {
  createDemoSubmissions,
  createSnapshotHash,
  subscribeAssignedSubmissions,
  requestSubmissionChanges,
  verifySubmission,
} from "./mentorWorkspaceService";

jest.mock("firebase/firestore", () => ({
  collection: jest.fn((_db, name) => ({ name })),
  doc: jest.fn((_db, collectionName, id) => ({ collectionName, id })),
  getDocs: jest.fn(),
  onSnapshot: jest.fn(),
  query: jest.fn((...parts) => parts),
  serverTimestamp: jest.fn(() => "SERVER_TIMESTAMP"),
  updateDoc: jest.fn(),
  where: jest.fn((...args) => args),
}));
jest.mock("../config/firebase", () => ({ db: {} }));

const mentor = { uid: "mentor-1", role: "MENTOR", status: "APPROVED" };
const project = {
  id: "project-1",
  sourceCollection: "project_submissions",
  title: "Queue Engine",
  status: "PENDING",
  teamMembers: [{ name: "Student A", uid: "student-1" }],
  repoUrl: "https://github.com/acme/queue",
  skillTags: ["React", "MySQL"],
  commits: [{ name: "Student A", count: 10, percentage: 100 }],
  vivaQuestions: [
    { id: "q1", member: "Student A", text: "Question one?", passed: true },
    { id: "q2", member: "Student A", text: "Question two?", passed: true },
    { id: "q3", member: "Student A", text: "Question three?", passed: true },
  ],
};

describe("mentor workspace actions", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    Object.defineProperty(globalThis, "crypto", {
      configurable: true,
      value: webcrypto,
    });
    updateDoc.mockResolvedValue(undefined);
  });

  test("verifies the project with endorsements, viva evidence, and a SHA-256 snapshot", async () => {
    const result = await verifySubmission(mentor, project, ["React", "MySQL"]);

    expect(result.status).toBe("VERIFIED");
    expect(result.vivaPassed).toBe(true);
    expect(result.verifiedBy).toBe(mentor.uid);
    expect(result.endorsedSkills).toEqual(["MySQL", "React"]);
    expect(result.snapshotHash).toMatch(/^[a-f0-9]{64}$/);
    expect(updateDoc).toHaveBeenCalledWith(
      expect.any(Object),
      expect.objectContaining({
        status: "VERIFIED",
        endorsedSkills: ["MySQL", "React"],
        vivaQuestions: project.vivaQuestions,
        snapshotHash: result.snapshotHash,
        verifiedAt: serverTimestamp(),
      }),
    );
  });

  test("produces the same hash for payloads with different object key order", async () => {
    const first = await createSnapshotHash({ title: "Project", member: { uid: "one", name: "A" } });
    const second = await createSnapshotHash({ member: { name: "A", uid: "one" }, title: "Project" });
    expect(first).toBe(second);
    expect(first).toMatch(/^[a-f0-9]{64}$/);
  });

  test("does not verify a project until all three viva checks pass", async () => {
    await expect(verifySubmission(mentor, {
      ...project,
      vivaQuestions: project.vivaQuestions.slice(0, 2),
    }, ["React"])).rejects.toThrow("all three viva");
    await expect(verifySubmission(mentor, {
      ...project,
      vivaQuestions: project.vivaQuestions.map((question, index) => (
        index === 1 ? { ...question, passed: false } : question
      )),
    }, ["React"])).rejects.toThrow("all three viva");
    expect(updateDoc).not.toHaveBeenCalled();
  });

  test("requires feedback and moves a submission into changes requested", async () => {
    await expect(requestSubmissionChanges(mentor, project, "  ")).rejects.toThrow("Feedback is required");

    const result = await requestSubmissionChanges(mentor, project, "Please add failure-case coverage.");
    expect(result.status).toBe("CHANGES_REQUESTED");
    expect(result.changeFeedback).toBe("Please add failure-case coverage.");
    expect(updateDoc).toHaveBeenCalledWith(
      expect.any(Object),
      expect.objectContaining({
        status: "CHANGES_REQUESTED",
        changeFeedback: "Please add failure-case coverage.",
        changesRequestedBy: mentor.uid,
        changesRequestedAt: serverTimestamp(),
      }),
    );
  });

  test("subscribes to both assigned-project collections and emits live updates", () => {
    const listeners = [];
    const unsubscribe = jest.fn();
    onSnapshot.mockImplementation((_query, onNext) => {
      listeners.push(onNext);
      return unsubscribe;
    });
    const onUpdate = jest.fn();
    const stopListening = subscribeAssignedSubmissions(mentor, onUpdate, jest.fn());
    const snapshot = (id, title) => ({
      id,
      data: () => ({ title, status: "PENDING", assignedMentorUid: mentor.uid }),
    });

    listeners[0]({ docs: [snapshot("project-a", "Project A")] });
    expect(onUpdate).not.toHaveBeenCalled();
    listeners[1]({ docs: [snapshot("submission-b", "Submission B")] });
    expect(onUpdate).toHaveBeenCalledWith(expect.arrayContaining([
      expect.objectContaining({ id: "project-a", sourceCollection: "projects" }),
      expect.objectContaining({ id: "submission-b", sourceCollection: "project_submissions" }),
    ]));

    stopListening();
    expect(unsubscribe).toHaveBeenCalledTimes(2);
  });

  test("seeds three project-linked demo skill claims across two teams", () => {
    const projects = createDemoSubmissions(mentor);
    const claims = projects.flatMap((demoProject) => demoProject.skillClaims);

    expect(projects).toHaveLength(2);
    expect(claims).toHaveLength(3);
    expect(claims.map((claim) => `${claim.studentId}:${claim.skillName}`)).toEqual([
      "student-demo-aarav:MySQL",
      "student-demo-mira:React",
      "student-demo-rohan:REST APIs",
    ]);
    expect(projects.every((demoProject) => demoProject.isDemo)).toBe(true);
    expect(claims.find((claim) => claim.studentId === "student-demo-aarav")).toEqual(
      expect.objectContaining({ proficiency: "ADVANCED", peerCheckRequired: true }),
    );
    expect(claims.find((claim) => claim.studentId === "student-demo-rohan").status).toBe("CHANGES_REQUESTED");
  });
});
