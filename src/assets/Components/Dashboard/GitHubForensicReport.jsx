import { useCallback, useEffect, useState } from "react";
import { fetchGitHubForensicReport } from "../../../services/githubForensicsService";
import "./GitHubForensicReport.css";

function riskBadgeLabel(risk) {
  if (risk === "LOW") return "Low AI-Dump Risk";
  if (risk === "MEDIUM") return "Moderate Cadence Risk";
  return "High AI-Dump / Bulk Risk";
}

function riskClass(risk) {
  if (risk === "LOW") return "is-low";
  if (risk === "MEDIUM") return "is-medium";
  return "is-high";
}

function GitHubForensicReport({
  project,
  repoUrl,
  studentName,
  claimedTechnologies,
}) {
  const [state, setState] = useState({
    loading: true,
    error: "",
    report: null,
  });

  const loadReport = useCallback(async (signal) => {
    setState({ loading: true, error: "", report: null });
    try {
      const report = await fetchGitHubForensicReport({
        project,
        repoUrl,
        studentName,
        claimedTechnologies,
        signal,
      });
      if (!signal?.aborted) {
        setState({ loading: false, error: "", report });
      }
    } catch (error) {
      if (signal?.aborted || error?.name === "AbortError") return;
      setState({
        loading: false,
        error: error?.message || "Unable to fetch GitHub repository data.",
        report: null,
      });
    }
  }, [project, repoUrl, studentName, claimedTechnologies]);

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      loadReport(controller.signal);
    }, 0);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [loadReport]);

  return (
    <section className="gh-forensic-card" aria-label="Automated GitHub Forensic Report">
      <header className="gh-forensic-header">
        <div className="gh-forensic-title-wrap">
          <span className="gh-forensic-icon" aria-hidden="true">
            <i className="bi bi-github" />
          </span>
          <div>
            <p className="gh-forensic-eyebrow">LIVE GITHUB FORENSIC REPORT</p>
            <h3>{state.report?.repo?.fullName || "Repository Analysis"}</h3>
          </div>
        </div>
        {state.report && (
          <span className={`gh-risk-badge ${riskClass(state.report.commits.aiDumpRisk)}`}>
            {riskBadgeLabel(state.report.commits.aiDumpRisk)}
          </span>
        )}
      </header>

      {state.loading && (
        <div className="gh-forensic-status" role="status">
          <span className="gh-spinner" aria-hidden="true" />
          <span>Fetching live commits, languages, and dependencies from GitHub...</span>
        </div>
      )}

      {!state.loading && state.error && (
        <div className="gh-forensic-error" role="alert">
          <div>
            <strong>GitHub data unavailable (no fallback)</strong>
            <p>{state.error}</p>
          </div>
          <button
            type="button"
            className="gh-retry-button"
            onClick={() => loadReport()}
          >
            Retry
          </button>
        </div>
      )}

      {!state.loading && state.report && (
        <div className="gh-forensic-body">
          {state.report.repo.isFork && (
            <div className="gh-fork-warning" role="note">
              <i className="bi bi-diagram-2" aria-hidden="true" />
              <span>
                Forked repository
                {state.report.repo.parentFullName ? ` from ${state.report.repo.parentFullName}` : ""}.
                Verify original commits below.
              </span>
            </div>
          )}

          <div className="gh-metrics-grid">
            <article className="gh-metric-box">
              <span className="gh-metric-label">Commit Cadence</span>
              <strong>{state.report.commits.cadenceLabel}</strong>
              <small>{state.report.commits.aiDumpReason}</small>
            </article>

            <article className="gh-metric-box">
              <span className="gh-metric-label">Commit Share</span>
              {state.report.commits.studentCommitShare ? (
                <>
                  <strong>
                    {state.report.commits.studentCommitShare.percentage}% by {state.report.commits.studentCommitShare.author}
                  </strong>
                  <small>
                    {state.report.commits.studentCommitShare.count} of {state.report.commits.totalCommitsSampled} sampled commits
                  </small>
                </>
              ) : state.report.commits.contributors.length > 0 ? (
                <>
                  <strong>
                    Top: {state.report.commits.contributors[0].login || state.report.commits.contributors[0].name} ({state.report.commits.contributors[0].percentage}%)
                  </strong>
                  <small>
                    {state.report.commits.totalCommitsSampled} sampled commits across {state.report.commits.contributors.length} author(s)
                  </small>
                </>
              ) : (
                <>
                  <strong>0 commits</strong>
                  <small>No author history found on default branch.</small>
                </>
              )}
            </article>

            <article className="gh-metric-box">
              <span className="gh-metric-label">Stack Match</span>
              <strong>
                {state.report.stackVerification.claimedCount > 0
                  ? `${state.report.stackVerification.matched.length}/${state.report.stackVerification.claimedCount} claimed skills matched`
                  : `${state.report.languages.length} languages detected`}
              </strong>
              <small>
                {state.report.stackVerification.matched.length > 0
                  ? `Verified: ${state.report.stackVerification.matched.join(", ")}`
                  : state.report.languages.slice(0, 3).map((l) => `${l.name} ${l.percentage}%`).join(" · ") || "No language data"}
              </small>
            </article>

            <article className="gh-metric-box">
              <span className="gh-metric-label">Repo Hygiene</span>
              <strong>
                {state.report.tree.testFileCount} {state.report.tree.testFileCount === 1 ? "test file" : "test files"} · {state.report.tree.totalFiles} files
              </strong>
              <small>
                {state.report.tree.hasCiWorkflow ? "CI workflow present" : "No CI workflow"}
                {" · "}
                {state.report.tree.hasEnvExample ? ".env.example present" : "No .env.example"}
              </small>
            </article>
          </div>

          {state.report.commits.contributors.length > 0 && (
            <div className="gh-subsection">
              <span className="gh-subsection-label">Contributors (live commit sample)</span>
              <div className="gh-pill-list">
                {state.report.commits.contributors.slice(0, 5).map((contributor) => (
                  <span
                    key={contributor.login || contributor.name}
                    className={`gh-pill ${contributor.isStudentMatch ? "is-highlight" : ""}`}
                  >
                    {contributor.login || contributor.name}: {contributor.count} ({contributor.percentage}%)
                  </span>
                ))}
              </div>
            </div>
          )}

          {state.report.languages.length > 0 && (
            <div className="gh-subsection">
              <span className="gh-subsection-label">Languages</span>
              <div className="gh-pill-list">
                {state.report.languages.slice(0, 6).map((lang) => (
                  <span key={lang.name} className="gh-pill">
                    {lang.name} · {lang.percentage}%
                  </span>
                ))}
              </div>
            </div>
          )}

          {state.report.tree.keyFiles.length > 0 && (
            <div className="gh-subsection">
              <span className="gh-subsection-label">Spot-check core files</span>
              <div className="gh-file-links">
                {state.report.tree.keyFiles.map((file) => (
                  <a key={file.path} href={file.url} target="_blank" rel="noreferrer">
                    <i className="bi bi-file-earmark-code" aria-hidden="true" />
                    {file.path}
                  </a>
                ))}
              </div>
            </div>
          )}

          <footer className="gh-forensic-footer">
            <a href={state.report.repo.htmlUrl} target="_blank" rel="noreferrer">
              <i className="bi bi-box-arrow-up-right" aria-hidden="true" />
              Open repository on GitHub
            </a>
            <span>Branch: {state.report.repo.defaultBranch}</span>
          </footer>
        </div>
      )}
    </section>
  );
}

export default GitHubForensicReport;
