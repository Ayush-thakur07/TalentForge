const GITHUB_API_BASE = "https://api.github.com";

export function parseGitHubRepoUrl(rawUrl) {
  const trimmed = String(rawUrl || "").trim();
  if (!trimmed) {
    throw new Error("No GitHub repository URL was provided for this project.");
  }

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error("The provided repository link is not a valid URL.");
  }

  const host = parsed.hostname.toLowerCase();
  if (host !== "github.com" && host !== "www.github.com") {
    throw new Error("Repository URL must point to github.com.");
  }

  const segments = parsed.pathname.split("/").filter(Boolean);
  if (segments.length < 2) {
    throw new Error("GitHub URL must include both owner and repository name.");
  }

  const owner = segments[0];
  const repo = segments[1].replace(/\.git$/i, "");
  if (!owner || !repo) {
    throw new Error("GitHub URL must include both owner and repository name.");
  }

  return {
    owner,
    repo,
    fullName: `${owner}/${repo}`,
    htmlUrl: `https://github.com/${owner}/${repo}`,
  };
}

export function resolveProjectGitHubUrl(project) {
  const candidates = [project?.repoUrl, project?.githubUrl, project?.link];
  for (const candidate of candidates) {
    const value = String(candidate || "").trim();
    if (!value) continue;
    try {
      const parsed = parseGitHubRepoUrl(value);
      return parsed;
    } catch {
      // Try next candidate if the first non-GitHub link was a live demo or portfolio URL.
    }
  }
  throw new Error("No valid GitHub repository URL was provided for this project.");
}

function githubHeaders() {
  const headers = {
    Accept: "application/vnd.github+json",
  };
  const token = typeof import.meta !== "undefined" ? import.meta.env?.VITE_GITHUB_TOKEN : "";
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

async function fetchGitHubJson(path, { signal, allow404 = false, allow409 = false } = {}) {
  const response = await fetch(`${GITHUB_API_BASE}${path}`, {
    headers: githubHeaders(),
    signal,
  });

  if (allow404 && response.status === 404) {
    return null;
  }
  if (allow409 && response.status === 409) {
    return [];
  }

  if (!response.ok) {
    if (response.status === 404) {
      throw new Error("GitHub repository was not found (404) or is private.");
    }
    if (response.status === 403 || response.status === 429) {
      const remaining = response.headers.get("x-ratelimit-remaining");
      if (remaining === "0" || response.status === 429) {
        throw new Error("GitHub API rate limit exceeded. Please try again in a few minutes.");
      }
      throw new Error("GitHub API access forbidden (403).");
    }
    throw new Error(`GitHub API request failed with status ${response.status}.`);
  }

  return response.json();
}

function decodeBase64Utf8(base64Content) {
  if (!base64Content) return "";
  try {
    const normalized = base64Content.replace(/\s+/g, "");
    const binary = atob(normalized);
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    return new TextDecoder("utf-8").decode(bytes);
  } catch {
    return "";
  }
}

function decodeBase64Json(base64Content) {
  const decoded = decodeBase64Utf8(base64Content);
  if (!decoded) return null;
  try {
    return JSON.parse(decoded);
  } catch {
    return null;
  }
}

function parseDocumentationMarkdown(markdownText) {
  const text = String(markdownText || "").replace(/\r\n/g, "\n").trim();
  if (!text) {
    return { title: "", summary: "", sections: [], wordCount: 0 };
  }

  const lines = text.split("\n");
  let title = "";
  const sections = [];
  let currentHeading = "Overview";
  let currentLines = [];

  const flushSection = () => {
    const rawBody = currentLines.join("\n").trim();
    if (!rawBody) return;
    const items = [];
    const paragraphs = [];
    for (const line of rawBody.split("\n")) {
      const trimmed = line.trim();
      if (!trimmed || /^```/.test(trimmed)) continue;
      if (/^[-*+]\s+/.test(trimmed)) {
        items.push(trimmed.replace(/^[-*+]\s+/, "").replace(/`([^`]+)`/g, "$1").replace(/\*\*([^*]+)\*\*/g, "$1"));
      } else {
        paragraphs.push(trimmed.replace(/`([^`]+)`/g, "$1").replace(/\*\*([^*]+)\*\*/g, "$1"));
      }
    }
    if (paragraphs.length > 0 || items.length > 0) {
      sections.push({
        heading: currentHeading,
        paragraphs,
        items,
      });
    }
  };

  for (const line of lines) {
    const h1Match = line.match(/^#\s+(.+)$/);
    if (h1Match && !title) {
      title = h1Match[1].trim();
      continue;
    }
    const subHeadingMatch = line.match(/^#{2,3}\s+(.+)$/);
    if (subHeadingMatch) {
      flushSection();
      currentHeading = subHeadingMatch[1].trim();
      currentLines = [];
      continue;
    }
    currentLines.push(line);
  }
  flushSection();

  const wordCount = text.split(/\s+/).filter(Boolean).length;
  return {
    title,
    sections,
    wordCount,
  };
}

function matchesStudentAuthor(authorName, authorLogin, studentName) {
  const target = String(studentName || "").trim().toLowerCase();
  if (!target) return false;
  const tokens = target.split(/\s+/).filter((token) => token.length >= 3);
  const haystack = `${authorName || ""} ${authorLogin || ""}`.toLowerCase();
  if (!haystack.trim()) return false;
  if (haystack.includes(target)) return true;
  return tokens.some((token) => haystack.includes(token));
}

function analyzeCommits(commits, studentName) {
  const list = Array.isArray(commits) ? commits : [];
  const totalCommits = list.length;

  if (totalCommits === 0) {
    return {
      totalCommitsSampled: 0,
      activeDays: 0,
      firstCommitDate: null,
      lastCommitDate: null,
      maxSingleDayCount: 0,
      maxSingleDayShare: 0,
      cadenceLabel: "No commits found",
      aiDumpRisk: "HIGH",
      aiDumpReason: "Repository has no commits in the default branch.",
      timelineNodes: [],
      contributors: [],
      studentCommitShare: null,
    };
  }

  const dayCounts = new Map();
  const authorCounts = new Map();
  const dates = [];

  for (const item of list) {
    const isoDate = item?.commit?.author?.date || item?.commit?.committer?.date || "";
    if (isoDate) {
      const dayKey = isoDate.slice(0, 10);
      dayCounts.set(dayKey, (dayCounts.get(dayKey) || 0) + 1);
      dates.push(isoDate);
    }

    const login = item?.author?.login || "";
    const name = item?.commit?.author?.name || login || "Unknown";
    const key = login ? `login:${login.toLowerCase()}` : `name:${name.toLowerCase()}`;
    const existing = authorCounts.get(key) || {
      name,
      login,
      count: 0,
      isStudentMatch: matchesStudentAuthor(name, login, studentName),
    };
    existing.count += 1;
    authorCounts.set(key, existing);
  }

  dates.sort();
  const activeDays = dayCounts.size;
  const maxSingleDayCount = Math.max(...dayCounts.values(), 0);
  const maxSingleDayShare = Math.round((maxSingleDayCount / totalCommits) * 100);

  const sortedDays = [...dayCounts.entries()].sort(([a], [b]) => a.localeCompare(b));
  const minMs = sortedDays.length > 0 ? Date.parse(sortedDays[0][0]) : 0;
  const maxMs = sortedDays.length > 0 ? Date.parse(sortedDays[sortedDays.length - 1][0]) : 0;
  const spanMs = Math.max(1, maxMs - minMs);

  const timelineNodes = sortedDays.map(([date, count], index) => {
    const position = sortedDays.length === 1
      ? 12
      : Math.round(6 + ((Date.parse(date) - minMs) / spanMs) * 88);
    return {
      id: `${date}-${index}`,
      date,
      count,
      position,
    };
  });

  let aiDumpRisk = "LOW";
  let cadenceLabel = `Iterative (${activeDays} active ${activeDays === 1 ? "day" : "days"}, ${totalCommits} commits)`;
  let aiDumpReason = `Commits are spread across ${activeDays} distinct days (max ${maxSingleDayShare}% in one day).`;

  if (totalCommits <= 2 || activeDays <= 1) {
    aiDumpRisk = "HIGH";
    cadenceLabel = `Single-push (${totalCommits} ${totalCommits === 1 ? "commit" : "commits"} in ${activeDays} day)`;
    aiDumpReason = "All sampled commits occurred on a single day or in <= 2 commits (high bulk-push risk).";
  } else if (maxSingleDayShare >= 80 && totalCommits >= 5) {
    aiDumpRisk = "HIGH";
    cadenceLabel = `Bulk-heavy (${maxSingleDayShare}% on 1 day)`;
    aiDumpReason = `${maxSingleDayShare}% of all commits were pushed on a single day.`;
  } else if (activeDays < 3 || maxSingleDayShare >= 65) {
    aiDumpRisk = "MEDIUM";
    cadenceLabel = `Compressed (${activeDays} days, ${totalCommits} commits)`;
    aiDumpReason = `Most commits occurred within ${activeDays} days (${maxSingleDayShare}% peak day).`;
  }

  const contributors = [...authorCounts.values()]
    .sort((a, b) => b.count - a.count)
    .map((entry) => ({
      ...entry,
      percentage: Math.round((entry.count / totalCommits) * 100),
      profileUrl: entry.login ? `https://github.com/${encodeURIComponent(entry.login)}` : null,
    }));

  const matchedStudent = contributors.find((entry) => entry.isStudentMatch);
  const studentCommitShare = matchedStudent
    ? { percentage: matchedStudent.percentage, count: matchedStudent.count, author: matchedStudent.login || matchedStudent.name }
    : null;

  return {
    totalCommitsSampled: totalCommits,
    activeDays,
    firstCommitDate: dates[0] || null,
    lastCommitDate: dates[dates.length - 1] || null,
    maxSingleDayCount,
    maxSingleDayShare,
    cadenceLabel,
    aiDumpRisk,
    aiDumpReason,
    timelineNodes,
    contributors,
    studentCommitShare,
  };
}

function analyzeLanguages(languageBytes) {
  if (!languageBytes || typeof languageBytes !== "object") return [];
  const entries = Object.entries(languageBytes).filter(([, bytes]) => Number(bytes) > 0);
  const totalBytes = entries.reduce((sum, [, bytes]) => sum + Number(bytes), 0);
  if (totalBytes === 0) return [];
  return entries
    .sort(([, a], [, b]) => b - a)
    .map(([name, bytes]) => ({
      name,
      bytes: Number(bytes),
      percentage: Math.max(1, Math.round((Number(bytes) / totalBytes) * 100)),
    }));
}

function analyzeTree(treePayload) {
  const tree = Array.isArray(treePayload?.tree) ? treePayload.tree : [];
  const blobs = tree.filter((item) => item.type === "blob" && item.path);

  const testFiles = blobs.filter((item) => (
    /(^|\/)(__tests__|tests?)\//i.test(item.path) || /\.(test|spec)\.[jt]sx?$/i.test(item.path)
  ));
  const hasCiWorkflow = blobs.some((item) => item.path.startsWith(".github/workflows/"));
  const hasEnvExample = blobs.some((item) => /(^|\/)\.env\.example$/i.test(item.path));

  const docBlob = blobs.find((item) => /(^|\/)documentation\.md$/i.test(item.path)) || null;

  return {
    totalFiles: blobs.length,
    testFileCount: testFiles.length,
    hasCiWorkflow,
    hasEnvExample,
    documentationPath: docBlob ? docBlob.path : null,
  };
}

function verifyClaimedStack(claimedTechnologies, languages, packageJson) {
  const claimed = Array.isArray(claimedTechnologies)
    ? claimedTechnologies.map((item) => String(item || "").trim()).filter(Boolean)
    : [];
  const languageSet = new Set(languages.map((lang) => lang.name.toLowerCase()));
  const deps = [
    ...Object.keys(packageJson?.dependencies || {}),
    ...Object.keys(packageJson?.devDependencies || {}),
  ].map((dep) => dep.toLowerCase());

  const matched = [];
  const unmatched = [];

  for (const tech of claimed) {
    const normalized = tech.toLowerCase().replace(/\.js$/i, "");
    const inLanguages = [...languageSet].some((lang) => lang.includes(normalized) || normalized.includes(lang));
    const inDeps = deps.some((dep) => dep.includes(normalized) || (normalized === "node" && deps.length > 0));
    if (inLanguages || inDeps) {
      matched.push(tech);
    } else {
      unmatched.push(tech);
    }
  }

  return {
    claimedCount: claimed.length,
    matched,
    unmatched,
    packageDependencyCount: deps.length,
  };
}

export async function fetchGitHubForensicReport({
  project,
  repoUrl,
  studentName,
  claimedTechnologies,
  signal,
} = {}) {
  const resolved = repoUrl
    ? parseGitHubRepoUrl(repoUrl)
    : resolveProjectGitHubUrl(project);

  const repoMeta = await fetchGitHubJson(`/repos/${resolved.owner}/${resolved.repo}`, { signal });
  const defaultBranch = repoMeta.default_branch || "main";

  const [commits, languagesRaw, packageFile, treePayload] = await Promise.all([
    fetchGitHubJson(`/repos/${resolved.owner}/${resolved.repo}/commits?per_page=100`, { signal, allow409: true }),
    fetchGitHubJson(`/repos/${resolved.owner}/${resolved.repo}/languages`, { signal }),
    fetchGitHubJson(`/repos/${resolved.owner}/${resolved.repo}/contents/package.json`, { signal, allow404: true }),
    fetchGitHubJson(
      `/repos/${resolved.owner}/${resolved.repo}/git/trees/${encodeURIComponent(defaultBranch)}?recursive=1`,
      { signal, allow404: true, allow409: true },
    ),
  ]);

  const commitAnalysis = analyzeCommits(commits, studentName || project?.studentName);
  const languages = analyzeLanguages(languagesRaw);
  const packageJson = decodeBase64Json(packageFile?.content);
  const treeAnalysis = analyzeTree(treePayload);
  const stackVerification = verifyClaimedStack(
    claimedTechnologies || project?.technologies || project?.skillTags,
    languages,
    packageJson,
  );

  const docPath = treeAnalysis.documentationPath || "documentation.md";
  const docFile = await fetchGitHubJson(
    `/repos/${resolved.owner}/${resolved.repo}/contents/${docPath.split("/").map(encodeURIComponent).join("/")}`,
    { signal, allow404: true },
  );

  let documentation = {
    found: false,
    path: null,
    htmlUrl: null,
    title: "",
    sections: [],
    wordCount: 0,
  };

  if (docFile?.content) {
    const markdownText = decodeBase64Utf8(docFile.content);
    const parsedDoc = parseDocumentationMarkdown(markdownText);
    documentation = {
      found: true,
      path: docFile.path || docPath,
      htmlUrl: docFile.html_url || `${resolved.htmlUrl}/blob/${encodeURIComponent(defaultBranch)}/${docPath}`,
      ...parsedDoc,
    };
  }

  return {
    repo: {
      fullName: repoMeta.full_name || resolved.fullName,
      htmlUrl: repoMeta.html_url || resolved.htmlUrl,
      description: repoMeta.description || "",
      defaultBranch,
      isFork: Boolean(repoMeta.fork),
      parentFullName: repoMeta.parent?.full_name || null,
      stars: Number(repoMeta.stargazers_count || 0),
      forks: Number(repoMeta.forks_count || 0),
      createdAt: repoMeta.created_at || null,
      pushedAt: repoMeta.pushed_at || null,
    },
    commits: commitAnalysis,
    languages,
    tree: treeAnalysis,
    stackVerification,
    documentation,
    fetchedAt: new Date().toISOString(),
  };
}
