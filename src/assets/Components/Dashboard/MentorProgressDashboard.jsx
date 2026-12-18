import { useMemo, useState } from "react";
import "./MentorProgressDashboard.css";

function studentGroups(rows) {
  const groups = new Map();
  rows.forEach((row) => {
    const id = row.studentId || row.studentName;
    if (!groups.has(id)) groups.set(id, { id, name: row.studentName, rows: [] });
    groups.get(id).rows.push(row);
  });
  return [...groups.values()];
}

function scoreOf(rows) {
  const scores = rows.map((row) => {
    if (row.criteriaRated) return Object.values(row.criteria).reduce((total, score) => total + Number(score), 0) * 4;
    if (row.status === "VERIFIED") return 100;
    if (row.status === "REJECTED") return 0;
    return null;
  }).filter(Number.isFinite);
  return scores.length ? Math.round(scores.reduce((total, score) => total + score, 0) / scores.length) : null;
}

function StudentSparkline({ rows }) {
  const values = rows.slice(0, 8).map((row) => row.commitShare?.count == null ? null : Number(row.commitShare.count)).filter(Number.isFinite);
  if (!values.length) return <span className="mentor-progress-no-data">No commit data</span>;
  const maximum = Math.max(...values, 1);
  const points = values.map((value, index) => `${values.length === 1 ? 50 : index / (values.length - 1) * 100},${29 - value / maximum * 24}`).join(" ");
  return <svg className="mentor-progress-sparkline" viewBox="0 0 100 32" role="img" aria-label={`Recorded commit counts: ${values.join(", ")}`}><polyline points={points} /></svg>;
}

export default function MentorProgressDashboard({ rows = [], progressions = [], gaps = [], onExportCsv, onViewEvidence }) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("ALL");
  const students = useMemo(() => studentGroups(rows), [rows]);
  const verified = rows.filter((row) => row.status === "VERIFIED").length;
  const pending = rows.filter((row) => row.status === "PENDING").length;
  const changes = rows.filter((row) => row.status === "CHANGES_REQUESTED").length;
  const rejected = rows.filter((row) => row.status === "REJECTED").length;
  const riskRows = rows.filter((row) => row.status === "REJECTED" || row.status === "CHANGES_REQUESTED" || row.peerCheckRequired).length;
  const completion = rows.length ? Math.round(verified / rows.length * 100) : 0;
  const rated = students.map((student) => scoreOf(student.rows)).filter(Number.isFinite);
  const average = rated.length ? Math.round(rated.reduce((sum, score) => sum + score, 0) / rated.length) : null;
  const maximumGap = Math.max(...gaps.map((gap) => gap.count), 1);
  const visible = students.filter((student) => {
    const query = search.trim().toLowerCase();
    const matchesQuery = !query || `${student.name} ${student.rows.map((row) => `${row.skillName} ${row.projectTitle}`).join(" ")}`.toLowerCase().includes(query);
    const isRisk = student.rows.some((row) => row.status === "REJECTED" || row.status === "CHANGES_REQUESTED" || row.peerCheckRequired);
    return matchesQuery && (filter === "ALL" || (filter === "AT_RISK" ? isRisk : !isRisk));
  });

  return <div className="mentor-progress-dashboard">
    <header className="mentor-progress-heading">
      <div><span className="mentor-progress-breadcrumb">Mentor / Analytics &amp; Tracking</span><h2>Progress &amp; Gaps</h2><p>Track student progress, skill gaps, and project milestones across your assigned projects.</p></div>
      <div className="mentor-progress-toolbar"><label><i className="bi bi-search" aria-hidden="true" /><input aria-label="Search students or skills" placeholder="Search students or skills..." value={search} onChange={(event) => setSearch(event.target.value)} /></label><button type="button" onClick={onExportCsv}><i className="bi bi-download" aria-hidden="true" /> Export Report</button></div>
    </header>
    <div className="mentor-progress-metrics">
      <article><span>Cohort Avg Progress</span><strong>{average === null ? "—" : `${average}%`}</strong><small>{students.length} students · {rows.length} skill checks</small><div className="mentor-progress-mini-chart" aria-hidden="true"><i /><i /><i /><i /><i /><i /></div></article>
      <article><span>Critical Skill Gaps</span><strong>{gaps.length} Gaps Identified</strong><small>{gaps[0] ? `Top Gap: ${gaps[0].label} (${gaps[0].count})` : "No gaps recorded"}</small><div className="mentor-progress-gap-bars" aria-hidden="true"><i /><i /><i /><i /><i /></div></article>
      <article><span>Project Milestones</span><strong>{rows.length ? `${completion}% Completed` : "No project data"}</strong><small>{verified}/{rows.length} skill checks verified</small><div className="mentor-progress-meter"><i style={{ width: `${completion}%` }} /></div></article>
      <article><span>Risk Radar</span><strong>{riskRows} At Risk · {pending + changes} In Review</strong><small>Calculated from assigned claim status and peer checks</small><div className="mentor-progress-risk-pill">{rejected} Rejected · {changes} Changes requested</div></article>
    </div>
    <div className="mentor-progress-columns">
      <section className="mentor-progress-table-card">
        <header><div><h3>Student Progress &amp; Skill Coverage</h3><p>Only students and claims in projects assigned to your account are shown.</p></div><button type="button" onClick={onExportCsv}>Export CSV</button></header>
        <nav aria-label="Student status filters">{[["ALL", `All Students (${students.length})`], ["AT_RISK", `At Risk (${students.filter((student) => student.rows.some((row) => row.status === "REJECTED" || row.status === "CHANGES_REQUESTED" || row.peerCheckRequired)).length})`], ["ON_TRACK", "On Track"]].map(([key, label]) => <button type="button" className={filter === key ? "is-selected" : ""} onClick={() => setFilter(key)} key={key}>{label}</button>)}</nav>
        <div className="mentor-progress-table-wrap"><table><thead><tr><th>Student / Project</th><th>Completion Progress</th><th>Skill Coverage</th><th>Code Activity</th><th>Status</th><th>Action</th></tr></thead><tbody>
          {visible.map((student) => {
            const score = scoreOf(student.rows);
            const risk = student.rows.some((row) => row.status === "REJECTED" || row.status === "CHANGES_REQUESTED" || row.peerCheckRequired);
            const complete = student.rows.filter((row) => row.status === "VERIFIED").length;
            return <tr key={student.id}><td><strong>{student.name}</strong><small>{student.rows[0]?.teamLabel || "Assigned team"} · {student.rows[0]?.projectTitle}</small></td><td><div className="mentor-progress-student-meter"><i style={{ width: `${score ?? 0}%` }} /></div><b>{score === null ? "Not rated" : `${score}%`}</b></td><td><div className="mentor-progress-skills">{student.rows.slice(0, 3).map((row) => <span key={row.id} className={row.status === "VERIFIED" ? "is-good" : row.peerCheckRequired || row.status === "CHANGES_REQUESTED" ? "is-gap" : ""}>{row.skillName} · {row.proficiencyRated ? row.proficiency.toLowerCase() : row.status.toLowerCase().replaceAll("_", " ")}</span>)}</div>{student.rows.length > 3 && <small>+{student.rows.length - 3} more skills</small>}</td><td><StudentSparkline rows={student.rows} /></td><td><span className={`mentor-progress-status ${risk ? "is-risk" : complete ? "is-good" : "is-review"}`}>{risk ? "Needs Review" : complete ? "On Track" : "In Progress"}</span><small>{complete}/{student.rows.length} verified</small></td><td><button className="mentor-progress-evidence-button" type="button" onClick={() => onViewEvidence?.(student.rows[0])}>View Evidence <i className="bi bi-arrow-up-right" aria-hidden="true" /></button></td></tr>;
          })}
          {!visible.length && <tr><td colSpan="6" className="mentor-progress-empty">{rows.length ? "No assigned students match this filter." : "No assigned project skill data is available yet."}</td></tr>}
        </tbody></table></div>
      </section>
      <aside className="mentor-progress-aside">
        <section><h3>Cohort Skill Deficit</h3><p>Most common gaps in assigned projects</p>{gaps.length ? gaps.slice(0, 5).map((gap) => <div className="mentor-progress-gap" key={gap.label}><div><span>{gap.label}</span><b>{Math.round(gap.count / Math.max(rows.length, 1) * 100)}%</b></div><div><i style={{ width: `${gap.count / maximumGap * 100}%` }} /></div></div>) : <small>No gaps recorded yet.</small>}</section>
        <section><h3>Review Breakdown</h3><p>Current assigned skill claim statuses</p><div className="mentor-progress-breakdown"><span>Verified <b>{verified}</b></span><span>Pending <b>{pending}</b></span><span>Changes requested <b>{changes}</b></span><span>Rejected <b>{rejected}</b></span></div><div className="mentor-progress-meter"><i style={{ width: `${completion}%` }} /></div><small>Multi-semester trend analytics will appear once live Firestore history accumulates.</small></section>
        <section><h3>Mentor Follow-ups</h3><p>Generated from current assigned claim data</p>{gaps.length ? <ul>{gaps.slice(0, 3).map((gap) => <li key={gap.label}>Review <b>{gap.label}</b> gap evidence ({gap.count})</li>)}</ul> : <small>No follow-ups from current project data.</small>}<button type="button" onClick={onExportCsv}>Export Assigned Data</button></section>
      </aside>
    </div>
    {progressions.length > 0 && <details className="mentor-progress-history"><summary>Recorded proficiency progression ({progressions.length})</summary><div className="mentor-progression-table-wrap"><table className="mentor-progression-table"><thead><tr><th>Student</th><th>Skill</th><th>Project</th><th>Previous</th><th>Current</th><th>Status</th></tr></thead><tbody>{progressions.map((row) => <tr key={row.id}><td>{row.studentName}</td><td>{row.skillName}</td><td>{row.projectTitle}</td><td>{row.previousLevel}</td><td>{row.currentLevel}</td><td>{row.status}</td></tr>)}</tbody></table></div></details>}
  </div>;
}
