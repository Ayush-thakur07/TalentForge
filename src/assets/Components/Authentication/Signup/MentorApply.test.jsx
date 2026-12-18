import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import {
  beforeEach,
  describe,
  expect,
  jest,
  test,
} from "@jest/globals";
import { MemoryRouter, useLocation } from "react-router-dom";
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  OAuthProvider,
  sendEmailVerification,
} from "firebase/auth";
import { useUser } from "../../../../context/UserContext";
import {
  getEmailDomain,
  isInstitutionalEmail,
  submitMentorApplication,
} from "../../../../services/accountService";
import MentorApply from "./MentorApply";

jest.mock("firebase/auth", () => ({
  createUserWithEmailAndPassword: jest.fn(),
  GoogleAuthProvider: jest.fn(),
  OAuthProvider: jest.fn(),
  sendEmailVerification: jest.fn(),
  signInWithPopup: jest.fn(),
  signOut: jest.fn(),
}));
jest.mock("../../../../config/firebase", () => ({ auth: { currentUser: null } }));
jest.mock("../../../../context/UserContext", () => ({ useUser: jest.fn() }));
jest.mock("../../../../services/accountService", () => ({
  getEmailDomain: jest.fn(),
  isInstitutionalEmail: jest.fn(),
  normalizeInstitutionalEmail: jest.fn((value) => String(value || "").trim().toLowerCase()),
  submitMentorApplication: jest.fn(),
  suggestInstitutionName: jest.fn(() => "Example University"),
}));
jest.mock("./MentorBrandPanel", () => ({
  __esModule: true,
  default: () => <aside>Mentor evidence preview</aside>,
}));
jest.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (_key, fallback) => fallback }),
}));

const setCurrentUser = jest.fn();

function LocationProbe() {
  const location = useLocation();
  return <output data-testid="location">{location.pathname}</output>;
}

function renderMentorApply() {
  useUser.mockReturnValue({ setCurrentUser });
  return render(
    <MemoryRouter initialEntries={["/mentor/apply"]}>
      <MentorApply />
      <LocationProbe />
    </MemoryRouter>,
  );
}

function fillApplication(email = "professor@example-university.edu") {
  fireEvent.change(screen.getByLabelText(/Full Name/), {
    target: { value: "Taylor Faculty" },
  });
  fireEvent.change(screen.getByLabelText(/Official Institutional Email/), {
    target: { value: email },
  });
  fireEvent.change(screen.getByLabelText(/^Password/), {
    target: { value: "a secure passphrase" },
  });
  fireEvent.change(screen.getByLabelText(/Confirm Password/), {
    target: { value: "a secure passphrase" },
  });
  fireEvent.change(screen.getByLabelText(/Institution \/ University Name/), {
    target: { value: "Example University" },
  });
  fireEvent.change(screen.getByLabelText(/Department/), {
    target: { value: "CSE" },
  });
  fireEvent.change(screen.getByLabelText(/Designation/), {
    target: { value: "Assistant Professor" },
  });
  fireEvent.change(screen.getByLabelText(/Faculty Employee ID/), {
    target: { value: "FAC-104" },
  });
  fireEvent.change(screen.getByLabelText(/Mentoring Focus/), {
    target: { value: "Distributed systems" },
  });
}

describe("mentor application", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    isInstitutionalEmail.mockImplementation((email) =>
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && !email.endsWith("@gmail.com"),
    );
    getEmailDomain.mockImplementation((email) => email.split("@")[1] || "");
    setCurrentUser.mockResolvedValue({
      role: "MENTOR",
      status: "PENDING_APPROVAL",
    });
    GoogleAuthProvider.mockImplementation(function GoogleProvider() {});
    OAuthProvider.mockImplementation(function MicrosoftProvider() {});
  });

  test("rejects a personal Gmail address without creating an auth or application record", async () => {
    renderMentorApply();
    fillApplication("faculty@gmail.com");
    fireEvent.submit(document.querySelector("form"));

    expect(await screen.findByText("Please use your official college or university email address."))
      .toBeInTheDocument();
    expect(createUserWithEmailAndPassword).not.toHaveBeenCalled();
    expect(submitMentorApplication).not.toHaveBeenCalled();
  });

  test("saves a valid application and routes the user to pending review", async () => {
    const user = {
      uid: "mentor-1",
      email: "professor@example-university.edu",
      emailVerified: false,
    };
    createUserWithEmailAndPassword.mockResolvedValue({ user });
    sendEmailVerification.mockResolvedValue(undefined);
    submitMentorApplication.mockResolvedValue({
      role: "MENTOR",
      status: "PENDING_APPROVAL",
    });
    renderMentorApply();
    fillApplication();
    fireEvent.submit(document.querySelector("form"));

    await waitFor(() => {
      expect(submitMentorApplication).toHaveBeenCalledWith(user, {
        fullName: "Taylor Faculty",
        email: "professor@example-university.edu",
        institutionName: "Example University",
        department: "CSE",
        designation: "Assistant Professor",
        verificationReference: "FAC-104",
        mentoringFocus: "Distributed systems",
      });
      expect(screen.getByTestId("location")).toHaveTextContent("/mentor/pending");
    });
    expect(sendEmailVerification).toHaveBeenCalledWith(user);
    expect(setCurrentUser).toHaveBeenCalledWith(user);
  });

  test("prevents a second submit while the first application is being saved", async () => {
    let resolveApplication;
    const user = {
      uid: "mentor-2",
      email: "professor@example-university.edu",
      emailVerified: true,
    };
    createUserWithEmailAndPassword.mockResolvedValue({ user });
    submitMentorApplication.mockReturnValue(
      new Promise((resolve) => {
        resolveApplication = resolve;
      }),
    );
    renderMentorApply();
    fillApplication();
    fireEvent.submit(document.querySelector("form"));
    fireEvent.submit(document.querySelector("form"));

    await waitFor(() => expect(submitMentorApplication).toHaveBeenCalledTimes(1));
    expect(screen.getByRole("button", { name: /Submitting request/ })).toBeDisabled();
    resolveApplication({});
    await waitFor(() => expect(screen.getByTestId("location")).toHaveTextContent("/mentor/pending"));
  });
});
