/* global describe, test, expect */
import {
  connectionDocumentId,
  deriveConnectionState,
} from "./firebaseConnectionsService";
import { getWeekStart } from "./connectionsService";

describe("firebaseConnectionsService", () => {
  test("connectionDocumentId creates deterministic sorted pair IDs", () => {
    expect(connectionDocumentId("uid_b", "uid_a")).toBe("uid_a__uid_b");
    expect(connectionDocumentId("uid_a", "uid_b")).toBe("uid_a__uid_b");
    expect(() => connectionDocumentId("uid_a", "uid_a")).toThrow("distinct");
  });

  test("deriveConnectionState separates active, incoming, outgoing, and weekly quota", () => {
    const currentWeek = getWeekStart();
    const records = [
      {
        id: "uid_1__uid_2",
        requesterId: "uid_1",
        recipientId: "uid_2",
        status: "ACCEPTED",
        weekStart: currentWeek,
        recipientSnapshot: { id: "uid_2", name: "Aisha Khan", major: "Design" },
        requesterSnapshot: { id: "uid_1", name: "Misthi Rawal", major: "CS" },
      },
      {
        id: "uid_1__uid_3",
        requesterId: "uid_3",
        recipientId: "uid_1",
        status: "PENDING",
        weekStart: currentWeek,
        requesterSnapshot: { id: "uid_3", name: "Rahul Verma", major: "ML" },
        recipientSnapshot: { id: "uid_1", name: "Misthi Rawal", major: "CS" },
        message: "Let's collaborate!",
      },
      {
        id: "uid_1__uid_4",
        requesterId: "uid_1",
        recipientId: "uid_4",
        status: "PENDING",
        weekStart: currentWeek,
        requesterSnapshot: { id: "uid_1", name: "Misthi Rawal", major: "CS" },
        recipientSnapshot: { id: "uid_4", name: "Priya Sharma", major: "Backend" },
      },
    ];

    const state = deriveConnectionState(records, "uid_1");

    expect(state.activeConnections).toHaveLength(1);
    expect(state.activeConnections[0].name).toBe("Aisha Khan");
    expect(state.incomingRequests).toHaveLength(1);
    expect(state.incomingRequests[0].student.name).toBe("Rahul Verma");
    expect(state.outgoingRequests).toHaveLength(1);
    expect(state.outgoingRequests[0].name).toBe("Priya Sharma");
    expect(state.weeklyCount).toBe(2);
    expect(state.statusByUserId).toEqual({
      uid_2: "connected",
      uid_3: "pending_incoming",
      uid_4: "pending_outgoing",
    });
  });
});
