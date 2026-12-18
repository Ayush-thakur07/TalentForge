import { useEffect, useMemo, useRef, useState } from "react";
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  OAuthProvider,
  sendEmailVerification,
  signInWithPopup,
  signOut,
} from "firebase/auth";
import { Link, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { auth } from "../../../../config/firebase";
import { useUser } from "../../../../context/UserContext";
import { useTheme } from "../../../../context/useTheme";
import {
  getEmailDomain,
  isInstitutionalEmail,
  normalizeInstitutionalEmail,
  submitMentorApplication,
  suggestInstitutionName,
} from "../../../../services/accountService";
import MentorBrandPanel from "./MentorBrandPanel";
import "./MentorAuth.css";

const initialDetails = {
  fullName: "",
  email: "",
  password: "",
  confirmPassword: "",
  institutionName: "",
  department: "",
  designation: "",
  verificationReference: "",
  mentoringFocus: "",
};

const departments = [
  "CSE",
  "IT",
  "ECE",
  "Mechanical",
  "Civil",
  "Data Science & AI",
  "Other",
];

const designations = [
  "Assistant Professor",
  "Associate Professor",
  "Professor",
  "HOD / Dean",
  "Lab Instructor / TA",
  "Industry Mentor",
];

function getApplicationError(error, t) {
  if (error?.code === "auth/email-already-in-use") {
    return t(
      "mentor.accountMayExist",
      "This email may already have an account. Log in using that account, then submit a mentor request.",
    );
  }
  if (error?.code === "auth/popup-closed-by-user") {
    return t("mentor.ssoCancelled", "Sign-in was cancelled. You can try again.");
  }
  if (error?.code === "auth/popup-blocked") {
    return t("mentor.ssoBlocked", "Your browser blocked the sign-in window. Allow pop-ups and try again.");
  }
  if (error?.code === "auth/account-exists-with-different-credential") {
    return t(
      "mentor.providerConflict",
      "This email already uses another sign-in method. Log in with that method before requesting mentor access.",
    );
  }
  if (error?.code === "auth/too-many-requests") {
    return t("mentor.rateLimited", "Too many attempts. Please wait a few minutes before trying again.");
  }
  if (error?.code === "auth/network-request-failed") {
    return t("mentor.networkError", "Connection failed. Check your internet and try again.");
  }
  if (error?.code === "permission-denied" || error?.code === "firestore/permission-denied") {
    return t(
      "mentor.rulesError",
      "TalentForge could not save this request. The Firebase account rules may need to be deployed.",
    );
  }
  return t("mentor.submitError", "We could not submit this request. Please review the details and try again.");
}

function MentorApply() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { setCurrentUser } = useUser();
  const { theme, toggleTheme } = useTheme();
  const [details, setDetails] = useState(initialDetails);
  const [emailError, setEmailError] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [institutionEdited, setInstitutionEdited] = useState(false);
  const isSubmitting = useRef(false);
  const pageTitle = t("mentor.pageTitle", "Faculty mentor access | TalentForge");
  const googleProvider = useMemo(() => new GoogleAuthProvider(), []);
  const microsoftProvider = useMemo(() => new OAuthProvider("microsoft.com"), []);

  useEffect(() => {
    document.title = pageTitle;
  }, [pageTitle]);

  function updateField(event) {
    const { name, value } = event.target;
    setDetails((current) => {
      const next = { ...current, [name]: value };
      if (name === "email" && !institutionEdited) {
        next.institutionName = suggestInstitutionName(value);
      }
      return next;
    });

    if (name === "email") {
      setEmailError("");
    }
    if (name === "password" || name === "confirmPassword") {
      setPasswordError("");
    }
    setErrorMessage("");
  }

  function validateDetails({ requirePassword }) {
    const email = normalizeInstitutionalEmail(details.email);
    if (!isInstitutionalEmail(email)) {
      setEmailError(t(
        "mentor.institutionalEmailError",
        "Please use your official college or university email address.",
      ));
      return false;
    }
    setEmailError("");

    if (!details.fullName.trim() || !details.institutionName.trim() ||
      !details.department || !details.designation || !details.verificationReference.trim()) {
      setErrorMessage(t("mentor.requiredFieldsError", "Complete all required fields before continuing."));
      return false;
    }

    if (requirePassword && !auth.currentUser) {
      if (details.password.length < 8) {
        setPasswordError(t("mentor.passwordLengthError", "Use a password with at least 8 characters."));
        return false;
      }
      if (details.password !== details.confirmPassword) {
        setPasswordError(t("auth.errorPasswordsMismatch", "Passwords do not match."));
        return false;
      }
    }
    return true;
  }

  async function finishApplication(user) {
    const authenticatedEmail = normalizeInstitutionalEmail(user.email);
    const formEmail = normalizeInstitutionalEmail(details.email);
    if (!authenticatedEmail || authenticatedEmail !== formEmail) {
      setEmailError(t(
        "mentor.sessionEmailMismatch",
        "The signed-in account does not match this institutional email. Log out and try the correct account.",
      ));
      await signOut(auth);
      await setCurrentUser(null);
      return false;
    }
    if (!isInstitutionalEmail(authenticatedEmail)) {
      setEmailError(t(
        "mentor.institutionalEmailError",
        "Please use your official college or university email address.",
      ));
      await signOut(auth);
      await setCurrentUser(null);
      return false;
    }

    if (!user.emailVerified) {
      await sendEmailVerification(user);
    }

    const applicationDetails = {
      fullName: details.fullName,
      email: details.email,
      institutionName: details.institutionName,
      department: details.department,
      designation: details.designation,
      verificationReference: details.verificationReference,
      mentoringFocus: details.mentoringFocus,
    };
    await submitMentorApplication(user, applicationDetails);
    await setCurrentUser(user);
    navigate("/mentor/pending", { replace: true });
    return true;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setErrorMessage("");
    if (isSubmitting.current || !validateDetails({ requirePassword: true })) return;

    isSubmitting.current = true;
    setLoading(true);
    try {
      let user = auth.currentUser;
      if (user) {
        if (normalizeInstitutionalEmail(user.email) !== normalizeInstitutionalEmail(details.email)) {
          setEmailError(t(
            "mentor.sessionEmailMismatch",
            "The signed-in account does not match this institutional email. Log out and try the correct account.",
          ));
          return;
        }
      } else {
        const credential = await createUserWithEmailAndPassword(
          auth,
          normalizeInstitutionalEmail(details.email),
          details.password,
        );
        user = credential.user;
      }
      await finishApplication(user);
    } catch (error) {
      setErrorMessage(getApplicationError(error, t));
    } finally {
      isSubmitting.current = false;
      setLoading(false);
    }
  }

  async function handleProviderSignIn(provider) {
    setErrorMessage("");
    if (isSubmitting.current || !validateDetails({ requirePassword: false })) return;

    isSubmitting.current = true;
    setLoading(true);
    try {
      const credential = await signInWithPopup(auth, provider);
      await finishApplication(credential.user);
    } catch (error) {
      setErrorMessage(getApplicationError(error, t));
    } finally {
      isSubmitting.current = false;
      setLoading(false);
    }
  }

  return (
    <main className="mentor-auth-page" data-theme={theme}>
      <div className="mentor-auth-layout">
        <MentorBrandPanel />
        <section className="mentor-form-card" aria-labelledby="mentor-form-title">
          <button
            type="button"
            className="mentor-theme-toggle"
            onClick={toggleTheme}
            aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
            aria-pressed={theme === "light"}
          >
            <i className={`bi ${theme === "dark" ? "bi-sun" : "bi-moon-stars"}`} aria-hidden="true" />
            <span>{theme === "dark" ? "Light" : "Dark"}</span>
          </button>
          <div className="mentor-mobile-logo">
            <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" />
            <span>TalentForge</span>
          </div>
          <header className="mentor-form-header">
            <p className="mentor-eyebrow">FACULTY ACCESS</p>
            <h2 id="mentor-form-title">Request mentor access</h2>
            <p>Verify your institutional identity to apply as a faculty mentor.</p>
          </header>

          {errorMessage && <div className="mentor-form-error" role="alert">{errorMessage}</div>}

          <form onSubmit={handleSubmit} noValidate>
            <fieldset disabled={loading}>
              <div className="mentor-field-grid">
                <div className="mentor-field mentor-field-full">
                  <label htmlFor="mentor-full-name">Full Name <span aria-hidden="true">*</span></label>
                  <input
                    id="mentor-full-name"
                    name="fullName"
                    autoComplete="name"
                    value={details.fullName}
                    onChange={updateField}
                    required
                  />
                </div>

                <div className="mentor-field mentor-field-full">
                  <label htmlFor="mentor-institutional-email">Official Institutional Email <span aria-hidden="true">*</span></label>
                  <input
                    id="mentor-institutional-email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    value={details.email}
                    aria-invalid={Boolean(emailError)}
                    aria-describedby={emailError ? "mentor-email-error" : "mentor-email-help"}
                    onChange={updateField}
                    onBlur={() => {
                      const email = normalizeInstitutionalEmail(details.email);
                      setDetails((current) => ({ ...current, email }));
                      setEmailError(email && !isInstitutionalEmail(email)
                        ? t("mentor.institutionalEmailError", "Please use your official college or university email address.")
                        : "");
                    }}
                    required
                  />
                  <small id={emailError ? "mentor-email-error" : "mentor-email-help"} className={emailError ? "mentor-inline-error" : ""}>
                    {emailError || "Personal email services cannot be used for mentor verification."}
                  </small>
                </div>

                {!auth.currentUser && (
                  <>
                    <div className="mentor-field">
                      <label htmlFor="mentor-password">Password <span aria-hidden="true">*</span></label>
                      <div className="mentor-password-wrap">
                        <input
                          id="mentor-password"
                          name="password"
                          type={showPassword ? "text" : "password"}
                          autoComplete="new-password"
                          value={details.password}
                          onChange={updateField}
                          aria-invalid={Boolean(passwordError)}
                          aria-describedby={passwordError ? "mentor-password-error" : undefined}
                        />
                        <button
                          type="button"
                          className="mentor-password-toggle"
                          aria-label={showPassword ? "Hide password" : "Show password"}
                          onClick={() => setShowPassword((visible) => !visible)}
                        >
                          <i className={`bi ${showPassword ? "bi-eye-slash" : "bi-eye"}`} aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                    <div className="mentor-field">
                      <label htmlFor="mentor-confirm-password">Confirm Password <span aria-hidden="true">*</span></label>
                      <div className="mentor-password-wrap">
                        <input
                          id="mentor-confirm-password"
                          name="confirmPassword"
                          type={showConfirmPassword ? "text" : "password"}
                          autoComplete="new-password"
                          value={details.confirmPassword}
                          onChange={updateField}
                          aria-invalid={Boolean(passwordError)}
                          aria-describedby={passwordError ? "mentor-password-error" : undefined}
                        />
                        <button
                          type="button"
                          className="mentor-password-toggle"
                          aria-label={showConfirmPassword ? "Hide confirm password" : "Show confirm password"}
                          onClick={() => setShowConfirmPassword((visible) => !visible)}
                        >
                          <i className={`bi ${showConfirmPassword ? "bi-eye-slash" : "bi-eye"}`} aria-hidden="true" />
                        </button>
                      </div>
                      {passwordError && <small id="mentor-password-error" className="mentor-inline-error">{passwordError}</small>}
                    </div>
                  </>
                )}

                <div className="mentor-field mentor-field-full">
                  <label htmlFor="mentor-institution">Institution / University Name <span aria-hidden="true">*</span></label>
                  <input
                    id="mentor-institution"
                    name="institutionName"
                    value={details.institutionName}
                    onChange={(event) => {
                      setInstitutionEdited(true);
                      updateField(event);
                    }}
                    required
                  />
                  <small>Suggested from {getEmailDomain(details.email) || "your email"}; confirm or edit the institution name.</small>
                </div>

                <div className="mentor-field">
                  <label htmlFor="mentor-department">Department <span aria-hidden="true">*</span></label>
                  <select id="mentor-department" name="department" value={details.department} onChange={updateField} required>
                    <option value="">Select department</option>
                    {departments.map((department) => <option key={department} value={department}>{department}</option>)}
                  </select>
                </div>

                <div className="mentor-field">
                  <label htmlFor="mentor-designation">Designation <span aria-hidden="true">*</span></label>
                  <select id="mentor-designation" name="designation" value={details.designation} onChange={updateField} required>
                    <option value="">Select designation</option>
                    {designations.map((designation) => <option key={designation} value={designation}>{designation}</option>)}
                  </select>
                </div>

                <div className="mentor-field mentor-field-full">
                  <label htmlFor="mentor-verification-reference">Faculty Employee ID or Official Faculty Profile / LinkedIn URL <span aria-hidden="true">*</span></label>
                  <input
                    id="mentor-verification-reference"
                    name="verificationReference"
                    value={details.verificationReference}
                    onChange={updateField}
                    required
                  />
                  <small>Used only for manual administrator verification.</small>
                </div>

                <div className="mentor-field mentor-field-full">
                  <label htmlFor="mentor-focus">Mentoring Focus / Subjects <span>(optional)</span></label>
                  <textarea
                    id="mentor-focus"
                    name="mentoringFocus"
                    rows="3"
                    maxLength="300"
                    value={details.mentoringFocus}
                    onChange={updateField}
                  />
                  <small>{details.mentoringFocus.length}/300 characters</small>
                </div>
              </div>
            </fieldset>

            <button type="submit" className="mentor-primary-button" disabled={loading}>
              {loading ? <><span className="mentor-spinner" aria-hidden="true" /> Submitting request...</> : "Submit Mentor Request"}
            </button>

            {!auth.currentUser && (
              <>
                <div className="mentor-divider"><span>or continue with institutional SSO</span></div>
                <div className="mentor-sso-row">
                  <button
                    type="button"
                    className="mentor-secondary-button"
                    disabled={loading}
                    onClick={() => handleProviderSignIn(googleProvider)}
                  >
                    <i className="bi bi-google" aria-hidden="true" />
                    Google
                  </button>
                  <button
                    type="button"
                    className="mentor-secondary-button"
                    disabled={loading}
                    onClick={() => handleProviderSignIn(microsoftProvider)}
                  >
                    <i className="bi bi-microsoft" aria-hidden="true" />
                    Microsoft
                  </button>
                </div>
              </>
            )}
          </form>

          <p className="mentor-login-link">
            Already have an account? <Link to="/login">Log in</Link>
          </p>
        </section>
      </div>
    </main>
  );
}

export default MentorApply;
