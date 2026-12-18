import { useEffect } from "react";
import SignupBrandPanel from "./SignupBrand";
import SignupForm from "./SignupForm";
import { Link, useSearchParams } from "react-router-dom";
import SignupRoleSwitch from "./SignupRoleSwitch";
import { useTranslation } from "react-i18next";
import "./Signup.css";

function Signup() {
  const [searchParams] = useSearchParams();
  const { t } = useTranslation();
  const recruiterMode = searchParams.get("role") === "recruiter";

  useEffect(() => {
    document.title = t("auth.signupTitle", "Sign up | TalentForge");
    return () => {
      document.title = "TalentForge";
    };
  }, [t]);

  return (
    <div className="signup-page">
      <SignupBrandPanel />
      <div className="signup-form-area">
        {recruiterMode ? (
          <section className="signup-form recruiter-signup-notice">
            <SignupRoleSwitch active="recruiter" />
            <h2>{t("auth.recruiterSignupTitle", "Recruiter access")}</h2>
            <p>{t("auth.recruiterSignupUnavailable", "Recruiter onboarding is not available yet. Existing recruiter accounts can use the unified login.")}</p>
            <p className="signup-login">
              <Link className="faculty-mentor-link" to="/login">
                {t("auth.alreadyHaveAccount", "Already have an account?")} {t("auth.logInLink", "Log in")}
              </Link>
            </p>
          </section>
        ) : <SignupForm />}
      </div>
    </div>
  );
}

export default Signup;
