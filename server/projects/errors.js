export class ApiError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function allowMethods(req, res, methods) {
  if (methods.includes(req.method)) {
    return true;
  }

  res.setHeader("Allow", methods.join(", "));
  res.status(405).json({
    error: {
      code: "method_not_allowed",
      message: `Use one of these methods: ${methods.join(", ")}`,
    },
  });
  return false;
}

export function readJsonBody(req) {
  if (req.body && typeof req.body === "object" && !Array.isArray(req.body)) {
    return req.body;
  }

  if (typeof req.body === "string") {
    try {
      const body = JSON.parse(req.body);
      if (body && typeof body === "object" && !Array.isArray(body)) {
        return body;
      }
    } catch {
      throw new ApiError(400, "invalid_json", "Request body must be valid JSON.");
    }
  }

  throw new ApiError(400, "invalid_body", "Request body must be a JSON object.");
}

export function sendError(res, error) {
  if (error instanceof ApiError) {
    return res.status(error.status).json({
      error: { code: error.code, message: error.message },
    });
  }

  console.error("Project API request failed:", error);
  return res.status(500).json({
    error: {
      code: "internal_error",
      message: "The request could not be completed.",
    },
  });
}
