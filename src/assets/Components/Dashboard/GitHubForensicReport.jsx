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

function contributorKeyOf(contributor) {
  return contributor.login ? `login:${contributor.login.toLowerCase()}` : `name:${contributor.name.toLowerCase()}`;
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
  const [selectedContributorKey, setSelectedContributorKey] = useState("");

  const loadReport = useCallback(async (signal) => {
    setState({ loading: true, error: "", report: null });
    setSelectedContributorKey("");
    try {
      const report = await fetchGitHubForensicReport({
        project,
        repoUrl,
        studentName,
        claimedTechnologies,
        signal,
      });
      if (!signal?.aborted) {
        const defaultContributor = report.commits.contributors.find((entry) => entry.isStudentMatch)
          || report.commits.contributors[0]
          || null;
        setSelectedContributorKey(defaultContributor ? contributorKeyOf(defaultContributor) : "");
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

  const contributors = state.report?.commits?.contributors || [];
  const activeContributor = contributors.find(
    (entry) => contributorKeyOf(entry) === selectedContributorKey,
  ) || contributors[0] || null;

  function handleContributorClick(contributor) {
    const key = contributorKeyOf(contributor);
    if (selectedContributorKey === key) {
      if (contributor.profileUrl) {
        window.open(contributor.profileUrl, "_blank", "noopener,noreferrer");
      }
      return;
    }
    setSelectedContributorKey(key);
  }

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
          <span>Fetching live commits, languages, dependencies, and documentation.md from GitHub...</span>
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
              {activeContributor ? (
                <>
                  <strong>
                    {activeContributor.percentage}% by {activeContributor.login || activeContributor.name}
                  </strong>
                  <small>
                    {activeContributor.count} of {state.report.commits.totalCommitsSampled} sampled commits
                    {activeContributor.profileUrl ? " · Click pill again to open GitHub" : ""}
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

          {contributors.length > 0 && (
            <div className="gh-subsection">
              <span className="gh-subsection-label">
                Contributors (click to inspect share, click again to open GitHub profile)
              </span>
              <div className="gh-pill-list" role="group" aria-label="Repository contributors">
                {contributors.map((contributor) => {
                  const key = contributorKeyOf(contributor);
                  const isSelected = key === (activeContributor ? contributorKeyOf(activeContributor) : "");
                  return (
                    <button
                      key={key}
                      type="button"
                      className={`gh-pill gh-contributor-button ${isSelected ? "is-selected" : ""}`}
                      aria-pressed={isSelected}
                      title={
                        isSelected && contributor.profileUrl
                          ? `Click again to open ${contributor.login} on GitHub`
                          : `Select ${contributor.login || contributor.name}`
                      }
                      onClick={() => handleContributorClick(contributor)}
                    >
                      <span>{contributor.login || contributor.name}: {contributor.count} ({contributor.percentage}%)</span>
                      {isSelected && contributor.profileUrl && (
                        <i className="bi bi-box-arrow-up-right" aria-hidden="true" />
                      )}
                    </button>
                  );
                })}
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

          <div className="gh-doc-card" aria-label="Project documentation">
            <div className="gh-doc-header">
              <div>
                <span className="gh-subsection-label">Project Documentation (documentation.md)</span>
                {state.report.documentation?.found && (
                  <strong className="gh-doc-title">
                    {state.report.documentation.title || state.report.documentation.path}
                  </strong>
                )}
              </div>
              {state.report.documentation?.found && (
                <div className="gh-doc-meta">
                  <span>{state.report.documentation.wordCount} words</span>
                  {state.report.documentation.htmlUrl && (
                    <a href={state.report.documentation.htmlUrl} target="_blank" rel="noreferrer">
                      View raw
                      <i className="bi bi-box-arrow-up-right" aria-hidden="true" />
                    </a>
                  )}
                </div>
              )}
            </div>

            {state.report.documentation?.found ? (
              <div className="gh-doc-sections">
                {state.report.documentation.sections.length > 0 ? (
                  state.report.documentation.sections.map((section, index) => (
                    <article key={`${section.heading}-${index}`} className="gh-doc-section">
                      <h4>{section.heading}</h4>
                      {section.paragraphs.map((paragraph, pIndex) => (
                        <p key={pIndex}>{paragraph}</p>
                      ))}
                      {section.items.length > 0 && (
                        <ul>
                          {section.items.map((item, iIndex) => (
                            <li key={iIndex}>{item}</li>
                          ))}
                        </ul>
                      )}
                    </article>
                  ))
                ) : (
                  <p className="gh-doc-empty">documentation.md is present but contains no readable sections.</p>
                )}
              </div>
            ) : (
              <p className="gh-doc-missing" role="note">
                No <code>documentation.md</code> file was found in this repository.
              </p>
            )}
          </div>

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
