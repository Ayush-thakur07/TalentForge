/* global describe, test, expect, afterEach, jest, global, Buffer */
import {
  fetchGitHubForensicReport,
  parseGitHubRepoUrl,
  resolveProjectGitHubUrl,
} from "./githubForensicsService";

describe("githubForensicsService", () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  test("parseGitHubRepoUrl parses standard and .git GitHub URLs", () => {
    expect(parseGitHubRepoUrl("https://github.com/octocat/Hello-World")).toEqual({
      owner: "octocat",
      repo: "Hello-World",
      fullName: "octocat/Hello-World",
      htmlUrl: "https://github.com/octocat/Hello-World",
    });

    expect(parseGitHubRepoUrl("https://github.com/octocat/Hello-World.git")).toEqual({
      owner: "octocat",
      repo: "Hello-World",
      fullName: "octocat/Hello-World",
      htmlUrl: "https://github.com/octocat/Hello-World",
    });
  });

  test("parseGitHubRepoUrl throws when URL is missing or non-GitHub (no fallback)", () => {
    expect(() => parseGitHubRepoUrl("")).toThrow("No GitHub repository URL");
    expect(() => parseGitHubRepoUrl("https://example.com/my-project")).toThrow("github.com");
  });

  test("resolveProjectGitHubUrl falls back to project.link only if it is a GitHub URL", () => {
    expect(resolveProjectGitHubUrl({
      repoUrl: "",
      link: "https://github.com/user/campus-wallet",
    }).fullName).toBe("user/campus-wallet");

    expect(() => resolveProjectGitHubUrl({
      repoUrl: "",
      link: "https://myportfolio.dev/app",
    })).toThrow("No valid GitHub repository URL");
  });

  test("fetchGitHubForensicReport fetches live repo, commits, languages, package.json, and tree without fallback", async () => {
    const pkgBase64 = Buffer.from(JSON.stringify({
      dependencies: { react: "^19.0.0", firebase: "^12.0.0" },
    })).toString("base64");

    global.fetch = jest.fn(async (url) => {
      if (url.endsWith("/repos/aisha/campus-wallet")) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            full_name: "aisha/campus-wallet",
            html_url: "https://github.com/aisha/campus-wallet",
            default_branch: "main",
            fork: false,
            stargazers_count: 5,
            forks_count: 1,
          }),
        };
      }
      if (url.includes("/commits?")) {
        return {
          ok: true,
          status: 200,
          json: async () => [
            {
              commit: { author: { name: "Aisha Khan", date: "2026-10-01T10:00:00Z" } },
              author: { login: "aishakhan" },
            },
            {
              commit: { author: { name: "Aisha Khan", date: "2026-10-03T10:00:00Z" } },
              author: { login: "aishakhan" },
            },
            {
              commit: { author: { name: "Aisha Khan", date: "2026-10-06T10:00:00Z" } },
              author: { login: "aishakhan" },
            },
          ],
        };
      }
      if (url.endsWith("/languages")) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ JavaScript: 8000, CSS: 2000 }),
        };
      }
      if (url.endsWith("/contents/package.json")) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ content: pkgBase64 }),
        };
      }
      if (url.includes("/git/trees/")) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            tree: [
              { type: "blob", path: "package.json" },
              { type: "blob", path: "src/App.jsx" },
              { type: "blob", path: "src/App.test.jsx" },
              { type: "blob", path: ".github/workflows/ci.yml" },
            ],
          }),
        };
      }
      return { ok: false, status: 404, headers: new Headers(), json: async () => ({}) };
    });

    const report = await fetchGitHubForensicReport({
      repoUrl: "https://github.com/aisha/campus-wallet",
      studentName: "Aisha Khan",
      claimedTechnologies: ["React", "Firebase", "Rust"],
    });

    expect(report.repo.fullName).toBe("aisha/campus-wallet");
    expect(report.commits.activeDays).toBe(3);
    expect(report.commits.aiDumpRisk).toBe("LOW");
    expect(report.commits.studentCommitShare).toEqual({
      percentage: 100,
      count: 3,
      author: "aishakhan",
    });
    expect(report.stackVerification.matched).toEqual(["React", "Firebase"]);
    expect(report.stackVerification.unmatched).toEqual(["Rust"]);
    expect(report.tree.testFileCount).toBe(1);
    expect(report.tree.hasCiWorkflow).toBe(true);
  });

  test("fetchGitHubForensicReport throws real error on 404 with zero fallback", async () => {
    global.fetch = jest.fn(async () => ({
      ok: false,
      status: 404,
      headers: new Headers(),
      json: async () => ({ message: "Not Found" }),
    }));

    await expect(
      fetchGitHubForensicReport({ repoUrl: "https://github.com/missing/repo" }),
    ).rejects.toThrow("not found (404)");
  });
});
