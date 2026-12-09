# Browse Projects REST API

The Browse Open Projects page loads its project catalogue from this API. Join requests are stored in Firestore.

## Server configuration

The API uses `VITE_FIREBASE_PROJECT_ID` and the signed-in user's Firebase ID token to access Firestore through its REST API. No service-account key or Admin SDK credential is needed. The token is passed to Firestore, where your Firestore Security Rules authorize each operation.

The API is a plain Node.js HTTP server with no Express dependency. For local development, start `npm run dev` and `npm run dev:api` in separate terminals. Vite proxies `/api` calls to the API server on port 3001. The server can also run independently on a Node.js host with `npm run start:api`; set `API_PORT` or `PORT` if needed.

For a separately hosted frontend, set `VITE_API_BASE_URL` to the API server's origin and configure `CORS_ORIGINS` on the API host with a comma-separated list of allowed frontend origins. Leave `VITE_API_BASE_URL` empty for the same-origin Vercel deployment.

Vercel deployments use the thin function adapters in `api/`, which call the same route handlers as the standalone server.

## Authentication

The catalogue endpoints are public. Requests to list or submit join requests require a Firebase ID token:

```http
Authorization: Bearer <firebase-id-token>
Content-Type: application/json
```

The frontend gets the token from Firebase Auth and sends it to the API. The API forwards it to Firestore; Firestore Security Rules must restrict access to signed-in `@chitkara.edu.in` accounts and each user's own requests.

### Required Firestore rule

Do not replace your existing rules. Add this `match` block inside your existing `match /databases/{database}/documents` block, then publish the rules. Check existing broad `allow` rules too: Firestore combines matching `allow` conditions with OR, so a broad allow can override these restrictions.

```text
match /projectJoinRequests/{requestId} {
  function isChitkaraUser() {
    return request.auth != null
      && request.auth.token.email is string
      && request.auth.token.email.matches('.*@chitkara[.]edu[.]in$');
  }

  allow create: if isChitkaraUser()
    && request.resource.data.keys().hasOnly([
      'projectId', 'projectTitle', 'requesterUid', 'note', 'status', 'createdAt'
    ])
    && request.resource.data.keys().hasAll([
      'projectId', 'projectTitle', 'requesterUid', 'note', 'status', 'createdAt'
    ])
    && request.resource.data.projectId is string
    && request.resource.data.projectTitle is string
    && request.resource.data.requesterUid == request.auth.uid
    && request.resource.data.note is string
    && request.resource.data.note.size() <= 1000
    && request.resource.data.status == 'pending'
    && request.resource.data.createdAt is timestamp
    && requestId == request.resource.data.projectId + '_' + request.auth.uid;

  allow get, list: if isChitkaraUser()
    && resource.data.requesterUid == request.auth.uid;
  allow update, delete: if false;
}
```

The project catalogue can be loaded without Firebase credentials. Join-request reads and writes work only after the rule is published.

## Endpoints

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/api/projects` | List the project catalogue used by Browse Open Projects |
| `GET` | `/api/projects/:projectId` | Get a project by ID or slug |
| `POST` | `/api/projects/:projectId/join-requests` | Submit a join request for a project |
| `GET` | `/api/project-join-requests?requesterUid=<uid>` | List the signed-in user's join requests |

`POST /api/projects/:projectId/join-requests` accepts an optional note:

```json
{
  "note": "I can help with the React frontend."
}
```

The frontend adds the signed-in user's UID automatically. Firestore rules verify it matches the UID in the ID token.

The project ID may be an ID or slug from the catalogue. A user can submit one request per project. Requests are stored in the `projectJoinRequests` Firestore collection with `pending` status. Successful responses return JSON in a `data` property. Errors return `{ "error": { "code": "...", "message": "..." } }`.

## Verification

Run API validation tests with `npm run test:api`. The Browse Open Projects page calls the list endpoint and submits join requests through the same API.
