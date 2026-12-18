import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, jest, test } from "@jest/globals";
import { MemoryRouter } from "react-router-dom";
import { useUser } from "../context/UserContext";
import {
  approveMentorApplication,
  createFacultyInvite,
  listMentorApplications,
  rejectMentorApplication,
} from "../services/adminMentorService";
import AdminMentors from "./AdminMentors";

jest.mock("../context/UserContext", () => ({ useUser: jest.fn() }));
jest.mock("../services/adminMentorService", () => ({
  approveMentorApplication: jest.fn(),
  createFacultyInvite: jest.fn(),
  listMentorApplications: jest.fn(),
  rejectMentorApplication: jest.fn(),
}));

const admin = { uid: "admin-1", role: "ADMIN", status: "ACTIVE" };
const applicant = {
  id: "mentor-1",
  uid: "mentor-1",
  name: "Taylor Faculty",
  email: "faculty@north-campus.edu",
  institutionName: "North Campus University",
  department: "CSE",
  designation: "Assistant Professor",
  verificationReference: "FAC-104",
  status: "PENDING_APPROVAL",
  tenantDomain: "north-campus.edu",
};

describe("admin mentor approval panel", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useUser.mockReturnValue({ currentUser: admin });
    listMentorApplications.mockResolvedValue([applicant]);
    approveMentorApplication.mockResolvedValue(undefined);
    createFacultyInvite.mockResolvedValue("https://talentforge.example/invite/secret-token");
    rejectMentorApplication.mockResolvedValue(undefined);
  });

  test("approves a verified pending faculty application", async () => {
    render(
      <MemoryRouter>
        <AdminMentors />
      </MemoryRouter>,
    );

    fireEvent.click(await screen.findByRole("button", { name: "Approve" }));

    await waitFor(() => {
      expect(approveMentorApplication).toHaveBeenCalledWith(
        applicant,
        admin,
        undefined,
      );
    });
  });

  test("requires a rejection reason before confirming rejection", async () => {
    render(
      <MemoryRouter>
        <AdminMentors />
      </MemoryRouter>,
    );
    fireEvent.click(await screen.findByRole("button", { name: "Reject" }));

    expect(screen.getByRole("button", { name: "Confirm rejection" })).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Rejection reason (required)"), {
      target: { value: "Please provide a current faculty profile." },
    });
    fireEvent.click(screen.getByRole("button", { name: "Confirm rejection" }));

    await waitFor(() => {
      expect(rejectMentorApplication).toHaveBeenCalledWith(
        applicant,
        admin,
        "Please provide a current faculty profile.",
      );
    });
  });

  test("binds a generated faculty invite to the entered institutional email", async () => {
    render(
      <MemoryRouter>
        <AdminMentors />
      </MemoryRouter>,
    );
    fireEvent.change(screen.getByLabelText("Invited faculty email"), {
      target: { value: "faculty@north-campus.edu" },
    });
    fireEvent.submit(screen.getByRole("form", { name: "Generate faculty invite" }));

    await waitFor(() => {
      expect(createFacultyInvite).toHaveBeenCalledWith(
        admin,
        "faculty@north-campus.edu",
      );
      expect(screen.getByLabelText("Single-use link (expires in 7 days)"))
        .toHaveValue("https://talentforge.example/invite/secret-token");
    });
  });
});
