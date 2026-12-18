import { useEffect, useState } from "react";
import { sendEmailVerification, signOut } from "firebase/auth";
import { useLocation, useNavigate } from "react-router-dom";
import { auth } from "../../../config/firebase";
import { useUser } from "../../../context/UserContext";
import { resubmitMentorApplication } from "../../../services/adminMentorService";
import MentorBrandPanel from "./Signup/MentorBrandPanel";
import "./Signup/MentorAuth.css";

function MentorPending() {
  const navigate = useNavigate();
  const location = useLocation();
  const { currentUser, refreshCurrentUser, setCurrentUser } = useUser();
  const [checking, setChecking] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [verificationMessage, setVerificationMessage] = useState("");
  const [resendingVerification, setResendingVerification] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [resubmitting, setResubmitting] = useState(false);
  const [applicationDetails, setApplicationDetails] = useState(() => ({
    fullName: currentUser?.name || "",
    institutionName: currentUser?.institutionName || "",
    department: currentUser?.department || "",
    designation: currentUser?.designation || "",
    verificationReference: currentUser?.verificationReference || "",
    mentoringFocus: currentUser?.mentoringFocus || "",
  }));

  const status = String(currentUser?.status || "PENDING_APPROVAL").toUpperCase();
  const needsEmailVerification = !currentUser?.emailVerified;
  const statusLabel = needsEmailVerification
    ? "Email verification required"
    : status === "REJECTED"
      ? "Request not approved"
      : "Pending administrator approval";

  useEffect(() => {
    document.title = "Mentor approval pending | TalentForge";
  }, []);

  useEffect(() => {
    if (resendCooldown <= 0) return undefined;
    const timer = window.setTimeout(
      () => setResendCooldown((remaining) => Math.max(remaining - 1, 0)),
      1000,
    );
    return () => window.clearTimeout(timer);
  }, [resendCooldown]);

  async function resendVerificationEmail() {
    const user = auth.currentUser;
    if (!user || user.emailVerified || resendCooldown > 0 || resendingVerification) return;

    setResendingVerification(true);
    setErrorMessage("");
    setVerificationMessage("");
    try {
      await sendEmailVerification(user);
      setVerificationMessage("If this account is eligible, a verification email has been sent.");
      setResendCooldown(60);
    } catch (error) {
      console.error("Could not resend mentor verification email:", error);
      const rateLimited = error?.code?.includes("too-many-requests");
      if (rateLimited) setResendCooldown(60);
      setErrorMessage(
        rateLimited
          ? "Too many requests. Please wait a few minutes before trying again."
          : error?.code?.includes("network-request-failed")
            ? "Unable to connect. Check your internet connection and try again."
            : "We could not resend the verification email. Please try again.",
      );
    } finally {
      setResendingVerification(false);
    }
  }

  async function checkStatus() {
    setChecking(true);
    setErrorMessage("");
    try {
      const latest = await refreshCurrentUser();
      if (latest?.role === "MENTOR" && latest.status === "APPROVED" && latest.emailVerified) {
        navigate("/mentor/queue", { replace: true });
      }
    } catch (error) {
      console.error("Could not refresh mentor application status:", error);
      setErrorMessage("We could not refresh your status. Check your connection and try again.");
    } finally {
      setChecking(false);
    }
  }

  async function handleResubmit(event) {
    event.preventDefault();
    if (resubmitting) return;
    setResubmitting(true);
    setErrorMessage("");
    try {
      await resubmitMentorApplication(auth.currentUser, applicationDetails);
      await refreshCurrentUser();
    } catch (error) {
      console.error("Could not resubmit mentor application:", error);
      setErrorMessage(error.message || "We could not resubmit your request. Please try again.");
    } finally {
      setResubmitting(false);
    }
  }

  async function handleLogout() {
    setLoggingOut(true);
    setErrorMessage("");
    try {
      await signOut(auth);
      await setCurrentUser(null);
      navigate("/login", { replace: true });
    } catch (error) {
      console.error("Could not sign out mentor account:", error);
      setErrorMessage("We could not log you out. Please try again.");
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <main className="mentor-auth-page">
      <div className="mentor-auth-layout mentor-status-layout">
        <MentorBrandPanel />
        <section className="mentor-form-card mentor-status-card" aria-labelledby="mentor-status-title">
          <div className="mentor-mobile-logo">
            <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" />
            <span>TalentForge</span>
          </div>
          <p className="mentor-eyebrow">FACULTY MENTOR ACCESS</p>
          <span className={`mentor-status-badge ${status === "REJECTED" ? "is-rejected" : ""}`}>
            <span aria-hidden="true" />
            {statusLabel}
          </span>
          <h1 id="mentor-status-title">
            {needsEmailVerification
              ? "Verify your institutional email"
              : status === "REJECTED"
                ? "Your request needs review"
                : "Your request is under review"}
          </h1>
          <p className="mentor-status-description">
            {needsEmailVerification
              ? "Open the verification email from Firebase, then check your status here. Mentor features remain locked until your email is verified and an administrator approves your request."
              : status === "REJECTED"
                ? "Your request was not approved. Review the reason below, update your faculty details, and resubmit for review."
                : "An administrator will review your institutional details. You can check again later; pending accounts cannot access mentor or student workspaces."}
          </p>
          {location.state?.inviteNotice && (
            <p className="workspace-notice" role="status">
              Your faculty invitation was accepted. Verify your institutional email, then check status to unlock the workspace.
            </p>
          )}

          <dl className="mentor-account-details">
            <div>
              <dt>Submitted institutional email</dt>
              <dd>{currentUser?.email || "Unavailable"}</dd>
            </div>
            <div>
              <dt>Institution</dt>
              <dd>{currentUser?.institutionName || currentUser?.tenantDomain || "Pending verification"}</dd>
            </div>
            <div>
              <dt>Application status</dt>
              <dd>{status}</dd>
            </div>
            {status === "REJECTED" && currentUser?.rejectionReason && (
              <div>
                <dt>Administrator feedback</dt>
                <dd>{currentUser.rejectionReason}</dd>
              </div>
            )}
          </dl>

          {errorMessage && <p className="mentor-form-error" role="alert">{errorMessage}</p>}
          {verificationMessage && <p className="workspace-notice" role="status">{verificationMessage}</p>}

          {status === "REJECTED" && currentUser?.emailVerified && (
            <form className="mentor-resubmit-form" onSubmit={handleResubmit}>
              <h2>Update your request</h2>
              {[
                ["fullName", "Full name"],
                ["institutionName", "Institution"],
                ["department", "Department"],
                ["designation", "Designation"],
                ["verificationReference", "Employee ID / Faculty profile"],
              ].map(([field, label]) => (
                <label key={field}>
                  {label}
                  <input
                    value={applicationDetails[field] || ""}
                    onChange={(event) => setApplicationDetails((current) => ({ ...current, [field]: event.target.value }))}
                    required
                  />
                </label>
              ))}
              <label>
                Mentoring focus (optional)
                <textarea
                  maxLength={300}
                  value={applicationDetails.mentoringFocus || ""}
                  onChange={(event) => setApplicationDetails((current) => ({ ...current, mentoringFocus: event.target.value }))}
                />
              </label>
              <button type="submit" className="mentor-primary-button" disabled={resubmitting}>
                {resubmitting ? "Resubmitting..." : "Resubmit request"}
              </button>
            </form>
          )}

          <div className="mentor-status-actions">
            {needsEmailVerification && (
              <button
                type="button"
                className="mentor-secondary-button"
                onClick={resendVerificationEmail}
                disabled={resendingVerification || checking || loggingOut || resendCooldown > 0}
              >
                {resendingVerification
                  ? "Sending..."
                  : resendCooldown > 0
                    ? `Resend verification in ${resendCooldown}s`
                    : "Resend verification email"}
              </button>
            )}
            <button type="button" className="mentor-primary-button" onClick={checkStatus} disabled={checking || loggingOut}>
              {checking && <span className="mentor-spinner" aria-hidden="true" />}
              {checking ? "Checking..." : "Check status"}
            </button>
            <button type="button" className="mentor-secondary-button" onClick={handleLogout} disabled={checking || loggingOut}>
              {loggingOut ? "Logging out..." : "Log out"}
            </button>
          </div>
        </section>
      </div>
    </main>
  );
}

export default MentorPending;
