import assert from "node:assert/strict";
import test from "node:test";
import { ApiError } from "./errors.js";
import { validateProjectJoinRequest } from "./validation.js";

test("join request notes are trimmed and optional", () => {
  assert.deepEqual(
    validateProjectJoinRequest({
      note: "  I can help with UI.  ",
      requesterUid: "firebase-user-123",
    }),
    {
      note: "I can help with UI.",
      requesterUid: "firebase-user-123",
    }
  );
  assert.deepEqual(validateProjectJoinRequest({ requesterUid: "firebase-user-123" }), {
    note: "",
    requesterUid: "firebase-user-123",
  });
});

test("join request notes reject non-text and oversized values", () => {
  assert.throws(
    () => validateProjectJoinRequest({ note: 12, requesterUid: "user-1" }),
    (error) => error instanceof ApiError && error.status === 400
  );
  assert.throws(
    () => validateProjectJoinRequest({ note: "x".repeat(1001), requesterUid: "user-1" }),
    (error) => error instanceof ApiError && error.status === 400
  );
  assert.throws(
    () => validateProjectJoinRequest({ requesterUid: " " }),
    (error) => error instanceof ApiError && error.status === 400
  );
});
