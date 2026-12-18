import { act, render, screen } from "@testing-library/react";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  jest,
  test,
} from "@jest/globals";
import { getIdToken, onAuthStateChanged } from "firebase/auth";
import { UserProvider, useUser } from "./UserContext";
import {
  ensureLegacyStudentAccount,
  finalizeVerifiedAccountTenant,
  loadAccountRecord,
} from "../services/accountService";

jest.mock("firebase/auth", () => ({
  getIdToken: jest.fn(),
  onAuthStateChanged: jest.fn(),
  reload: jest.fn(),
}));
jest.mock("../config/firebase", () => ({ auth: {} }));
jest.mock("../services/accountService", () => ({
  ensureLegacyStudentAccount: jest.fn(),
  finalizeVerifiedAccountTenant: jest.fn(),
  loadAccountRecord: jest.fn(),
}));

function UserProbe() {
  const { currentUser, loading, isPro } = useUser();
  return (
    <div>
      <output data-testid="email">{currentUser?.email || "signed-out"}</output>
      <output data-testid="role">{currentUser?.role || "none"}</output>
      <output data-testid="loading">{String(loading)}</output>
      <output data-testid="pro">{String(isPro)}</output>
    </div>
  );
}

function renderProvider() {
  return render(
    <UserProvider>
      <UserProbe />
    </UserProvider>,
  );
}

describe("Firebase auth context checkpoints", () => {
  beforeEach(() => {
    localStorage.clear();
    jest.clearAllMocks();
    onAuthStateChanged.mockReturnValue(jest.fn());
    getIdToken.mockResolvedValue(undefined);
    loadAccountRecord.mockResolvedValue(null);
    ensureLegacyStudentAccount.mockResolvedValue(null);
    finalizeVerifiedAccountTenant.mockResolvedValue(null);
  });

  afterEach(() => {
    localStorage.clear();
  });

  test("clears loading after Firebase reports a signed-out session", async () => {
    renderProvider();
    const listener = onAuthStateChanged.mock.calls[0][1];

    await act(async () => listener(null));

    expect(screen.getByTestId("loading")).toHaveTextContent("false");
    expect(screen.getByTestId("email")).toHaveTextContent("signed-out");
  });

  test("does not accept a localStorage test-user fallback without a Firebase user", async () => {
    localStorage.setItem(
      "talentforge_test_user",
      JSON.stringify({ uid: "forged-user", email: "forged@example.com" }),
    );
    renderProvider();
    const listener = onAuthStateChanged.mock.calls[0][1];

    await act(async () => listener(null));

    expect(screen.getByTestId("email")).toHaveTextContent("signed-out");
  });

  test("hydrates unverified users without granting protected-route access", async () => {
    loadAccountRecord.mockResolvedValue({
      role: "MENTOR",
      status: "PENDING_APPROVAL",
      tenantDomain: null,
      tenantId: null,
    });
    renderProvider();
    const listener = onAuthStateChanged.mock.calls[0][1];

    await act(async () =>
      listener({
        uid: "student-1",
        email: "student@chitkara.edu.in",
        emailVerified: false,
      }),
    );

    expect(screen.getByTestId("email")).toHaveTextContent("student@chitkara.edu.in");
    expect(screen.getByTestId("role")).toHaveTextContent("MENTOR");
  });

  test("loads role and account status from the Firestore account record", async () => {
    loadAccountRecord.mockResolvedValue({
      role: "STUDENT",
      status: "ACTIVE",
      tenantDomain: "chitkara.edu.in",
      tenantId: "chitkara.edu.in",
    });
    localStorage.setItem("talentforge_pro_active_student-1", "true");
    renderProvider();
    const listener = onAuthStateChanged.mock.calls[0][1];

    await act(async () =>
      listener({
        uid: "student-1",
        email: "student@chitkara.edu.in",
        emailVerified: true,
      }),
    );

    expect(loadAccountRecord).toHaveBeenCalled();
    expect(finalizeVerifiedAccountTenant).toHaveBeenCalled();
    expect(screen.getByTestId("pro")).toHaveTextContent("true");
  });

  test("does not trust role fields stored in the local profile", async () => {
    localStorage.setItem(
      "talentforge_profile_student-1",
      JSON.stringify({ role: "ADMIN", status: "ACTIVE", name: "Student" }),
    );
    loadAccountRecord.mockResolvedValue({
      role: "STUDENT",
      status: "ACTIVE",
    });
    renderProvider();
    const listener = onAuthStateChanged.mock.calls[0][1];

    await act(async () => listener({
      uid: "student-1",
      email: "student@chitkara.edu.in",
      emailVerified: true,
    }));

    expect(screen.getByTestId("email")).toHaveTextContent("student@chitkara.edu.in");
    expect(screen.getByTestId("role")).toHaveTextContent("STUDENT");
    expect(loadAccountRecord).toHaveBeenCalled();
  });
});
