import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, jest, test } from "@jest/globals";
import { useUser } from "../../../context/UserContext";
import { syncStudentProfileProjects } from "../../../services/studentProfileProjectService";
import Profile from "./Profile";

jest.mock("../../../context/UserContext", () => ({ useUser: jest.fn() }));
jest.mock("../../../services/studentProfileProjectService", () => ({
  syncStudentProfileProjects: jest.fn(),
}));
jest.mock("./ProfileHeader", () => ({ __esModule: true, default: () => null }));
jest.mock("./ProfileStats", () => ({ __esModule: true, default: () => null }));
jest.mock("./ProfileTabs", () => ({
  __esModule: true,
  default: () => <div>Profile tabs</div>,
}));
jest.mock("./AboutSection", () => ({ __esModule: true, default: () => null }));
jest.mock("./ProjectsSection", () => ({ __esModule: true, default: () => null }));
jest.mock("./SkillsSection", () => ({ __esModule: true, default: () => null }));
jest.mock("./EducationSection", () => ({ __esModule: true, default: () => null }));
jest.mock("./ExperienceSection", () => ({ __esModule: true, default: () => null }));
jest.mock("./ConnectionsSection", () => ({ __esModule: true, default: () => null }));
jest.mock("./PostsSection", () => ({ __esModule: true, default: () => null }));
jest.mock("./EditProfileModal", () => ({ __esModule: true, default: () => null }));

const student = {
  uid: "student-1",
  role: "STUDENT",
  status: "ACTIVE",
  tenantId: "northcampus.edu",
  name: "Student One",
};

describe("Profile project sync feedback", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.clear();
    localStorage.setItem("talentforge_projects_student-1", JSON.stringify([
      {
        id: 1700000000000,
        title: "Queue Engine",
        description: "A useful profile project.",
        technologies: ["React"],
        link: "https://github.com/student/queue",
      },
    ]));
    useUser.mockReturnValue({
      currentUser: student,
      updateCurrentUser: jest.fn(),
    });
    syncStudentProfileProjects.mockResolvedValue(undefined);
  });

  test("confirms when Profile projects are synchronized", async () => {
    render(<Profile />);

    expect(await screen.findByRole("status")).toHaveTextContent(
      "Profile projects are synced and available to approved mentors",
    );
    expect(syncStudentProfileProjects).toHaveBeenCalledWith(
      student,
      expect.arrayContaining([expect.objectContaining({ title: "Queue Engine" })]),
    );
  });

  test("explains that Firestore rules deployment is needed after a permission denial", async () => {
    syncStudentProfileProjects.mockRejectedValueOnce(Object.assign(
      new Error("Missing or insufficient permissions."),
      { code: "permission-denied" },
    ));
    render(<Profile />);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Firestore denied project sync. Deploy the updated firestore.rules",
    );
  });
});
