import { useEffect, useState } from "react";
import StageProgressBar from "./StageProgressBar";

function DrawerAvatar({ lead }) {
  const [failed, setFailed] = useState(false);
  const name = lead?.name || "Unknown Lead";
  const initials = name.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();

  return lead?.avatar && !failed
    ? <img src={lead.avatar} alt={name} onError={() => setFailed(true)} />
    : <span>{initials || "?"}</span>;
}

export default function ProjectDetailDrawer({
  project,
  lead,
  slots,
  joinSent,
  joinLoading = false,
  onClose,
  onJoin
}) {
  const [note, setNote] = useState("");

  useEffect(() => {
    if (!project) return undefined;

    const handleEscape = (event) => {
      if (event.key === "Escape") onClose();
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", handleEscape);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleEscape);
    };
  }, [project, onClose]);

  if (!project) return null;

  const openRoles = Array.isArray(project.openRoles) ? project.openRoles : [];

  const submitRequest = (event) => {
    event.preventDefault();
    if (!joinSent && !joinLoading) onJoin(project, note.trim());
  };

  return (
    <div className="bop-drawer-backdrop" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <aside className="bop-drawer" role="dialog" aria-modal="true" aria-labelledby="bop-drawer-title">
        <header className="bop-drawer-header">
          <div>
            <span>PROJECT DOSSIER · #{project.id}</span>
            <h2 id="bop-drawer-title">{project.title}</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Close project details">×</button>
        </header>

        <div className="bop-drawer-body">
          <div className="bop-drawer-meta">
            <span className="bop-domain-badge">{project.category || "Uncategorized"}</span>
            <span className="bop-slots">{slots} {slots === 1 ? "Slot" : "Slots"} Open</span>
          </div>

          <section className="bop-drawer-lead">
            <div className="bop-drawer-avatar"><DrawerAvatar lead={lead} /></div>
            <div>
              <span>Project lead</span>
              <strong>{lead?.name || "Unknown Lead"}</strong>
              <small>{lead?.college || "TalentForge Builder"}</small>
            </div>
          </section>

          <section>
            <h3>Development stage</h3>
            <StageProgressBar stage={project.stage} />
          </section>

          <section>
            <h3>About the project</h3>
            <p>{project.description || "No description available."}</p>
          </section>

          <section>
            <h3>Tech stack</h3>
            <div className="bop-stack bop-drawer-stack">
              {(Array.isArray(project.stack) ? project.stack : []).map((tech) => (
                <span key={tech}>{tech}</span>
              ))}
            </div>
          </section>

          <section>
            <h3>Open collaborator roles</h3>
            {openRoles.length ? openRoles.map((role, index) => (
              <div className="bop-role-row" key={`${role.role}-${index}`}>
                <span>{role.role || "Collaborator"}</span>
                <small>{role.skill || role.description || "Open role"}</small>
              </div>
            )) : (
              <p className="bop-no-roles">No open roles listed.</p>
            )}
          </section>
        </div>

        <form className="bop-drawer-form" onSubmit={submitRequest}>
          <label htmlFor="bop-collaboration-note">Send Collaboration Note</label>
          <textarea
            id="bop-collaboration-note"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="Tell the lead why you'd like to collaborate..."
            disabled={joinSent || joinLoading}
          />
          <button
            type="submit"
            className={joinSent ? "bop-btn-sent" : ""}
            disabled={joinSent || joinLoading}
          >
            {joinSent ? "Request Sent ✓" : joinLoading ? "Sending..." : "Send Collaboration Note & Request to Join"}
          </button>
        </form>
      </aside>
    </div>
  );
}
