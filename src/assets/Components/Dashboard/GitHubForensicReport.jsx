import { useCallback, useEffect, useState } from "react";
import { fetchGitHubForensicReport } from "../../../services/githubForensicsService";
import "./GitHubForensicReport.css";

const CONTRIBUTOR_COLORS = [
  "#A5B4FC",
  "#64748B",
  "#9F7A6D",
  "#6EE7B7",
  "#FCD34D",
  "#F9A8D4",
];

const LANGUAGE_COLORS = {
  javascript: "#F1E05A",
  typescript: "#3178C6",
  css: "#563D7C",
  html: "#E34C26",
  python: "#3572A5",
  java: "#B07219",
  dart: "#00B4AB",
  go: "#00ADD8",
  rust: "#DEA584",
  shell: "#89E051",
  scss: "#C6538C",
};

function languageColor(name, index) {
  const key = String(name || "").toLowerCase();
  if (LANGUAGE_COLORS[key]) return LANGUAGE_COLORS[key];
  const fallbackPalette = ["#818CF8", "#34D399", "#FBBF24", "#F472B6", "#60A5FA"];
  return fallbackPalette[index % fallbackPalette.length];
}

function riskConfig(risk) {
  if (risk === "LOW") {
    return {
      label: "Low AI-Dump Risk",
      className: "is-low",
      segments: 1,
    };
  }
  if (risk === "MEDIUM") {
    return {
      label: "Moderate Cadence Risk",
      className: "is-medium",
      segments: 2,
    };
  }
  return {
    label: "High AI-Dump / Bulk Risk",
    className: "is-high",
    segments: 3,
  };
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
  const risk = state.report ? riskConfig(state.report.commits.aiDumpRisk) : null;
  const timelineNodes = state.report?.commits?.timelineNodes || [];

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
    <section
      className={`gh-forensic-card ${risk ? risk.className : ""}`}
      aria-label="Automated GitHub Forensic Report"
    >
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
        {risk && (
          <div className={`gh-risk-badge ${risk.className}`} role="status">
            <span>{risk.label}</span>
            <span className="gh-risk-meter" aria-hidden="true">
              {[1, 2, 3].map((index) => (
                <span
                  key={index}
                  className={`gh-risk-segment ${index <= risk.segments ? "is-lit" : ""}`}
                />
              ))}
            </span>
          </div>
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
            {/* Card 1: Commit Cadence + Timeline */}
            <article className="gh-metric-box">
              <span className="gh-metric-label">Commit Cadence</span>
              <strong>{state.report.commits.cadenceLabel}</strong>
              <div className="gh-timeline-track" aria-label="Commit activity timeline">
                <span className="gh-timeline-line" aria-hidden="true" />
                {timelineNodes.map((node) => (
                  <span
                    key={node.id}
                    className="gh-timeline-node"
                    style={{ left: `${node.position}%` }}
                    title={`${node.date}: ${node.count} ${node.count === 1 ? "commit" : "commits"}`}
                  />
                ))}
                <span className="gh-timeline-endpoint" aria-hidden="true" />
              </div>
              <small>{state.report.commits.aiDumpReason}</small>
            </article>

            {/* Card 2: Commit Share + Stacked Bar + Clickable Pills */}
            <article className="gh-metric-box">
              <span className="gh-metric-label">Commit Share</span>
              {activeContributor ? (
                <>
                  <strong>
                    {activeContributor.percentage}% by {activeContributor.login || activeContributor.name}
                  </strong>
                  <div className="gh-stacked-bar" aria-label="Contributor commit distribution">
                    {contributors.slice(0, 6).map((contributor, index) => {
                      const color = CONTRIBUTOR_COLORS[index % CONTRIBUTOR_COLORS.length];
                      return (
                        <span
                          key={contributorKeyOf(contributor)}
                          className="gh-stacked-segment"
                          style={{
                            width: `${Math.max(4, contributor.percentage)}%`,
                            backgroundColor: color,
                          }}
                          title={`${contributor.login || contributor.name}: ${contributor.percentage}%`}
                        />
                      );
                    })}
                  </div>
                  <div className="gh-pill-list" role="group" aria-label="Repository contributors">
                    {contributors.slice(0, 6).map((contributor, index) => {
                      const key = contributorKeyOf(contributor);
                      const isSelected = key === contributorKeyOf(activeContributor);
                      const color = CONTRIBUTOR_COLORS[index % CONTRIBUTOR_COLORS.length];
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
                          <span className="gh-dot" style={{ backgroundColor: color }} aria-hidden="true" />
                          <span>{contributor.login || contributor.name} {contributor.percentage}%</span>
                          {isSelected && contributor.profileUrl && (
                            <i className="bi bi-box-arrow-up-right" aria-hidden="true" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </>
              ) : (
                <>
                  <strong>0 commits</strong>
                  <small>No author history found on default branch.</small>
                </>
              )}
            </article>

            {/* Card 3: Stack Match Chips */}
            <article className="gh-metric-box">
              <span className="gh-metric-label">Stack Match</span>
              <strong>
                {state.report.stackVerification.claimedCount > 0
                  ? `${state.report.stackVerification.matched.length}/${state.report.stackVerification.claimedCount} claimed skills matched`
                  : `${state.report.languages.length} languages detected`}
              </strong>
              {state.report.stackVerification.claimedCount > 0 ? (
                <div className="gh-chip-list">
                  {state.report.stackVerification.matched.map((skill) => (
                    <span key={`match-${skill}`} className="gh-chip is-matched">
                      <i className="bi bi-check" aria-hidden="true" />
                      {skill}
                    </span>
                  ))}
                  {state.report.stackVerification.unmatched.map((skill) => (
                    <span key={`miss-${skill}`} className="gh-chip is-missing">
                      missing: {skill}
                    </span>
                  ))}
                </div>
              ) : (
                <small>No claimed skills listed on this project.</small>
              )}
            </article>

            {/* Card 4: Repo Hygiene */}
            <article className="gh-metric-box">
              <span className="gh-metric-label">Repo Hygiene</span>
              <strong>
                {state.report.tree.testFileCount} {state.report.tree.testFileCount === 1 ? "test file" : "test files"} · {state.report.tree.totalFiles} files
              </strong>
              <div className="gh-hygiene-list">
                <span className="gh-hygiene-item">
                  <span className={`gh-status-dot ${state.report.tree.hasCiWorkflow ? "is-ok" : "is-warn"}`} aria-hidden="true" />
                  {state.report.tree.hasCiWorkflow ? "CI workflow present" : "No CI workflow"}
                </span>
                <span className="gh-hygiene-item">
                  <span className={`gh-status-dot ${state.report.tree.hasEnvExample ? "is-ok" : "is-warn"}`} aria-hidden="true" />
                  {state.report.tree.hasEnvExample ? ".env.example present" : "No .env.example"}
                </span>
              </div>
            </article>
          </div>

          {/* Card 5: Full-width Languages Proportional Bar */}
          {state.report.languages.length > 0 && (
            <article className="gh-languages-card" aria-label="Repository languages">
              <span className="gh-metric-label">Languages</span>
              <div className="gh-languages-bar" role="img" aria-label="Language distribution bar">
                {state.report.languages.slice(0, 6).map((lang, index) => (
                  <span
                    key={lang.name}
                    className="gh-languages-segment"
                    style={{
                      width: `${Math.max(2, lang.percentage)}%`,
                      backgroundColor: languageColor(lang.name, index),
                    }}
                    title={`${lang.name} ${lang.percentage}%`}
                  />
                ))}
              </div>
              <div className="gh-languages-legend">
                {state.report.languages.slice(0, 6).map((lang, index) => (
                  <span key={lang.name} className="gh-language-item">
                    <span
                      className="gh-dot"
                      style={{ backgroundColor: languageColor(lang.name, index) }}
                      aria-hidden="true"
                    />
                    <span>{lang.name} {lang.percentage}%</span>
                  </span>
                ))}
              </div>
            </article>
          )}

          {/* Card 6: Project Documentation (documentation.md) */}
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
