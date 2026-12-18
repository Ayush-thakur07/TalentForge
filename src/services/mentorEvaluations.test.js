import { describe, expect, test } from "@jest/globals";
import {
  averageCriteriaScore,
  createEvaluationCsv,
  normalizeEvaluationRows,
  shouldRequirePeerCheck,
  validateEvaluationNote,
} from "./mentorEvaluations";

describe("mentor evaluation mapping", () => {
  test("maps legacy team skill tags into student-linked rows", () => {
    const rows = normalizeEvaluationRows([{
      id: "team-project",
      sourceCollection: "project_submissions",
      title: "Campus Lab Scheduler",
      status: "PENDING_REVIEW",
      teamLabel: "T12",
      teamMembers: [{ uid: "student-1", name: "Rohan Verma" }],
      skillTags: ["REST APIs"],
    }]);

    expect(rows).toHaveLength(1);
    expect(rows[0]).toEqual(expect.objectContaining({
      source: "firestore",
      projectId: "team-project",
      projectTitle: "Campus Lab Scheduler",
      teamLabel: "T12",
      studentName: "Rohan Verma",
      studentId: "student-1",
      skillName: "REST APIs",
      status: "PENDING",
    }));
  });

  test("preserves per-skill state and prior history when mapping skill items", () => {
    const previousSnapshot = { outcome: "CHANGES_REQUESTED", note: "Add API tests." };
    const [row] = normalizeEvaluationRows([{
      id: "project-1",
      title: "Campus Lab Scheduler",
      teamMembers: [{ uid: "student-1", name: "Rohan Verma" }],
      skillClaims: [{
        id: "claim-1",
        studentId: "student-1",
        skillName: "REST APIs",
        status: "CHANGES_REQUESTED",
        proficiency: "BEGINNER",
        criteria: { technical: 2, implementation: 3, codeQuality: 3, problemSolving: 2, understanding: 3 },
        history: [previousSnapshot],
      }],
    }]);

    expect(row.id).toBe("claim-1");
    expect(row.status).toBe("CHANGES_REQUESTED");
    expect(row.history).toEqual([previousSnapshot]);
    expect(row.history[0]).not.toBe(previousSnapshot);
  });

  test("marks demo rows separately and exports the normalized evaluation fields", () => {
    const [row] = normalizeEvaluationRows([{
      id: "demo-project",
      isDemo: true,
      title: "Queue Engine",
      teamLabel: "T04",
      teamMembers: [{ uid: "student-1", name: "Aarav Sharma" }],
      skillClaims: [{
        id: "demo-claim",
        studentId: "student-1",
        skillName: "MySQL",
        proficiency: "ADVANCED",
        criteria: { technical: 4, implementation: 5, codeQuality: 4, problemSolving: 5, understanding: 4 },
        gapTask: { label: "Add unit tests", dueDate: "2026-07-01" },
      }],
    }]);

    expect(row.source).toBe("demo");
    expect(createEvaluationCsv([row])).toContain(
      '"Aarav Sharma","MySQL","Queue Engine","ADVANCED","PENDING","4.4","Yes","Add unit tests · 2026-07-01"',
    );
    expect(normalizeEvaluationRows([{
      id: "live-project",
      sourceCollection: "projects",
      isDemo: true,
      title: "Live project",
      teamMembers: [{ uid: "student-2", name: "Mira Kapoor" }],
      skillTags: ["React"],
    }])[0].source).toBe("firestore");
  });

  test("triggers peer check only for explicit flags or advanced proficiency", () => {
    expect(shouldRequirePeerCheck(false, "INTERMEDIATE")).toBe(false);
    expect(shouldRequirePeerCheck(true, "BEGINNER")).toBe(true);
    expect(shouldRequirePeerCheck(false, "ADVANCED")).toBe(true);
  });

  test("averages valid criteria and requires a short reason for rejected claims", () => {
    expect(averageCriteriaScore({
      technical: 4,
      implementation: 5,
      codeQuality: 4,
      problemSolving: 5,
      understanding: 4,
    })).toBe(4.4);
    expect(averageCriteriaScore({ technical: 3 })).toBe(3);
    expect(averageCriteriaScore({})).toBeNull();
    expect(validateEvaluationNote("VERIFIED", "")).toBe("");
    expect(validateEvaluationNote("REJECTED", " ")).toMatch(/short reason/);
    expect(validateEvaluationNote("REJECTED", "Needs more evidence.")).toBe("");
  });
});
