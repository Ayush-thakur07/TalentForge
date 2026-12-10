import { requireFirebaseToken } from "../../../server/projects/auth.js";
import { findPublicProject } from "../../../server/projects/catalog.js";
import { createProjectJoinRequest } from "../../../server/projects/firestoreRest.js";
import {
  ApiError,
  allowMethods,
  readJsonBody,
  sendError,
} from "../../../server/projects/errors.js";
import { serializeJoinRequest } from "../../../server/projects/serialize.js";
import { validateProjectJoinRequest } from "../../../server/projects/validation.js";

export default async function handler(req, res) {
  if (!allowMethods(req, res, ["POST"])) {
    return;
  }

  try {
    const token = requireFirebaseToken(req);
    const projectId = req.query?.projectId;
    if (typeof projectId !== "string" || !projectId.trim()) {
      throw new ApiError(400, "invalid_request", "A project ID or slug is required.");
    }

    const project = findPublicProject(projectId);
    if (!project) {
      throw new ApiError(404, "project_not_found", "Project not found.");
    }

    const { note, requesterUid } = validateProjectJoinRequest(readJsonBody(req));
    const saved = await createProjectJoinRequest({
      token,
      project,
      requesterUid,
      note,
    });

    return res.status(201).json({ data: serializeJoinRequest(saved) });
  } catch (error) {
    return sendError(res, error);
  }
}
