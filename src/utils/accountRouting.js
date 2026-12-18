export function getRoleHomePath(user) {
  const role = String(user?.role || "").toUpperCase();
  const status = String(user?.status || "").toUpperCase();

  if (role === "STUDENT") return "/dashboard";
  if (role === "MENTOR") {
    return status === "APPROVED" && user?.emailVerified
      ? "/mentor/queue"
      : "/mentor/pending";
  }
  if (role === "ADMIN") return "/admin/mentors";
  if (role === "RECRUITER") return "/recruiter";
  return null;
}
