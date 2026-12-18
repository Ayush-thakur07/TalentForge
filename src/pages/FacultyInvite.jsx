import { useEffect, useState } from "react";
import {
  createUserWithEmailAndPassword,
  reload,
  sendEmailVerification,
} from "firebase/auth";
import { useNavigate, useParams } from "react-router-dom";
import { auth } from "../config/firebase";
import { useUser } from "../context/UserContext";
import {
  isInstitutionalEmail,
  loadAccountRecord,
  normalizeInstitutionalEmail,
  suggestInstitutionName,
} from "../services/accountService";
import { readFacultyInvite, redeemFacultyInvite } from "../services/adminMentorService";
import "../assets/Components/Authentication/Signup/MentorAuth.css";

function FacultyInvite() {
  const { token } = useParams();
  const navigate = useNavigate();
  const { setCurrentUser } = useUser();
  const [invite, setInvite] = useState(null);
  const [email, setEmail] = useState(auth.currentUser?.email || "");
  const [fullName, setFullName] = useState(auth.currentUser?.displayName || "");
  const [institutionName, setInstitutionName] = useState("");
  const [department, setDepartment] = useState("");
  const [designation, setDesignation] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [loadingInvite, setLoadingInvite] = useState(true);
  const [verificationSent, setVerificationSent] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    readFacultyInvite(token)
      .then((result) => {
        if (!active) return;
        setInvite(result);
        setEmail(result?.recipientEmail || auth.currentUser?.email || "");
        setInstitutionName(suggestInstitutionName(result?.recipientEmail || auth.currentUser?.email || ""));
      })
      .catch((loadError) => {
        console.error("Could not validate faculty invite:", loadError);
        if (active) setError("This invitation could not be validated. Check the link and try again.");
      })
      .finally(() => {
        if (active) setLoadingInvite(false);
      });
    return () => { active = false; };
  }, [token]);

  async function handleSubmit(event) {
    event.preventDefault();
    if (busy) return;
    setError("");
    const cleanEmail = normalizeInstitutionalEmail(email);
    if (!isInstitutionalEmail(cleanEmail)) {
      setError("Use your official college or university email address.");
      return;
    }
    if (cleanEmail !== invite?.recipientEmail) {
      setError("This invitation is intended for a different institutional email.");
      return;
    }
    if (!fullName.trim() || !institutionName.trim() || !department.trim() || !designation.trim()) {
      setError("Complete all faculty details before continuing.");
      return;
    }
    if (!auth.currentUser && password.length < 8) {
      setError("Use a password with at least 8 characters.");
      return;
    }

    setBusy(true);
    try {
      let user = auth.currentUser;
      if (user && normalizeInstitutionalEmail(user.email) !== cleanEmail) {
        throw new Error("The signed-in email must match the invited institutional email.");
      }
      if (!user) {
        user = (await createUserWithEmailAndPassword(auth, cleanEmail, password)).user;
      }
      if (normalizeInstitutionalEmail(user.email) !== cleanEmail) {
        throw new Error("The authenticated email does not match the invited email.");
      }
      const existingAccount = await loadAccountRecord(user);
      if (existingAccount) {
        throw new Error("This TalentForge account already has an assigned role.");
      }
      await reload(user);
      if (!user.emailVerified) {
        if (!verificationSent) await sendEmailVerification(user);
        setVerificationSent(true);
        return;
      }
      await user.getIdToken(true);
      await redeemFacultyInvite(user, invite, {
        fullName,
        institutionName,
        department,
        designation,
      });
      await setCurrentUser(user);
      if (user.emailVerified) {
        navigate("/mentor/queue", { replace: true });
      } else {
        navigate("/mentor/pending", { replace: true, state: { inviteNotice: true } });
      }
    } catch (submitError) {
      console.error("Could not redeem faculty invite:", submitError);
      setError(submitError.message || "The invitation could not be redeemed. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mentor-auth-page">
      <div className="mentor-auth-layout mentor-invite-layout">
        <section className="mentor-form-card mentor-invite-card" aria-labelledby="invite-title">
          <div className="mentor-mobile-logo">
            <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" />
            <span>TalentForge</span>
          </div>
          <p className="mentor-eyebrow">FACULTY INVITATION</p>
          <h1 id="invite-title">Join as an approved mentor</h1>
          <p className="mentor-status-description">
            This single-use invitation is bound to the invited institutional email and grants mentor approval after verification.
          </p>
          {loadingInvite ? (
            <p role="status">Validating invitation...</p>
          ) : !invite ? (
            <p className="mentor-form-error" role="alert">{error || "This invitation has expired or has already been used."}</p>
          ) : (
            <form onSubmit={handleSubmit}>
              {error && <p className="mentor-form-error" role="alert">{error}</p>}
              {verificationSent && (
                <p className="workspace-notice" role="status">
                  Verify your email using the message we sent, then return here and continue.
                </p>
              )}
              <div className="mentor-field-grid">
                <div className="mentor-field mentor-field-full">
                  <label htmlFor="invite-name">Full name</label>
                  <input id="invite-name" autoComplete="name" value={fullName} onChange={(event) => setFullName(event.target.value)} required />
                </div>
                <div className="mentor-field mentor-field-full">
                  <label htmlFor="invite-email">Official institutional email</label>
                  <input id="invite-email" type="email" autoComplete="email" value={email} disabled={Boolean(auth.currentUser) || Boolean(invite?.recipientEmail)} onChange={(event) => {
                    setEmail(event.target.value);
                    if (!institutionName) setInstitutionName(suggestInstitutionName(event.target.value));
                  }} disabled={Boolean(auth.currentUser)} required />
                </div>
                {!auth.currentUser && (
                  <div className="mentor-field mentor-field-full">
                    <label htmlFor="invite-password">Create password</label>
                    <input id="invite-password" type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} minLength={8} required />
                  </div>
                )}
                <div className="mentor-field mentor-field-full">
                  <label htmlFor="invite-institution">Institution</label>
                  <input id="invite-institution" value={institutionName} onChange={(event) => setInstitutionName(event.target.value)} required />
                </div>
                <div className="mentor-field">
                  <label htmlFor="invite-department">Department</label>
                  <input id="invite-department" value={department} onChange={(event) => setDepartment(event.target.value)} required />
                </div>
                <div className="mentor-field">
                  <label htmlFor="invite-designation">Designation</label>
                  <input id="invite-designation" value={designation} onChange={(event) => setDesignation(event.target.value)} required />
                </div>
              </div>
              <button type="submit" className="mentor-primary-button" disabled={busy}>
                {busy ? "Accepting invitation..." : verificationSent ? "I've verified — continue" : "Accept invitation"}
              </button>
            </form>
          )}
        </section>
      </div>
    </main>
  );
}

export default FacultyInvite;
