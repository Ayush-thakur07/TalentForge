import { useEffect, useMemo, useState } from "react";
import { signOut } from "firebase/auth";
import { useNavigate } from "react-router-dom";
import { auth } from "../../../config/firebase";
import { useUser } from "../../../context/UserContext";
import {
  createDemoSubmissions,
  requestSubmissionChanges,
  subscribeAssignedSubmissions,
  verifySubmission,
} from "../../../services/mentorWorkspaceService";
import {
  saveStudentProfileProjectEvaluation,
  subscribeStudentProfileProjects,
} from "../../../services/studentProfileProjectService";
import {
  createEvaluationCsv,
  normalizeEvaluationRows,
  shouldRequirePeerCheck,
  validateEvaluationNote,
} from "../../../services/mentorEvaluations";
import {
  computeSkillProgressions,
  computeTopSkillGaps,
  createDemoSessionData,
  createSessionLinkRecord,
  createUniqueSessionSlug,
  isSessionSlugUnique,
  loadMentorPlanningData,
  sanitizeSessionSlug,
  saveMentorPlanningData,
} from "../../../services/mentorPlanning";
import "../Authentication/Signup/MentorAuth.css";
import "./MentorWorkspaceStep1.css";
import "./MentorWorkspaceStep2.css";
import "./MentorWorkspaceStep3.css";
import MentorEvaluationDrawer from "./MentorEvaluationDrawer";
import MentorProfileProjects from "./MentorProfileProjects";
import MentorSessionLinkModal from "./MentorSessionLinkModal";
import MentorProgressDashboard from "./MentorProgressDashboard";
import ConnectionsPage from "./Connections/ConnectionsPage";
import MessagesPage from "./Messages/MessagesPage";
import NotificationsPage from "./Notifications/NotificationsPage";
import MentorCommandOverview from "./MentorCommandOverview";
import {
  ProgressOverviewCard,
  SessionsAndLinksPage,
  SessionLinksOverview,
} from "./MentorPlanningViews";

const workspaceNavigation = [
  { key: "overview", label: "Overview", icon: "bi-grid-1x2" },
  { key: "profile-projects", label: "Profile Projects", icon: "bi-folder2-open" },
  { key: "assessments", label: "Assessments", icon: "bi-clipboard2-check" },
  { key: "sessions", label: "Sessions & Links", icon: "bi-calendar-event" },
  { key: "progress", label: "Progress & Gaps", icon: "bi-graph-up" },
  { key: "connections", label: "Connections", icon: "bi-people" },
  { key: "messages", label: "Messages", icon: "bi-chat-left-text" },
  { key: "notifications", label: "Notifications", icon: "bi-bell" },
];

const statusFilters = [
  { key: "ALL", label: "All" },
  { key: "PENDING", label: "Pending" },
  { key: "PEER_CHECK", label: "Peer Check" },
  { key: "CHANGES_REQUESTED", label: "Changes Req." },
  { key: "VERIFIED", label: "Verified" },
  { key: "REJECTED", label: "Rejected" },
];

const workspaceViews = {
  "profile-projects": {
    title: "Profile Projects",
    subtitle: "Browse and evaluate projects students have added to their Profiles.",
  },
  sessions: {
    title: "Sessions & Links",
    subtitle: "Reusable links and upcoming mentoring sessions.",
    icon: "bi-calendar-event",
  },
  progress: {
    title: "Progress & Gaps",
    subtitle: "Proficiency changes and recurring student skill gaps.",
    icon: "bi-graph-up",
  },
  connections: {
    title: "Connections",
    subtitle: "Manage student and peer connection requests.",
    icon: "bi-people",
  },
  messages: {
    title: "Messages",
    subtitle: "Direct messages with connected students.",
    icon: "bi-chat-left-text",
  },
  notifications: {
    title: "Notifications",
    subtitle: "Recent connection, message, and workspace updates.",
    icon: "bi-bell",
  },
};

function getInitials(name) {
  return String(name || "Mentor")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");
}

function rowStatusLabel(row) {
  if (row.status === "PENDING" && row.peerCheckRequired) return "Peer Check";
  if (row.status === "PENDING") return "Pending";
  if (row.status === "CHANGES_REQUESTED") return "Changes Req.";
  if (row.status === "VERIFIED") return "Verified";
  return "Rejected";
}

function rowStatusClass(row) {
  if (row.status === "PENDING" && row.peerCheckRequired) return "peer-check";
  return row.status.toLowerCase().replace("_", "-");
}

function matchesStatusFilter(row, filter) {
  if (filter === "ALL") return true;
  if (filter === "PEER_CHECK") return row.status === "PENDING" && row.peerCheckRequired;
  return row.status === filter;
}

function MentorQueue() {
  const navigate = useNavigate();
  const { currentUser, setCurrentUser } = useUser();
  const [firestoreProjects, setFirestoreProjects] = useState([]);
  const [profileProjectState, setProfileProjectState] = useState({
    uid: "",
    projects: [],
    loading: true,
    error: "",
  });
  const [profileProjectSaving, setProfileProjectSaving] = useState(false);
  const [demoProjects, setDemoProjects] = useState([]);
  const [demoMode, setDemoMode] = useState(false);
  const [evaluationOverrides, setEvaluationOverrides] = useState({});
  const [planningData, setPlanningData] = useState({ ownerUid: "", links: [], upcoming: [] });
  const [planningStorageError, setPlanningStorageError] = useState("");
  const [sessionModal, setSessionModal] = useState(null);
  const [copiedLinkId, setCopiedLinkId] = useState("");
  const [activeSection, setActiveSection] = useState("overview");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [cohortFilter, setCohortFilter] = useState("all");
  const [semesterFilter, setSemesterFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [selectedEvaluationId, setSelectedEvaluationId] = useState("");
  const [evaluationDraft, setEvaluationDraft] = useState(null);
  const [questionDraft, setQuestionDraft] = useState("");
  const [questionAssignee, setQuestionAssignee] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [error, setError] = useState("");
  const [drawerError, setDrawerError] = useState("");
  const [toastMessage, setToastMessage] = useState("");

  const projects = demoMode ? demoProjects : firestoreProjects;
  const profileProjects = profileProjectState.uid === currentUser?.uid
    ? profileProjectState.projects
    : [];
  const profileProjectsLoading = Boolean(currentUser?.uid)
    && (profileProjectState.uid !== currentUser.uid || profileProjectState.loading);
  const profileProjectsError = profileProjectState.uid === currentUser?.uid
    ? profileProjectState.error
    : "";

  useEffect(() => {
    document.title = "Mentor Workspace | TalentForge";
  }, []);

  useEffect(() => {
    const mentorUid = currentUser?.uid || "";
    if (!mentorUid) return undefined;
    let active = true;
    Promise.resolve().then(() => {
      try {
        const saved = loadMentorPlanningData(mentorUid);
        if (!active) return;
        setPlanningData({ ownerUid: mentorUid, ...saved });
        setPlanningStorageError("");
      } catch (loadError) {
        console.error("Could not load local mentor planning data:", loadError);
        if (!active) return;
        setPlanningData({ ownerUid: mentorUid, links: [], upcoming: [] });
        setPlanningStorageError("Saved session links could not be loaded from this browser.");
      }
    });
    return () => {
      active = false;
    };
  }, [currentUser?.uid]);

  useEffect(() => {
    const unsubscribe = subscribeAssignedSubmissions(
      currentUser,
      (rows) => {
        setFirestoreProjects(rows);
        setLoading(false);
        setError("");
      },
      (loadError) => {
        console.error("Could not load assigned project submissions:", loadError);
        setError("Assigned projects could not be loaded. Check your connection and Firestore access.");
        setLoading(false);
      },
    );
    return unsubscribe;
  }, [currentUser]);

  useEffect(() => {
    if (!currentUser?.uid) return undefined;
    try {
      return subscribeStudentProfileProjects(
        currentUser,
        (rows) => {
          setProfileProjectState({
            uid: currentUser.uid,
            projects: rows,
            loading: false,
            error: "",
          });
        },
        (loadError) => {
          console.error("Could not load student profile projects:", loadError);
          setProfileProjectState({
            uid: currentUser.uid,
            projects: [],
            loading: false,
            error: "Student profile projects could not be loaded. Check your connection and Firestore access.",
          });
        },
      );
    } catch (loadError) {
      console.error("Could not subscribe to student profile projects:", loadError);
      queueMicrotask(() => {
        setProfileProjectState({
          uid: currentUser.uid,
          projects: [],
          loading: false,
          error: "Student profile projects could not be loaded. Check your mentor access and Firestore rules.",
        });
      });
      return undefined;
    }
  }, [currentUser]);

  useEffect(() => {
    if (!selectedEvaluationId) return undefined;
    function closeOnEscape(event) {
      if (event.key === "Escape") closeDrawer();
    }
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [selectedEvaluationId]);

  const evaluationRows = useMemo(() => normalizeEvaluationRows(projects).map((row) => (
    evaluationOverrides[row.id] ? { ...row, ...evaluationOverrides[row.id] } : row
  )), [evaluationOverrides, projects]);
  const cohortOptions = useMemo(
    () => [...new Set(evaluationRows.map((row) => row.cohort).filter(Boolean))].sort(),
    [evaluationRows],
  );
  const semesterOptions = useMemo(
    () => [...new Set(evaluationRows.map((row) => row.semester).filter(Boolean))].sort(),
    [evaluationRows],
  );
  const filteredRows = useMemo(() => evaluationRows.filter((row) => {
    const matchesCohort = cohortFilter === "all" || row.cohort === cohortFilter;
    const matchesSemester = semesterFilter === "all" || row.semester === semesterFilter;
    const searchText = [
      row.projectTitle,
      row.teamLabel,
      row.studentName,
      row.skillName,
      row.gapTask?.label,
    ].join(" ").toLowerCase();
    return matchesCohort && matchesSemester && searchText.includes(search.trim().toLowerCase());
  }), [cohortFilter, evaluationRows, search, semesterFilter]);
  const filteredByStatus = useMemo(
    () => filteredRows.filter((row) => matchesStatusFilter(row, statusFilter)),
    [filteredRows, statusFilter],
  );
  const selectedEvaluation = evaluationRows.find((row) => row.id === selectedEvaluationId) || null;
  const selectedProject = selectedEvaluation
    ? projects.find((project) => String(project.id || project.projectId) === selectedEvaluation.projectId) || null
    : null;
  const currentPlanningData = planningData.ownerUid === currentUser?.uid
    ? planningData
    : { links: [], upcoming: [] };
  const sessionLinks = currentPlanningData.links;
  const upcomingSessions = currentPlanningData.upcoming;
  const mentorSlug = sanitizeSessionSlug(
    currentUser?.mentorSlug || currentUser?.slug || currentUser?.name || currentUser?.uid,
  );
  const hasDemoPlanning = sessionLinks.some((link) => link.source === "demo")
    || upcomingSessions.some((session) => session.source === "demo");
  const skillProgressions = useMemo(
    () => computeSkillProgressions(evaluationRows),
    [evaluationRows],
  );
  const topSkillGaps = useMemo(
    () => computeTopSkillGaps(evaluationRows),
    [evaluationRows],
  );
  const uniqueMentees = new Set(evaluationRows.map((row) => row.studentId || row.studentName.toLowerCase()).filter(Boolean));
  const activeTeams = new Set(evaluationRows
    .filter((row) => row.status !== "VERIFIED" && row.status !== "REJECTED")
    .map((row) => `${row.projectId}:${row.teamLabel}`));
  const pendingCount = evaluationRows.filter((row) => row.status === "PENDING").length;
  const peerCheckCount = evaluationRows.filter((row) => (
    row.status === "PENDING" && row.peerCheckRequired
  )).length;
  const verifiedCount = evaluationRows.filter((row) => row.status === "VERIFIED").length;
  const totalMentees = uniqueMentees.size;
  const activeTeamsCount = activeTeams.size;
  const pageHeader = activeSection === "overview"
    ? { title: "Overview", subtitle: "Command center: triage evaluations, manage upcoming sessions, and monitor cohort alerts." }
    : activeSection === "assessments"
      ? { title: "Assessments", subtitle: "Review assigned student skill claims." }
      : workspaceViews[activeSection];
  const visibleRows = activeSection === "overview" ? filteredByStatus.slice(0, 5) : filteredByStatus;
  const selectedCanReject = selectedEvaluation?.source === "demo";

  function setCurrentProjects(updater) {
    (demoMode ? setDemoProjects : setFirestoreProjects)(updater);
  }

  function replaceCurrentProject(updatedProject) {
    setCurrentProjects((current) => current.map((project) => (
      project.id === updatedProject.id ? updatedProject : project
    )));
  }

  function closeDrawer() {
    setSelectedEvaluationId("");
    setEvaluationDraft(null);
    setDrawerError("");
  }

  async function handleSaveProfileProjectEvaluation(project, evaluation) {
    setProfileProjectSaving(true);
    setError("");
    try {
      const savedEvaluation = await saveStudentProfileProjectEvaluation(
        currentUser,
        project,
        evaluation,
      );
      setProfileProjectState((current) => current.uid !== currentUser.uid
        ? current
        : {
          ...current,
          projects: current.projects.map((item) => (
            item.documentId === project.documentId
              ? { ...item, evaluation: savedEvaluation }
              : item
          )),
        });
      setToastMessage("Profile project evaluation saved.");
      window.setTimeout(() => setToastMessage(""), 4000);
      return savedEvaluation;
    } catch (saveError) {
      console.error("Could not save profile project evaluation:", saveError);
      setError(saveError.message || "The profile project evaluation could not be saved.");
      throw saveError;
    } finally {
      setProfileProjectSaving(false);
    }
  }

  function commitPlanningData(nextData) {
    const mentorUid = currentUser?.uid;
    if (!mentorUid) {
      setPlanningStorageError("A signed-in mentor is required to save session links.");
      return;
    }
    setPlanningData({ ownerUid: mentorUid, ...nextData });
    try {
      saveMentorPlanningData(mentorUid, nextData);
      setPlanningStorageError("");
    } catch (saveError) {
      console.error("Could not save local mentor planning data:", saveError);
      setPlanningStorageError("Session changes are visible now but could not be saved in this browser.");
    }
  }

  function openCreateSessionModal() {
    setSessionModal({ initialLink: null });
  }

  function openEditSessionModal(link) {
    setSessionModal({ initialLink: link });
  }

  function saveSessionLink(values) {
    const title = String(values.title || "").trim();
    const slug = sanitizeSessionSlug(values.slug);
    if (!title) return "Enter a title for this session link.";
    if (!slug) return "Enter a URL slug using letters or numbers.";
    if (!isSessionSlugUnique(slug, sessionLinks, values.id)) {
      return "That URL slug is already in use. Choose a unique slug.";
    }
    const record = createSessionLinkRecord({
      ...values,
      title,
      slug,
      mentorSlug,
    });
    const links = values.id
      ? sessionLinks.map((link) => (link.id === values.id ? record : link))
      : [...sessionLinks, record];
    commitPlanningData({ links, upcoming: upcomingSessions });
    setSessionModal(null);
    setToastMessage(values.id ? "Session link updated locally." : "Session link created locally.");
    window.setTimeout(() => setToastMessage(""), 4000);
    return "";
  }

  function toggleSessionEnabled(link) {
    const links = sessionLinks.map((item) => (
      item.id === link.id ? { ...item, enabled: !item.enabled } : item
    ));
    commitPlanningData({ links, upcoming: upcomingSessions });
  }

  function toggleSessionVisibility(link) {
    const links = sessionLinks.map((item) => (
      item.id === link.id
        ? { ...item, visibility: item.visibility === "HIDDEN" ? "DISCOVER" : "HIDDEN" }
        : item
    ));
    commitPlanningData({ links, upcoming: upcomingSessions });
  }

  function duplicateSessionLink(link) {
    const title = `Copy of ${link.title}`;
    const slug = createUniqueSessionSlug(`copy-${link.slug}`, sessionLinks);
    const duplicate = createSessionLinkRecord({
      ...link,
      id: undefined,
      title,
      slug,
      source: "local",
      mentorSlug,
    });
    commitPlanningData({ links: [...sessionLinks, duplicate], upcoming: upcomingSessions });
    setToastMessage("Session link duplicated locally.");
    window.setTimeout(() => setToastMessage(""), 4000);
  }

  function deleteSessionLink(link) {
    commitPlanningData({
      links: sessionLinks.filter((item) => item.id !== link.id),
      upcoming: upcomingSessions,
    });
  }

  async function copySessionLink(link) {
    const sessionUrl = new URL("/schedule", window.location.origin);
    sessionUrl.searchParams.set("mentor", link.mentorSlug || mentorSlug);
    sessionUrl.searchParams.set("session", link.slug);
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error("Clipboard access is unavailable in this browser.");
      }
      await navigator.clipboard.writeText(sessionUrl.toString());
      setCopiedLinkId(link.id);
      setToastMessage("Session link copied.");
      window.setTimeout(() => {
        setCopiedLinkId("");
        setToastMessage("");
      }, 2500);
    } catch (copyError) {
      console.error("Could not copy session link:", copyError);
      setToastMessage("Could not copy the session link. Check browser clipboard permissions.");
      window.setTimeout(() => setToastMessage(""), 4000);
    }
  }

  function loadDemoLinks() {
    const demoData = createDemoSessionData(mentorSlug);
    commitPlanningData({
      links: [...sessionLinks.filter((link) => link.source !== "demo"), ...demoData.links],
      upcoming: [...upcomingSessions.filter((session) => session.source !== "demo"), ...demoData.upcoming],
    });
    setToastMessage("Demo links and one preview booking were added locally.");
    window.setTimeout(() => setToastMessage(""), 4000);
  }

  function clearDemoPlanning() {
    commitPlanningData({
      links: sessionLinks.filter((link) => link.source !== "demo"),
      upcoming: upcomingSessions.filter((session) => session.source !== "demo"),
    });
  }

  function updateUpcomingStatus(session, status) {
    commitPlanningData({
      links: sessionLinks,
      upcoming: upcomingSessions.map((item) => (
        item.id === session.id ? { ...item, status } : item
      )),
    });
  }

  function selectGap(label) {
    setSearch(label);
    setStatusFilter("ALL");
    setCohortFilter("all");
    setSemesterFilter("all");
    selectSection("assessments");
  }

  function openEvaluation(row) {
    const project = projects.find((item) => String(item.id || item.projectId) === row.projectId);
    if (!project) {
      setError("The project linked to this evaluation is no longer available.");
      return;
    }
    setSelectedEvaluationId(row.id);
    setEvaluationDraft({
      proficiency: row.proficiency,
      outcome: row.status === "CHANGES_REQUESTED" || row.status === "REJECTED"
        ? row.status
        : "VERIFIED",
      criteria: { ...row.criteria },
      criteriaRated: row.criteriaRated,
      peerCheckExplicit: row.peerCheckExplicit,
      peerCheckReason: row.peerCheckReason,
      gapTask: row.gapTask ? { ...row.gapTask } : null,
      note: row.note || "",
      history: row.history.map((snapshot) => ({ ...snapshot })),
      vivaQuestions: Array.isArray(project.vivaQuestions)
        ? project.vivaQuestions.map((question) => ({ ...question }))
        : [],
    });
    setQuestionDraft("");
    setQuestionAssignee(project.teamMembers?.[0]?.name || row.studentName);
    setDrawerError("");
    setError("");
  }

  function updateVivaQuestion(questionId, passed) {
    if (!selectedProject || !evaluationDraft) return;
    const vivaQuestions = evaluationDraft.vivaQuestions.map((question) => (
      question.id === questionId ? { ...question, passed } : question
    ));
    setEvaluationDraft((current) => ({ ...current, vivaQuestions }));
    replaceCurrentProject({ ...selectedProject, vivaQuestions });
  }

  function addVivaQuestion() {
    if (!selectedProject || !evaluationDraft || !questionDraft.trim() || !questionAssignee) return;
    const vivaQuestions = [
      ...evaluationDraft.vivaQuestions,
      {
        id: `viva-${Date.now()}`,
        member: questionAssignee,
        text: questionDraft.trim(),
        passed: false,
      },
    ];
    setEvaluationDraft((current) => ({ ...current, vivaQuestions }));
    replaceCurrentProject({ ...selectedProject, vivaQuestions });
    setQuestionDraft("");
  }

  async function handleSubmitEvaluation(event) {
    event.preventDefault();
    if (!selectedEvaluation || !selectedProject || !evaluationDraft || busy) return;

    const noteError = validateEvaluationNote(evaluationDraft.outcome, evaluationDraft.note);
    if (noteError) {
      setDrawerError(noteError);
      return;
    }
    if (selectedEvaluation.source === "firestore" && evaluationDraft.outcome === "REJECTED") {
      setDrawerError("The current Firestore rules do not allow rejecting a live claim. No live data was changed.");
      return;
    }

    setBusy(true);
    setDrawerError("");
    setError("");
    const peerCheckRequired = shouldRequirePeerCheck(
      evaluationDraft.peerCheckExplicit,
      evaluationDraft.proficiency,
    );
    let savedNote = evaluationDraft.note.trim();

    try {
      if (evaluationDraft.outcome === "VERIFIED") {
        const endorsedSkills = [...new Set([
          ...(selectedProject.endorsedSkills || selectedProject.skillTags || []),
          selectedEvaluation.skillName,
        ])].sort();
        const verifiedProject = await verifySubmission(
          currentUser,
          { ...selectedProject, vivaQuestions: evaluationDraft.vivaQuestions },
          endorsedSkills,
        );
        replaceCurrentProject(verifiedProject);
      } else if (evaluationDraft.outcome === "CHANGES_REQUESTED") {
        if (!savedNote) savedNote = `Please provide more evidence for the ${selectedEvaluation.skillName} claim.`;
        const updatedProject = await requestSubmissionChanges(
          currentUser,
          selectedProject,
          savedNote,
        );
        replaceCurrentProject(updatedProject);
      }

      const savedAt = new Date().toISOString();
      const snapshot = {
        evaluatedAt: savedAt,
        status: evaluationDraft.outcome,
        proficiency: evaluationDraft.proficiency,
        proficiencyRated: true,
        criteria: { ...evaluationDraft.criteria },
        peerCheckRequired,
        peerCheckReason: peerCheckRequired
          ? evaluationDraft.peerCheckExplicit
            ? evaluationDraft.peerCheckReason || "Peer check required"
            : "Advanced claim"
          : null,
        gapTask: evaluationDraft.gapTask ? { ...evaluationDraft.gapTask } : null,
        note: savedNote,
      };
      setEvaluationOverrides((current) => ({
        ...current,
        [selectedEvaluation.id]: {
          status: evaluationDraft.outcome,
          proficiency: evaluationDraft.proficiency,
          criteria: { ...evaluationDraft.criteria },
          criteriaRated: true,
          peerCheckRequired,
          peerCheckExplicit: evaluationDraft.peerCheckExplicit,
          peerCheckReason: snapshot.peerCheckReason,
          gapTask: snapshot.gapTask,
          note: savedNote,
          history: [...selectedEvaluation.history, snapshot],
        },
      }));
      setStatusFilter("ALL");
      setToastMessage(
        selectedEvaluation.source === "demo"
          ? "Demo evaluation saved in this workspace."
          : "Project status saved. Skill details are held in this workspace session.",
      );
      window.setTimeout(() => setToastMessage(""), 4000);
    } catch (saveError) {
      console.error("Could not save mentor evaluation:", saveError);
      setDrawerError(saveError.message || "The evaluation could not be saved.");
    } finally {
      setBusy(false);
    }
  }

  async function handleLogout() {
    setLoggingOut(true);
    setError("");
    try {
      await signOut(auth);
      await setCurrentUser(null);
      navigate("/login", { replace: true });
    } catch (logoutError) {
      console.error("Could not sign out mentor:", logoutError);
      setError("We could not log you out. Please try again.");
    } finally {
      setLoggingOut(false);
    }
  }

  function seedDemo() {
    const sampleProjects = createDemoSubmissions(currentUser);
    if (!Array.isArray(sampleProjects) || sampleProjects.length === 0) {
      setError("Local demo projects could not be loaded.");
      return;
    }
    setDemoProjects(sampleProjects);
    setEvaluationOverrides({});
    setDemoMode(true);
    setSelectedEvaluationId("");
    setActiveSection("overview");
    setStatusFilter("ALL");
    setError("");
  }

  function clearDemo() {
    setDemoMode(false);
    setDemoProjects([]);
    setSelectedEvaluationId("");
    setEvaluationDraft(null);
    setEvaluationOverrides((current) => Object.fromEntries(
      Object.entries(current).filter(([id]) => !id.startsWith("demo-")),
    ));
  }

  function selectSection(section) {
    setActiveSection(section);
    setSidebarOpen(false);
    closeDrawer();
  }

  function handleExportCsv() {
    if (typeof URL.createObjectURL !== "function") {
      setError("CSV export is not supported by this browser.");
      return;
    }
    const csv = createEvaluationCsv(evaluationRows);
    const fileUrl = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = fileUrl;
    link.download = "talentforge-evaluations.csv";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(fileUrl);
    setToastMessage("Evaluation CSV downloaded.");
    window.setTimeout(() => setToastMessage(""), 4000);
  }

  return (
    <main className="mentor-workspace mentor-workspace-step1">
      {sidebarOpen && (
        <button
          type="button"
          className="mentor-sidebar-backdrop"
          aria-label="Close navigation menu"
          onClick={() => setSidebarOpen(false)}
        />
      )}
      <aside
        id="mentor-workspace-sidebar"
        className={`mentor-sidebar mentor-sidebar-step1 ${sidebarOpen ? "is-open" : ""}`}
      >
        <a href="/" className="mentor-workspace-brand">
          <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" />
          <span>TalentForge</span>
        </a>
        <p className="mentor-sidebar-label">Mentor Workspace</p>
        <nav className="mentor-workspace-nav mentor-workspace-nav-step1" aria-label="Mentor workspace">
          {workspaceNavigation.map((item) => (
            <button
              key={item.key}
              type="button"
              className={activeSection === item.key ? "is-active" : ""}
              aria-current={activeSection === item.key ? "page" : undefined}
              onClick={() => selectSection(item.key)}
            >
              <i className={`bi ${item.icon}`} aria-hidden="true" />
              <span>{item.label}</span>
              {item.key === "assessments" && <span className="mentor-nav-count">{pendingCount}</span>}
            </button>
          ))}
        </nav>
        <div className="mentor-sidebar-footer">
          <div className="mentor-sidebar-profile">
            <span className="mentor-avatar">{getInitials(currentUser?.name)}</span>
            <div>
              <strong>{currentUser?.name || "Mentor"}</strong>
              <small>{currentUser?.tenantDomain || "Faculty mentor"}</small>
            </div>
          </div>
          <button
            type="button"
            className="mentor-sidebar-logout"
            onClick={handleLogout}
            disabled={loggingOut}
          >
            <i className="bi bi-box-arrow-right" aria-hidden="true" />
            {loggingOut ? "Logging out..." : "Log out"}
          </button>
        </div>
      </aside>

      <section className="mentor-workspace-main mentor-main-step1 mentor-main-step2">
        <header className="mentor-step1-header">
          <button
            type="button"
            className="mentor-mobile-menu-toggle"
            aria-label={sidebarOpen ? "Close workspace navigation" : "Open workspace navigation"}
            aria-controls="mentor-workspace-sidebar"
            aria-expanded={sidebarOpen}
            onClick={() => setSidebarOpen((open) => !open)}
          >
            <i className={`bi ${sidebarOpen ? "bi-x-lg" : "bi-list"}`} aria-hidden="true" />
          </button>
          <div className="mentor-step1-header-copy">
            {activeSection === "overview" && <span className="mentor-command-breadcrumb">Mentor&nbsp; / &nbsp;Command Center</span>}
            <h1>{pageHeader.title}</h1>
            {pageHeader.subtitle && <p>{pageHeader.subtitle}</p>}
          </div>
          {activeSection === "overview" && (
            <div className="mentor-step1-header-actions">
              <button type="button" className="mentor-export-button" onClick={handleExportCsv}>
                <i className="bi bi-download" aria-hidden="true" />
                Export CSV
              </button>
              <button type="button" className="mentor-session-button" onClick={openCreateSessionModal}>
                <i className="bi bi-calendar-plus" aria-hidden="true" />
                Session Link
              </button>
            </div>
          )}
        </header>

        <div className={`mentor-main-scroll mentor-main-scroll-step2 mentor-main-scroll-step3 ${activeSection === "overview" ? "is-step3-overview" : ""}`}>
          {toastMessage && (
            <div className="mentor-evaluation-toast" role="status">
              <span>{toastMessage}</span>
              <button type="button" onClick={() => setToastMessage("")} aria-label="Dismiss notification">
                <i className="bi bi-x-lg" aria-hidden="true" />
              </button>
            </div>
          )}
          {error && <p className="mentor-workspace-error" role="alert">{error}</p>}
          {planningStorageError && (
            <p className="mentor-planning-storage-error" role="alert">{planningStorageError}</p>
          )}

          {activeSection === "overview" && (
            <section className="mentor-kpi-grid" aria-label="Mentor overview metrics">
              <article className="mentor-kpi-card">
                <span className="mentor-kpi-label">Total Mentees</span>
                <strong className="mentor-kpi-value">{loading && !demoMode ? "—" : totalMentees}</strong>
                <span className="mentor-kpi-sublabel">
                  {loading && !demoMode ? "Loading submissions" : `${activeTeamsCount} active teams`}
                </span>
              </article>
              <article className="mentor-kpi-card">
                <span className="mentor-kpi-label">Evaluations Pending</span>
                <strong className="mentor-kpi-value">{loading && !demoMode ? "—" : pendingCount}</strong>
                <span className={`mentor-kpi-sublabel ${peerCheckCount > 0 ? "is-amber" : ""}`}>
                  {loading && !demoMode
                    ? "Loading submissions"
                    : `${peerCheckCount} peer ${peerCheckCount === 1 ? "check" : "checks"}`}
                </span>
              </article>
              <article className="mentor-kpi-card">
                <span className="mentor-kpi-label">Skills Verified</span>
                <strong className="mentor-kpi-value">{loading && !demoMode ? "—" : verifiedCount}</strong>
                <span className={`mentor-kpi-sublabel ${verifiedCount > 0 ? "is-emerald" : ""}`}>
                  {loading && !demoMode ? "Loading submissions" : `${verifiedCount} verified total`}
                </span>
              </article>
              <article className="mentor-kpi-card">
                <span className="mentor-kpi-label">Mentor Credibility</span>
                <strong className="mentor-kpi-value is-calibrating">Calibrating</strong>
                <span className="mentor-kpi-sublabel">
                  {loading && !demoMode ? "—" : verifiedCount}/10 reviews
                </span>
              </article>
            </section>
          )}

          {activeSection === "overview" && (
            <MentorCommandOverview
              rows={evaluationRows}
              sessions={upcomingSessions}
              gaps={topSkillGaps}
              loading={loading && !demoMode}
              onEvaluate={openEvaluation}
              onAddSession={openCreateSessionModal}
              onViewQueue={() => selectSection("assessments")}
              onViewGaps={() => selectSection("progress")}
            />
          )}

          {activeSection === "assessments" ? (
            <>
              <div className="mentor-queue-toolbar mentor-evaluation-toolbar">
                <label className="mentor-filter-control">
                  <span className="sr-only">Filter by cohort</span>
                  <select value={cohortFilter} onChange={(event) => setCohortFilter(event.target.value)}>
                    <option value="all">All cohorts</option>
                    {cohortOptions.map((cohort) => <option key={cohort} value={cohort}>{cohort}</option>)}
                  </select>
                </label>
                <label className="mentor-filter-control">
                  <span className="sr-only">Filter by semester</span>
                  <select value={semesterFilter} onChange={(event) => setSemesterFilter(event.target.value)}>
                    <option value="all">All semesters</option>
                    {semesterOptions.map((semester) => <option key={semester} value={semester}>{semester}</option>)}
                  </select>
                </label>
                <label className="mentor-search-control">
                  <i className="bi bi-search" aria-hidden="true" />
                  <input
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Search projects, teams, students, or skills..."
                  />
                </label>
                {demoMode && (
                  <div className="mentor-demo-state">
                    <span>Demo Data</span>
                    <button type="button" onClick={clearDemo}>Clear demo</button>
                  </div>
                )}
              </div>

              <div className={`mentor-evaluations-layout ${selectedEvaluation ? "has-drawer" : ""}`}>
                <section className="mentor-evaluations-panel" aria-label="Pending evaluations">
                  <div className="mentor-evaluations-heading">
                    <div>
                      <p className="mentor-evaluations-eyebrow">
                        {activeSection === "assessments" ? "ASSIGNED WORK" : "STUDENT PROJECTS"}
                      </p>
                      <h2>Pending Evaluations</h2>
                      <p>Project-linked skill claims from assigned teams.</p>
                    </div>
                    <span className="mentor-evaluations-total">{filteredByStatus.length}</span>
                  </div>

                  <div className="mentor-status-filters" role="group" aria-label="Filter evaluations by status">
                    {statusFilters.map((filter) => {
                      const count = filteredRows.filter((row) => matchesStatusFilter(row, filter.key)).length;
                      return (
                        <button
                          key={filter.key}
                          type="button"
                          className={statusFilter === filter.key ? "is-active" : ""}
                          aria-pressed={statusFilter === filter.key}
                          onClick={() => setStatusFilter(filter.key)}
                        >
                          {filter.label}<span>{count}</span>
                        </button>
                      );
                    })}
                  </div>

                  {loading && !demoMode ? (
                    <p className="mentor-evaluation-empty" role="status">Loading assigned projects...</p>
                  ) : visibleRows.length === 0 ? (
                    <div className="mentor-evaluation-empty">
                      <i className="bi bi-inboxes" aria-hidden="true" />
                      <strong>{evaluationRows.length === 0 ? "No projects awaiting review." : "No evaluations match these filters."}</strong>
                      {evaluationRows.length === 0 && !demoMode && (
                        <button type="button" className="mentor-demo-load-button" onClick={seedDemo}>
                          Load local demo projects
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="mentor-evaluation-list">
                      {visibleRows.map((row) => (
                        <article
                          key={row.id}
                          className={`mentor-evaluation-row ${selectedEvaluationId === row.id ? "is-selected" : ""}`}
                        >
                          <button
                            type="button"
                            className="mentor-evaluation-row-main"
                            aria-label={`Review ${row.studentName}, ${row.skillName}, ${row.projectTitle}`}
                            onClick={() => openEvaluation(row)}
                          >
                            <span className="mentor-evaluation-avatar">{getInitials(row.studentName)}</span>
                            <span className="mentor-evaluation-row-copy">
                              <strong>{row.studentName} · {row.skillName}</strong>
                              <small>{row.projectTitle} · {row.teamLabel}</small>
                            </span>
                            <span className={`mentor-evaluation-status is-${rowStatusClass(row)}`}>
                              {rowStatusLabel(row)}
                            </span>
                          </button>
                          <button
                            type="button"
                            className="mentor-evaluation-review-button"
                            onClick={() => openEvaluation(row)}
                          >
                            Review
                          </button>
                        </article>
                      ))}
                      {activeSection === "overview" && filteredByStatus.length > 5 && (
                        <button
                          type="button"
                          className="mentor-view-all-link"
                          onClick={() => {
                            setStatusFilter("ALL");
                            setActiveSection("assessments");
                          }}
                        >
                          View all in Assessments
                          <i className="bi bi-arrow-right" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  )}
                </section>
                {selectedEvaluation && (
                  <MentorEvaluationDrawer
                    evaluation={selectedEvaluation}
                    project={selectedProject}
                    draft={evaluationDraft}
                    setDraft={setEvaluationDraft}
                    onClose={closeDrawer}
                    onSubmit={handleSubmitEvaluation}
                    onUpdateVivaQuestion={updateVivaQuestion}
                    onAddVivaQuestion={addVivaQuestion}
                    questionDraft={questionDraft}
                    setQuestionDraft={setQuestionDraft}
                    questionAssignee={questionAssignee}
                    setQuestionAssignee={setQuestionAssignee}
                    busy={busy}
                    error={drawerError}
                    canReject={selectedCanReject}
                  />
                )}
              </div>
              {activeSection === "overview" && (
                <div className="mentor-overview-planning-grid">
                  <SessionLinksOverview
                    links={sessionLinks}
                    upcoming={upcomingSessions}
                    copiedLinkId={copiedLinkId}
                    hasDemo={hasDemoPlanning}
                    onAdd={openCreateSessionModal}
                    onManage={() => selectSection("sessions")}
                    onLoadDemo={loadDemoLinks}
                    onClearDemo={clearDemoPlanning}
                    onCopy={copySessionLink}
                    onToggleEnabled={toggleSessionEnabled}
                  />
                  <ProgressOverviewCard
                    progressions={skillProgressions}
                    gaps={topSkillGaps}
                    onViewAll={() => selectSection("progress")}
                    onSelectGap={selectGap}
                  />
                </div>
              )}
            </>
          ) : activeSection === "profile-projects" ? (
            <MentorProfileProjects
              projects={profileProjects}
              loading={profileProjectsLoading}
              error={profileProjectsError}
              saving={profileProjectSaving}
              onSave={handleSaveProfileProjectEvaluation}
            />
          ) : activeSection === "sessions" ? (
            <SessionsAndLinksPage
              links={sessionLinks}
              upcoming={upcomingSessions}
              copiedLinkId={copiedLinkId}
              hasDemo={hasDemoPlanning}
              onAdd={openCreateSessionModal}
              onLoadDemo={loadDemoLinks}
              onClearDemo={clearDemoPlanning}
              onCopy={copySessionLink}
              onToggleEnabled={toggleSessionEnabled}
              onEdit={openEditSessionModal}
              onDuplicate={duplicateSessionLink}
              onDelete={deleteSessionLink}
              onToggleVisibility={toggleSessionVisibility}
              onComplete={(session) => updateUpcomingStatus(session, "COMPLETED")}
              onCancel={(session) => updateUpcomingStatus(session, "CANCELLED")}
            />
          ) : activeSection === "progress" ? (
            <MentorProgressDashboard
              rows={evaluationRows}
              progressions={skillProgressions}
              gaps={topSkillGaps}
              onExportCsv={handleExportCsv}
              onViewEvidence={openEvaluation}
            />
          ) : activeSection === "connections" ? (
            <ConnectionsPage />
          ) : activeSection === "messages" ? (
            <MessagesPage />
          ) : activeSection === "notifications" ? (
            <NotificationsPage />
          ) : (
            <section className="mentor-workspace-placeholder" aria-label={pageHeader.title}>
              <i className={`bi ${pageHeader.icon}`} aria-hidden="true" />
              <h2>{pageHeader.title}</h2>
              <p>{pageHeader.description}</p>
            </section>
          )}
        </div>
      </section>
      {sessionModal && (
        <MentorSessionLinkModal
          key={sessionModal.initialLink?.id || "create-session-link"}
          links={sessionLinks}
          initialLink={sessionModal.initialLink}
          mentorSlug={mentorSlug}
          onClose={() => setSessionModal(null)}
          onSave={saveSessionLink}
        />
      )}
    </main>
  );
}

export default MentorQueue;
