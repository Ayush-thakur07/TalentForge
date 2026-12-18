import { render, screen } from "@testing-library/react";
import { describe, expect, jest, test } from "@jest/globals";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import ProtectedRoute from "./ProtectedRoute";
import { useUser } from "../context/UserContext";

jest.mock("../context/UserContext", () => ({
  useUser: jest.fn(),
}));

function LocationProbe() {
  const location = useLocation();
  return <output data-testid="route">{location.pathname}</output>;
}

function renderRoutes(currentUser, initialPath = "/mentor/queue") {
  useUser.mockReturnValue({ currentUser, loading: false });
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <Routes>
        <Route
          path="/mentor/queue"
          element={(
            <ProtectedRoute allowedRoles={["MENTOR"]} requiredStatus="APPROVED">
              <p>Mentor queue</p>
            </ProtectedRoute>
          )}
        />
        <Route
          path="/mentor/pending"
          element={(
            <ProtectedRoute allowedRoles={["MENTOR"]} requiredStatus={null}>
              <p>Mentor pending</p>
            </ProtectedRoute>
          )}
        />
        <Route
          path="/dashboard"
          element={(
            <ProtectedRoute allowedRoles={["STUDENT"]} requiredStatus="ACTIVE">
              <p>Student dashboard</p>
            </ProtectedRoute>
          )}
        />
        <Route
          path="/admin/mentors"
          element={(
            <ProtectedRoute allowedRoles={["ADMIN"]} requiredStatus="ACTIVE">
              <p>Mentor approval panel</p>
            </ProtectedRoute>
          )}
        />
        <Route path="/login" element={<p>Unified login</p>} />
      </Routes>
      <LocationProbe />
    </MemoryRouter>,
  );
}

describe("role-aware protected routes", () => {
  test.each(["PENDING_APPROVAL", "REJECTED"])(
    "redirects a %s mentor away from the review queue to the pending page",
    (status) => {
      renderRoutes({
        role: "MENTOR",
        status,
        emailVerified: true,
      });

      expect(screen.getByTestId("route")).toHaveTextContent("/mentor/pending");
      expect(screen.getByText("Mentor pending")).toBeInTheDocument();
    },
  );

  test("redirects a student away from the mentor queue to the student dashboard", () => {
    renderRoutes({
      role: "STUDENT",
      status: "ACTIVE",
      emailVerified: true,
    });

    expect(screen.getByTestId("route")).toHaveTextContent("/dashboard");
    expect(screen.getByText("Student dashboard")).toBeInTheDocument();
  });

  test("denies students access to the administrator mentor panel", () => {
    renderRoutes({
      role: "STUDENT",
      status: "ACTIVE",
      emailVerified: true,
    }, "/admin/mentors");

    expect(screen.getByTestId("route")).toHaveTextContent("/dashboard");
    expect(screen.queryByText("Mentor approval panel")).not.toBeInTheDocument();
  });
});
