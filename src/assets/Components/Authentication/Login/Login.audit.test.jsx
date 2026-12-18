import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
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
  browserLocalPersistence,
  browserSessionPersistence,
  sendEmailVerification,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
} from "firebase/auth";
import { useUser } from "../../../../context/UserContext";
import { ThemeContext } from "../../../../context/themeState";
import Login from "./Login";

jest.mock("firebase/auth", () => ({
  GoogleAuthProvider: jest.fn(),
  OAuthProvider: jest.fn(),
  browserLocalPersistence: { name: "local" },
  browserSessionPersistence: { name: "session" },
  sendEmailVerification: jest.fn(),
  sendPasswordResetEmail: jest.fn(),
  setPersistence: jest.fn(),
  signInWithEmailAndPassword: jest.fn(),
  signInWithPopup: jest.fn(),
  signOut: jest.fn(),
}));

jest.mock("../../../../config/firebase", () => ({ auth: {} }));
jest.mock("../../../../context/UserContext", () => ({ useUser: jest.fn() }));
jest.mock("../../../../components/LanguageSelector", () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (_key, fallback) => fallback }),
}));

const setCurrentUser = jest.fn();

function LocationProbe() {
  const location = useLocation();
  return (
    <output data-testid="location">
      {location.pathname}
      {location.search}
    </output>
  );
}

function renderLogin(path = "/login", contextValue = { setCurrentUser }) {
  useUser.mockReturnValue(contextValue);
  return render(
    <ThemeContext.Provider value={{ theme: "dark", toggleTheme: jest.fn() }}>
      <MemoryRouter initialEntries={[path]}>
        <Login />
        <LocationProbe />
      </MemoryRouter>
    </ThemeContext.Provider>,
  );
}

function fillCredentials(email = "student@chitkara.edu.in", password = "pass phrase") {
  fireEvent.change(screen.getByLabelText("Email Address"), {
    target: { value: email },
  });
  fireEvent.change(screen.getByLabelText("Password"), {
    target: { value: password },
  });
}

function makeUser(overrides = {}) {
  return {
    uid: "student-1",
    email: "student@chitkara.edu.in",
    emailVerified: true,
    role: "STUDENT",
    status: "ACTIVE",
    ...overrides,
  };
}

describe("Login form and authentication checkpoints", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    setCurrentUser.mockImplementation(async (user) => {
      if (!user) return null;
      return {
        ...user,
        role: user.role || "STUDENT",
        status: user.status || "ACTIVE",
      };
    });
    setPersistence.mockResolvedValue(undefined);
    signOut.mockResolvedValue(undefined);
    sendEmailVerification.mockResolvedValue(undefined);
    sendPasswordResetEmail.mockResolvedValue(undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test("normalizes email without altering a long Unicode password", async () => {
    const user = makeUser({ email: "student@chitkara.edu.in" });
    const password = `  pass phrase ${"é界🔒".repeat(24)}  `;
    signInWithEmailAndPassword.mockResolvedValue({ user });
    renderLogin();

    fillCredentials("  STUDENT@CHITKARA.EDU.IN  ", password);
    fireEvent.submit(document.querySelector("form"));

    await waitFor(() => {
      expect(signInWithEmailAndPassword).toHaveBeenCalledWith(
        {},
        "student@chitkara.edu.in",
        password,
      );
    });
    expect(setPersistence).toHaveBeenCalledWith({}, browserSessionPersistence);
  });

  test("exposes required email and password fields and a non-submitting visibility toggle", () => {
    renderLogin();
    const email = screen.getByLabelText("Email Address");
    const password = screen.getByLabelText("Password");
    const toggle = screen.getByRole("button", { name: "Show password" });

    expect(email).toHaveAttribute("required");
    expect(email).not.toHaveAttribute("pattern");
    expect(password).toHaveAttribute("required");
    expect(toggle).toHaveAttribute("type", "button");
    fireEvent.click(toggle);
    expect(password).toHaveAttribute("type", "text");
  });

  test("provides password-manager autocomplete metadata", () => {
    renderLogin();

    expect(screen.getByLabelText("Email Address")).toHaveAttribute("autocomplete", "email");
    expect(screen.getByLabelText("Password")).toHaveAttribute("autocomplete", "current-password");
  });

  test("uses session persistence by default and local persistence when Remember me is checked", async () => {
    signInWithEmailAndPassword.mockResolvedValue({ user: makeUser() });
    const { unmount } = renderLogin();
    const rememberMe = screen.getByRole("checkbox", { name: "Remember me" });
    expect(rememberMe).not.toBeChecked();
    fillCredentials();
    fireEvent.submit(document.querySelector("form"));

    await waitFor(() => {
      expect(setPersistence).toHaveBeenCalledWith({}, browserSessionPersistence);
    });

    unmount();
    jest.clearAllMocks();
    setPersistence.mockResolvedValue(undefined);
    signInWithEmailAndPassword.mockResolvedValue({ user: makeUser() });
    renderLogin();
    fireEvent.click(screen.getByRole("checkbox", { name: "Remember me" }));
    fillCredentials();
    fireEvent.submit(document.querySelector("form"));

    await waitFor(() => {
      expect(setPersistence).toHaveBeenCalledWith({}, browserLocalPersistence);
    });
  });

  test("maps unknown-email and wrong-password responses to the same message", async () => {
    for (const code of ["auth/user-not-found", "auth/wrong-password"]) {
      signInWithEmailAndPassword.mockRejectedValueOnce({ code });
      const { unmount } = renderLogin();
      fillCredentials();
      fireEvent.submit(document.querySelector("form"));

      await waitFor(() => {
        expect(screen.getByRole("alert")).toHaveTextContent("Invalid email or password.");
      });
      unmount();
    }
  });

  test("rejects unverified login and offers a rate-limited resend action", async () => {
    const unverifiedUser = makeUser({ emailVerified: false });
    signInWithEmailAndPassword.mockResolvedValue({ user: unverifiedUser });
    renderLogin();
    fillCredentials();
    fireEvent.submit(document.querySelector("form"));

    await waitFor(() => {
      expect(setCurrentUser).toHaveBeenCalledWith(null);
      expect(screen.getByRole("alert")).toHaveTextContent("Verify your email");
    });
    expect(signOut).toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Resend verification email" }));
    await waitFor(() => expect(sendEmailVerification).toHaveBeenCalledWith(unverifiedUser));
    expect(screen.getByRole("button", { name: /Resend verification in 60s/ })).toBeDisabled();
  });

  test("serializes auth actions and disables the whole form while a request is pending", async () => {
    let resolveLogin;
    signInWithEmailAndPassword.mockReturnValue(
      new Promise((resolve) => {
        resolveLogin = resolve;
      }),
    );
    renderLogin();
    fillCredentials();
    fireEvent.submit(document.querySelector("form"));
    fireEvent.submit(document.querySelector("form"));

    await waitFor(() => {
      expect(signInWithEmailAndPassword).toHaveBeenCalledTimes(1);
    });
    expect(screen.getByRole("button", { name: "Logging in..." })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Google" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Microsoft" })).toBeDisabled();
    expect(screen.getByLabelText("Email Address")).toBeDisabled();
    expect(screen.getByLabelText("Password")).toBeDisabled();
    expect(screen.getByRole("checkbox", { name: "Remember me" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Show password" })).toBeDisabled();

    await act(async () => resolveLogin({ user: makeUser() }));
  });

  test("restores the Google button after popup cancellation with calm copy", async () => {
    const error = Object.assign(
      new Error("Firebase: Error (auth/popup-closed-by-user)."),
      { code: "auth/popup-closed-by-user" },
    );
    signInWithPopup.mockRejectedValue(error);
    renderLogin();
    fireEvent.click(screen.getByRole("button", { name: "Google" }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent("Sign-in was cancelled.");
    });
    expect(screen.getByRole("button", { name: "Google" })).toBeEnabled();
  });

  test("routes verified users from other institutions using the Firestore role", async () => {
    const externalUser = makeUser({
      email: "mentor@another-university.edu",
      role: "MENTOR",
      status: "PENDING_APPROVAL",
    });
    signInWithPopup.mockResolvedValue({ user: externalUser });
    renderLogin();
    fireEvent.click(screen.getByRole("button", { name: "Google" }));

    await waitFor(() => {
      expect(setCurrentUser).toHaveBeenCalledWith(externalUser);
      expect(screen.getByTestId("location")).toHaveTextContent("/mentor/pending");
    });
  });

  test("routes first-time Google student users from the account record", async () => {
    const firstTimeUser = makeUser({ emailVerified: true });
    signInWithPopup.mockResolvedValue({ user: firstTimeUser });
    renderLogin();
    fireEvent.click(screen.getByRole("button", { name: "Google" }));

    await waitFor(() => {
      expect(setCurrentUser).toHaveBeenCalledWith(firstTimeUser);
      expect(screen.getByTestId("location")).toHaveTextContent("/dashboard");
    });
    expect(screen.getByRole("button", { name: "Microsoft" })).toBeInTheDocument();
  });

  test("rejects external redirect URLs", async () => {
    signInWithEmailAndPassword.mockResolvedValue({ user: makeUser() });
    renderLogin("/login?redirect=https://evil.example");
    fillCredentials();
    fireEvent.submit(document.querySelector("form"));

    await waitFor(() => {
      expect(signInWithEmailAndPassword).toHaveBeenCalledTimes(1);
      expect(screen.getByTestId("location")).toHaveTextContent(/^\/$/);
    });
  });

  test("restores a safe deep link after successful authentication", async () => {
    signInWithEmailAndPassword.mockResolvedValue({ user: makeUser() });
    renderLogin("/login?redirect=/projects/201");
    fillCredentials();
    fireEvent.submit(document.querySelector("form"));

    await waitFor(() => {
      expect(screen.getByTestId("location")).toHaveTextContent("/projects/201");
    });
  });

  test("redirects an already authenticated user from the login page", () => {
    renderLogin("/login", {
      currentUser: makeUser(),
      setCurrentUser,
    });

    expect(screen.getByTestId("location")).toHaveTextContent("/dashboard");
  });

  test("rejects a user carrying a suspended status", async () => {
    const suspendedUser = makeUser({ status: "SUSPENDED" });
    signInWithEmailAndPassword.mockResolvedValue({ user: suspendedUser });
    renderLogin();
    fillCredentials();
    fireEvent.submit(document.querySelector("form"));

    await waitFor(() => {
      expect(setCurrentUser).toHaveBeenCalledWith(null);
      expect(screen.getByRole("alert")).toHaveTextContent(/suspended/i);
    });
  });

  test("shows a Caps Lock warning and exposes inline error associations", () => {
    renderLogin();
    const password = screen.getByLabelText("Password");

    const capsLockEvent = new KeyboardEvent("keydown", {
      key: "a",
      bubbles: true,
    });
    Object.defineProperty(capsLockEvent, "getModifierState", {
      value: () => true,
    });
    fireEvent(password, capsLockEvent);

    expect(screen.getByText("Caps Lock is on.")).toHaveAttribute("role", "status");
    expect(password).toHaveAttribute("aria-invalid", "false");
  });

  test("shows safe rate-limit and provider-collision messages", async () => {
    const rateLimitError = Object.assign(new Error("Firebase rate limit details"), {
      code: "auth/too-many-requests",
    });
    signInWithEmailAndPassword.mockRejectedValueOnce(rateLimitError);
    renderLogin();
    fillCredentials();
    fireEvent.submit(document.querySelector("form"));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent("Too many attempts.");
    });
    expect(screen.getByRole("button", { name: "Login" })).toBeEnabled();

    const collisionError = Object.assign(
      new Error("Firebase account-exists-with-different-credential"),
      { code: "auth/account-exists-with-different-credential" },
    );
    signInWithPopup.mockRejectedValueOnce(collisionError);
    fireEvent.click(screen.getByRole("button", { name: "Google" }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent("Unable to sign in with this provider.");
    });
  });

  test("renders network and HTML-like auth errors as safe, human-readable text", async () => {
    const error = new Error("<img src=x onerror=alert(1)> network unavailable");
    signInWithEmailAndPassword.mockRejectedValue(error);
    renderLogin();
    fillCredentials();
    fireEvent.submit(document.querySelector("form"));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent("Something went wrong.");
    });
    expect(document.querySelector("img[src='x']")).toBeNull();
    expect(screen.getByRole("button", { name: "Login" })).toBeEnabled();
  });

  test("does not commit login side effects after the component unmounts", async () => {
    let resolveLogin;
    const user = makeUser();
    signInWithEmailAndPassword.mockReturnValue(
      new Promise((resolve) => {
        resolveLogin = resolve;
      }),
    );
    const { unmount } = renderLogin();
    fillCredentials();
    fireEvent.submit(document.querySelector("form"));
    await waitFor(() => expect(signInWithEmailAndPassword).toHaveBeenCalled());
    unmount();

    await act(async () => resolveLogin({ user }));

    expect(setCurrentUser).not.toHaveBeenCalled();
  });

  test("sends a generic password reset confirmation without account enumeration", async () => {
    renderLogin();
    fireEvent.change(screen.getByLabelText("Email Address"), {
      target: { value: "STUDENT@CHITKARA.EDU.IN" },
    });

    fireEvent.click(screen.getByRole("button", { name: "Forgot Password?" }));
    await waitFor(() => {
      expect(sendPasswordResetEmail).toHaveBeenCalledWith({}, "student@chitkara.edu.in");
      expect(screen.getByText("If an account exists for this email, password reset instructions will be sent."))
        .toHaveAttribute("role", "status");
    });
  });

  test("renders the legal footer labels as non-links", () => {
    renderLogin();

    for (const label of ["Privacy Policy", "Terms", "Help"]) {
      expect(screen.getByText(label).closest("a")).toBeNull();
    }
  });
});
