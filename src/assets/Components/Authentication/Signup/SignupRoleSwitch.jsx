import { Link } from "react-router-dom";

function SignupRoleSwitch({ active = "student" }) {
  const options = [
    { key: "student", label: "Student", to: "/signup" },
    { key: "mentor", label: "Faculty Mentor", to: "/mentor/apply" },
    { key: "recruiter", label: "Recruiter", to: "/signup?role=recruiter" },
  ];

  return (
    <nav className="signup-role-switch" aria-label="Create an account as">
      {options.map((option) => (
        <Link
          key={option.key}
          to={option.to}
          className={active === option.key ? "is-active" : ""}
          aria-current={active === option.key ? "page" : undefined}
        >
          {option.label}
        </Link>
      ))}
    </nav>
  );
}

export default SignupRoleSwitch;
