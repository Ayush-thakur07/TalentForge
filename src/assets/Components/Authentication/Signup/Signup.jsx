import { useEffect } from "react";
import SignupBrandPanel from "./SignupBrand";
import SignupForm from "./SignupForm";
import { useSearchParams } from "react-router-dom";
import SignupRoleSwitch from "./SignupRoleSwitch";
import { useTranslation } from "react-i18next";
import { useTheme } from "../../../../context/useTheme";
import "./Signup.css";

function Signup() {
  const [searchParams] = useSearchParams();
  const { t } = useTranslation();
  const { theme, toggleTheme } = useTheme();
  const recruiterMode = searchParams.get("role") === "recruiter";

  useEffect(() => {
    document.title = t("auth.signupTitle", "Sign up | TalentForge");
    return () => {
      document.title = "TalentForge";
    };
  }, [t]);

  return (
    <div className="signup-page" data-theme={theme}>
      <SignupBrandPanel />
      <div className="signup-form-area">
        <div className="signup-theme-row">
          <button
            type="button"
            className="signup-theme-toggle"
            onClick={toggleTheme}
            aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
            aria-pressed={theme === "light"}
          >
            <i className={`bi ${theme === "dark" ? "bi-sun" : "bi-moon-stars"}`} aria-hidden="true" />
            <span>{theme === "dark" ? "Light" : "Dark"}</span>
          </button>
        </div>
        {recruiterMode ? (
          <section className="signup-form recruiter-signup-notice">
            <SignupRoleSwitch active="recruiter" />
            <h2>{t("auth.recruiterSignupTitle", "Recruiter access is under work")}</h2>
            <p>{t("auth.recruiterSignupUnavailable", "We're currently working on the recruiter experience. Recruiter signup and login are not available yet.")}</p>
          </section>
        ) : <SignupForm />}
      </div>
    </div>
  );
}

export default Signup;
