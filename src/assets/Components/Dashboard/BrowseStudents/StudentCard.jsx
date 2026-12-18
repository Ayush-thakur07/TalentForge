import { useNavigate } from "react-router-dom";
import { useUser } from "../../../../context/UserContext";
import { useTranslation } from "react-i18next";
import "./BrowseStudents.css";

function getMatchColor(score) {
    if (score >= 90) return { background: "#dcfce7", color: "#166534" };
    if (score >= 80) return { background: "#dbeafe", color: "#1e40af" };
    if (score >= 70) return { background: "#fef3c7", color: "#92400e" };
    return { background: "#fee2e2", color: "#991b1b" };
}

function StudentCard({
    student,
    matchScore,
    connectionStatus = "none",
    connecting = false,
    onConnect,
}) {
    const navigate = useNavigate();
    const { t } = useTranslation();
    const { isPro } = useUser();
    const targetUid = student.uid || student.id;
    const handleOpenProfile = () => {
        if (targetUid) {
            navigate(`/profile/${encodeURIComponent(targetUid)}`);
        }
    };
    const isMentor = Boolean(student.isMentor || String(student.role || "").toUpperCase() === "MENTOR");
    const formattedScore = !isMentor && typeof matchScore === "number"
        ? t("students.profileMatch", { score: matchScore, defaultValue: `${matchScore}% Profile Match` })
        : null;
    const matchColor = formattedScore ? getMatchColor(matchScore) : null;

    const isConnected = connectionStatus === "connected";
    const isPendingOutgoing = connectionStatus === "pending_outgoing";
    const isPendingIncoming = connectionStatus === "pending_incoming";
    const isBusyOrDone = connecting || isConnected || isPendingOutgoing;

    const availabilityText = student.availability
        ? t(`students.availability.${student.availability}`, student.availability.replace(/_/g, " "))
        : "";

    const avatarSrc = student.avatar || `https://ui-avatars.com/api/?name=${encodeURIComponent(student.name || "Student")}&background=4f46e5&color=fff`;

    const connectTitle = isConnected
        ? t("students.connected", "Connected")
        : isPendingOutgoing
            ? t("students.connectionSent", "Connection Request Sent")
            : isPendingIncoming
                ? "Accept incoming connection request"
                : isPro
                    ? `${t("students.connect", "Connect")} (Unlimited Pro)`
                    : `${t("students.connect", "Connect")} (Free: 5/week)`;

    const connectIcon = isConnected
        ? "bi bi-check-lg"
        : isPendingOutgoing
            ? "bi bi-hourglass-split"
            : isPendingIncoming
                ? "bi bi-person-check"
                : "bi bi-person-plus";

    return (
        <div className="student-card">
            <div
                className="student-card-header"
                role="button"
                tabIndex={0}
                onClick={handleOpenProfile}
                onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        handleOpenProfile();
                    }
                }}
                style={{ cursor: "pointer" }}
            >
                <img
                    src={avatarSrc}
                    alt={student.name}
                    className="student-avatar"
                />
                <div className="student-header-info">
                    <div className="student-name-row">
                        <h3 className="student-name">{student.name}</h3>
                        {isMentor && (
                            <span
                                className="mentor-role-badge"
                                style={{
                                    background: "rgba(99, 102, 241, 0.14)",
                                    color: "#4f46e5",
                                    fontSize: "11px",
                                    fontWeight: 600,
                                    padding: "2px 8px",
                                    borderRadius: "999px",
                                }}
                            >
                                Mentor
                            </span>
                        )}
                        <span className="verified-badge">
                            <i className="bi bi-check-circle-fill"></i>
                        </span>
                    </div>
                    <p className="student-college">{student.college}</p>
                    <p className="student-major-year">
                        {student.major} • {student.year}
                    </p>
                </div>
                {formattedScore && matchColor && (
                    <span
                        className="match-badge"
                        style={{ background: matchColor.background, color: matchColor.color }}
                    >
                        {formattedScore}
                    </span>
                )}
            </div>

            <div className="student-card-body">
                <div className="student-section">
                    <span className={`availability-badge ${student.availability}`}>
                        {availabilityText}
                    </span>
                </div>

                <div className="student-section">
                    <div className="tags">
                        {(student.skills || []).map((skill) => (
                            <span key={skill} className="tag skill-tag">
                                {skill}
                            </span>
                        ))}
                    </div>
                </div>

                <div className="student-section">
                    <p className="interests-text">
                        <strong>{t("students.interests", "Interests:")}</strong> {(student.interests || []).join(", ")}
                    </p>
                </div>

                <div className="student-section">
                    <p className="looking-for">
                        <strong>{t("students.lookingFor", "Looking for:")}</strong> {student.lookingFor}
                    </p>
                </div>
            </div>

            <div className="student-card-footer">
                <button type="button" className="btn-outline" onClick={handleOpenProfile}>
                    {t("students.viewProfile", "View Profile")}
                </button>
                <button
                    className={`btn-icon ${isConnected || isPendingOutgoing ? "connected" : ""}`}
                    aria-label={connectTitle}
                    title={connectTitle}
                    disabled={isBusyOrDone}
                    onClick={() => onConnect?.(student)}
                >
                    <i className={connectIcon}></i>
                </button>
            </div>
        </div>
    );
}

export default StudentCard;
