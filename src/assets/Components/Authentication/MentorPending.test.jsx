import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, jest, test } from "@jest/globals";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { useUser } from "../../../context/UserContext";
import MentorPending from "./MentorPending";

jest.mock("firebase/auth", () => ({
  signOut: jest.fn(),
}));
jest.mock("../../../config/firebase", () => ({ auth: { currentUser: {} } }));
jest.mock("../../../context/UserContext", () => ({ useUser: jest.fn() }));
jest.mock("../../../services/adminMentorService", () => ({
  resubmitMentorApplication: jest.fn(),
}));
jest.mock("./Signup/MentorBrandPanel", () => ({
  __esModule: true,
  default: () => null,
}));

function LocationProbe() {
  const location = useLocation();
  return <output data-testid="location">{location.pathname}</output>;
}

describe("mentor pending approval status", () => {
  test("refreshes the authoritative account record and opens the queue after approval", async () => {
    const refreshCurrentUser = jest.fn().mockResolvedValue({
      uid: "mentor-1",
      role: "MENTOR",
      status: "APPROVED",
      emailVerified: true,
    });
    useUser.mockReturnValue({
      currentUser: {
        uid: "mentor-1",
        email: "faculty@north-campus.edu",
        role: "MENTOR",
        status: "PENDING_APPROVAL",
        emailVerified: true,
      },
      refreshCurrentUser,
      setCurrentUser: jest.fn(),
    });
    render(
      <MemoryRouter initialEntries={["/mentor/pending"]}>
        <Routes>
          <Route path="/mentor/pending" element={<MentorPending />} />
          <Route path="/mentor/queue" element={<p>Approved mentor workspace</p>} />
        </Routes>
        <LocationProbe />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Check status" }));

    await waitFor(() => {
      expect(refreshCurrentUser).toHaveBeenCalledTimes(1);
      expect(screen.getByTestId("location")).toHaveTextContent("/mentor/queue");
      expect(screen.getByText("Approved mentor workspace")).toBeInTheDocument();
    });
  });
});
