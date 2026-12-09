import { listPublicProjects } from "../server/projects/catalog.js";
import { allowMethods, sendError } from "../server/projects/errors.js";

export default async function handler(req, res) {
  if (!allowMethods(req, res, ["GET"])) {
    return;
  }

  try {
    return res.status(200).json({ data: listPublicProjects() });
  } catch (error) {
    return sendError(res, error);
  }
}
