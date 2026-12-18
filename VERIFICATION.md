# TalentForge — Skill Verification

TalentForge is a React application for student collaboration, project discovery, and mentor review of project skill claims. Its client combines role-aware routing and Firebase-backed account and project workflows with a Node API for project endpoints.

**Student role and team size:** [TODO: confirm role and team size]  
**Student GitHub username:** [TODO: confirm; Git history identifies `misthirawal@gmail.com` as `misthi`]  
**Review branch:** `main`

## Quick Access

| Resource | Link |
|---|---|
| Live demo / walkthrough | [TODO: add public demo or video URL] |
| Repository root | [late_night_changes](https://github.com/misthirawal/late_night_changes) |
| Author filtered history | [Commits by `misthirawal`](https://github.com/misthirawal/late_night_changes/commits/main?author=misthirawal) |
| Dependency manifest | [package.json](https://github.com/misthirawal/late_night_changes/blob/main/package.json) |
| Test suites | [Jest tests in `src/`](https://github.com/misthirawal/late_night_changes/tree/main/src) · [GitHub Actions](https://github.com/misthirawal/late_night_changes/actions) |

## 3-Minute Mentor Verification Guide

1. Open the [live demo / walkthrough](#quick-access) once a public URL is added.
2. Review the [student commit history](#git-authorship--development-cadence) and contributor breakdown.
3. Follow the five [core code evidence links](#skill-mapped-core-code-evidence) and inspect their targeted line ranges.
4. Use the [viva prompts](#engineering-defense-notes) to ask how authentication, mentor review, and evidence verification work.

## Stack & Dependency Proof

Versions below are the exact declared ranges in `package.json`. The project inputs did not name claimed skills, so this table records skills inferred from the inspected implementation.

| Skill / library | Declared version | Manifest evidence | Active use in project | Use in business logic |
|---|---:|---|---|---|
| React | `^19.2.8` | [package.json L27-L29](https://github.com/misthirawal/late_night_changes/blob/main/package.json#L27-L29) | [UserContext L122-L172](https://github.com/misthirawal/late_night_changes/blob/main/src/context/UserContext.jsx#L122-L172) | Maintains account state and asynchronously hydrates the signed-in user's account. |
| React Router | `^7.18.3` | [package.json L31-L31](https://github.com/misthirawal/late_night_changes/blob/main/package.json#L31-L31) | [App routes L47-L67](https://github.com/misthirawal/late_night_changes/blob/main/src/App.jsx#L47-L67) | Routes users to role-protected workspaces and wraps protected pages. |
| Firebase | `^12.18.0` | [package.json L24-L24](https://github.com/misthirawal/late_night_changes/blob/main/package.json#L24-L24) | [Mentor workspace service L38-L75](https://github.com/misthirawal/late_night_changes/blob/main/src/services/mentorWorkspaceService.js#L38-L75) | Queries mentor-assigned projects from Firestore and subscribes to live updates. |
| Redux Toolkit | `^2.13.0` | [package.json L20-L20](https://github.com/misthirawal/late_night_changes/blob/main/package.json#L20-L20) | [Store](https://github.com/misthirawal/late_night_changes/blob/main/src/app/store.js) · [bootstrap L87-L95](https://github.com/misthirawal/late_night_changes/blob/main/src/main.jsx#L87-L95) | Initializes the app store and provides it to the React tree. |
| Jest | `^30.5.2` | [package.json L49-L50](https://github.com/misthirawal/late_night_changes/blob/main/package.json#L49-L50) | [Mentor workspace tests L18-L69](https://github.com/misthirawal/late_night_changes/blob/main/src/services/mentorWorkspaceService.test.js#L18-L69) | Tests review transitions, snapshot hashes, and validation failures against mocked Firestore calls. |

## Architecture & Folder Map

```text
src/
├── app/             Redux store
├── assets/          Feature UI and media
│   └── Components/  Dashboard, profile, auth
├── components/      Shared UI and route guard
├── config/          Firebase setup
├── context/         Account and UI state
├── data/            Student and project data
├── features/        Redux feature slices
├── hooks/           Reusable React hooks
├── i18n/            Translation setup
├── locales/         English, Hindi, Punjabi
├── pages/           Route-level screens
├── services/        Firestore and API operations
├── test/            Jest setup and mocks
└── utils/           Filtering and account helpers
```

### Example control and data flow: mentor reviews assigned submissions

- `src/main.jsx` creates the React root, loads the store and `App`, and supplies Redux context.
- `src/App.jsx` declares routes and composes account, notification, message, theme, and application providers.
- `ProtectedRoute` checks account loading, status, role, and email verification before rendering the mentor queue.
- `MentorQueue` calls the mentor workspace service to load or subscribe to assigned submissions.
- `mentorWorkspaceService.js` queries both `projects` and `project_submissions` by `assignedMentorUid` and merges records by ID.
- The reviewer updates project claims and viva results through service operations; verification validates the checks and records the result in Firestore.
- The service returns updated data to the queue, while Firestore snapshot listeners keep the displayed submissions current.

## Git Authorship & Development Cadence

[Filtered history for `misthirawal`](https://github.com/misthirawal/late_night_changes/commits/main?author=misthirawal). Git records the student-like identity as `misthi <misthirawal@gmail.com>`; confirm that this is the student's GitHub username before submission.

### Contributors (`git shortlog -sn --all`)

| Commits | Git identity |
|---:|---|
| 1 | Ayush Thakur |
| 1 | misthi |

### Student-authored commits found

| Commit | Date | Message | Engineering evidence |
|---|---|---|---|
| [a21a75b](https://github.com/misthirawal/late_night_changes/commit/a21a75bf84445b151ec4714a228737db76891c31) | 2026-12-18 | initial commit | Repository baseline; introduces the application, service, and test structure. |

Only one commit by `misthi` appears in the repository history, so there are not 8–12 student-authored commits to list. This history alone cannot establish the author's share of the implementation.

## Skill-Mapped Core Code Evidence

### 1. App entry and routing — `src/App.jsx`

[Open file](https://github.com/misthirawal/late_night_changes/blob/main/src/App.jsx)

- [Route tree and protected route wiring, L47-L67](https://github.com/misthirawal/late_night_changes/blob/main/src/App.jsx#L47-L67)
- [Provider composition, L298-L319](https://github.com/misthirawal/late_night_changes/blob/main/src/App.jsx#L298-L319)

**Skills demonstrated:** React composition, React Router, protected route integration, context provider composition.

**What to look for:**

- `/manage-plan` nests the page inside both a route guard and dashboard layout.
- Route definitions centralize workspace and role-specific entry points.
- Application-level providers wrap the router tree.

### 2. Account state and authentication hydration — `src/context/UserContext.jsx`

[Open file](https://github.com/misthirawal/late_night_changes/blob/main/src/context/UserContext.jsx)

- [User hydration and canonical account construction, L131-L172](https://github.com/misthirawal/late_night_changes/blob/main/src/context/UserContext.jsx#L131-L172)
- [Firebase auth listener, cleanup, and error handling, L174-L202](https://github.com/misthirawal/late_night_changes/blob/main/src/context/UserContext.jsx#L174-L202)
- [Profile update filtering and persistence, L235-L263](https://github.com/misthirawal/late_night_changes/blob/main/src/context/UserContext.jsx#L235-L263)

**Skills demonstrated:** Custom React context, async state hydration, Firebase Auth integration, stale-result protection, local profile persistence.

**What to look for:**

- A hydration version prevents a late async result from replacing newer account state.
- The auth listener handles signed-out, loading, error, and cleanup paths.
- Authority-related fields are filtered before profile changes are saved locally.

### 3. Firestore mentor service — `src/services/mentorWorkspaceService.js`

[Open file](https://github.com/misthirawal/late_night_changes/blob/main/src/services/mentorWorkspaceService.js)

- [Mentor guard and assigned project queries, L13-L54](https://github.com/misthirawal/late_night_changes/blob/main/src/services/mentorWorkspaceService.js#L13-L54)
- [Live subscriptions and unsubscribe cleanup, L56-L76](https://github.com/misthirawal/late_night_changes/blob/main/src/services/mentorWorkspaceService.js#L56-L76)
- [Canonical payload hashing, L78-L99](https://github.com/misthirawal/late_night_changes/blob/main/src/services/mentorWorkspaceService.js#L78-L99)

**Skills demonstrated:** Firestore query construction, authorization preconditions, real-time listeners, deterministic hashing.

**What to look for:**

- The service rejects mentors without an approved mentor identity.
- Queries are scoped to the assigned mentor and merge two collections by document ID.
- The subscription function returns a cleanup function for both listeners.
- Stable key ordering makes snapshot hashes consistent when object key order differs.

### 4. Student discovery and matching — `src/assets/Components/Dashboard/BrowseStudents/BrowseStudents.jsx`

[Open file](https://github.com/misthirawal/late_night_changes/blob/main/src/assets/Components/Dashboard/BrowseStudents/BrowseStudents.jsx)

- [Search and sort transformations, L15-L41](https://github.com/misthirawal/late_night_changes/blob/main/src/assets/Components/Dashboard/BrowseStudents/BrowseStudents.jsx#L15-L41)
- [Filter state and derived student results, L43-L92](https://github.com/misthirawal/late_night_changes/blob/main/src/assets/Components/Dashboard/BrowseStudents/BrowseStudents.jsx#L43-L92)
- [Match scoring, `matchUtils.js` L95-L126](https://github.com/misthirawal/late_night_changes/blob/main/src/assets/Components/Dashboard/BrowseStudents/matchUtils.js#L95-L126)

**Skills demonstrated:** React state and memoization, multi-field search, immutable sorting, weighted matching.

**What to look for:**

- Search normalizes user input and checks multiple student fields.
- Sorting clones the array before applying an in-place sort.
- Filter and sort state feed a derived list of scored students.
- Matching combines weighted skill, interest, availability, and collaboration preference signals.

### 5. Automated service verification — `src/services/mentorWorkspaceService.test.js`

[Open test file](https://github.com/misthirawal/late_night_changes/blob/main/src/services/mentorWorkspaceService.test.js)

- [Verification transition and hash assertions, L18-L69](https://github.com/misthirawal/late_night_changes/blob/main/src/services/mentorWorkspaceService.test.js#L18-L69)
- [Viva validation and changes-requested behavior, L78-L107](https://github.com/misthirawal/late_night_changes/blob/main/src/services/mentorWorkspaceService.test.js#L78-L107)
- [Live listener behavior and unsubscribe, L109-L133](https://github.com/misthirawal/late_night_changes/blob/main/src/services/mentorWorkspaceService.test.js#L109-L133)

**Skills demonstrated:** Jest mocks, async assertions, service unit tests, persistence contract verification.

**What to look for:**

- The tests assert both returned values and the Firestore `updateDoc` payload.
- Invalid viva checks must reject and must not write to Firestore.
- Listener callbacks are simulated to confirm updates wait for both collections.
- Cleanup is verified by asserting both unsubscribe callbacks are called.

## Build, Lint & Test Verification

Commands declared in [`package.json`](https://github.com/misthirawal/late_night_changes/blob/main/package.json#L6-L16):

| Purpose | Command |
|---|---|
| Build | `npm run build` (`vite build`) |
| Lint | `npm run lint` (`eslint .`) |
| Jest tests | `npm test` (`jest`) |
| API tests | `npm run test:api` (`node --test server/projects/validation.test.js server/projects/firestoreRest.test.js`) |
| End-to-end tests | `npm run test:e2e` (`playwright test`) |

No lint, build, or test command was run while preparing this document. Test files include [all `src` tests](https://github.com/misthirawal/late_night_changes/tree/main/src) and [server project tests](https://github.com/misthirawal/late_night_changes/tree/main/server/projects). No `.github/workflows/` directory was present in the inspected repository.

```text
[TODO: Paste local build/test output]
```

## Engineering Defense Notes

- **Hardest bug solved:** [TODO: Student to describe the root cause and fix.] Candidate areas to discuss: stale asynchronous account hydration in [UserContext.jsx](https://github.com/misthirawal/late_night_changes/blob/main/src/context/UserContext.jsx#L131-L202), or merging Firestore snapshots and cleaning up live listeners in [mentorWorkspaceService.js](https://github.com/misthirawal/late_night_changes/blob/main/src/services/mentorWorkspaceService.js#L38-L76).
- **Key architectural tradeoff:** The app uses React Context for session and application-level state alongside Redux Toolkit for a store-backed feature. Explain the benefit of separating these state owners and when consolidating more state in one store would be worthwhile. References: [UserContext.jsx](https://github.com/misthirawal/late_night_changes/blob/main/src/context/UserContext.jsx#L122-L172), [store.js](https://github.com/misthirawal/late_night_changes/blob/main/src/app/store.js), and [main.jsx](https://github.com/misthirawal/late_night_changes/blob/main/src/main.jsx#L87-L95).
- **Known technical debt / next refactor:** `BrowseStudents.jsx` contains local search and sort helpers while related matching logic lives in `matchUtils.js`; consider extracting the search/sort transforms into tested pure utility functions. See [BrowseStudents.jsx L15-L41](https://github.com/misthirawal/late_night_changes/blob/main/src/assets/Components/Dashboard/BrowseStudents/BrowseStudents.jsx#L15-L41).
