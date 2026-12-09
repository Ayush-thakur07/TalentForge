import { ApiError } from "./errors.js";

function getDocumentsUrl() {
  const projectId = process.env.VITE_FIREBASE_PROJECT_ID;
  if (!projectId) {
    throw new ApiError(
      503,
      "api_not_configured",
      "Set VITE_FIREBASE_PROJECT_ID in the server environment."
    );
  }

  return `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/(default)/documents`;
}

async function firestoreRequest(path, token, { method = "GET", body } = {}) {
  const url = `${getDocumentsUrl()}${path}`;
  let response;
  try {
    response = await fetch(url, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
  } catch (error) {
    console.error("Firestore REST request failed:", error);
    throw new ApiError(503, "firestore_unavailable", "Firestore could not be reached.");
  }

  let payload;
  try {
    payload = await response.json();
  } catch {
    throw new ApiError(502, "invalid_firestore_response", "Firestore returned an invalid response.");
  }

  if (!response.ok) {
    if (response.status === 401) {
      throw new ApiError(401, "invalid_token", "Your Firebase session has expired. Sign in again.");
    }
    if (response.status === 403) {
      throw new ApiError(
        403,
        "firestore_permission_denied",
        "Firestore rules denied this request. Check the projectJoinRequests rules."
      );
    }
    if (response.status === 409) {
      throw new ApiError(
        409,
        "request_already_exists",
        "You have already requested to join this project."
      );
    }

    console.error("Firestore REST API returned an error:", response.status, payload?.error?.status);
    throw new ApiError(502, "firestore_request_failed", "Firestore could not complete the request.");
  }

  return payload;
}

export async function createProjectJoinRequest({ token, project, requesterUid, note }) {
  const documentId = encodeURIComponent(`${project.id}_${requesterUid}`);
  const result = await firestoreRequest(
    `/projectJoinRequests?documentId=${documentId}`,
    token,
    {
      method: "POST",
      body: {
        fields: {
          projectId: { stringValue: project.id },
          projectTitle: { stringValue: project.title },
          requesterUid: { stringValue: requesterUid },
          note: { stringValue: note },
          status: { stringValue: "pending" },
          createdAt: { timestampValue: new Date().toISOString() },
        },
      },
    }
  );
  return result;
}

export async function listProjectJoinRequests({ token, requesterUid }) {
  const result = await firestoreRequest(
    ":runQuery",
    token,
    {
      method: "POST",
      body: {
        structuredQuery: {
          from: [{ collectionId: "projectJoinRequests" }],
          where: {
            fieldFilter: {
              field: { fieldPath: "requesterUid" },
              op: "EQUAL",
              value: { stringValue: requesterUid },
            },
          },
          limit: 100,
        },
      },
    }
  );

  return result.flatMap((entry) => (entry.document ? [entry.document] : []));
}
