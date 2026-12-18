import { useState, useEffect, useRef } from "react";
import ProfileHeader from "./ProfileHeader";
import ProfileStats from "./ProfileStats";
import ProfileTabs from "./ProfileTabs";
import AboutSection from "./AboutSection";
import ProjectsSection from "./ProjectsSection";
import SkillsSection from "./SkillsSection";
import EducationSection from "./EducationSection";
import ExperienceSection from "./ExperienceSection";
import ConnectionsSection from "./ConnectionsSection";
import PostsSection from "./PostsSection";
import EditProfileModal from "./EditProfileModal";
import "./Profile.css";
import { useUser } from "../../../context/UserContext";
import { syncStudentProfileProjects } from "../../../services/studentProfileProjectService";
import { syncOwnStudentProfile } from "../../../services/studentDirectoryService";
function Profile() {
    const { currentUser: user, updateCurrentUser } = useUser();
    const [activeTab, setActiveTab] = useState("Overview");

    const userKey = user?.uid || user?.id || user?.email || "guest";

    const profileStorageKey = `talentforge_profile_${userKey}`;
    const projectsStorageKey = `talentforge_projects_${userKey}`;
    const educationStorageKey = `talentforge_education_${userKey}`;
    const experiencesStorageKey = `talentforge_experiences_${userKey}`;

    const defaultProfile = {
        role: user?.role || "",
        university: user?.university || user?.college || "",
        year: user?.year || "",
        location: user?.location || "",
        headline: user?.headline || "",
        about: user?.about || "",
        skills: user?.skills || [],
        interests: user?.interests || [],
        tags: user?.tags || [],
        coverImage: user?.coverImage || "",
        isVerified: user?.isVerified || false
    };

    const [profile, setProfile] = useState(() => {
        const savedProfile = localStorage.getItem(profileStorageKey);

        if (!savedProfile) {
            return defaultProfile;
        }

        try {
            return {
                ...defaultProfile,
                ...JSON.parse(savedProfile)
            };
        } catch  {
            return defaultProfile;
        }
    });

    const [projectsOwnerKey, setProjectsOwnerKey] = useState(userKey);
    const [projects, setProjects] = useState(() => {
        const savedProjects = localStorage.getItem(projectsStorageKey);

        if (!savedProjects) {
            return [];
        }

        try {
            const parsedProjects = JSON.parse(savedProjects);
            return Array.isArray(parsedProjects) ? parsedProjects : [];
        } catch {
            return [];
        }
    });

    const [education, setEducation] = useState(() => {
        const savedEducation = localStorage.getItem(educationStorageKey);

        if (!savedEducation) {
            return [];
        }

        try {
            return JSON.parse(savedEducation);
        } catch  {
            return [];
        }
    });

    const [experiences, setExperiences] = useState(() => {
        const savedExperiences = localStorage.getItem(experiencesStorageKey);

        if (!savedExperiences) {
            return [];
        }

        try {
            return JSON.parse(savedExperiences);
        } catch  {
            return [];
        }
    });
    const [connections, setConnections] = useState(() => {
    const savedConnections = localStorage.getItem(
        `talentforge_connections_${userKey}`
    );

    if (!savedConnections) {
        return [];
    }

    try {
        return JSON.parse(savedConnections);
    } catch  {
        return [];
    }
});
useEffect(() => {
    localStorage.setItem(
        `talentforge_connections_${userKey}`,
        JSON.stringify(connections)
    );
    window.dispatchEvent(new CustomEvent("connectionsUpdated", { detail: { userKey, connections } }));
}, [connections, userKey]);
useEffect(() => {
    const handleSync = () => {
        try {
            const raw = localStorage.getItem(`talentforge_connections_${userKey}`);
            if (raw) {
                const parsed = JSON.parse(raw);
                if (Array.isArray(parsed)) setConnections(parsed);
            }
        } catch {}
    };
    window.addEventListener("connectionsUpdated", handleSync);
    window.addEventListener("storage", handleSync);
    return () => {
        window.removeEventListener("connectionsUpdated", handleSync);
        window.removeEventListener("storage", handleSync);
    };
}, [userKey]);
const [posts, setPosts] = useState(() => {
    const savedPosts = localStorage.getItem(
        `talentforge_posts_${userKey}`
    );

    if (!savedPosts) {
        return [];
    }

    try {
        return JSON.parse(savedPosts);
    } catch  {
        return [];
    }
});
useEffect(() => {
    try {
        localStorage.setItem(
            `talentforge_posts_${userKey}`,
            JSON.stringify(posts)
        );
    } catch (e) {
        console.error("Failed to save posts to localStorage:", e);
    }
}, [posts, userKey]);

    const [isEditing, setIsEditing] = useState(false);
    const [projectSyncNotice, setProjectSyncNotice] = useState(null);
    const projectSyncQueue = useRef(Promise.resolve());
    const [skillsInput, setSkillsInput] = useState("");
    const [interestsInput, setInterestsInput] = useState("");

    useEffect(() => {
        if (projectsOwnerKey === userKey) {
            return undefined;
        }

        let nextProjects = [];
        try {
            const savedProjects = localStorage.getItem(projectsStorageKey);
            const parsedProjects = savedProjects ? JSON.parse(savedProjects) : [];
            nextProjects = Array.isArray(parsedProjects) ? parsedProjects : [];
        } catch (error) {
            console.error("Failed to load profile projects from localStorage:", error);
        }
        let active = true;
        queueMicrotask(() => {
            if (!active) return;
            setProjects(nextProjects);
            setProjectsOwnerKey(userKey);
        });
        return () => {
            active = false;
        };
    }, [projectsOwnerKey, projectsStorageKey, userKey]);

    useEffect(() => {
        try {
            localStorage.setItem(
                profileStorageKey,
                JSON.stringify(profile)
            );
        } catch (e) {
            console.error("Failed to save profile to localStorage:", e);
        }
        if (user?.uid && String(user?.role || "").toUpperCase() === "STUDENT") {
            syncOwnStudentProfile(user, {
                ...profile,
                avatar: user?.avatar || user?.profileImage || user?.photoURL || profile?.avatar || "",
                projects,
                education,
                experiences,
            }).catch((syncError) => {
                console.error("Failed to sync student profile directory:", syncError);
            });
        }
    }, [profile, profileStorageKey, projects, education, experiences, user]);

    useEffect(() => {
        if (projectsOwnerKey !== userKey) {
            return;
        }
        try {
            localStorage.setItem(
                projectsStorageKey,
                JSON.stringify(projects)
            );
        } catch (e) {
            console.error("Failed to save projects to localStorage:", e);
        }
    }, [projects, projectsOwnerKey, projectsStorageKey, userKey]);

    useEffect(() => {
        if (
            projectsOwnerKey !== userKey
            || !user?.uid
            || String(user.role || "").toUpperCase() !== "STUDENT"
            || String(user.status || "").toUpperCase() !== "ACTIVE"
        ) {
            return undefined;
        }

        let active = true;
        projectSyncQueue.current = projectSyncQueue.current
            .catch(() => undefined)
            .then(() => syncStudentProfileProjects(user, projects))
            .then(() => {
                if (active) {
                    setProjectSyncNotice({
                        type: "success",
                        message: "Profile projects are synced and available to approved mentors in your institution.",
                    });
                }
            })
            .catch((syncError) => {
                console.error("Failed to sync student profile projects:", syncError);
                if (active) {
                    const permissionDenied = syncError.code === "permission-denied"
                        || /missing or insufficient permissions/i.test(syncError.message || "");
                    setProjectSyncNotice({
                        type: "error",
                        message: permissionDenied
                            ? "Firestore denied project sync. Deploy the updated firestore.rules and verify this student account is active and email-verified."
                            : syncError.message || "Profile projects could not be synced with mentors.",
                    });
                }
            });

        return () => {
            active = false;
        };
    }, [projects, projectsOwnerKey, user, userKey]);

    useEffect(() => {
        localStorage.setItem(
            educationStorageKey,
            JSON.stringify(education)
        );
    }, [education, educationStorageKey]);

    useEffect(() => {
        localStorage.setItem(
            experiencesStorageKey,
            JSON.stringify(experiences)
        );
    }, [experiences, experiencesStorageKey]);

    useEffect(() => {
  if (!isEditing) return;

  queueMicrotask(() => {
    setSkillsInput(profile.skills.join(", "));
    setInterestsInput(profile.interests.join(", "));
  });
}, [isEditing, profile.skills, profile.interests]);

    function handleEdit() {
        setIsEditing(prev => !prev);
    }

    function handleProfileChange(field, value) {
        setProfile(prev => ({
            ...prev,
            [field]: value
        }));
    }

    function handleSkillsChange(value) {
        setSkillsInput(value);

        const skills = value
            .split(",")
            .map(skill => skill.trim())
            .filter(skill => skill.length > 0);

        setProfile(prev => ({
            ...prev,
            skills
        }));
    }

    function handleInterestsChange(value) {
        setInterestsInput(value);

        const interests = value
            .split(",")
            .map(interest => interest.trim())
            .filter(interest => interest.length > 0);

        setProfile(prev => ({
            ...prev,
            interests
        }));
    }
    function handleAddPost(post) {
    setPosts(prev => [
        ...prev,
        post
    ]);
}

function handleDeletePost(id) {
    setPosts(prev =>
        prev.filter(post => post.id !== id)
    );
}

    function handleSaveProfile() {
        updateCurrentUser(profile);
        setIsEditing(false);
    }

    function handleCoverChange(imageUrl) {
        setProfile(prev => {
            const updated = {
                ...prev,
                coverImage: imageUrl
            };
            updateCurrentUser({ coverImage: imageUrl });
            return updated;
        });
    }

    function handleAvatarChange(imageUrl) {
        setProfile(prev => {
            const updated = {
                ...prev,
                avatar: imageUrl,
                profileImage: imageUrl
            };
            updateCurrentUser({ avatar: imageUrl, profileImage: imageUrl });
            return updated;
        });
    }

    function handleAddSkill(skill) {
        const normalizedSkill = skill.trim();

        if (!normalizedSkill) {
            return;
        }

        setProfile(prev => {
            const exists = prev.skills.some(
                existingSkill =>
                    existingSkill.toLowerCase() === normalizedSkill.toLowerCase()
            );

            if (exists) {
                return prev;
            }

            return {
                ...prev,
                skills: [...prev.skills, normalizedSkill]
            };
        });
    }

    function handleRemoveSkill(skillToRemove) {
        setProfile(prev => ({
            ...prev,
            skills: prev.skills.filter(
                skill => skill !== skillToRemove
            )
        }));
    }

    function handleAddProject(project) {
        setProjects(prev => [
            ...prev,
            project
        ]);
    }

    function handleDeleteProject(id) {
        setProjects(prev =>
            prev.filter(project => project.id !== id)
        );
    }

    function handleAddExperience() {
        const role = window.prompt("Enter your role");

        if (!role) {
            return;
        }

        const company = window.prompt(
            "Enter company or organization"
        );

        if (!company) {
            return;
        }

        const duration = window.prompt(
            "Enter duration"
        );

        if (!duration) {
            return;
        }

        const description = window.prompt(
            "Enter description"
        );

        const newExperience = {
            id: Date.now(),
            role,
            company,
            duration,
            description: description || ""
        };

        setExperiences(prev => [
            ...prev,
            newExperience
        ]);
    }

    function handleDeleteExperience(id) {
        setExperiences(prev =>
            prev.filter(
                experience => experience.id !== id
            )
        );
    }

    function handleAddEducation(newEducation) {
        setEducation(prev => [
            ...prev,
            newEducation
        ]);
    }

    function handleDeleteEducation(id) {
        setEducation(prev =>
            prev.filter(item => item.id !== id)
        );
    }
    function handleAddConnection(connection) {
    setConnections(prev => [
        ...prev,
        connection
    ]);
}

function handleDeleteConnection(id) {
    setConnections(prev =>
        prev.filter(connection => connection.id !== id)
    );
}

    const stats = {
    projects: projects.length,
    connections: connections.length,
    profileViews: 0
};

    if (!user) {
        return (
            <div className="profile-loading">
                Loading profile...
            </div>
        );
    }

    return (
        <div className="profile-page">
            {projectSyncNotice && (
                <p
                    className={`profile-project-sync-notice is-${projectSyncNotice.type}`}
                    role={projectSyncNotice.type === "error" ? "alert" : "status"}
                >
                    {projectSyncNotice.message}
                </p>
            )}
            <ProfileHeader
                user={user}
                profile={profile}
                edit={handleEdit}
                isEditing={isEditing}
                onCoverChange={handleCoverChange}
                onAvatarChange={handleAvatarChange}
            />

            <ProfileStats stats={stats} />

            <ProfileTabs
                activeTab={activeTab}
                onTabChange={setActiveTab}
            />

            {activeTab === "Overview" && (
                <AboutSection profile={profile} />
            )}

            {activeTab === "Projects" && (
                <ProjectsSection
                    projects={projects}
                    onAdd={handleAddProject}
                    onDelete={handleDeleteProject}
                />
            )}

            {activeTab === "Skills" && (
                <SkillsSection
                    skills={profile.skills}
                    onAddSkill={handleAddSkill}
                    onRemoveSkill={handleRemoveSkill}
                />
            )}

            {activeTab === "Experience" && (
                <ExperienceSection
                    experiences={experiences}
                    onAdd={handleAddExperience}
                    onDelete={handleDeleteExperience}
                />
            )}

            {activeTab === "Education" && (
                <EducationSection
                    education={education}
                    onAdd={handleAddEducation}
                    onDelete={handleDeleteEducation}
                />
            )}

            {activeTab === "Connections" && (
    <ConnectionsSection
        connections={connections}
        onAdd={handleAddConnection}
        onDelete={handleDeleteConnection}
    />
)}

            {activeTab === "Activity" && (
    <PostsSection
        posts={posts}
        onAdd={handleAddPost}
        onDelete={handleDeletePost}
    />
)}

            {isEditing && (
                <EditProfileModal
                    profile={profile}
                    skillsInput={skillsInput}
                    interestsInput={interestsInput}
                    onChange={handleProfileChange}
                    onSkillsChange={handleSkillsChange}
                    onInterestsChange={handleInterestsChange}
                    onSave={handleSaveProfile}
                    onClose={() => setIsEditing(false)}
                />
            )}
        </div>
    );
}

export default Profile;
