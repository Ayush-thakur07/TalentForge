import { beforeEach, describe, expect, jest, test } from "@jest/globals";
import { doc, serverTimestamp, writeBatch } from "firebase/firestore";
import {
  approveMentorApplication,
  createFacultyInvite,
  redeemFacultyInvite,
  rejectMentorApplication,
} from "./adminMentorService";

jest.mock("firebase/firestore", () => ({
  collection: jest.fn((_db, name) => ({ name })),
  doc: jest.fn((_db, collectionName, id) => ({ collectionName, id })),
  getDoc: jest.fn(),
  getDocs: jest.fn(),
  query: jest.fn((...parts) => parts),
  serverTimestamp: jest.fn(() => "SERVER_TIMESTAMP"),
  setDoc: jest.fn(),
  updateDoc: jest.fn(),
  where: jest.fn((...args) => args),
  writeBatch: jest.fn(),
}));
jest.mock("../config/firebase", () => ({ db: {} }));
jest.mock("./accountService", () => ({
  isInstitutionalEmail: jest.fn((email) => email.endsWith(".edu")),
  normalizeInstitutionalEmail: jest.fn((email) => String(email || "").toLowerCase()),
}));

describe("admin mentor decisions", () => {
  let batch;
  const admin = { uid: "admin-1", role: "ADMIN", status: "ACTIVE" };
  const application = {
    uid: "mentor-1",
    email: "faculty@north-campus.edu",
    role: "MENTOR",
    status: "PENDING_APPROVAL",
    tenantDomain: "north-campus.edu",
    department: "CSE",
  };

  beforeEach(() => {
    jest.clearAllMocks();
    batch = { update: jest.fn(), set: jest.fn(), commit: jest.fn().mockResolvedValue(undefined) };
    writeBatch.mockReturnValue(batch);
  });

  test("approves a verified pending mentor in both account and application records", async () => {
    await approveMentorApplication(application, admin, {
      cohortId: "CSE-2026",
      department: "Computer Science",
    });

    expect(batch.update).toHaveBeenNthCalledWith(
      1,
      doc({}, "users", "mentor-1"),
      expect.objectContaining({
        role: "MENTOR",
        status: "APPROVED",
        reviewedBy: "admin-1",
        reviewedAt: serverTimestamp(),
        cohortId: "CSE-2026",
        department: "Computer Science",
      }),
    );
    expect(batch.update).toHaveBeenNthCalledWith(
      2,
      doc({}, "mentor_applications", "mentor-1"),
      expect.objectContaining({ status: "APPROVED", reviewedBy: "admin-1" }),
    );
    expect(batch.commit).toHaveBeenCalledTimes(1);
  });

  test("refuses approval until institutional email verification is recorded", async () => {
    await expect(approveMentorApplication({ ...application, tenantDomain: null }, admin))
      .rejects.toThrow("verify their institutional email");
    expect(writeBatch).not.toHaveBeenCalled();
  });

  test("rejects requests without a concise reason", async () => {
    await expect(rejectMentorApplication(application, admin, "  "))
      .rejects.toThrow("rejection reason");
    expect(writeBatch).not.toHaveBeenCalled();
  });

  test("requires verified email before redeeming a faculty invitation", async () => {
    await expect(redeemFacultyInvite(
      { uid: "mentor-1", email: "faculty@north-campus.edu", emailVerified: false },
      { tokenHash: "invite-hash", recipientEmail: "faculty@north-campus.edu" },
      {},
    )).rejects.toThrow("invited institutional email");
    expect(writeBatch).not.toHaveBeenCalled();
  });

  test("rejects an institutional account that does not match the invite recipient", async () => {
    await expect(redeemFacultyInvite(
      { uid: "mentor-1", email: "other@north-campus.edu", emailVerified: true },
      { tokenHash: "invite-hash", recipientEmail: "faculty@north-campus.edu" },
      {},
    )).rejects.toThrow("does not match the invited email");
    expect(writeBatch).not.toHaveBeenCalled();
  });

  test("rejects invite generation without an institutional recipient", async () => {
    await expect(createFacultyInvite(admin, "person@gmail.com"))
      .rejects.toThrow("official institutional email");
    expect(writeBatch).not.toHaveBeenCalled();
  });
});
