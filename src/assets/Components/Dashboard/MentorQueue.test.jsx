import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, jest, test } from "@jest/globals";
import { MemoryRouter } from "react-router-dom";
import { useUser } from "../../../context/UserContext";
import {
  createDemoSubmissions,
  requestSubmissionChanges,
  subscribeAssignedSubmissions,
  verifySubmission,
} from "../../../services/mentorWorkspaceService";
import {
  saveStudentProfileProjectEvaluation,
  subscribeStudentProfileProjects,
} from "../../../services/studentProfileProjectService";
import MentorQueue from "./MentorQueue";

jest.mock("firebase/auth", () => ({
  signOut: jest.fn(),
}));
jest.mock("../../../config/firebase", () => ({ auth: {} }));
jest.mock("../../../context/UserContext", () => ({ useUser: jest.fn() }));
jest.mock("../../../services/mentorWorkspaceService", () => ({
  createDemoSubmissions: jest.fn(),
  requestSubmissionChanges: jest.fn(),
  subscribeAssignedSubmissions: jest.fn(),
  verifySubmission: jest.fn(),
}));
jest.mock("../../../services/studentProfileProjectService", () => ({
  saveStudentProfileProjectEvaluation: jest.fn(),
  subscribeStudentProfileProjects: jest.fn(),
  PROFILE_EVALUATION_CRITERIA: [
    ["technicalImplementation", "Technical implementation"],
    ["codeQuality", "Code quality"],
    ["problemSolving", "Problem-solving approach"],
    ["functionality", "Project functionality"],
    ["technologyUsage", "Technology usage"],
    ["innovationExecution", "Innovation and overall execution"],
  ],
  PROFILE_EVALUATION_STATUSES: [
    "PENDING", "UNDER_REVIEW", "EVALUATED", "CHANGES_REQUESTED", "REJECTED",
  ],
}));

const mentor = {
  uid: "mentor-1",
  role: "MENTOR",
  status: "APPROVED",
  name: "Taylor Faculty",
  tenantDomain: "northcampus.edu",
};
const pendingProject = {
  id: "project-1",
  sourceCollection: "project_submissions",
  title: "Queue Engine",
  status: "PENDING",
  cohort: "CSE-2026",
  teamLabel: "T04",
  semester: "Semester 6",
  repoUrl: "https://github.com/acme/queue",
  repoStatus: "Connected",
  teamId: "team-1",
  teamMembers: [{ uid: "student-1", name: "Student A" }],
  commits: [{ uid: "student-1", name: "Student A", count: 10, percentage: 100 }],
  skillTags: ["React", "MySQL"],
  vivaQuestions: [
    { id: "q1", member: "Student A", text: "Question one?", passed: false },
    { id: "q2", member: "Student A", text: "Question two?", passed: false },
    { id: "q3", member: "Student A", text: "Question three?", passed: false },
  ],
  skillClaims: [
    {
      id: "claim-react",
      studentId: "student-1",
      skillName: "React",
      status: "PENDING",
      proficiency: "INTERMEDIATE",
      peerCheckRequired: true,
      peerCheckReason: "Disputed review",
      gapTask: { label: "Add unit tests", dueDate: "2026-12-20" },
      criteria: { technical: 3, implementation: 3, codeQuality: 3, problemSolving: 3, understanding: 3 },
    },
    {
      id: "claim-mysql",
      studentId: "student-1",
      skillName: "MySQL",
      status: "PENDING",
      proficiency: "BEGINNER",
      peerCheckRequired: false,
    },
  ],
};
const demoProjects = [
  {
    id: "demo-project-t04",
    isDemo: true,
    title: "Distributed Queue Engine",
    teamLabel: "T04",
    cohort: "CSE 2026",
    semester: "Semester 6",
    repoUrl: "https://github.com/example/distributed-queue",
    teamMembers: [
      { uid: "demo-aarav", name: "Aarav Sharma" },
      { uid: "demo-mira", name: "Mira Kapoor" },
    ],
    skillClaims: [
      {
        id: "demo-aarav-mysql",
        studentId: "demo-aarav",
        skillName: "MySQL",
        status: "PENDING",
        proficiency: "ADVANCED",
        peerCheckRequired: true,
        peerCheckReason: "Advanced claim",
        criteria: { technical: 4, implementation: 5, codeQuality: 4, problemSolving: 5, understanding: 4 },
      },
      {
        id: "demo-mira-react",
        studentId: "demo-mira",
        skillName: "React",
        status: "PENDING",
        proficiency: "INTERMEDIATE",
        peerCheckRequired: false,
      },
    ],
  },
  {
    id: "demo-project-t12",
    isDemo: true,
    title: "Campus Lab Scheduler",
    teamLabel: "T12",
    cohort: "CSE 2026",
    semester: "Semester 5",
    teamMembers: [{ uid: "demo-rohan", name: "Rohan Verma" }],
    skillClaims: [{
      id: "demo-rohan-rest",
      studentId: "demo-rohan",
      skillName: "REST APIs",
      status: "CHANGES_REQUESTED",
      proficiency: "BEGINNER",
    }],
  },
];
const profileProject = {
  id: "1700000000000",
  documentId: "student-1__1700000000000",
  sourceCollection: "student_profile_projects",
  studentUid: "student-1",
  studentName: "Student A",
  studentHeadline: "Computer science student",
  studentUniversity: "TalentForge University",
  studentYear: "Third year",
  title: "Profile Queue Engine",
  description: "A student profile project with a durable job queue.",
  technologies: ["React", "Node.js"],
  link: "https://github.com/acme/profile-queue",
  repoUrl: "",
  demoUrl: "",
};

function renderWorkspace() {
  useUser.mockReturnValue({
    currentUser: mentor,
    setCurrentUser: jest.fn(),
  });
  return render(
    <MemoryRouter>
      <MentorQueue />
    </MemoryRouter>,
  );
}

describe("mentor evaluation workspace", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.clear();
    subscribeAssignedSubmissions.mockImplementation((_mentor, onUpdate) => {
      Promise.resolve().then(() => onUpdate([pendingProject]));
      return jest.fn();
    });
    subscribeStudentProfileProjects.mockImplementation((_mentor, onUpdate) => {
      Promise.resolve().then(() => onUpdate([profileProject]));
      return jest.fn();
    });
    verifySubmission.mockImplementation(async (_mentor, project, endorsedSkills) => ({
      ...project,
      status: "VERIFIED",
      vivaPassed: true,
      endorsedSkills: [...endorsedSkills].sort(),
      snapshotHash: "a".repeat(64),
    }));
    requestSubmissionChanges.mockImplementation(async (_mentor, project, feedback) => ({
      ...project,
      status: "CHANGES_REQUESTED",
      changeFeedback: feedback,
    }));
    createDemoSubmissions.mockReturnValue(demoProjects);
    saveStudentProfileProjectEvaluation.mockImplementation(async (_mentor, project, evaluation) => ({
      ...evaluation,
      id: `${project.documentId}__${mentor.uid}`,
      projectDocumentId: project.documentId,
      updatedAt: new Date(),
    }));
  });

  test("normalizes claims into rows and derives the KPI values from assigned data", async () => {
    renderWorkspace();

    expect(await screen.findByRole("button", { name: "Review Student A, React, Queue Engine" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Review Student A, MySQL, Queue Engine" })).toBeInTheDocument();
    expect(screen.getByText("1 active teams")).toBeInTheDocument();
    expect(screen.getByText("Total Mentees").nextElementSibling).toHaveTextContent("1");
    expect(screen.getByText("Evaluations Pending").nextElementSibling).toHaveTextContent("2");
    expect(screen.getByText("1 peer check")).toBeInTheDocument();
    expect(screen.getByText("0 verified total")).toBeInTheDocument();
    expect(screen.getByText("0/10 reviews")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Assessments 2/ })).toHaveTextContent("2");
    expect(document.title).toBe("Mentor Workspace | TalentForge");
  });

  test("verifies the selected skill using the existing project viva and endorsement write", async () => {
    renderWorkspace();
    await screen.findByRole("button", { name: "Review Student A, React, Queue Engine" });
    fireEvent.click(screen.getByRole("button", {
      name: "Review Student A, React, Queue Engine",
    }));

    screen.getAllByRole("checkbox").forEach((checkbox) => fireEvent.click(checkbox));
    fireEvent.click(screen.getByRole("button", { name: "Save & Verify" }));

    await waitFor(() => {
      expect(verifySubmission).toHaveBeenCalledWith(
        mentor,
        expect.objectContaining({
          id: "project-1",
          vivaQuestions: expect.arrayContaining([expect.objectContaining({ passed: true })]),
        }),
        ["MySQL", "React"],
      );
      expect(screen.getByText("1 verified total")).toBeInTheDocument();
      expect(screen.getByText("1/10 reviews")).toBeInTheDocument();
      expect(screen.getByText("Project status saved. Skill details are held in this workspace session.")).toBeInTheDocument();
    });
  });

  test("switches the workspace tab content and keeps the message tab local", async () => {
    renderWorkspace();
    expect(await screen.findByRole("button", { name: "Review Student A, React, Queue Engine" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Overview" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("button", { name: /Assessments 2/ })).not.toHaveAttribute("aria-current");

    fireEvent.click(screen.getByRole("button", { name: "Messages" }));
    expect(screen.getByRole("heading", { level: 2, name: "Messages" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Review Student A, React, Queue Engine" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Messages" })).toHaveAttribute("aria-current", "page");

    fireEvent.click(screen.getByRole("button", { name: /Assessments 2/ }));
    expect(screen.getByRole("heading", { level: 1, name: "Assessments" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Review Student A, React, Queue Engine" })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Mentor overview metrics" })).not.toBeInTheDocument();
  });

  test("opens and evaluates projects directly from student Profiles", async () => {
    renderWorkspace();
    fireEvent.click(screen.getByRole("button", { name: "Profile Projects" }));
    fireEvent.click(await screen.findByRole("button", { name: "Open project" }));

    expect(screen.getByRole("heading", { name: "Profile Queue Engine" })).toBeInTheDocument();
    expect(screen.getByText(/Student A · Computer science student/)).toBeInTheDocument();
    expect(screen.getByText("A student profile project with a durable job queue.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Project link" })).toHaveAttribute(
      "href",
      "https://github.com/acme/profile-queue",
    );

    fireEvent.change(screen.getByLabelText("Evaluation status"), { target: { value: "EVALUATED" } });
    fireEvent.change(screen.getByLabelText("Detailed feedback"), {
      target: { value: "The project is clearly structured and useful." },
    });
    fireEvent.change(screen.getByLabelText("Strengths"), { target: { value: "Thoughtful architecture" } });
    fireEvent.change(screen.getByLabelText("Weaknesses and areas to improve"), {
      target: { value: "Add more edge-case coverage" },
    });
    fireEvent.change(screen.getByLabelText("Practical improvements"), {
      target: { value: "Add retry and timeout tests" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save evaluation" }));

    await waitFor(() => {
      expect(saveStudentProfileProjectEvaluation).toHaveBeenCalledWith(
        mentor,
        expect.objectContaining({ documentId: profileProject.documentId }),
        expect.objectContaining({
          status: "EVALUATED",
          feedback: "The project is clearly structured and useful.",
          scores: expect.objectContaining({ technicalImplementation: 3 }),
        }),
      );
      expect(screen.getByText("Evaluation saved.")).toBeInTheDocument();
      expect(screen.getByText("Profile project evaluation saved.")).toBeInTheDocument();
    });
  });

  test("exports normalized evaluation rows and opens the session-link modal", async () => {
    const createObjectURL = jest.fn(() => "blob:mentor-evaluations");
    const revokeObjectURL = jest.fn();
    const anchorClick = jest.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    Object.defineProperty(URL, "createObjectURL", { configurable: true, value: createObjectURL });
    Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: revokeObjectURL });
    renderWorkspace();
    await screen.findByRole("button", { name: "Review Student A, React, Queue Engine" });

    fireEvent.click(screen.getByRole("button", { name: "Export CSV" }));
    expect(createObjectURL).toHaveBeenCalledWith(expect.any(Blob));
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:mentor-evaluations");

    fireEvent.click(screen.getByRole("button", { name: "Session Link" }));
    expect(screen.getByRole("dialog", { name: "Create session link" })).toBeInTheDocument();
    anchorClick.mockRestore();
  });

  test("keeps live rejection disabled and explains that Firestore rules do not allow it", async () => {
    renderWorkspace();
    await screen.findByRole("button", { name: "Review Student A, React, Queue Engine" });
    fireEvent.click(screen.getByRole("button", {
      name: "Review Student A, React, Queue Engine",
    }));
    fireEvent.click(screen.getByRole("button", { name: "Reject" }));

    expect(screen.getByText(/not supported by the current rules/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reject Claim" })).toBeDisabled();
    expect(requestSubmissionChanges).not.toHaveBeenCalled();
    expect(verifySubmission).not.toHaveBeenCalled();
  });

  test("loads demo projects only on request, updates KPIs, labels demo, and clears it", async () => {
    subscribeAssignedSubmissions.mockImplementation((_mentor, onUpdate) => {
      Promise.resolve().then(() => onUpdate([]));
      return jest.fn();
    });
    renderWorkspace();
    expect(await screen.findByText("No projects awaiting review.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Load local demo projects" }));

    expect(await screen.findByRole("button", { name: "Review Aarav Sharma, MySQL, Distributed Queue Engine" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Review Mira Kapoor, React, Distributed Queue Engine" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Review Rohan Verma, REST APIs, Campus Lab Scheduler" })).toBeInTheDocument();
    expect(screen.getByText("Total Mentees").nextElementSibling).toHaveTextContent("3");
    expect(screen.getByText("2 active teams")).toBeInTheDocument();
    expect(screen.getByText("1 peer check")).toBeInTheDocument();
    expect(screen.getByText("Demo Data")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Assessments 2/ })).toHaveTextContent("2");

    fireEvent.click(screen.getByRole("button", { name: "Clear demo" }));
    expect(await screen.findByText("No projects awaiting review.")).toBeInTheDocument();
    expect(screen.queryByText("Demo Data")).not.toBeInTheDocument();
  });

  test("filters rows by skill search and requests changes with the note", async () => {
    renderWorkspace();
    await screen.findByRole("button", { name: "Review Student A, React, Queue Engine" });
    fireEvent.change(screen.getByPlaceholderText("Search projects, teams, students, or skills..."), {
      target: { value: "mysql" },
    });
    expect(screen.getByRole("button", { name: "Review Student A, MySQL, Queue Engine" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Review Student A, React, Queue Engine" })).not.toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText("Search projects, teams, students, or skills..."), {
      target: { value: "" },
    });
    fireEvent.click(screen.getByRole("button", {
      name: "Review Student A, MySQL, Queue Engine",
    }));
    fireEvent.click(screen.getByRole("button", { name: "Changes" }));
    fireEvent.change(screen.getByLabelText("Note (optional)"), {
      target: { value: "Please add failure-case coverage." },
    });
    fireEvent.click(screen.getByRole("button", { name: "Request Changes" }));

    await waitFor(() => {
      expect(requestSubmissionChanges).toHaveBeenCalledWith(
        mentor,
        expect.objectContaining({ id: "project-1" }),
        "Please add failure-case coverage.",
      );
    });
  });

  test("creates a local session link with a generated slug and persists it by mentor UID", async () => {
    renderWorkspace();
    await screen.findByRole("button", { name: "Review Student A, React, Queue Engine" });
    fireEvent.click(screen.getByRole("button", { name: "Session Link" }));
    fireEvent.change(screen.getByLabelText("Title"), {
      target: { value: "15 min Unblock Chat" },
    });
    expect(screen.getByLabelText(/URL slug/)).toHaveValue("15-min-unblock-chat");
    fireEvent.click(screen.getByRole("button", { name: "Discover Open to campus mentees" }));
    fireEvent.click(screen.getByRole("button", { name: "Create link" }));

    expect(await screen.findByText("15 min Unblock Chat")).toBeInTheDocument();
    expect(screen.getByText("/15-min-unblock-chat")).toBeInTheDocument();
    const stored = JSON.parse(localStorage.getItem("talentforge:mentor-planning:mentor-1"));
    expect(stored.links).toEqual([
      expect.objectContaining({
        title: "15 min Unblock Chat",
        slug: "15-min-unblock-chat",
        visibility: "DISCOVER",
        source: "local",
      }),
    ]);
  });

  test("loads tagged demo sessions, exposes booking actions, and clears only demo records", async () => {
    renderWorkspace();
    await screen.findByRole("button", { name: "Review Student A, React, Queue Engine" });
    fireEvent.click(screen.getByRole("button", { name: "Sessions & Links" }));
    expect(screen.getByText("No session links configured yet.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Load demo links" }));

    expect(await screen.findByText("15 min Unblock Chat")).toBeInTheDocument();
    expect(screen.getByText("30 min Project Review")).toBeInTheDocument();
    expect(screen.getByText(/Today 4:15 PM · Team 04 Demo/)).toBeInTheDocument();
    expect(screen.getAllByText("Local preview").length).toBeGreaterThan(0);
    expect(screen.getByText("Demo Data · Local preview only")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Mark completed" }));
    expect(screen.getByText("Completed")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Clear demo" }));
    expect(screen.getByText("No session links configured yet.")).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem("talentforge:mentor-planning:mentor-1"))).toEqual({
      links: [],
      upcoming: [],
    });
  });

  test("manages session links and copies the requested schedule URL", async () => {
    const writeText = jest.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });
    renderWorkspace();
    await screen.findByRole("button", { name: "Review Student A, React, Queue Engine" });
    fireEvent.click(screen.getByRole("button", { name: "Session Link" }));
    fireEvent.change(screen.getByLabelText("Title"), { target: { value: "Office Hours" } });
    fireEvent.click(screen.getByRole("button", { name: "Create link" }));
    fireEvent.click(screen.getByRole("button", { name: "Sessions & Links" }));
    await screen.findByRole("heading", { name: "Session Links & Upcoming" });

    fireEvent.click(screen.getByRole("button", { name: "Copy link for Office Hours" }));
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith(
        "http://localhost/schedule?mentor=taylor-faculty&session=office-hours",
      );
    });
    fireEvent.click(screen.getByRole("button", { name: "Make Hidden" }));
    expect(screen.getByText("Hidden")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Duplicate" }));
    expect(screen.getByText("Copy of Office Hours")).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole("button", { name: "Edit" })[0]);
    expect(screen.getByRole("dialog", { name: "Edit session link" })).toBeInTheDocument();
  });

  test("shows progress and gaps and filters Assessments from a gap pill", async () => {
    renderWorkspace();
    await screen.findByRole("button", { name: "Review Student A, React, Queue Engine" });
    expect(screen.getByRole("button", { name: /Add unit tests \(1\)/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Add unit tests \(1\)/ }));

    expect(screen.getByRole("heading", { level: 1, name: "Assessments" })).toBeInTheDocument();
    expect(screen.getByPlaceholderText("Search projects, teams, students, or skills...")).toHaveValue("Add unit tests");
    expect(screen.getByRole("button", { name: "Review Student A, React, Queue Engine" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Progress & Gaps" }));
    expect(screen.getByRole("heading", { level: 1, name: "Progress & Gaps" })).toBeInTheDocument();
    expect(screen.getByRole("table")).toBeInTheDocument();
    expect(screen.getByText("Multi-semester trend analytics will appear once live Firestore history accumulates.")).toBeInTheDocument();
  });
});
