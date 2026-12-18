import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, jest, test } from "@jest/globals";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import {
  createUserWithEmailAndPassword,
  reload,
  sendEmailVerification,
} from "firebase/auth";
import { useUser } from "../context/UserContext";
import { loadAccountRecord } from "../services/accountService";
import {
  readFacultyInvite,
  redeemFacultyInvite,
} from "../services/adminMentorService";
import FacultyInvite from "./FacultyInvite";
import { auth } from "../config/firebase";

jest.mock("firebase/auth", () => ({
  createUserWithEmailAndPassword: jest.fn(),
  reload: jest.fn(),
  sendEmailVerification: jest.fn(),
}));
jest.mock("../config/firebase", () => ({ auth: { currentUser: null } }));
jest.mock("../context/UserContext", () => ({ useUser: jest.fn() }));
jest.mock("../services/accountService", () => ({
  isInstitutionalEmail: jest.fn((email) => email.endsWith(".edu")),
  loadAccountRecord: jest.fn(),
  normalizeInstitutionalEmail: jest.fn((email) => String(email || "").trim().toLowerCase()),
  suggestInstitutionName: jest.fn(() => "North Campus University"),
}));
jest.mock("../services/adminMentorService", () => ({
  readFacultyInvite: jest.fn(),
  redeemFacultyInvite: jest.fn(),
}));

describe("faculty invite verification", () => {
  const setCurrentUser = jest.fn();
  const invite = {
    tokenHash: "invite-hash",
    recipientEmail: "faculty@north-campus.edu",
  };

  beforeEach(() => {
    jest.clearAllMocks();
    auth.currentUser = null;
    readFacultyInvite.mockResolvedValue(invite);
    loadAccountRecord.mockResolvedValue(null);
    sendEmailVerification.mockResolvedValue(undefined);
    redeemFacultyInvite.mockResolvedValue(undefined);
    useUser.mockReturnValue({ setCurrentUser });
  });

  test("does not claim the invite until the bound email is verified", async () => {
    let emailIsVerified = false;
    const user = {
      uid: "mentor-1",
      email: invite.recipientEmail,
      emailVerified: false,
      getIdToken: jest.fn().mockResolvedValue("verified-token"),
    };
    createUserWithEmailAndPassword.mockImplementation(async () => {
      auth.currentUser = user;
      return { user };
    });
    reload.mockImplementation(async (reloadedUser) => {
      if (emailIsVerified) reloadedUser.emailVerified = true;
    });

    render(
      <MemoryRouter initialEntries={["/invite/secret-token"]}>
        <Routes>
          <Route path="/invite/:token" element={<FacultyInvite />} />
          <Route path="/mentor/queue" element={<p>Mentor queue</p>} />
        </Routes>
      </MemoryRouter>,
    );

    fireEvent.change(await screen.findByLabelText("Full name"), {
      target: { value: "Taylor Faculty" },
    });
    fireEvent.change(screen.getByLabelText("Department"), {
      target: { value: "Computer Science" },
    });
    fireEvent.change(screen.getByLabelText("Designation"), {
      target: { value: "Assistant Professor" },
    });
    fireEvent.change(screen.getByLabelText("Create password"), {
      target: { value: "secure-password" },
    });
    fireEvent.submit(document.querySelector("form"));

    await waitFor(() => {
      expect(sendEmailVerification).toHaveBeenCalledWith(user);
      expect(screen.getByRole("status")).toHaveTextContent("Verify your email");
    });
    expect(redeemFacultyInvite).not.toHaveBeenCalled();

    emailIsVerified = true;
    fireEvent.submit(document.querySelector("form"));

    await waitFor(() => {
      expect(redeemFacultyInvite).toHaveBeenCalledWith(
        user,
        invite,
        {
          fullName: "Taylor Faculty",
          institutionName: "North Campus University",
          department: "Computer Science",
          designation: "Assistant Professor",
        },
      );
    });
    expect(user.getIdToken).toHaveBeenCalledWith(true);
    expect(setCurrentUser).toHaveBeenCalledWith(user);
    expect(await screen.findByText("Mentor queue")).toBeInTheDocument();
  });
});
