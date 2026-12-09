import assert from "node:assert/strict";
import test from "node:test";
import { ApiError } from "./errors.js";
import { createProjectJoinRequest, listProjectJoinRequests } from "./firestoreRest.js";

const originalFetch = globalThis.fetch;
const originalProjectId = process.env.VITE_FIREBASE_PROJECT_ID;

test("join requests are created through Firestore REST with the user's token", async () => {
  process.env.VITE_FIREBASE_PROJECT_ID = "test-project";
  let request;
  globalThis.fetch = async (url, options) => {
    request = { url, options };
    return {
      ok: true,
      status: 200,
      json: async () => ({
        name: "projects/test-project/databases/(default)/documents/projectJoinRequests/demo_uid",
      }),
    };
  };

  try {
    await createProjectJoinRequest({
      token: "firebase-id-token",
      project: { id: "demo", title: "Demo project" },
      requesterUid: "uid",
      note: "I can help",
    });

    assert.match(request.url, /projectJoinRequests\?documentId=demo_uid$/);
    assert.equal(request.options.method, "POST");
    assert.equal(request.options.headers.Authorization, "Bearer firebase-id-token");
    const body = JSON.parse(request.options.body);
    assert.equal(body.fields.projectId.stringValue, "demo");
    assert.equal(body.fields.requesterUid.stringValue, "uid");
    assert.equal(body.fields.note.stringValue, "I can help");
    assert.equal(body.fields.status.stringValue, "pending");
    assert.ok(body.fields.createdAt.timestampValue);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalProjectId === undefined) {
      delete process.env.VITE_FIREBASE_PROJECT_ID;
    } else {
      process.env.VITE_FIREBASE_PROJECT_ID = originalProjectId;
    }
  }
});

test("join requests are queried by the authenticated user's UID", async () => {
  process.env.VITE_FIREBASE_PROJECT_ID = "test-project";
  let request;
  globalThis.fetch = async (url, options) => {
    request = { url, options };
    return {
      ok: true,
      status: 200,
      json: async () => [
        { document: { name: "projects/test-project/documents/projectJoinRequests/demo_uid" } },
      ],
    };
  };

  try {
    const documents = await listProjectJoinRequests({
      token: "firebase-id-token",
      requesterUid: "uid",
    });

    assert.equal(documents.length, 1);
    assert.match(request.url, /:runQuery$/);
    const body = JSON.parse(request.options.body);
    assert.equal(body.structuredQuery.where.fieldFilter.field.fieldPath, "requesterUid");
    assert.equal(body.structuredQuery.where.fieldFilter.value.stringValue, "uid");
  } finally {
    globalThis.fetch = originalFetch;
    if (originalProjectId === undefined) {
      delete process.env.VITE_FIREBASE_PROJECT_ID;
    } else {
      process.env.VITE_FIREBASE_PROJECT_ID = originalProjectId;
    }
  }
});

test("Firestore permission failures stay explicit", async () => {
  process.env.VITE_FIREBASE_PROJECT_ID = "test-project";
  globalThis.fetch = async () => ({
    ok: false,
    status: 403,
    json: async () => ({ error: { status: "PERMISSION_DENIED" } }),
  });

  try {
    await assert.rejects(
      listProjectJoinRequests({ token: "firebase-id-token", requesterUid: "uid" }),
      (error) => error instanceof ApiError && error.status === 403
    );
  } finally {
    globalThis.fetch = originalFetch;
    if (originalProjectId === undefined) {
      delete process.env.VITE_FIREBASE_PROJECT_ID;
    } else {
      process.env.VITE_FIREBASE_PROJECT_ID = originalProjectId;
    }
  }
});
