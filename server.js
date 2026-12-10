import { createServer } from "node:http";
import { ApiError, sendError } from "./server/projects/errors.js";
import projectsHandler from "./api/projects.js";
import projectHandler from "./api/projects/[projectId].js";
import projectJoinRequestsHandler from "./api/projects/[projectId]/join-requests.js";
import myJoinRequestsHandler from "./api/project-join-requests.js";

const routes = [
  { pattern: /^\/api\/projects$/, handler: projectsHandler },
  { pattern: /^\/api\/project-join-requests$/, handler: myJoinRequestsHandler },
  {
    pattern: /^\/api\/projects\/([^/]+)\/join-requests$/,
    handler: projectJoinRequestsHandler,
    parameter: "projectId",
  },
  {
    pattern: /^\/api\/projects\/([^/]+)$/,
    handler: projectHandler,
    parameter: "projectId",
  },
];

const allowedOrigins = (process.env.CORS_ORIGINS || "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

function createResponseAdapter(response) {
  const adapter = {
    status(statusCode) {
      response.statusCode = statusCode;
      return adapter;
    },
    setHeader(name, value) {
      response.setHeader(name, value);
      return adapter;
    },
    json(payload) {
      response.setHeader("Content-Type", "application/json; charset=utf-8");
      response.end(JSON.stringify(payload));
    },
    end(payload) {
      response.end(payload);
    },
  };
  return adapter;
}

async function readRequestBody(request) {
  if (!["POST", "PUT", "PATCH"].includes(request.method)) {
    return undefined;
  }

  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > 1024 * 1024) {
      throw new ApiError(413, "payload_too_large", "Request body must be smaller than 1 MB.");
    }
    chunks.push(chunk);
  }

  if (size === 0) {
    return undefined;
  }

  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new ApiError(400, "invalid_json", "Request body must be valid JSON.");
  }
}

function resolveRoute(pathname, query) {
  for (const route of routes) {
    const match = pathname.match(route.pattern);
    if (!match) continue;

    if (route.parameter) {
      try {
        query[route.parameter] = decodeURIComponent(match[1]);
      } catch {
        throw new ApiError(400, "invalid_request", "The URL contains an invalid path value.");
      }
    }
    return route.handler;
  }
  return null;
}

function applyCors(request, response) {
  const origin = request.headers.origin;
  if (origin && allowedOrigins.includes(origin)) {
    response.setHeader("Access-Control-Allow-Origin", origin);
    response.setHeader("Vary", "Origin");
    response.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    response.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type");
  }

  if (request.method === "OPTIONS") {
    response.statusCode = origin && !allowedOrigins.includes(origin) ? 403 : 204;
    response.end();
    return false;
  }
  return true;
}

const server = createServer(async (request, response) => {
  if (!applyCors(request, response)) {
    return;
  }

  try {
    const url = new URL(request.url, "http://localhost");
    const pathname = url.pathname.replace(/\/+$/, "") || "/";
    const query = Object.fromEntries(url.searchParams.entries());
    const handler = resolveRoute(pathname, query);
    if (!handler) {
      response.writeHead(404, { "Content-Type": "application/json; charset=utf-8" });
      response.end(JSON.stringify({
        error: { code: "not_found", message: "API endpoint not found." },
      }));
      return;
    }

    await handler(
      {
        method: request.method,
        headers: request.headers,
        query,
        body: await readRequestBody(request),
      },
      createResponseAdapter(response)
    );
  } catch (error) {
    sendError(createResponseAdapter(response), error);
  }
});

const port = Number(process.env.API_PORT || process.env.PORT || 3001);
server.listen(port, "0.0.0.0", () => {
  console.log(`TalentForge REST API listening on http://localhost:${port}`);
});
