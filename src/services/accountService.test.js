import { beforeEach, describe, expect, jest, test } from "@jest/globals";
import { getDoc, writeBatch } from "firebase/firestore";
import {
  finalizeVerifiedAccountTenant,
  submitMentorApplication,
} from "./accountService";

jest.mock("firebase/firestore", () => ({
  doc: jest.fn((_db, collection, id) => ({ collection, id })),
  getDoc: jest.fn(),
  serverTimestamp: jest.fn(() => "SERVER_TIMESTAMP"),
  setDoc: jest.fn(),
  writeBatch: jest.fn(),
}));
jest.mock("../config/firebase", () => ({ db: {} }));

describe("authoritative account persistence", () => {
  let batch;

  beforeEach(() => {
    jest.clearAllMocks();
    batch = {
      set: jest.fn(),
      update: jest.fn(),
      commit: jest.fn().mockResolvedValue(undefined),
    };
    writeBatch.mockReturnValue(batch);
  });

  test("stores new mentor requests as pending without assigning an unverified tenant", async () => {
    getDoc.mockResolvedValue({ exists: () => false });
    const user = {
      uid: "mentor-1",
      email: "faculty@north-campus.edu",
      emailVerified: false,
    };

    await submitMentorApplication(user, {
      fullName: "Taylor Faculty",
      email: user.email,
      institutionName: "North Campus University",
      department: "CSE",
      designation: "Assistant Professor",
      verificationReference: "FAC-104",
      mentoringFocus: "Distributed systems",
    });

    expect(batch.set).toHaveBeenCalledTimes(2);
    for (const [, data] of batch.set.mock.calls) {
      expect(data.role).toBe("MENTOR");
      expect(data.status).toBe("PENDING_APPROVAL");
      expect(data.tenantDomain).toBeNull();
      expect(data.tenantId).toBeNull();
      expect(data).not.toHaveProperty("password");
    }
    expect(batch.commit).toHaveBeenCalled();
  });

  test("assigns tenant data only from the verified auth email", async () => {
    getDoc
      .mockResolvedValueOnce({
        exists: () => true,
        data: () => ({
          uid: "mentor-2",
          email: "faculty@north-campus.edu",
          role: "MENTOR",
          status: "PENDING_APPROVAL",
          tenantDomain: null,
        }),
      })
      .mockResolvedValueOnce({
        exists: () => true,
        data: () => ({
          email: "faculty@north-campus.edu",
          status: "PENDING_APPROVAL",
          tenantDomain: null,
        }),
      });

    const result = await finalizeVerifiedAccountTenant({
      uid: "mentor-2",
      email: "faculty@north-campus.edu",
      emailVerified: true,
    });

    expect(batch.update).toHaveBeenNthCalledWith(1, expect.any(Object), {
      tenantDomain: "north-campus.edu",
      tenantId: "north-campus.edu",
    });
    expect(batch.update).toHaveBeenNthCalledWith(2, expect.any(Object), {
      tenantDomain: "north-campus.edu",
      tenantId: "north-campus.edu",
    });
    expect(batch.commit).toHaveBeenCalled();
    expect(result.tenantDomain).toBe("north-campus.edu");
  });

  test("rejects consumer email domains before reading or writing Firestore", async () => {
    await expect(submitMentorApplication(
      { uid: "mentor-3", email: "faculty@gmail.com", emailVerified: true },
      {
        fullName: "Taylor Faculty",
        email: "faculty@gmail.com",
        institutionName: "Example University",
        department: "CSE",
        designation: "Professor",
        verificationReference: "FAC-104",
        mentoringFocus: "",
      },
    )).rejects.toThrow("official college or university email");

    expect(getDoc).not.toHaveBeenCalled();
    expect(writeBatch).not.toHaveBeenCalled();
  });

  test("does not finalize tenant data until the Firebase email is verified", async () => {
    const result = await finalizeVerifiedAccountTenant({
      uid: "mentor-4",
      email: "faculty@north-campus.edu",
      emailVerified: false,
    });

    expect(result).toBeNull();
    expect(getDoc).not.toHaveBeenCalled();
    expect(batch.commit).not.toHaveBeenCalled();
  });
});
