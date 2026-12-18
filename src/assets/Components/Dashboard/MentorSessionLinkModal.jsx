import { useEffect, useState } from "react";
import {
  createUniqueSessionSlug,
  isSessionSlugUnique,
  sanitizeSessionSlug,
} from "../../../services/mentorPlanning";

const durationOptions = [15, 30, 45, 60];

function MentorSessionLinkModal({
  links,
  initialLink,
  mentorSlug,
  onClose,
  onSave,
}) {
  const [title, setTitle] = useState(initialLink?.title || "");
  const [durationMinutes, setDurationMinutes] = useState(initialLink?.durationMinutes || 15);
  const [mode, setMode] = useState(initialLink?.mode || "ONLINE");
  const [locationOrUrl, setLocationOrUrl] = useState(initialLink?.locationOrUrl || "");
  const [slug, setSlug] = useState(initialLink?.slug || "");
  const [slugTouched, setSlugTouched] = useState(Boolean(initialLink?.slug));
  const [visibility, setVisibility] = useState(initialLink?.visibility || "DISCOVER");
  const [enabled, setEnabled] = useState(initialLink?.enabled ?? true);
  const [formError, setFormError] = useState("");

  useEffect(() => {
    function closeOnEscape(event) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [onClose]);

  function changeTitle(value) {
    setTitle(value);
    if (!slugTouched) {
      setSlug(createUniqueSessionSlug(value, links, initialLink?.id));
    }
  }

  function changeSlug(value) {
    setSlugTouched(true);
    setSlug(sanitizeSessionSlug(value));
  }

  function handleSubmit(event) {
    event.preventDefault();
    const cleanTitle = title.trim();
    const cleanSlug = sanitizeSessionSlug(slug);
    if (!cleanTitle) {
      setFormError("Enter a title for this session link.");
      return;
    }
    if (!cleanSlug) {
      setFormError("Enter a URL slug using letters or numbers.");
      return;
    }
    if (!isSessionSlugUnique(cleanSlug, links, initialLink?.id)) {
      setFormError("That URL slug is already in use. Choose a unique slug.");
      return;
    }

    const saveError = onSave({
      id: initialLink?.id,
      source: initialLink?.source || "local",
      title: cleanTitle,
      durationMinutes,
      mode,
      locationOrUrl,
      slug: cleanSlug,
      visibility,
      enabled,
      mentorSlug,
    });
    if (saveError) setFormError(saveError);
  }

  const preview = new URL("/schedule", window.location.origin);
  preview.searchParams.set("mentor", mentorSlug);
  preview.searchParams.set("session", slug || "session");

  return (
    <div className="mentor-planning-modal-layer">
      <button
        type="button"
        className="mentor-planning-modal-backdrop"
        aria-label="Close session link dialog"
        onClick={onClose}
      />
      <section
        className="mentor-session-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="mentor-session-modal-title"
      >
        <form onSubmit={handleSubmit}>
          <header className="mentor-session-modal-header">
            <div>
              <p className="mentor-session-eyebrow">{initialLink ? "EDIT SESSION LINK" : "NEW SESSION LINK"}</p>
              <h2 id="mentor-session-modal-title">{initialLink ? "Edit session link" : "Create session link"}</h2>
            </div>
            <button type="button" className="mentor-planning-icon-button" onClick={onClose} aria-label="Close dialog">
              <i className="bi bi-x-lg" aria-hidden="true" />
            </button>
          </header>

          <div className="mentor-session-modal-body">
            <label className="mentor-planning-field" htmlFor="mentor-session-title">
              Title
              <input
                id="mentor-session-title"
                value={title}
                onChange={(event) => changeTitle(event.target.value)}
                maxLength={80}
                placeholder="15 min Unblock Chat"
                autoFocus
              />
            </label>

            <fieldset className="mentor-planning-fieldset">
              <legend>Duration</legend>
              <div className="mentor-planning-choice-row">
                {durationOptions.map((duration) => (
                  <button
                    key={duration}
                    type="button"
                    className={durationMinutes === duration ? "is-selected" : ""}
                    aria-pressed={durationMinutes === duration}
                    onClick={() => setDurationMinutes(duration)}
                  >
                    {duration} min
                  </button>
                ))}
              </div>
            </fieldset>

            <fieldset className="mentor-planning-fieldset">
              <legend>Mode</legend>
              <div className="mentor-planning-choice-row">
                <button
                  type="button"
                  className={mode === "IN_PERSON" ? "is-selected" : ""}
                  aria-pressed={mode === "IN_PERSON"}
                  onClick={() => setMode("IN_PERSON")}
                >
                  In-person / Lab
                </button>
                <button
                  type="button"
                  className={mode === "ONLINE" ? "is-selected" : ""}
                  aria-pressed={mode === "ONLINE"}
                  onClick={() => setMode("ONLINE")}
                >
                  Online
                </button>
              </div>
            </fieldset>

            <label className="mentor-planning-field" htmlFor="mentor-session-location">
              Location or meeting note <span>Optional</span>
              <input
                id="mentor-session-location"
                value={locationOrUrl}
                onChange={(event) => setLocationOrUrl(event.target.value)}
                maxLength={180}
                placeholder={mode === "IN_PERSON" ? "Lab 3" : "Meet link shared on booking"}
              />
            </label>

            <label className="mentor-planning-field" htmlFor="mentor-session-slug">
              URL slug
              <input
                id="mentor-session-slug"
                value={slug}
                onChange={(event) => changeSlug(event.target.value)}
                maxLength={60}
                placeholder="unblock-chat"
                autoCapitalize="none"
                spellCheck="false"
              />
              <small className="mentor-session-url-preview">
                {preview.origin}{preview.pathname}?mentor={mentorSlug}&amp;session={sanitizeSessionSlug(slug) || "session"}
              </small>
            </label>

            <fieldset className="mentor-planning-fieldset">
              <legend>Visibility</legend>
              <div className="mentor-planning-choice-row">
                <button
                  type="button"
                  className={visibility === "DISCOVER" ? "is-selected" : ""}
                  aria-pressed={visibility === "DISCOVER"}
                  onClick={() => setVisibility("DISCOVER")}
                >
                  Discover <small>Open to campus mentees</small>
                </button>
                <button
                  type="button"
                  className={visibility === "HIDDEN" ? "is-selected" : ""}
                  aria-pressed={visibility === "HIDDEN"}
                  onClick={() => setVisibility("HIDDEN")}
                >
                  Hidden <small>Invite-only / assigned teams</small>
                </button>
              </div>
            </fieldset>

            <div className="mentor-planning-toggle-row">
              <div>
                <strong>Active</strong>
                <span>Allow mentees to use this link</span>
              </div>
              <button
                type="button"
                className={`mentor-switch ${enabled ? "is-on" : ""}`}
                role="switch"
                aria-checked={enabled}
                aria-label="Session link active"
                onClick={() => setEnabled((value) => !value)}
              >
                <span />
              </button>
              <span className="mentor-switch-state">{enabled ? "On" : "Off"}</span>
            </div>

            {formError && <p className="mentor-planning-validation" role="alert">{formError}</p>}
          </div>

          <footer className="mentor-session-modal-footer">
            <button type="button" className="mentor-planning-secondary-button" onClick={onClose}>Cancel</button>
            <button type="submit" className="mentor-planning-primary-button">
              {initialLink ? "Save changes" : "Create link"}
            </button>
          </footer>
        </form>
      </section>
    </div>
  );
}

export default MentorSessionLinkModal;
