import { signOut } from "firebase/auth";
import { useNavigate } from "react-router-dom";
import { auth } from "../config/firebase";
import { useUser } from "../context/UserContext";
import "../assets/Components/Authentication/Signup/MentorAuth.css";

function RoleWorkspacePlaceholder({ title }) {
  const navigate = useNavigate();
  const { setCurrentUser } = useUser();

  async function handleLogout() {
    await signOut(auth);
    await setCurrentUser(null);
    navigate("/login", { replace: true });
  }

  return (
    <main className="mentor-auth-page">
      <section className="mentor-form-card mentor-status-card role-workspace-placeholder">
        <div className="mentor-mobile-logo">
          <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" />
          <span>TalentForge</span>
        </div>
        <p className="mentor-eyebrow">TALENTFORGE WORKSPACE</p>
        <h1>{title}</h1>
        <p className="mentor-status-description">
          Your account is recognized. This workspace is not available in the current release.
        </p>
        <button type="button" className="mentor-secondary-button" onClick={handleLogout}>
          Log out
        </button>
      </section>
    </main>
  );
}

export default RoleWorkspacePlaceholder;
