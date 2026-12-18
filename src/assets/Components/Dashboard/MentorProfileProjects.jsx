import { useMemo, useState } from "react";
import {
  PROFILE_EVALUATION_CRITERIA,
  PROFILE_EVALUATION_STATUSES,
} from "../../../services/studentProfileProjectService";
import GitHubForensicReport from "./GitHubForensicReport";
import "./MentorProfileProjects.css";

const statusLabels = {
  PENDING: "Pending",
  UNDER_REVIEW: "Under Review",
  EVALUATED: "Evaluated",
  CHANGES_REQUESTED: "Changes Requested",
  REJECTED: "Rejected",
};

const scoreLabels = {
  1: "Needs work",
  2: "Below expectations",
  3: "Meets expectations",
  4: "Strong",
  5: "Exceptional",
};

function safeExternalUrl(value) {
  if (!value) return "";
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : "";
  } catch {
    return "";
  }
}

function formatDate(value) {
  const date = value?.toDate ? value.toDate() : value instanceof Date ? value : null;
  return date && !Number.isNaN(date.getTime())
    ? new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(date)
    : "Date unavailable";
}

function blankEvaluation(evaluation) {
  const scores = Object.fromEntries(PROFILE_EVALUATION_CRITERIA.map(([key]) => [
    key,
    String(evaluation?.scores?.[key] || 3),
  ]));
  return {
    status: evaluation?.status || "UNDER_REVIEW",
    scores,
    feedback: evaluation?.feedback || "",
    strengths: evaluation?.strengths || "",
    weaknesses: evaluation?.weaknesses || "",
    improvements: evaluation?.improvements || "",
  };
}

function statusClass(status) {
  return String(status || "PENDING").toLowerCase().replace(/_/g, "-");
}

function MentorProfileProjects({
  projects,
  loading,
  error,
  saving,
  onSave,
}) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [selectedDocumentId, setSelectedDocumentId] = useState("");
  const [draft, setDraft] = useState(null);
  const [formError, setFormError] = useState("");
  const [saveMessage, setSaveMessage] = useState("");

  const filteredProjects = useMemo(() => projects.filter((project) => {
    const evaluationStatus = project.evaluation?.status || "PENDING";
    const matchesStatus = statusFilter === "ALL" || evaluationStatus === statusFilter;
    const searchable = [
      project.title,
      project.description,
      project.studentName,
      project.studentHeadline,
      project.studentUniversity,
      ...(project.technologies || []),
    ].join(" ").toLowerCase();
    return matchesStatus && searchable.includes(search.trim().toLowerCase());
  }), [projects, search, statusFilter]);
  const selectedProject = projects.find((project) => project.documentId === selectedDocumentId) || null;

  function openProject(project) {
    setSelectedDocumentId(project.documentId);
    setDraft(blankEvaluation(project.evaluation));
    setFormError("");
    setSaveMessage("");
  }

  function goBack() {
    setSelectedDocumentId("");
    setDraft(null);
    setFormError("");
    setSaveMessage("");
  }

  function updateField(field, value) {
    setDraft((current) => ({ ...current, [field]: value }));
    setFormError("");
    setSaveMessage("");
  }

  async function submitEvaluation(event) {
    event.preventDefault();
    if (!selectedProject || !draft || saving) return;
    if (draft.feedback.trim().length < 10) {
      setFormError("Add at least 10 characters of detailed feedback.");
      return;
    }
    if (!draft.strengths.trim() || !draft.weaknesses.trim() || !draft.improvements.trim()) {
      setFormError("Complete strengths, areas to improve, and practical suggestions.");
      return;
    }

    try {
      const saved = await onSave(selectedProject, {
        ...draft,
        scores: Object.fromEntries(Object.entries(draft.scores).map(([key, value]) => [key, Number(value)])),
      });
      setDraft(blankEvaluation(saved));
      setSaveMessage("Evaluation saved.");
      setFormError("");
    } catch (saveError) {
      setFormError(saveError.message || "The evaluation could not be saved.");
    }
  }

  if (selectedProject) {
    const links = [
      ["Project link", selectedProject.link],
      ["Repository", selectedProject.repoUrl],
      ["Demo", selectedProject.demoUrl],
    ].map(([label, value]) => ({ label, href: safeExternalUrl(value), value })).filter((link) => link.value);
    const history = [...(selectedProject.evaluation?.history || [])].reverse();

    return (
      <section className="mentor-profile-project-detail" aria-label="Student profile project details">
        <button type="button" className="mentor-profile-back" onClick={goBack}>
          <i className="bi bi-arrow-left" aria-hidden="true" />
          Back to projects
        </button>
        <div className="mentor-profile-project-content">
          <article className="mentor-profile-project-summary">
            <div className="mentor-profile-detail-heading">
              <div>
                <p className="mentor-profile-eyebrow">STUDENT PROFILE PROJECT</p>
                <h2>{selectedProject.title}</h2>
                <p className="mentor-profile-owner">
                  <i className="bi bi-person-circle" aria-hidden="true" />
                  {selectedProject.studentName || "Student"}
                  {selectedProject.studentHeadline && ` · ${selectedProject.studentHeadline}`}
                </p>
              </div>
              <span className={`mentor-profile-status is-${statusClass(selectedProject.evaluation?.status)}`}>
                {statusLabels[selectedProject.evaluation?.status || "PENDING"]}
              </span>
            </div>

            <section className="mentor-profile-context" aria-label="Student profile context">
              <h3>Student profile context</h3>
              <dl>
                {selectedProject.studentUniversity && (
                  <div><dt>University</dt><dd>{selectedProject.studentUniversity}</dd></div>
                )}
                {selectedProject.studentYear && (
                  <div><dt>Year</dt><dd>{selectedProject.studentYear}</dd></div>
                )}
              </dl>
            </section>

            <section className="mentor-profile-description">
              <h3>Project description</h3>
              <p>{selectedProject.description}</p>
            </section>

            {selectedProject.technologies?.length > 0 && (
              <section className="mentor-profile-technologies">
                <h3>Technologies</h3>
                <div>{selectedProject.technologies.map((technology, index) => (
                  <span key={`${technology}-${index}`}>{technology}</span>
                ))}</div>
              </section>
            )}

            {links.length > 0 && (
              <section className="mentor-profile-links">
                <h3>Project links</h3>
                <div>
                  {links.map(({ label, href, value }) => (
                    href
                      ? (
                        <a key={`${label}-${value}`} href={href} target="_blank" rel="noreferrer">
                          <i className="bi bi-box-arrow-up-right" aria-hidden="true" />
                          {label}
                        </a>
                      )
                      : <span key={`${label}-${value}`} className="mentor-profile-invalid-link">{label}: unavailable</span>
                  ))}
                </div>
              </section>
            )}

            <GitHubForensicReport
              key={selectedProject.documentId}
              project={selectedProject}
              studentName={selectedProject.studentName}
              claimedTechnologies={selectedProject.technologies}
            />
          </article>

          <div className="mentor-profile-evaluation-column">
            <form className="mentor-profile-evaluation-form" onSubmit={submitEvaluation}>
              <div className="mentor-profile-form-heading">
                <p className="mentor-profile-eyebrow">MENTOR REVIEW</p>
                <h2>{selectedProject.evaluation ? "Update evaluation" : "Evaluate project"}</h2>
                <p>Score each area from 1 (Needs work) to 5 (Exceptional).</p>
              </div>

              <label className="mentor-profile-status-field">
                Evaluation status
                <select
                  value={draft?.status || "UNDER_REVIEW"}
                  onChange={(event) => updateField("status", event.target.value)}
                >
                  {PROFILE_EVALUATION_STATUSES.map((status) => (
                    <option key={status} value={status}>{statusLabels[status]}</option>
                  ))}
                </select>
              </label>

              <fieldset className="mentor-profile-score-grid">
                <legend>Scoring criteria</legend>
                {PROFILE_EVALUATION_CRITERIA.map(([key, label]) => (
                  <label key={key}>
                    <span>{label}</span>
                    <select
                      aria-label={label}
                      value={draft?.scores?.[key] || "3"}
                      onChange={(event) => updateField("scores", {
                        ...draft.scores,
                        [key]: event.target.value,
                      })}
                    >
                      {[1, 2, 3, 4, 5].map((score) => (
                        <option key={score} value={score}>{score} — {scoreLabels[score]}</option>
                      ))}
                    </select>
                  </label>
                ))}
              </fieldset>

              <label>
                Detailed feedback
                <textarea
                  value={draft?.feedback || ""}
                  onChange={(event) => updateField("feedback", event.target.value)}
                  maxLength={3000}
                  rows={4}
                  required
                />
              </label>
              <label>
                Strengths
                <textarea
                  value={draft?.strengths || ""}
                  onChange={(event) => updateField("strengths", event.target.value)}
                  maxLength={2000}
                  rows={3}
                  required
                />
              </label>
              <label>
                Weaknesses and areas to improve
                <textarea
                  value={draft?.weaknesses || ""}
                  onChange={(event) => updateField("weaknesses", event.target.value)}
                  maxLength={2000}
                  rows={3}
                  required
                />
              </label>
              <label>
                Practical improvements
                <textarea
                  value={draft?.improvements || ""}
                  onChange={(event) => updateField("improvements", event.target.value)}
                  maxLength={2000}
                  rows={3}
                  required
                />
              </label>

              {formError && <p className="mentor-profile-form-error" role="alert">{formError}</p>}
              {saveMessage && <p className="mentor-profile-form-success" role="status">{saveMessage}</p>}
              <button type="submit" className="mentor-profile-save" disabled={saving}>
                <i className="bi bi-check2-circle" aria-hidden="true" />
                {saving ? "Saving evaluation..." : "Save evaluation"}
              </button>
            </form>

            {history.length > 0 && (
              <section className="mentor-profile-history" aria-label="Previous evaluation history">
                <h2>Previous evaluations</h2>
                {history.map((entry, index) => (
                  <article key={`${entry.updatedAt?.seconds || entry.createdAt?.seconds || "history"}-${index}`}>
                    <div className="mentor-profile-history-heading">
                      <strong>{statusLabels[entry.status] || "Evaluation"}</strong>
                      <time>{formatDate(entry.updatedAt || entry.createdAt)}</time>
                    </div>
                    <p>{entry.feedback}</p>
                    <div className="mentor-profile-history-scores">
                      {PROFILE_EVALUATION_CRITERIA.map(([key, label]) => (
                        <span key={key}>{label}: {entry.scores?.[key] ?? "—"}/5</span>
                      ))}
                    </div>
                  </article>
                ))}
              </section>
            )}
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="mentor-profile-projects" aria-label="Student profile projects">
      <div className="mentor-profile-project-toolbar">
        <label className="mentor-profile-search">
          <i className="bi bi-search" aria-hidden="true" />
          <span className="sr-only">Search profile projects</span>
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search projects, technologies, or students"
          />
        </label>
        <label className="mentor-profile-status-filter">
          <span className="sr-only">Filter projects by evaluation status</span>
          <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
            <option value="ALL">All statuses</option>
            {PROFILE_EVALUATION_STATUSES.map((status) => (
              <option key={status} value={status}>{statusLabels[status]}</option>
            ))}
          </select>
        </label>
      </div>

      {error && <p className="mentor-profile-load-error" role="alert">{error}</p>}
      {loading ? (
        <p className="mentor-profile-empty" role="status">Loading student profile projects...</p>
      ) : filteredProjects.length === 0 ? (
        <div className="mentor-profile-empty">
          <i className="bi bi-folder2-open" aria-hidden="true" />
          <strong>{projects.length ? "No projects match these filters." : "No student profile projects are available yet."}</strong>
          <span>Projects appear here after students add them to their Profile.</span>
        </div>
      ) : (
        <div className="mentor-profile-project-grid">
          {filteredProjects.map((project) => (
            <article className="mentor-profile-project-card" key={project.documentId}>
              <div className="mentor-profile-card-heading">
                <span className="mentor-profile-project-icon"><i className="bi bi-code-slash" aria-hidden="true" /></span>
                <span className={`mentor-profile-status is-${statusClass(project.evaluation?.status)}`}>
                  {statusLabels[project.evaluation?.status || "PENDING"]}
                </span>
              </div>
              <h2>{project.title}</h2>
              <p className="mentor-profile-card-owner">
                <i className="bi bi-person" aria-hidden="true" />
                {project.studentName || "Student"}
                {project.studentUniversity && ` · ${project.studentUniversity}`}
              </p>
              <p className="mentor-profile-card-description">{project.description}</p>
              {project.technologies?.length > 0 && (
                <div className="mentor-profile-technologies">
                  {project.technologies.slice(0, 5).map((technology, index) => (
                    <span key={`${technology}-${index}`}>{technology}</span>
                  ))}
                  {project.technologies.length > 5 && <span>+{project.technologies.length - 5}</span>}
                </div>
              )}
              <button type="button" className="mentor-profile-open" onClick={() => openProject(project)}>
                {project.evaluation ? "View / update evaluation" : "Open project"}
                <i className="bi bi-arrow-right" aria-hidden="true" />
              </button>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

export default MentorProfileProjects;
