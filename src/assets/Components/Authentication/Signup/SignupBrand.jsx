import "./SignupBrand.css";
import { useTranslation } from "react-i18next";

function SignupBrand() {
    const { t } = useTranslation();

    return (
        <aside className="signup-brand-panel">
            <div className="signup-brand-logo">
                <img
                    src={`${import.meta.env.BASE_URL}favicon.svg`}
                    alt="TalentForge logo"
                />
                <span>TalentForge</span>
            </div>

            <div className="signup-brand-copy">
                <p className="mentor-eyebrow">BUILD · VERIFY · GROW</p>
                <h1>{t("auth.signupBrandTitle", "Turn your work into proof.")}</h1>
                <p>{t("auth.signupBrandSubtitle", "Students build real projects. Faculty mentors verify the work. Recruiters discover skills with evidence.")}</p>
            </div>

            <div className="signup-brand-evidence">
                <div className="signup-evidence-topline">
                    <span><i className="bi bi-patch-check-fill" aria-hidden="true" /> Verified Proof Dossier</span>
                    <b>VIVA PASSED</b>
                </div>
                <h2>Distributed Queue Engine</h2>
                <div className="signup-evidence-tags"><span>React</span><span>MySQL</span><span>Backend</span></div>
                <div className="signup-evidence-meter"><span>GitHub contribution split</span><b>48 commits</b></div>
                <div className="signup-evidence-track"><span /></div>
                <div className="signup-evidence-footer">Mentor verified <span>·</span> Repository evidence <span>·</span> Team project</div>
            </div>
            <p className="signup-brand-footnote"><i className="bi bi-shield-check" aria-hidden="true" /> Your role and access are verified from your TalentForge account record.</p>
        </aside>
    );
}

export default SignupBrand;
