import { useState, useMemo, useEffect, useCallback } from "react";
import { calculateMatchScore } from "./matchUtils";
import StudentList from "./StudentList";
import StudentFilters from "./StudentFilters";
import StudentSearch from "./StudentSearch";
import StudentSort from "./StudentSort";
import { useLocation } from "react-router-dom";
import heroImageLight from "../../../hero.png";
import heroImageDark from "../../../hero-dark.png";
import { useTheme } from "../../../../context/useTheme";
import { useUser } from "../../../../context/UserContext";
import { useTranslation } from "react-i18next";
import {
    subscribeStudentDirectory,
    syncOwnStudentProfile,
} from "../../../../services/studentDirectoryService";
import {
    acceptFirebaseConnectionRequest,
    sendFirebaseConnectionRequest,
    subscribeUserConnections,
} from "../../../../services/firebaseConnectionsService";

function matchesSearch(student, search) {
    const term = (search || "").trim().toLowerCase();
    if (!term) return true;
    const searchable = [
        student.name,
        student.college,
        student.major,
        student.year,
        student.lookingFor,
        student.bio,
        ...(student.skills || []),
        ...(student.interests || []),
        ...(student.projects || []).map((project) => project.title),
        ...(student.projects || []).map((project) => project.stack)
    ];
    return searchable.some((value) => String(value || "").toLowerCase().includes(term));
}

function sortStudents(students, sort) {
    const list = [...students];
    if (sort === "name_asc") {
        list.sort((a, b) => (a.name || "").localeCompare(b.name || ""));
    } else if (sort === "name_desc") {
        list.sort((a, b) => (b.name || "").localeCompare(a.name || ""));
    }
    return list;
}

function BrowseStudents() {
    const { t } = useTranslation();
    const location = useLocation();
    const { currentUser, isPro, openUpgradeModal } = useUser();
    const { theme } = useTheme();
    const heroImage = theme === "dark" ? heroImageDark : heroImageLight;
    const [directoryState, setDirectoryState] = useState({
        uid: undefined,
        students: [],
        loading: true,
        error: "",
    });
    const allStudents = useMemo(
        () => (directoryState.uid === currentUser?.uid ? directoryState.students : []),
        [directoryState.students, directoryState.uid, currentUser?.uid],
    );
    const loadingStudents = directoryState.uid !== currentUser?.uid || directoryState.loading;
    const directoryError = directoryState.uid === currentUser?.uid ? directoryState.error : "";
    const [connectionState, setConnectionState] = useState({
        statusByUserId: {},
        incomingRequests: [],
        weeklyCount: 0,
    });
    const [connectingIds, setConnectingIds] = useState({});
    const [filters, setFilters] = useState({ search: location.state?.search || "", skill: "", field: "", year: "", availability: "" });
    const [sort, setSort] = useState("default");

    useEffect(() => {
        const search = location.state?.search;

        if (search) {
            queueMicrotask(() => {
                setFilters((currentFilters) => ({
                    ...currentFilters,
                    search,
                }));
            });
        }
    }, [location.state]);

    useEffect(() => {
        if (!currentUser?.uid) return;
        syncOwnStudentProfile(currentUser).catch((error) => {
            console.error("Could not sync current student profile:", error);
        });
    }, [currentUser]);

    useEffect(() => {
        if (!currentUser?.uid) return undefined;
        const targetUid = currentUser.uid;
        const unsubscribe = subscribeStudentDirectory(
            currentUser,
            (students) => {
                setDirectoryState({
                    uid: targetUid,
                    students,
                    loading: false,
                    error: "",
                });
            },
            (error) => {
                console.error("Failed to load student directory from Firebase:", error);
                setDirectoryState({
                    uid: targetUid,
                    students: [],
                    loading: false,
                    error: error?.message || "Could not load student accounts from Firebase.",
                });
            },
        );
        return unsubscribe;
    }, [currentUser]);

    useEffect(() => {
        const unsubscribe = subscribeUserConnections(
            currentUser?.uid,
            (state) => {
                setConnectionState(state);
            },
            (error) => {
                console.error("Failed to subscribe to connections:", error);
            },
        );
        return unsubscribe;
    }, [currentUser?.uid]);

    const handleConnectStudent = useCallback(async (student) => {
        const targetId = student?.uid || student?.id;
        if (!targetId || connectingIds[targetId]) return;

        const currentStatus = connectionState.statusByUserId[targetId] || "none";
        if (currentStatus === "connected" || currentStatus === "pending_outgoing") return;

        setConnectingIds((prev) => ({ ...prev, [targetId]: true }));
        try {
            if (currentStatus === "pending_incoming") {
                const incoming = connectionState.incomingRequests.find((req) => req.studentId === targetId);
                if (incoming?.connectionId) {
                    await acceptFirebaseConnectionRequest(currentUser?.uid, incoming.connectionId);
                    window.alert(`You are now connected with ${student.name}!`);
                }
                return;
            }

            const result = await sendFirebaseConnectionRequest(currentUser, student, {
                isPro,
                weeklyCount: connectionState.weeklyCount,
            });

            if (!result.success) {
                if (result.reason === "QUOTA_EXCEEDED") {
                    openUpgradeModal("Unlimited Connect Requests (Weekly Free limit of 5 reached)");
                } else if (result.reason === "ALREADY_CONNECTED") {
                    window.alert(`You are already connected with ${student.name}.`);
                } else if (result.reason === "ALREADY_REQUESTED") {
                    window.alert(`Connection request already sent to ${student.name}.`);
                }
                return;
            }

            const freeRemaining = Math.max(0, 5 - (connectionState.weeklyCount + 1));
            if (!isPro) {
                window.alert(`Connection request sent to ${student.name}! (${freeRemaining} free requests remaining this week)`);
            } else {
                window.alert(`Connection request sent to ${student.name}! (Unlimited Pro Member)`);
            }
        } catch (error) {
            console.error("Failed to send connection request:", error);
            window.alert(error?.message || "Your connection request couldn't be saved. Please try again.");
        } finally {
            setConnectingIds((prev) => ({ ...prev, [targetId]: false }));
        }
    }, [connectingIds, connectionState, currentUser, isPro, openUpgradeModal]);

    const filteredStudents = useMemo(() => {
        const myEmail = String(currentUser?.email || "").trim().toLowerCase();
        const myUid = String(currentUser?.uid || currentUser?.id || "").trim();
        return allStudents.filter((student) => {
            const studentEmail = String(student.email || "").trim().toLowerCase();
            const isCurrentUser = Boolean(
                (myUid && (student.id === myUid || student.uid === myUid))
                || (myEmail && studentEmail && studentEmail === myEmail),
            );
            if (isCurrentUser) return false;
            const matchesSearchTerm = matchesSearch(student, filters.search);

            const matchesSkill =
                !filters.skill ||
                (student.skills || []).some((skill) => skill === filters.skill);

            const matchesField =
                !filters.field || student.major === filters.field;

            const matchesYear =
                !filters.year || student.year === filters.year;

            const matchesAvailability =
                !filters.availability || student.availability === filters.availability;

            return matchesSearchTerm && matchesSkill && matchesField && matchesYear && matchesAvailability;
        });
    }, [allStudents, filters, currentUser?.email, currentUser?.id, currentUser?.uid]);

    const sortedStudents = useMemo(() => sortStudents(filteredStudents, sort), [filteredStudents, sort]);

    const studentsWithMatchScore = useMemo(() => {
        return sortedStudents.map((student) => {
            const isMentor = Boolean(student.isMentor || String(student.role || "").toUpperCase() === "MENTOR");
            return {
                ...student,
                matchScore: isMentor ? null : calculateMatchScore(currentUser, student),
            };
        });
    }, [sortedStudents, currentUser]);

    function handleFilterChange({ search, skill, field, year, availability }) {
        setFilters({ search, skill, field, year, availability });
    }

    return (
        <div className="browse-students">
            <div className="browse-students-header">
                <h1>
                    {t("students.headerTitle", "Browse Amazing")}{" "}
                    <span className="highlight">{t("students.headerHighlight", "Students")}</span>
                </h1>
                <p>{t("students.headerSubtitle", "Find and connect with talented students to collaborate on projects, hackathons, and more.")}</p>
            </div>

            <div className="browse-students-banner">
                <div className="banner-illustration">
                    <img src={heroImage} alt="Students collaborating" />
                </div>
                <div className="banner-content">
                    <h2>{t("students.bannerTitle", "Great ideas grow faster together")}</h2>
                    <p>{t("students.bannerSubtitle", "Find your next teammate today.")}</p>
                </div>
            </div>

            <div className="browse-students-controls">
                <div className="controls-row">
                    <StudentSearch search={filters.search} onSearchChange={(search) => handleFilterChange({ ...filters, search })} />
                    <StudentFilters
                        students={allStudents}
                        onFilterChange={handleFilterChange}
                    />
                    <StudentSort sort={sort} onSortChange={setSort} />
                </div>
                <div className="results-bar">
                    <span>
                        {loadingStudents
                            ? t("students.loading", "Loading student accounts from Firebase...")
                            : t("students.studentsFound", { count: studentsWithMatchScore.length, defaultValue: `${studentsWithMatchScore.length} students found` })}
                    </span>
                    <div className="view-toggle">
                        <button className="view-btn active" aria-label={t("students.gridViewAria", "Grid view")}>
                            <i className="bi bi-grid"></i>
                        </button>
                        <button className="view-btn" aria-label={t("students.listViewAria", "List view")}>
                            <i className="bi bi-list"></i>
                        </button>
                    </div>
                </div>
            </div>

            {directoryError ? (
                <div className="student-directory-error" role="alert">
                    <p>{directoryError}</p>
                </div>
            ) : loadingStudents ? (
                <div className="student-directory-loading" role="status">
                    <p>Loading student profiles...</p>
                </div>
            ) : studentsWithMatchScore.length === 0 ? (
                <div className="student-directory-empty" role="status">
                    <p>No other student accounts found in Firebase yet.</p>
                </div>
            ) : (
                <StudentList
                    students={studentsWithMatchScore}
                    connectionStatusById={connectionState.statusByUserId}
                    connectingIds={connectingIds}
                    onConnect={handleConnectStudent}
                />
            )}
        </div>
    );
}

export default BrowseStudents;
