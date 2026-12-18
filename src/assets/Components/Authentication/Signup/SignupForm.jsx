import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  signOut,
} from "firebase/auth";
import { auth } from "../../../../config/firebase";
import "./Signup.css";
import { useUser } from "../../../../context/UserContext";
import { useTranslation } from "react-i18next";
import SignupRoleSwitch from "./SignupRoleSwitch";
import { ensureLegacyStudentAccount } from "../../../../services/accountService";

function SignupForm() {
  const { t } = useTranslation();
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [emailError, setEmailError] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const { setCurrentUser } = useUser();

  const chitkaraEmailPattern = /^[a-z]+[0-9]{4}\.[a-z]+(23|24|25|26)@chitkara\.edu\.in$/;
  const signupNotice = t(
    "auth.signupNextStep",
    "If this address is eligible, check its inbox for next steps.",
  );

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");

    if (!email || !password || !confirmPassword) {
      setError(t("auth.errorAllFields", "All fields are required."));
      return;
    }
    const cleanEmail = email.trim().toLowerCase();
    if (!chitkaraEmailPattern.test(cleanEmail)) {
      setEmailError(
        t("auth.errorChitkaraEmail", "Please use your valid Chitkara University student email.")
      );
      return;
    }

    if (password !== confirmPassword) {
      setError(t("auth.errorPasswordsMismatch", "Passwords do not match."));
      return;
    }

    if (loading) return;

    let createdUser = null;
    let verificationSent = false;
    try {
      setLoading(true);

      const result = await createUserWithEmailAndPassword(
        auth,
        cleanEmail,
        password
      );
      createdUser = result.user;

      await ensureLegacyStudentAccount(createdUser);
      await sendEmailVerification(createdUser);
      verificationSent = true;

      setCurrentUser(null);
      await signOut(auth);

      navigate("/login", { replace: true, state: { message: signupNotice } });

    } catch (err) {
      if (createdUser) {
        setCurrentUser(null);
        try {
          await signOut(auth);
        } catch (signOutError) {
          console.error("Failed to clear unverified signup session:", signOutError);
        }
        if (verificationSent) {
          navigate("/login", { replace: true, state: { message: signupNotice } });
        } else {
          setError(t(
            "auth.errorAccountSetup",
            "We could not finish account setup. You can try logging in again.",
          ));
        }
        return;
      }

      const code = err?.code || "";
      if (code.includes("email-already-in-use")) {
        navigate("/login", { replace: true, state: { message: signupNotice } });
        return;
      } else if (code.includes("weak-password")) {
        setError(t("auth.errorWeakPassword", "Password is too weak. Use at least 6 characters."));
      } else {
        setError(t("auth.errorGeneral", "Unable to create the account. Please try again."));
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <form className="signup-form" onSubmit={handleSubmit}>
      <SignupRoleSwitch active="student" />
      <h2>{t("auth.createAccount", "Create Account")}</h2>
      <p>{t("auth.signupSubtitle", "Sign up to get started with TalentForge")}</p>

      {error && (
        <div id="signup-error" className="signup-error" role="alert">
          <i className="bi bi-exclamation-circle-fill"></i>
          <span>{error}</span>
        </div>
      )}

      <label htmlFor="signup-email">{t("auth.emailLabel", "Email Address")}</label>
      <input
        id="signup-email"
        name="email"
        type="email"
        autoComplete="email"
        placeholder={t("auth.emailPlaceholder", "Enter your college email")}
        value={email}
        onChange={(e) => {
          setEmail(e.target.value);
          setEmailError("");
          setError("");
        }}
        required
        pattern="[A-Za-z0-9._%+-]+@chitkara[.]edu[.]in"
        disabled={loading}
        aria-invalid={Boolean(emailError)}
        aria-describedby={emailError ? "signup-email-error" : undefined}
      />
      {emailError && (
        <div id="signup-email-error" className="signup-error" role="alert">
          <i className="bi bi-exclamation-circle-fill"></i>
          <span>{emailError}</span>
        </div>
      )}

      <div className="form-field">
        <label htmlFor="password">{t("auth.passwordLabel", "Password")}</label>
        <div className="password-input-wrapper">
          <i className="bi bi-lock password-lock"></i>
          <input
            id="password"
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete="new-password"
            placeholder={t("auth.createPasswordPlaceholder", "Create a password")}
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              setError("");
            }}
            required
            minLength={6}
            disabled={loading}
            aria-describedby={error ? "signup-error" : undefined}
          />
          <button
            type="button"
            className="password-eye"
            disabled={loading}
            onClick={() => setShowPassword(!showPassword)}
            aria-label={showPassword ? "Hide password" : "Show password"}
          >
            <i
              className={
                showPassword
                  ? "bi bi-eye-slash"
                  : "bi bi-eye"
              }
            ></i>
          </button>
        </div>
      </div>

      <div className="form-field">
        <label htmlFor="confirmPassword">{t("auth.confirmPasswordLabel", "Confirm Password")}</label>
        <div className="password-input-wrapper">
          <i className="bi bi-lock password-lock"></i>
          <input
            id="confirmPassword"
            name="confirmPassword"
            type={showConfirmPassword ? "text" : "password"}
            autoComplete="new-password"
            placeholder={t("auth.confirmPasswordPlaceholder", "Confirm your password")}
            value={confirmPassword}
            onChange={(e) => {
              setConfirmPassword(e.target.value);
              setError("");
            }}
            required
            minLength={6}
            disabled={loading}
            aria-describedby={error ? "signup-error" : undefined}
          />
          <button
            type="button"
            className="password-eye"
            disabled={loading}
            onClick={() =>
              setShowConfirmPassword(!showConfirmPassword)
            }
            aria-label={
              showConfirmPassword
                ? "Hide confirm password"
                : "Show confirm password"
            }
          >
            <i
              className={
                showConfirmPassword
                  ? "bi bi-eye-slash"
                  : "bi bi-eye"
              }
            ></i>
          </button>
        </div>
      </div>

      <button type="submit" disabled={loading}>
        {loading ? t("auth.creatingAccount", "Creating account...") : t("auth.signUpButton", "Sign Up")}
      </button>

      <p className="signup-login">
        {t("auth.alreadyHaveAccount", "Already have an account?")}{" "}
        <button type="button" disabled={loading} onClick={() => navigate("/login")}>
          {t("auth.logInLink", "Log in")}
        </button>
      </p>
    </form>
  );
}

export default SignupForm;
