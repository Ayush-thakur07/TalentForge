import { auth } from "../config/firebase";

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/+$/, "");

async function requestApi(path, { method = "GET", body } = {}) {
  const user = auth.currentUser;
  if (!user) {
    throw new Error("Please sign in before using project collaboration.");
  }

  const token = await user.getIdToken();
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });

  let payload = null;
  if (response.status !== 204) {
    try {
      payload = await response.json();
    } catch {
      throw new Error("The project API returned an invalid response.");
    }
  }

  if (!response.ok) {
    throw new Error(payload?.error?.message || "The project API request failed.");
  }

  return payload?.data;
}

export function getProjects() {
  return requestApi("/api/projects");
}

export function getMyProjectJoinRequests() {
  const user = auth.currentUser;
  if (!user) {
    throw new Error("Please sign in before loading your join requests.");
  }
  return requestApi(`/api/project-join-requests?requesterUid=${encodeURIComponent(user.uid)}`);
}

export function requestToJoinProject(projectId, note = "") {
  const user = auth.currentUser;
  if (!user) {
    throw new Error("Please sign in before requesting to join a project.");
  }

  return requestApi(`/api/projects/${encodeURIComponent(projectId)}/join-requests`, {
    method: "POST",
    body: { note, requesterUid: user.uid },
  });
}
