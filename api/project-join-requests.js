import { requireFirebaseToken } from "../server/projects/auth.js";
import { listProjectJoinRequests } from "../server/projects/firestoreRest.js";
import { ApiError, allowMethods, sendError } from "../server/projects/errors.js";
import { serializeJoinRequest } from "../server/projects/serialize.js";

export default async function handler(req, res) {
  if (!allowMethods(req, res, ["GET"])) {
    return;
  }

  try {
    const token = requireFirebaseToken(req);
    const requesterUid = req.query?.requesterUid;
    if (typeof requesterUid !== "string" || !requesterUid.trim()) {
      throw new ApiError(400, "invalid_request", "requesterUid is required.");
    }

    const documents = await listProjectJoinRequests({ token, requesterUid });
    const data = documents
      .map(serializeJoinRequest)
      .sort((left, right) => (right.createdAt || "").localeCompare(left.createdAt || ""));

    return res.status(200).json({ data });
  } catch (error) {
    return sendError(res, error);
  }
}
