import { Navigate, useLocation } from "react-router-dom";
import { useUser } from "../context/UserContext";
import { getRoleHomePath } from "../utils/accountRouting";

function ProtectedRoute({ children, allowedRoles = ["STUDENT"], requiredStatus = "ACTIVE" }) {
  const { currentUser, loading } = useUser();
  const location = useLocation();

  if (loading) {
    return (
      <div className="auth-route-loading" role="status">
        Loading your TalentForge account...
      </div>
    );
  }

  if (!currentUser) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  const role = String(currentUser.role || "").toUpperCase();
  const status = String(currentUser.status || "").toUpperCase();
  const isMentorPendingPage = location.pathname === "/mentor/pending";
  const unavailableStatuses = ["SUSPENDED", "DISABLED", "UNVERIFIED_EMAIL"];

  if (!role || !status || unavailableStatuses.includes(status)) {
    return <Navigate to="/account/unavailable" replace />;
  }

  if (role === "STUDENT" && status !== "ACTIVE") {
    return <Navigate to="/account/unavailable" replace />;
  }

  if (role === "MENTOR") {
    if (!["PENDING_APPROVAL", "REJECTED", "APPROVED"].includes(status)) {
      return <Navigate to="/account/unavailable" replace />;
    }
    if (!currentUser.emailVerified || status !== "APPROVED") {
      if (!isMentorPendingPage) {
        return <Navigate to="/mentor/pending" replace />;
      }
    } else if (isMentorPendingPage) {
      return <Navigate to="/mentor/queue" replace />;
    }
  }

  if (!currentUser.emailVerified && !(role === "MENTOR" && isMentorPendingPage)) {
    return <Navigate to="/login" replace />;
  }

  if (!allowedRoles.includes(role)) {
    const home = getRoleHomePath(currentUser);
    return home && home !== location.pathname
      ? <Navigate to={home} replace />
      : <Navigate to="/account/unavailable" replace />;
  }

  if (requiredStatus && status !== requiredStatus) {
    const home = getRoleHomePath(currentUser);
    return home && home !== location.pathname
      ? <Navigate to={home} replace />
      : <Navigate to="/account/unavailable" replace />;
  }

  return children;
}

export default ProtectedRoute;
