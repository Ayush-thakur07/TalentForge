function formatProficiency(value) {
  return String(value || "—")
    .toLowerCase()
    .replace(/_/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function formatSessionDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Date not set";
  const today = new Date();
  const sameDay = date.getFullYear() === today.getFullYear()
    && date.getMonth() === today.getMonth()
    && date.getDate() === today.getDate();
  const time = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit" }).format(date);
  if (sameDay) return `Today ${time}`;
  const day = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" }).format(date);
  return `${day} · ${time}`;
}

function sessionModeLabel(link) {
  if (link.mode === "ONLINE") {
    return link.locationOrUrl ? `Online · ${link.locationOrUrl}` : "Online";
  }
  return link.locationOrUrl ? `In-person · ${link.locationOrUrl}` : "In-person / Lab";
}

function sortUpcomingSessions(sessions) {
  return [...sessions].sort((left, right) => {
    const leftDate = Date.parse(left.startsAt || "") || 0;
    const rightDate = Date.parse(right.startsAt || "") || 0;
    return leftDate - rightDate;
  });
}

function SourceIndicators({ record }) {
  return (
    <span className="mentor-local-indicators">
      <span className="mentor-local-preview">Local preview</span>
      {record.source === "demo" && <span className="mentor-demo-indicator">Demo Data</span>}
    </span>
  );
}

function SessionLinkRow({
  link,
  copied,
  full,
  onCopy,
  onToggleEnabled,
  onEdit,
  onDuplicate,
  onDelete,
  onToggleVisibility,
}) {
  return (
    <article className="mentor-session-link-row">
      <div className="mentor-session-link-copy">
        <div className="mentor-session-link-title-row">
          <strong>{link.title}</strong>
          <span className={`mentor-visibility-badge is-${link.visibility.toLowerCase()}`}>
            {link.visibility === "HIDDEN" ? "Hidden" : "Discover"}
          </span>
        </div>
        <div className="mentor-session-link-meta">
          <span className="mentor-mono">{link.durationMinutes} min</span>
          <span aria-hidden="true">·</span>
          <span className="mentor-mono">/{link.slug}</span>
          <span aria-hidden="true">·</span>
          <span>{sessionModeLabel(link)}</span>
        </div>
        <SourceIndicators record={link} />
      </div>
      <div className="mentor-session-link-actions">
        <button
          type="button"
          className={`mentor-switch ${link.enabled ? "is-on" : ""}`}
          role="switch"
          aria-checked={link.enabled}
          aria-label={`Enable ${link.title}`}
          onClick={() => onToggleEnabled(link)}
        >
          <span />
        </button>
        <span className="mentor-switch-state">{link.enabled ? "On" : "Off"}</span>
        <button
          type="button"
          className={`mentor-planning-icon-button mentor-copy-link-button ${copied ? "is-copied" : ""}`}
          aria-label={copied ? `Copied ${link.title} link` : `Copy link for ${link.title}`}
          onClick={() => onCopy(link)}
        >
          <i className={`bi ${copied ? "bi-check2" : "bi-link-45deg"}`} aria-hidden="true" />
          {copied && <span>Copied</span>}
        </button>
        {full && (
          <div className="mentor-session-management-actions">
            <button type="button" onClick={() => onEdit(link)}>Edit</button>
            <button type="button" onClick={() => onDuplicate(link)}>Duplicate</button>
            <button type="button" onClick={() => onToggleVisibility(link)}>
              Make {link.visibility === "HIDDEN" ? "Discover" : "Hidden"}
            </button>
            <button type="button" className="is-danger" onClick={() => onDelete(link)}>Delete</button>
          </div>
        )}
      </div>
    </article>
  );
}

function UpcomingSessionRow({ session, full, onComplete, onCancel }) {
  const scheduled = String(session.status || "SCHEDULED").toUpperCase() === "SCHEDULED";
  const statusLabel = scheduled
    ? "Upcoming"
    : String(session.status).toLowerCase() === "completed" ? "Completed" : "Cancelled";
  return (
    <article className="mentor-upcoming-session-row">
      <span className="mentor-session-calendar-icon" aria-hidden="true">
        <i className="bi bi-calendar-event" />
      </span>
      <div className="mentor-upcoming-session-copy">
        <strong>{formatSessionDate(session.startsAt)} · {session.title}</strong>
        <span>{session.location || "Location to be shared"}</span>
        <SourceIndicators record={session} />
      </div>
      <span className={`mentor-upcoming-status is-${statusLabel.toLowerCase()}`}>{statusLabel}</span>
      {full && scheduled && (
        <div className="mentor-upcoming-actions">
          <button type="button" onClick={() => onComplete(session)}>Mark completed</button>
          <button type="button" className="is-danger" onClick={() => onCancel(session)}>Cancel</button>
        </div>
      )}
    </article>
  );
}

function EmptyLinks({ onAdd, onLoadDemo }) {
  return (
    <div className="mentor-planning-empty">
      <i className="bi bi-link-45deg" aria-hidden="true" />
      <strong>No session links configured yet.</strong>
      <span>Create a link for the kind of help students can book with you.</span>
      <div>
        <button type="button" className="mentor-planning-primary-button" onClick={onAdd}>+ Session Link</button>
        <button type="button" className="mentor-planning-secondary-button" onClick={onLoadDemo}>Load demo links</button>
      </div>
    </div>
  );
}

export function SessionLinksOverview({
  links,
  upcoming,
  copiedLinkId,
  hasDemo,
  onAdd,
  onManage,
  onLoadDemo,
  onClearDemo,
  onCopy,
  onToggleEnabled,
}) {
  const visibleLinks = links.slice(0, 3);
  const nextSession = sortUpcomingSessions(upcoming)
    .filter((session) => String(session.status || "SCHEDULED").toUpperCase() === "SCHEDULED")[0];

  return (
    <section className="mentor-planning-card mentor-session-overview-card" aria-label="Session Links and Upcoming">
      <header className="mentor-planning-card-header">
        <div>
          <p className="mentor-evaluations-eyebrow">MEETINGS</p>
          <h2>Session Links &amp; Upcoming</h2>
        </div>
        {links.length > 0 && (
          <button type="button" className="mentor-planning-add-button" onClick={onAdd}>+ Session Link</button>
        )}
      </header>
      {links.length === 0 ? (
        <EmptyLinks onAdd={onAdd} onLoadDemo={onLoadDemo} />
      ) : (
        <div className="mentor-session-overview-list">
          {visibleLinks.map((link) => (
            <SessionLinkRow
              key={link.id}
              link={link}
              copied={copiedLinkId === link.id}
              onCopy={onCopy}
              onToggleEnabled={onToggleEnabled}
            />
          ))}
          {links.length > 3 && (
            <button type="button" className="mentor-view-all-link" onClick={onManage}>
              {links.length - 3} more links
              <i className="bi bi-arrow-right" aria-hidden="true" />
            </button>
          )}
        </div>
      )}
      <div className="mentor-planning-divider" />
      <div className="mentor-overview-upcoming">
        <div className="mentor-upcoming-heading">
          <h3>Next upcoming session</h3>
          {hasDemo && <button type="button" className="mentor-clear-demo-button" onClick={onClearDemo}>Clear demo</button>}
        </div>
        {nextSession ? (
          <UpcomingSessionRow session={nextSession} />
        ) : (
          <p className="mentor-no-upcoming">No upcoming sessions scheduled.</p>
        )}
      </div>
      <button type="button" className="mentor-view-all-link mentor-manage-all" onClick={onManage}>
        Manage all
        <i className="bi bi-arrow-right" aria-hidden="true" />
      </button>
      {hasDemo && links.length > 0 && (
        <p className="mentor-planning-preview-note">Demo links and bookings are local previews only.</p>
      )}
    </section>
  );
}

export function SessionsAndLinksPage({
  links,
  upcoming,
  copiedLinkId,
  hasDemo,
  onAdd,
  onLoadDemo,
  onClearDemo,
  onCopy,
  onToggleEnabled,
  onEdit,
  onDuplicate,
  onDelete,
  onToggleVisibility,
  onComplete,
  onCancel,
}) {
  return (
    <div className="mentor-planning-page">
      <section className="mentor-planning-card">
        <header className="mentor-planning-card-header">
          <div>
            <p className="mentor-evaluations-eyebrow">YOUR AVAILABILITY</p>
            <h2>Session Links &amp; Upcoming</h2>
            <p>Create reusable links for common mentoring conversations.</p>
          </div>
          {links.length > 0 && (
            <button type="button" className="mentor-planning-primary-button" onClick={onAdd}>+ Session Link</button>
          )}
        </header>
        {hasDemo && (
          <div className="mentor-demo-toolbar">
            <span>Demo Data · Local preview only</span>
            <button type="button" onClick={onClearDemo}>Clear demo</button>
          </div>
        )}
        {links.length === 0 ? (
          <EmptyLinks onAdd={onAdd} onLoadDemo={onLoadDemo} />
        ) : (
          <div className="mentor-session-link-list">
            {links.map((link) => (
              <SessionLinkRow
                key={link.id}
                link={link}
                copied={copiedLinkId === link.id}
                full
                onCopy={onCopy}
                onToggleEnabled={onToggleEnabled}
                onEdit={onEdit}
                onDuplicate={onDuplicate}
                onDelete={onDelete}
                onToggleVisibility={onToggleVisibility}
              />
            ))}
          </div>
        )}
      </section>

      <section className="mentor-planning-card mentor-upcoming-page-card">
        <header className="mentor-planning-card-header">
          <div>
            <p className="mentor-evaluations-eyebrow">LOCAL BOOKINGS</p>
            <h2>Upcoming Sessions</h2>
            <p>Bookings will connect to a live calendar in a later step.</p>
          </div>
        </header>
        {upcoming.length === 0 ? (
          <p className="mentor-no-upcoming">No upcoming sessions scheduled.</p>
        ) : (
          <div className="mentor-upcoming-list">
            {sortUpcomingSessions(upcoming).map((session) => (
              <UpcomingSessionRow
                key={session.id}
                session={session}
                full
                onComplete={onComplete}
                onCancel={onCancel}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export function ProgressOverviewCard({ progressions, gaps, onViewAll, onSelectGap }) {
  return (
    <section className="mentor-planning-card mentor-progress-overview-card" aria-label="Progress and Top Gaps">
      <header className="mentor-planning-card-header">
        <div>
          <p className="mentor-evaluations-eyebrow">STUDENT DEVELOPMENT</p>
          <h2>Progress &amp; Top Gaps</h2>
        </div>
      </header>
      <div className="mentor-progression-preview-list">
        {progressions.length === 0 ? (
          <p className="mentor-planning-muted">Complete a reassessment to track progression.</p>
        ) : progressions.slice(0, 3).map((progression) => (
          <div className="mentor-progression-preview-row" key={progression.id}>
            <span><strong>{progression.studentName} · {progression.skillName}</strong></span>
            <span className="mentor-mono">
              {formatProficiency(progression.previousLevel)} <i className="bi bi-arrow-right" aria-hidden="true" /> {formatProficiency(progression.currentLevel)}
            </span>
          </div>
        ))}
      </div>
      <div className="mentor-planning-divider" />
      <div className="mentor-top-gaps-section">
        <h3>Top Gaps</h3>
        {gaps.length === 0 ? (
          <p className="mentor-planning-muted">No recurring skill gaps recorded.</p>
        ) : (
          <div className="mentor-top-gap-pills">
            {gaps.slice(0, 5).map((gap) => (
              <button type="button" key={gap.label} onClick={() => onSelectGap(gap.label)}>
                {gap.label} <span>({gap.count})</span>
              </button>
            ))}
          </div>
        )}
      </div>
      <button type="button" className="mentor-view-all-link mentor-manage-all" onClick={onViewAll}>
        View all
        <i className="bi bi-arrow-right" aria-hidden="true" />
      </button>
    </section>
  );
}

export function ProgressAndGapsPage({ progressions, gaps, onExportCsv }) {
  const maxCount = Math.max(...gaps.map((gap) => gap.count), 1);
  return (
    <div className="mentor-progress-page">
      <section className="mentor-planning-card">
        <header className="mentor-planning-card-header">
          <div>
            <p className="mentor-evaluations-eyebrow">SKILL HISTORY</p>
            <h2>Student Progression</h2>
            <p>Recorded proficiency levels across evaluations.</p>
          </div>
          <button type="button" className="mentor-planning-secondary-button" onClick={onExportCsv}>
            <i className="bi bi-download" aria-hidden="true" />
            Export CSV
          </button>
        </header>
        {progressions.length === 0 ? (
          <p className="mentor-planning-empty-table">Complete a reassessment to track progression.</p>
        ) : (
          <div className="mentor-progression-table-wrap">
            <table className="mentor-progression-table">
              <thead>
                <tr>
                  <th>Student</th>
                  <th>Skill</th>
                  <th>Project</th>
                  <th>Previous Level</th>
                  <th>Current Level</th>
                  <th>Status</th>
                  <th>Updated</th>
                </tr>
              </thead>
              <tbody>
                {progressions.map((progression) => (
                  <tr key={progression.id}>
                    <td>{progression.studentName}</td>
                    <td>{progression.skillName}</td>
                    <td>{progression.projectTitle}</td>
                    <td>{formatProficiency(progression.previousLevel)}</td>
                    <td>{formatProficiency(progression.currentLevel)}</td>
                    <td><span className={`mentor-evaluation-status is-${progression.status.toLowerCase().replace("_", "-")}`}>{progression.status.replace("_", " ")}</span></td>
                    <td className="mentor-mono">{progression.updatedAt ? formatSessionDate(progression.updatedAt) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="mentor-planning-card">
        <header className="mentor-planning-card-header">
          <div>
            <p className="mentor-evaluations-eyebrow">REASSESSMENT FOCUS</p>
            <h2>Gap Frequency</h2>
            <p>Counts of assigned next steps and claims needing changes.</p>
          </div>
        </header>
        {gaps.length === 0 ? (
          <p className="mentor-planning-empty-table">No skill gaps recorded yet.</p>
        ) : (
          <div className="mentor-gap-frequency-list">
            {gaps.map((gap) => (
              <div className="mentor-gap-frequency-row" key={gap.label}>
                <span>{gap.label}</span>
                <div
                  className="mentor-gap-frequency-track"
                  role="img"
                  aria-label={`${gap.label}: ${gap.count}`}
                >
                  <span style={{ width: `${(gap.count / maxCount) * 100}%` }} />
                </div>
                <strong className="mentor-mono">{gap.count}</strong>
              </div>
            ))}
          </div>
        )}
        <p className="mentor-progress-note">Multi-semester trend analytics will appear once live Firestore history accumulates.</p>
      </section>
    </div>
  );
}
