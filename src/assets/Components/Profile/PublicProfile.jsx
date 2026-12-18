import { useEffect, useState } from "react";
import { Navigate, useNavigate, useParams } from "react-router-dom";
import { useUser } from "../../../context/UserContext";
import { fetchPublicProfile } from "../../../services/studentDirectoryService";
import {
  acceptFirebaseConnectionRequest,
  sendFirebaseConnectionRequest,
  subscribeUserConnections,
} from "../../../services/firebaseConnectionsService";
import "./PublicProfile.css";

function safeUrl(value) {
  if (!value) return "";
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed.href : "";
  } catch {
    return "";
  }
}

function PublicProfile() {
  const { uid } = useParams();
  const navigate = useNavigate();
  const { currentUser, isPro, openUpgradeModal } = useUser();
  const myUid = currentUser?.uid || currentUser?.id || "";

  const [state, setState] = useState({
    uid: "",
    loading: true,
    error: "",
    profile: null,
  });
  const [connectionState, setConnectionState] = useState({
    statusByUserId: {},
    incomingRequests: [],
    weeklyCount: 0,
  });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!uid || (myUid && uid === myUid)) return undefined;
    let active = true;
    fetchPublicProfile(uid)
      .then((profile) => {
        if (!active) return;
        setState({ uid, loading: false, error: "", profile });
      })
      .catch((error) => {
        if (!active) return;
        setState({
          uid,
          loading: false,
          error: error?.message || "Could not load this profile.",
          profile: null,
        });
      });
    return () => {
      active = false;
    };
  }, [uid, myUid]);

  useEffect(() => {
    if (!myUid) return undefined;
    return subscribeUserConnections(
      myUid,
      (nextState) => setConnectionState(nextState),
      (error) => console.error("Failed to subscribe connections:", error),
    );
  }, [myUid]);

  if (myUid && uid === myUid) {
    return <Navigate to="/profile" replace />;
  }

  const loading = state.uid !== uid || state.loading;
  const profile = state.uid === uid ? state.profile : null;
  const error = state.uid === uid ? state.error : "";
  const connectionStatus = connectionState.statusByUserId[uid] || "none";

  async function handleConnectAction() {
    if (!profile || busy) return;
    if (connectionStatus === "connected") {
      navigate(`/messages?user=${encodeURIComponent(profile.uid)}`);
      return;
    }

    setBusy(true);
    try {
      if (connectionStatus === "pending_incoming") {
        const incoming = connectionState.incomingRequests.find((req) => req.studentId === profile.uid);
        if (incoming?.connectionId) {
          await acceptFirebaseConnectionRequest(myUid, incoming.connectionId);
        }
        return;
      }

      const result = await sendFirebaseConnectionRequest(currentUser, profile, {
        isPro,
        weeklyCount: connectionState.weeklyCount,
      });
      if (!result.success && result.reason === "QUOTA_EXCEEDED") {
        openUpgradeModal?.("Unlimited Connect Requests (Weekly Free limit of 5 reached)");
      }
    } catch (actionError) {
      console.error("Failed to update connection:", actionError);
      alert(actionError?.message || "Could not send connection request.");
    } finally {
      setBusy(false);
    }
  }

  const avatarSrc = profile?.avatar || profile?.profileImage || profile?.photoURL || "";
  const coverSrc = safeUrl(profile?.coverImage);
  const githubHref = safeUrl(profile?.github);
  const linkedinHref = safeUrl(profile?.linkedin);
  const portfolioHref = safeUrl(profile?.portfolio);
  const aboutText = profile?.about || profile?.bio || "";

  return (
    <div className="public-profile-page" data-testid="public-profile-page">
      <div className="public-profile-topbar">
        <button type="button" className="public-profile-back" onClick={() => navigate(-1)}>
          <i className="bi bi-arrow-left" aria-hidden="true" />
          Back
        </button>
      </div>

      {loading ? (
        <div className="public-profile-card" role="status">
          <p>Loading profile from Firebase...</p>
        </div>
      ) : error || !profile ? (
        <div className="public-profile-card" role="alert">
          <h2>Profile unavailable</h2>
          <p>{error || "This account could not be found."}</p>
        </div>
      ) : (
        <div className="public-profile-content">
          <section className="public-profile-header-card is-banner-card">
            {coverSrc && (
              <div className="public-profile-cover" style={{ backgroundImage: `url(${coverSrc})` }} />
            )}
            <div className="public-profile-header-inner">
              <div className="public-profile-identity">
                {avatarSrc ? (
                  <img src={avatarSrc} alt={profile.name} className="public-profile-avatar" />
                ) : (
                  <div className="public-profile-avatar-fallback">
                    {(profile.name || "U").charAt(0).toUpperCase()}
                  </div>
                )}
                <div>
                  <div className="public-profile-name-row">
                    <h1>{profile.name}</h1>
                    {profile.isMentor && <span className="public-profile-role-pill">Mentor</span>}
                    <span className={`public-profile-avail-pill is-${profile.availability}`}>
                      {String(profile.availability || "open").replace(/_/g, " ")}
                    </span>
                  </div>
                  <p className="public-profile-meta">
                    {profile.major} • {profile.year} · {profile.college}
                    {profile.location ? ` · ${profile.location}` : ""}
                  </p>
                  {profile.headline && <p className="public-profile-headline">{profile.headline}</p>}
                  {(githubHref || linkedinHref || portfolioHref) && (
                    <div className="public-profile-social-links">
                      {githubHref && <a href={githubHref} target="_blank" rel="noreferrer"><i className="bi bi-github" /> GitHub</a>}
                      {linkedinHref && <a href={linkedinHref} target="_blank" rel="noreferrer"><i className="bi bi-linkedin" /> LinkedIn</a>}
                      {portfolioHref && <a href={portfolioHref} target="_blank" rel="noreferrer"><i className="bi bi-globe" /> Portfolio</a>}
                    </div>
                  )}
                </div>
              </div>

              <div className="public-profile-actions">
                <button
                  type="button"
                  className="public-profile-primary-btn"
                  disabled={busy || connectionStatus === "pending_outgoing"}
                  onClick={handleConnectAction}
                >
                  {connectionStatus === "connected"
                    ? "Message"
                    : connectionStatus === "pending_incoming"
                      ? "Accept Connection"
                      : connectionStatus === "pending_outgoing"
                        ? "Request Sent"
                        : "Connect"}
                </button>
              </div>
            </div>
          </section>

          {(aboutText || profile.lookingFor) && (
            <section className="public-profile-card">
              <h2>About</h2>
              {aboutText && <p>{aboutText}</p>}
              {profile.lookingFor && (
                <p className="public-profile-looking-for">
                  <strong>Looking for:</strong> {profile.lookingFor}
                </p>
              )}
            </section>
          )}

          {profile.skills?.length > 0 && (
            <section className="public-profile-card">
              <h2>Skills</h2>
              <div className="public-profile-tags">
                {profile.skills.map((skill) => (
                  <span key={skill} className="public-profile-tag">{skill}</span>
                ))}
              </div>
            </section>
          )}

          {(profile.interests?.length > 0 || profile.tags?.length > 0) && (
            <section className="public-profile-card">
              <h2>Interests &amp; Focus</h2>
              <div className="public-profile-tags">
                {(profile.interests || []).map((interest) => (
                  <span key={`int-${interest}`} className="public-profile-tag is-muted">{interest}</span>
                ))}
                {(profile.tags || []).map((tag) => (
                  <span key={`tag-${tag}`} className="public-profile-tag">{tag}</span>
                ))}
              </div>
            </section>
          )}

          {profile.education?.length > 0 && (
            <section className="public-profile-card">
              <h2>Education</h2>
              <div className="public-profile-list">
                {profile.education.map((edu, index) => (
                  <article key={index} className="public-profile-list-item">
                    <h3>{edu.degree || edu.field || "Education"}</h3>
                    <p>{edu.school || edu.institution || ""}{(edu.year || edu.endYear) ? ` · ${edu.year || edu.endYear}` : ""}</p>
                    {edu.grade && <p>Grade: {edu.grade}</p>}
                    {edu.description && <p>{edu.description}</p>}
                  </article>
                ))}
              </div>
            </section>
          )}

          {profile.experiences?.length > 0 && (
            <section className="public-profile-card">
              <h2>Experience</h2>
              <div className="public-profile-list">
                {profile.experiences.map((exp, index) => (
                  <article key={index} className="public-profile-list-item">
                    <h3>{exp.role || exp.title || "Experience"}</h3>
                    <p>{exp.company || exp.organization || ""}{exp.duration ? ` · ${exp.duration}` : ""}</p>
                    {exp.description && <p>{exp.description}</p>}
                  </article>
                ))}
              </div>
            </section>
          )}

          <section className="public-profile-card">
            <h2>Projects ({profile.projects?.length || 0})</h2>
            {profile.projects?.length > 0 ? (
              <div className="public-profile-projects">
                {profile.projects.map((proj, index) => {
                  const repoHref = safeUrl(proj.repoUrl || proj.link);
                  const demoHref = safeUrl(proj.demoUrl);
                  return (
                    <article key={proj.id || `${proj.title}-${index}`} className="public-profile-project-item">
                      <h3>{proj.title}</h3>
                      {proj.description && <p>{proj.description}</p>}
                      {proj.stack && <p className="public-profile-project-stack">{proj.stack}</p>}
                      {Array.isArray(proj.technologies) && proj.technologies.length > 0 && (
                        <div className="public-profile-tags">
                          {proj.technologies.map((tech) => (
                            <span key={tech} className="public-profile-tag">{tech}</span>
                          ))}
                        </div>
                      )}
                      {(repoHref || demoHref) && (
                        <div className="public-profile-project-links">
                          {repoHref && <a href={repoHref} target="_blank" rel="noreferrer">GitHub / Link</a>}
                          {demoHref && <a href={demoHref} target="_blank" rel="noreferrer">Live Demo</a>}
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            ) : (
              <p className="public-profile-empty">No projects listed yet.</p>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

export default PublicProfile;
