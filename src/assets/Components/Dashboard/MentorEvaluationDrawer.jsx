import { EVALUATION_CRITERIA, shouldRequirePeerCheck, validateEvaluationNote } from "../../../services/mentorEvaluations";

const proficiencyOptions = [
  ["BEGINNER", "Beginner"],
  ["INTERMEDIATE", "Intermediate"],
  ["ADVANCED", "Advanced"],
];

const outcomeOptions = [
  ["VERIFIED", "Verified"],
  ["CHANGES_REQUESTED", "Changes"],
  ["REJECTED", "Reject"],
];

const gapTaskOptions = [
  "Add REST API practice",
  "Add unit tests",
  "Improve error handling",
  "Document DB indexing",
];

function initials(name) {
  return String(name || "Student")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");
}

function safeHttpsUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.href : "";
  } catch {
    return "";
  }
}

function defaultDueDate() {
  const date = new Date();
  date.setDate(date.getDate() + 10);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function commitShareLabel(commitShare) {
  if (typeof commitShare === "number") return `${commitShare}% of commits`;
  if (!commitShare || typeof commitShare !== "object") return "";
  const details = [];
  if (Number.isFinite(Number(commitShare.percentage))) details.push(`${commitShare.percentage}% of commits`);
  if (Number.isFinite(Number(commitShare.count))) details.push(`${commitShare.count} commits`);
  return details.join(" · ");
}

function MentorEvaluationDrawer({
  evaluation,
  project,
  draft,
  setDraft,
  onClose,
  onSubmit,
  onUpdateVivaQuestion,
  onAddVivaQuestion,
  questionDraft,
  setQuestionDraft,
  questionAssignee,
  setQuestionAssignee,
  busy,
  error,
  canReject,
}) {
  if (!evaluation || !project || !draft) return null;

  const githubUrl = safeHttpsUrl(evaluation.repoUrl);
  const demoUrl = safeHttpsUrl(evaluation.demoUrl);
  const peerCheckRequired = shouldRequirePeerCheck(
    draft.peerCheckExplicit,
    draft.proficiency,
  );
  const peerCheckReason = peerCheckRequired
    ? draft.peerCheckExplicit
      ? draft.peerCheckReason || "Peer check required"
      : "Advanced claim"
    : null;
  const noteError = validateEvaluationNote(draft.outcome, draft.note);
  const commitShare = commitShareLabel(evaluation.commitShare);
  const vivaQuestions = Array.isArray(draft.vivaQuestions) ? draft.vivaQuestions : [];

  function updateDraft(changes) {
    setDraft((current) => ({ ...current, ...changes }));
  }

  function selectGapTask(label) {
    const selected = draft.gapTask?.label === label;
    updateDraft({
      gapTask: selected
        ? null
        : { label, dueDate: draft.gapTask?.dueDate || defaultDueDate() },
    });
  }

  return (
    <>
      <button
        type="button"
        className="mentor-evaluation-backdrop"
        aria-label="Close skill evaluation"
        onClick={onClose}
      />
      <aside
        className="mentor-evaluate-drawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby="mentor-evaluate-title"
        aria-describedby="mentor-evaluate-subtitle"
      >
        <form className="mentor-evaluate-form" onSubmit={onSubmit}>
          <div className="mentor-evaluate-scroll">
            <header className="mentor-evaluate-header">
              <div>
                <h2 id="mentor-evaluate-title">Evaluate Skill</h2>
                <p id="mentor-evaluate-subtitle">
                  Linked to {evaluation.projectTitle} · {evaluation.teamLabel}
                </p>
              </div>
              <button type="button" className="mentor-evaluate-close" onClick={onClose} aria-label="Close evaluation">
                <i className="bi bi-x-lg" aria-hidden="true" />
              </button>
            </header>

            <div className="mentor-evaluation-student-chip">
              <span className="mentor-evaluation-avatar">{initials(evaluation.studentName)}</span>
              <strong>{evaluation.studentName} · {evaluation.skillName}</strong>
            </div>

            <details className="mentor-evidence-details">
              <summary>Project &amp; Evidence</summary>
              <div className="mentor-evidence-details-content">
                {evaluation.projectSummary && <p>{evaluation.projectSummary}</p>}
                <div className="mentor-evidence-links">
                  {githubUrl && <a href={githubUrl} target="_blank" rel="noreferrer">Open GitHub repository</a>}
                  {demoUrl && <a href={demoUrl} target="_blank" rel="noreferrer">Open project demo</a>}
                  {!githubUrl && !demoUrl && <span>No project links provided.</span>}
                </div>
                {commitShare && <p className="mentor-commit-context">Commit context: {commitShare}</p>}
                <section className="mentor-viva-evidence" aria-label="Existing viva evidence">
                  <h3>Viva checks required for project verification</h3>
                  {vivaQuestions.map((question) => (
                    <label key={question.id}>
                      <input
                        type="checkbox"
                        checked={Boolean(question.passed)}
                        onChange={(event) => onUpdateVivaQuestion(question.id, event.target.checked)}
                      />
                      <span><strong>{question.member}</strong> {question.text}</span>
                    </label>
                  ))}
                  {vivaQuestions.length < 3 && (
                    <div className="mentor-viva-add-form">
                      <label htmlFor="mentor-drawer-question-assignee">Assign question to</label>
                      {project.teamMembers?.length > 0 ? (
                        <select
                          id="mentor-drawer-question-assignee"
                          value={questionAssignee}
                          onChange={(event) => setQuestionAssignee(event.target.value)}
                        >
                          {project.teamMembers.map((member) => (
                            <option key={member.uid || member.name} value={member.name}>{member.name}</option>
                          ))}
                        </select>
                      ) : (
                        <input
                          id="mentor-drawer-question-assignee"
                          value={questionAssignee}
                          onChange={(event) => setQuestionAssignee(event.target.value)}
                          placeholder="Student name"
                          required
                        />
                      )}
                      <label htmlFor="mentor-drawer-viva-question">Add a project verification question</label>
                      <input
                        id="mentor-drawer-viva-question"
                        value={questionDraft}
                        onChange={(event) => setQuestionDraft(event.target.value)}
                        placeholder="Ask about an implementation decision"
                      />
                      <button
                        type="button"
                        className="mentor-evidence-add-button"
                        disabled={!questionDraft.trim() || !questionAssignee}
                        onClick={onAddVivaQuestion}
                      >
                        Add question
                      </button>
                    </div>
                  )}
                  {vivaQuestions.length < 3 && (
                    <p className="mentor-evidence-note">
                      The existing Firestore verification rule requires three passed viva checks.
                    </p>
                  )}
                </section>
              </div>
            </details>

            <section className="mentor-evaluation-section">
              <div className="mentor-evaluation-section-heading">
                <h3>Criteria (1-5)</h3>
                <span>Choose a score for each area</span>
              </div>
              <div className="mentor-criteria-list">
                {EVALUATION_CRITERIA.map(([key, label]) => (
                  <div className="mentor-criteria-row" key={key}>
                    <span className="mentor-criteria-label">{label}</span>
                    <div className="mentor-criteria-segments" role="group" aria-label={`${label} score`}>
                      {[1, 2, 3, 4, 5].map((score) => (
                        <button
                          key={score}
                          type="button"
                          className={score <= draft.criteria[key] ? "is-selected" : ""}
                          aria-label={`${label}: ${score} of 5`}
                          aria-pressed={draft.criteria[key] === score}
                          onClick={() => updateDraft({
                            criteria: { ...draft.criteria, [key]: score },
                            criteriaRated: true,
                          })}
                        />
                      ))}
                    </div>
                    <strong className="mentor-criteria-score">{draft.criteria[key]}</strong>
                  </div>
                ))}
              </div>
            </section>

            <section className="mentor-evaluation-section">
              <div className="mentor-evaluation-section-heading">
                <h3>Proficiency</h3>
                <span>Student claim</span>
              </div>
              <div className="mentor-option-pills">
                {proficiencyOptions.map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    className={draft.proficiency === value ? "is-active is-indigo" : ""}
                    aria-pressed={draft.proficiency === value}
                    onClick={() => updateDraft({ proficiency: value })}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </section>

            <section className="mentor-evaluation-section">
              <div className="mentor-evaluation-section-heading">
                <h3>Outcome</h3>
              </div>
              <div className="mentor-option-pills">
                {outcomeOptions.map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    className={`is-outcome ${draft.outcome === value ? `is-active is-${value.toLowerCase()}` : ""}`}
                    aria-pressed={draft.outcome === value}
                    onClick={() => updateDraft({ outcome: value })}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </section>

            {peerCheckRequired && (
              <div className="mentor-peer-check-notice" role="status">
                <i className="bi bi-people" aria-hidden="true" />
                <span>Selective peer check active: {peerCheckReason}</span>
              </div>
            )}

            <section className="mentor-evaluation-section">
              <div className="mentor-evaluation-section-heading">
                <h3>Optional Skill Gap Task</h3>
                <span>For a next step</span>
              </div>
              <div className="mentor-gap-task-options">
                {gapTaskOptions.map((label) => (
                  <button
                    key={label}
                    type="button"
                    className={draft.gapTask?.label === label ? "is-selected" : ""}
                    aria-pressed={draft.gapTask?.label === label}
                    onClick={() => selectGapTask(label)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <label className="mentor-gap-due-date" htmlFor="mentor-gap-due-date">
                Optional due date
                <input
                  id="mentor-gap-due-date"
                  type="date"
                  value={draft.gapTask?.dueDate || ""}
                  onChange={(event) => updateDraft({
                    gapTask: {
                      ...(draft.gapTask || { label: "" }),
                      dueDate: event.target.value,
                    },
                  })}
                />
              </label>
            </section>

            <section className="mentor-evaluation-section mentor-note-section">
              <label htmlFor="mentor-evaluation-note">Note (optional)</label>
              <textarea
                id="mentor-evaluation-note"
                value={draft.note}
                onChange={(event) => updateDraft({ note: event.target.value })}
                maxLength={1000}
                rows={3}
                required={draft.outcome === "REJECTED"}
                placeholder="Add context or a next step"
              />
              {draft.outcome === "REJECTED" && noteError && (
                <p className="mentor-note-validation" role="alert">{noteError}</p>
              )}
            </section>

            {draft.outcome === "REJECTED" && !canReject && (
              <p className="mentor-drawer-warning" role="status">
                Rejecting a live Firestore claim is not supported by the current rules. No live data will be changed.
              </p>
            )}
            {error && <p className="mentor-drawer-error" role="alert">{error}</p>}
          </div>

          <footer className="mentor-evaluate-footer">
            <button type="button" className="mentor-drawer-cancel" onClick={onClose} disabled={busy}>
              Cancel
            </button>
            <button
              type="submit"
              className={`mentor-drawer-submit is-${draft.outcome.toLowerCase()}`}
              disabled={busy || Boolean(noteError) || (draft.outcome === "REJECTED" && !canReject)}
            >
              {busy
                ? "Saving..."
                : draft.outcome === "VERIFIED"
                  ? "Save & Verify"
                  : draft.outcome === "CHANGES_REQUESTED"
                    ? "Request Changes"
                    : "Reject Claim"}
            </button>
          </footer>
        </form>
      </aside>
    </>
  );
}

export default MentorEvaluationDrawer;
