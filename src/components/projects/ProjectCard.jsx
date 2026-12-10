import { useState } from "react";
import StageProgressBar from "./StageProgressBar";

function ProjectAvatar({ lead }) {
  const [imageFailed, setImageFailed] = useState(false);
  const name = lead?.name || "Unknown Lead";
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();

  if (!lead?.avatar || imageFailed) {
    return <span className="bop-avatar bop-avatar-fallback" aria-label={name}>{initials || "?"}</span>;
  }

  return (
    <img
      className="bop-avatar"
      src={lead.avatar}
      alt={name}
      onError={() => setImageFailed(true)}
    />
  );
}

export default function ProjectCard({
  project,
  lead,
  slots,
  featured = false,
  joinSent,
  joinLoading = false,
  onOpen,
  onJoin,
  onTechFilter
}) {
  // Cursor coordinates are local to the card, so the CSS radial glow follows the pointer precisely.
  const handleMouseMove = (event) => {
    const rect = event.currentTarget.getBoundingClientRect();
    event.currentTarget.style.setProperty("--mouse-x", `${event.clientX - rect.left}px`);
    event.currentTarget.style.setProperty("--mouse-y", `${event.clientY - rect.top}px`);
  };

  const filledSlots = Array.isArray(project.contributorIds) ? project.contributorIds.length : 0;
  const openSlots = Math.max(slots, 0);

  return (
    <article
      className={`bop-card ${featured ? "bop-card-featured" : ""}`}
      onMouseMove={handleMouseMove}
    >
      {featured && (
        <span className="bop-featured-badge">
          <i className="bi bi-stars" aria-hidden="true" /> Featured Active Build
        </span>
      )}

      <div className="bop-card-main">
        <div className="bop-card-top">
          <div>
            <h2>{project.title || "Untitled Project"}</h2>
            <p>#{project.id || "—"} • {project.category || "Uncategorized"}</p>
          </div>

          <div className="bop-slot-summary">
            <span className="bop-slots">
              {openSlots} {openSlots === 1 ? "Slot" : "Slots"} Open
            </span>
            <div className="bop-slot-pips" aria-label={`${openSlots} open collaborator slots`}>
              {Array.from({ length: filledSlots }).slice(0, 4).map((_, index) => (
                <span key={`filled-${index}`} className="bop-slot-pip filled" />
              ))}
              {Array.from({ length: openSlots }).slice(0, 4).map((_, index) => (
                <span key={`open-${index}`} className="bop-slot-pip open" />
              ))}
            </div>
          </div>
        </div>

        <div className="bop-lead">
          <span>Lead:</span>
          <ProjectAvatar lead={lead} />
          <strong>{lead?.name || "Unknown Lead"}</strong>
        </div>

        <div className="bop-badges">
          <span className="bop-domain-badge">{project.category || "Uncategorized"}</span>
          <StageProgressBar stage={project.stage} />
        </div>

        <p className={featured ? "bop-description featured-description" : "bop-description"}>
          {project.description || "No description available."}
        </p>

        <div className="bop-stack">
          {(Array.isArray(project.stack) ? project.stack : []).map((tech) => (
            <button type="button" key={tech} onClick={() => onTechFilter(tech)} title={`Filter by ${tech}`}>
              {tech}
            </button>
          ))}
        </div>
      </div>

      <div className="bop-card-actions">
        <button type="button" className="bop-btn-secondary" onClick={() => onOpen(project)}>
          View Details
        </button>
        <button
          type="button"
          className={joinSent ? "bop-btn-primary bop-btn-sent" : "bop-btn-primary"}
          onClick={() => onJoin(project)}
          disabled={joinSent || joinLoading}
        >
          {joinSent ? "Request Sent ✓" : joinLoading ? "Sending..." : "Request to Join"}
        </button>
      </div>
    </article>
  );
}
