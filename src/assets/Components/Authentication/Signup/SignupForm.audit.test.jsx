import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  jest,
  test,
} from "@jest/globals";
import { MemoryRouter, useLocation } from "react-router-dom";
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  signOut,
} from "firebase/auth";
import { useUser } from "../../../../context/UserContext";
import { ensureLegacyStudentAccount } from "../../../../services/accountService";
import SignupForm from "./SignupForm";

jest.mock("firebase/auth", () => ({
  createUserWithEmailAndPassword: jest.fn(),
  sendEmailVerification: jest.fn(),
  signOut: jest.fn(),
}));
jest.mock("../../../../config/firebase", () => ({ auth: {} }));
jest.mock("../../../../context/UserContext", () => ({ useUser: jest.fn() }));
jest.mock("../../../../services/accountService", () => ({
  ensureLegacyStudentAccount: jest.fn(),
}));
jest.mock("../../../../components/LanguageSelector", () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (_key, fallback) => fallback }),
}));

const setCurrentUser = jest.fn();

function renderSignup() {
  useUser.mockReturnValue({ setCurrentUser });
  return render(
    <MemoryRouter initialEntries={["/signup"]}>
      <SignupForm />
      <LocationProbe />
    </MemoryRouter>,
  );
}

function LocationProbe() {
  const location = useLocation();
  return (
    <output data-testid="location">
      {location.pathname}
      {location.state?.message || ""}
    </output>
  );
}

function fillSignupForm() {
  fireEvent.change(screen.getByPlaceholderText("Enter your college email"), {
    target: { value: "abc1234.def24@chitkara.edu.in" },
  });
  fireEvent.change(screen.getByLabelText("Password"), {
    target: { value: "strong-passphrase" },
  });
  fireEvent.change(screen.getByLabelText("Confirm Password"), {
    target: { value: "strong-passphrase" },
  });
}

describe("Signup and recovery-adjacent auth checkpoints", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    signOut.mockResolvedValue(undefined);
    ensureLegacyStudentAccount.mockResolvedValue({ role: "STUDENT", status: "ACTIVE" });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test("normalizes the signup email and sends verification before signing out", async () => {
    const user = { uid: "student-1", email: "abc1234.def24@chitkara.edu.in" };
    createUserWithEmailAndPassword.mockResolvedValue({ user });
    sendEmailVerification.mockResolvedValue(undefined);
    renderSignup();
    fillSignupForm();
    fireEvent.submit(document.querySelector("form"));

    await waitFor(() => {
      expect(ensureLegacyStudentAccount).toHaveBeenCalledWith(user);
      expect(sendEmailVerification).toHaveBeenCalledWith(user);
      expect(signOut).toHaveBeenCalled();
    });
    expect(createUserWithEmailAndPassword).toHaveBeenCalledWith(
      {},
      "abc1234.def24@chitkara.edu.in",
      "strong-passphrase",
    );
    expect(setCurrentUser).toHaveBeenCalledWith(null);
  });

  test("uses the same generic next-step notice for an existing signup email", async () => {
    createUserWithEmailAndPassword.mockRejectedValue({
      code: "auth/email-already-in-use",
    });
    renderSignup();
    fillSignupForm();
    fireEvent.submit(document.querySelector("form"));

    await waitFor(() => {
      expect(screen.getByTestId("location")).toHaveTextContent("/login");
      expect(screen.getByTestId("location")).toHaveTextContent(
        "If this address is eligible, check its inbox for next steps.",
      );
    });
    expect(screen.queryByText(/already registered/i)).not.toBeInTheDocument();
  });

  test("associates the email label with its input", () => {
    renderSignup();

    expect(screen.getByLabelText("Email Address")).toHaveAttribute("autocomplete", "email");
  });

  test("clears the session and reports incomplete setup if verification sending fails", async () => {
    createUserWithEmailAndPassword.mockResolvedValue({
      user: { uid: "student-1", email: "abc1234.def24@chitkara.edu.in" },
    });
    sendEmailVerification.mockRejectedValue(new Error("network unavailable"));
    renderSignup();
    fillSignupForm();
    fireEvent.submit(document.querySelector("form"));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent("We could not finish account setup.");
    });
    expect(screen.getByTestId("location")).toHaveTextContent("/signup");
    expect(signOut).toHaveBeenCalled();
    expect(setCurrentUser).toHaveBeenCalledWith(null);
  });

  test("uses a generic safe signup error and clears it when email changes", async () => {
    const unsafeError = new Error("<img src=x onerror=alert(1)>");
    createUserWithEmailAndPassword.mockRejectedValue(unsafeError);
    renderSignup();
    fillSignupForm();
    fireEvent.submit(document.querySelector("form"));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Unable to create the account. Please try again.");
    expect(alert).not.toHaveTextContent(unsafeError.message);
    expect(document.querySelector("img[src='x']")).toBeNull();

    fireEvent.change(screen.getByPlaceholderText("Enter your college email"), {
      target: { value: "abc1234.new24@chitkara.edu.in" },
    });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
