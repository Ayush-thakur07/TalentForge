import "./MentorCommandOverview.css";

function initials(name) {
  return String(name || "Student").trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("");
}

function dateValue(value) {
  if (value?.toDate) return value.toDate();
  if (value instanceof Date) return value;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function relativeDate(value) {
  const date = dateValue(value);
  if (!date) return "Date unavailable";
  const minutes = Math.max(0, Math.floor((Date.now() - date.getTime()) / 60000));
  if (minutes < 60) return `${minutes}m ago`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)}h ago`;
  return `${Math.floor(minutes / 1440)}d ago`;
}

function timeLabel(value) {
  const date = dateValue(value);
  return date ? new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit" }).format(date) : "Time TBD";
}

function projectGroups(rows) {
  const grouped = new Map();
  rows.filter((row) => row.status !== "VERIFIED" && row.status !== "REJECTED").forEach((row) => {
    const key = row.projectId || row.id;
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push(row);
  });
  return [...grouped.values()].map((items) => ({
    key: items[0].projectId || items[0].id,
    title: items[0].projectTitle,
    students: [...new Map(items.map((row) => [row.studentId || row.studentName, row])).values()],
    rows: items,
    receivedAt: items.map((row) => dateValue(row.receivedAt)).filter(Boolean).sort((a, b) => b - a)[0],
  })).sort((a, b) => (a.receivedAt?.getTime() || 0) - (b.receivedAt?.getTime() || 0));
}

function riskForStudent(rows) {
  return rows.some((row) => row.peerCheckRequired || row.gapTask || row.status === "CHANGES_REQUESTED" || row.status === "REJECTED");
}

export default function MentorCommandOverview({ rows, sessions, gaps, loading, onEvaluate, onAddSession, onViewQueue, onViewGaps }) {
  const groups = projectGroups(rows);
  const pendingRows = rows.filter((row) => row.status === "PENDING");
  const students = [...new Map(rows.map((row) => [row.studentId || row.studentName, row])).values()];
  const atRisk = students.filter((student) => riskForStudent(rows.filter((row) => (row.studentId || row.studentName) === (student.studentId || student.studentName))));
  const today = new Date();
  const todaysSessions = sessions.filter((session) => {
    const date = dateValue(session.startsAt);
    return date && date.toDateString() === today.toDateString() && String(session.status || "SCHEDULED").toUpperCase() === "SCHEDULED";
  }).sort((a, b) => dateValue(a.startsAt) - dateValue(b.startsAt));
  const completedToday = sessions.filter((session) => {
    const date = dateValue(session.startsAt);
    return date && date.toDateString() === today.toDateString() && String(session.status || "").toUpperCase() === "COMPLETED";
  }).length;
  const turnaroundSamples = rows.map((row) => {
    const received = dateValue(row.receivedAt);
    const evaluated = dateValue(row.evaluatedAt);
    return received && evaluated && evaluated >= received ? (evaluated - received) / 3600000 : null;
  }).filter((hours) => hours !== null);
  const averageTurnaround = turnaroundSamples.length
    ? turnaroundSamples.reduce((sum, hours) => sum + hours, 0) / turnaroundSamples.length
    : null;
  const turnaroundLabel = averageTurnaround === null ? "—" : `${averageTurnaround < 1 ? Math.max(1, Math.round(averageTurnaround * 60)) + " min" : averageTurnaround.toFixed(1) + " hrs"} avg`;

  return (
    <div className="mentor-command-overview">
      <section className="mentor-command-kpis" aria-label="Mentor overview metrics">
        <article className="mentor-command-kpi"><div><span>Pending Evaluations</span><i className="bi bi-exclamation-triangle" /></div><strong>{loading ? "—" : `${groups.length} ${groups.length === 1 ? "Project" : "Projects"}`}</strong><footer>{pendingRows.length} skill claims awaiting review <button onClick={onViewQueue}>Go to Queue <i className="bi bi-arrow-right" /></button></footer></article>
        <article className="mentor-command-kpi"><div><span>At-Risk Mentees</span><i className="bi bi-exclamation-triangle" /></div><strong>{loading ? "—" : `${atRisk.length} ${atRisk.length === 1 ? "Student" : "Students"}`}</strong><footer>Based on open checks and recorded skill gaps <i className="bi bi-graph-up-arrow" /></footer></article>
        <article className="mentor-command-kpi"><div><span>Today’s Sessions</span><i className="bi bi-clock" /></div><strong>{todaysSessions.length} {todaysSessions.length === 1 ? "Session" : "Sessions"}</strong><footer>{todaysSessions[0] ? `Next: ${timeLabel(todaysSessions[0].startsAt)} · ${todaysSessions[0].title}` : "No upcoming sessions today"}<em>{completedToday} completed</em></footer></article>
        <article className="mentor-command-kpi"><div><span>Review Turnaround</span><i className="bi bi-graph-up-arrow" /></div><strong>{turnaroundLabel}</strong><footer>{turnaroundSamples.length ? `Calculated from ${turnaroundSamples.length} reviewed ${turnaroundSamples.length === 1 ? "claim" : "claims"}` : "Recorded review timestamps unavailable"}</footer></article>
      </section>

      <div className="mentor-command-columns">
        <section className="mentor-command-panel mentor-command-queue">
          <header><div><h2>Priority Review Queue</h2><p>Open project submissions from your assigned students</p></div><span>{groups.length}</span></header>
          {loading ? <p className="mentor-command-empty">Loading assigned projects…</p> : groups.length === 0 ? <p className="mentor-command-empty">No projects are awaiting review.</p> : <>
            <div className="mentor-command-table-head"><span>Student / Project</span><span>Review Signals</span><span>Received</span><span>Milestone</span><span>Action</span></div>
            {groups.slice(0, 8).map((group) => {
              const reviewRow = group.rows.find((row) => row.status === "PENDING") || group.rows[0];
              const verified = group.rows.filter((row) => row.status === "VERIFIED").length;
              const signal = group.rows.find((row) => row.peerCheckRequired || row.gapTask || row.status === "CHANGES_REQUESTED");
              return <article className="mentor-command-project" key={group.key}>
                <div className="mentor-command-student-cell"><span className="mentor-command-avatar">{initials(reviewRow.studentName)}</span><span><strong>{group.students.map((student) => student.studentName).join(", ")}</strong><small>{group.title}</small><small>{reviewRow.teamLabel}</small></span></div>
                <span className={`mentor-command-tag ${signal ? "is-risk" : "is-clear"}`} title={signal?.peerCheckReason || signal?.gapTask?.label || "No flagged review signals"}>{signal ? signal.peerCheckReason || signal.gapTask?.label || "Follow-up needed" : "No flagged signals"}</span>
                <span>{relativeDate(group.receivedAt)}</span>
                <span>{verified}/{group.rows.length} verified</span>
                <button type="button" className="mentor-command-review" onClick={() => onEvaluate(reviewRow)}>Evaluate <i className="bi bi-arrow-right" /></button>
              </article>;
            })}
            {groups.length > 8 && <button type="button" className="mentor-command-more" onClick={onViewQueue}>View all {groups.length} projects <i className="bi bi-arrow-right" /></button>}
          </>}
        </section>

        <div className="mentor-command-aside">
          <section className="mentor-command-panel mentor-command-schedule">
            <header><div><h2>Today’s Schedule &amp; Vivas</h2><p>Upcoming calendar agenda</p></div></header>
            {todaysSessions.length === 0 ? <p className="mentor-command-empty">No sessions scheduled for today.</p> : <div className="mentor-command-session-list">{todaysSessions.slice(0, 4).map((session) => <article key={session.id}><time>{timeLabel(session.startsAt)}</time><span className="mentor-command-timeline-dot" /><div><strong>{session.title}</strong><small>{session.location || session.mode || "Location to be shared"}</small></div>{session.meetingUrl && <a href={session.meetingUrl} target="_blank" rel="noreferrer" className="mentor-command-join">Join Call</a>}</article>)}</div>}
            <button type="button" className="mentor-command-add-session" onClick={onAddSession}><i className="bi bi-plus-lg" /> Add Slot / Set Availability</button>
          </section>
          <section className="mentor-command-panel mentor-command-gaps">
            <header><div><h2>Cohort Skill Gap Snapshot</h2><p>Top skill gaps from current evaluations</p></div></header>
            {gaps.length === 0 ? <p className="mentor-command-empty">Skill gaps will appear as evaluations are recorded.</p> : <div className="mentor-command-gap-list">{gaps.slice(0, 3).map((gap, index) => { const percent = Math.min(100, Math.round((gap.count / Math.max(rows.length, 1)) * 100)); return <div key={gap.label}><div><strong>{gap.label}</strong><span>{percent}%</span></div><span className="mentor-command-gap-track"><i style={{ width: `${percent}%` }} data-index={index} /></span></div>; })}</div>}
            <button type="button" className="mentor-command-recommend" onClick={onViewGaps}><i className="bi bi-stars" /> Review skill gaps <i className="bi bi-arrow-right" /></button>
          </section>
        </div>
      </div>
    </div>
  );
}
