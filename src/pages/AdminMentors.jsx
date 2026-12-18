import { useCallback, useEffect, useState } from "react";
import {
  approveMentorApplication,
  createFacultyInvite,
  listMentorApplications,
  rejectMentorApplication,
} from "../services/adminMentorService";
import { useUser } from "../context/UserContext";
import "../assets/Components/Authentication/Signup/MentorAuth.css";

const applicationTabs = [
  { key: "PENDING_APPROVAL", label: "Pending" },
  { key: "APPROVED", label: "Approved" },
  { key: "REJECTED", label: "Rejected" },
];

function formatDate(value) {
  const date = value?.toDate?.() || (value instanceof Date ? value : null);
  return date ? new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(date) : "—";
}

function AdminMentors() {
  const { currentUser } = useUser();
  const [activeStatus, setActiveStatus] = useState("PENDING_APPROVAL");
  const [applications, setApplications] = useState([]);
  const [assignments, setAssignments] = useState({});
  const [rejectingId, setRejectingId] = useState("");
  const [rejectionReason, setRejectionReason] = useState("");
  const [inviteUrl, setInviteUrl] = useState("");
  const [inviteeEmail, setInviteeEmail] = useState("");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadApplications = useCallback(async () => {
    setError("");
    try {
      const rows = await listMentorApplications(activeStatus, currentUser);
      setApplications(rows);
      return rows;
    } catch (loadError) {
      console.error("Could not load mentor applications:", loadError);
      setError("Applications could not be loaded. Check your admin account and Firestore rules.");
      return [];
    }
  }, [activeStatus, currentUser]);

  useEffect(() => {
    let active = true;
    listMentorApplications(activeStatus, currentUser)
      .then((rows) => {
        if (active) setApplications(rows);
      })
      .catch((loadError) => {
        console.error("Could not load mentor applications:", loadError);
        if (active) setError("Applications could not be loaded. Check your admin account and Firestore rules.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [activeStatus, currentUser]);

  async function handleApprove(application) {
    setBusyId(application.id);
    setError("");
    setNotice("");
    try {
      await approveMentorApplication(application, currentUser, assignments[application.id]);
      setNotice(`${application.name || application.email} was approved.`);
      await loadApplications();
    } catch (actionError) {
      console.error("Could not approve mentor application:", actionError);
      setError(actionError.message || "The application could not be approved.");
    } finally {
      setBusyId("");
    }
  }

  async function handleReject(application) {
    setBusyId(application.id);
    setError("");
    setNotice("");
    try {
      await rejectMentorApplication(application, currentUser, rejectionReason);
      setRejectingId("");
      setRejectionReason("");
      setNotice(`${application.name || application.email} was rejected.`);
      await loadApplications();
    } catch (actionError) {
      console.error("Could not reject mentor application:", actionError);
      setError(actionError.message || "The application could not be rejected.");
    } finally {
      setBusyId("");
    }
  }

  async function handleCreateInvite(event) {
    event.preventDefault();
    setBusyId("invite");
    setError("");
    setNotice("");
    try {
      setInviteUrl(await createFacultyInvite(currentUser, inviteeEmail));
    } catch (actionError) {
      console.error("Could not create faculty invite:", actionError);
      setError(actionError.message || "The invite could not be generated. Check your admin account and Firestore rules.");
    } finally {
      setBusyId("");
    }
  }

  async function copyInvite() {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setNotice("Invite link copied.");
    } catch (copyError) {
      console.error("Could not copy invite link:", copyError);
      setError("Copy was blocked by the browser. Select and copy the invite link instead.");
    }
  }

  return (
    <main className="mentor-auth-page workspace-page">
      <header className="workspace-header">
        <div>
          <p className="mentor-eyebrow">TALENTFORGE ADMINISTRATION</p>
          <h1>Faculty mentor approvals</h1>
          <p>Verify faculty identity and control mentor workspace access.</p>
        </div>
      </header>

      <form className="admin-invite-result admin-invite-form" aria-label="Generate faculty invite" onSubmit={handleCreateInvite}>
        <label htmlFor="faculty-invite-email">Invited faculty email</label>
        <div>
          <input
            id="faculty-invite-email"
            type="email"
            autoComplete="email"
            required
            value={inviteeEmail}
            onChange={(event) => {
              setInviteeEmail(event.target.value);
              setInviteUrl("");
            }}
          />
          <button type="submit" className="mentor-primary-button" disabled={busyId === "invite"}>
            {busyId === "invite" ? "Generating..." : "Generate Faculty Invite Link"}
          </button>
        </div>
      </form>

      {inviteUrl && (
        <section className="admin-invite-result" aria-label="Faculty invite link">
          <label htmlFor="faculty-invite-link">Single-use link (expires in 7 days)</label>
          <div>
            <input id="faculty-invite-link" readOnly value={inviteUrl} onFocus={(event) => event.target.select()} />
            <button type="button" className="mentor-secondary-button" onClick={copyInvite}>Copy link</button>
          </div>
        </section>
      )}
      {error && <p className="mentor-form-error" role="alert">{error}</p>}
      {notice && <p className="workspace-notice" role="status">{notice}</p>}

      <section className="admin-application-panel">
        <nav className="workspace-tabs" aria-label="Mentor application status">
          {applicationTabs.map((tab) => (
            <button
              type="button"
              key={tab.key}
              className={activeStatus === tab.key ? "is-active" : ""}
              onClick={() => {
                setLoading(true);
                setActiveStatus(tab.key);
              }}
            >
              {tab.label}
            </button>
          ))}
        </nav>

        {loading ? (
          <p className="workspace-empty" role="status">Loading applications...</p>
        ) : applications.length === 0 ? (
          <p className="workspace-empty">No {applicationTabs.find((tab) => tab.key === activeStatus)?.label.toLowerCase()} applications.</p>
        ) : (
          <div className="admin-applicant-list">
            {applications.map((application) => (
              <article className="admin-applicant-card" key={application.id}>
                <div className="admin-applicant-heading">
                  <div>
                    <h2>{application.name || "Faculty applicant"}</h2>
                    <a href={`mailto:${application.email}`}>{application.email}</a>
                  </div>
                  <span className={`mentor-status-badge ${application.status === "APPROVED" ? "is-approved" : application.status === "REJECTED" ? "is-rejected" : ""}`}>
                    <span aria-hidden="true" />{application.status}
                  </span>
                </div>
                <dl className="admin-applicant-details">
                  <div><dt>Institution</dt><dd>{application.institutionName || application.tenantDomain || "—"}</dd></div>
                  <div><dt>Department</dt><dd>{application.department || "—"}</dd></div>
                  <div><dt>Designation</dt><dd>{application.designation || "—"}</dd></div>
                  <div><dt>Employee ID / Profile</dt><dd>{application.verificationReference || "—"}</dd></div>
                  <div><dt>Submitted</dt><dd>{formatDate(application.createdAt)}</dd></div>
                  {application.rejectionReason && <div><dt>Rejection reason</dt><dd>{application.rejectionReason}</dd></div>}
                </dl>

                {activeStatus === "PENDING_APPROVAL" && (
                  <div className="admin-review-actions">
                    <div className="admin-assignment-fields">
                      <label>
                        Cohort (optional)
                        <input
                          value={assignments[application.id]?.cohortId || ""}
                          onChange={(event) => setAssignments((current) => ({
                            ...current,
                            [application.id]: { ...current[application.id], cohortId: event.target.value },
                          }))}
                          placeholder="e.g. CSE-2026"
                        />
                      </label>
                      <label>
                        Department assignment
                        <input
                          value={assignments[application.id]?.department ?? application.department ?? ""}
                          onChange={(event) => setAssignments((current) => ({
                            ...current,
                            [application.id]: { ...current[application.id], department: event.target.value },
                          }))}
                        />
                      </label>
                    </div>
                    {!application.tenantDomain && (
                      <p className="admin-verification-note">Approval is locked until the faculty member verifies their institutional email.</p>
                    )}
                    {rejectingId === application.id && (
                      <label className="admin-rejection-field">
                        Rejection reason (required)
                        <textarea
                          value={rejectionReason}
                          maxLength={300}
                          onChange={(event) => setRejectionReason(event.target.value)}
                          placeholder="Explain what needs to be corrected."
                          rows={2}
                        />
                      </label>
                    )}
                    <div className="admin-action-buttons">
                      <button
                        type="button"
                        className="mentor-primary-button"
                        disabled={Boolean(busyId) || !application.tenantDomain}
                        onClick={() => handleApprove(application)}
                      >
                        {busyId === application.id ? "Saving..." : "Approve"}
                      </button>
                      {rejectingId === application.id ? (
                        <>
                          <button type="button" className="mentor-secondary-button is-danger" disabled={Boolean(busyId) || rejectionReason.trim().length < 3} onClick={() => handleReject(application)}>Confirm rejection</button>
                          <button type="button" className="mentor-secondary-button" disabled={Boolean(busyId)} onClick={() => { setRejectingId(""); setRejectionReason(""); }}>Cancel</button>
                        </>
                      ) : (
                        <button type="button" className="mentor-secondary-button is-danger" disabled={Boolean(busyId)} onClick={() => setRejectingId(application.id)}>Reject</button>
                      )}
                    </div>
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}

export default AdminMentors;
