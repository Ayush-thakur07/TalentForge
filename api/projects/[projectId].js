import { findPublicProject } from "../../server/projects/catalog.js";
import { ApiError, allowMethods, sendError } from "../../server/projects/errors.js";

export default async function handler(req, res) {
  if (!allowMethods(req, res, ["GET"])) {
    return;
  }

  try {
    const projectId = req.query?.projectId;
    if (typeof projectId !== "string" || !projectId.trim()) {
      throw new ApiError(400, "invalid_request", "A project ID or slug is required.");
    }

    const project = findPublicProject(projectId);
    if (!project) {
      throw new ApiError(404, "project_not_found", "Project not found.");
    }

    return res.status(200).json({ data: project });
  } catch (error) {
    return sendError(res, error);
  }
}
