import { ApiError } from "./errors.js";

export function validateProjectJoinRequest(body) {
  const note = body.note === undefined ? "" : body.note;
  const requesterUid = body.requesterUid;
  if (typeof note !== "string" || note.trim().length > 1000) {
    throw new ApiError(
      400,
      "invalid_request",
      "note must be a string with no more than 1000 characters."
    );
  }
  if (typeof requesterUid !== "string" || !requesterUid.trim() || requesterUid.length > 128) {
    throw new ApiError(400, "invalid_request", "requesterUid must be a valid user ID.");
  }

  return { note: note.trim(), requesterUid };
}
