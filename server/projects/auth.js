import { ApiError } from "./errors.js";

export function requireFirebaseToken(req) {
  const authorization = req.headers.authorization || "";
  const tokenMatch = authorization.match(/^Bearer\s+(.+)$/i);

  if (!tokenMatch) {
    throw new ApiError(401, "unauthorized", "A Firebase ID token is required.");
  }

  return tokenMatch[1];
}
