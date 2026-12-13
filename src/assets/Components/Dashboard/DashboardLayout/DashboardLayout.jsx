
import { useEffect, useState } from "react";
import { useDispatch } from "react-redux";

import Sidebar from "../Sidebar/Sidebar";
import Header from "../Header/Header";
import { useUser } from "../../../../context/UserContext";
import {
    setPosts,
    setPostsLoading,
    setPostsError,
} from "../../../../features/posts/postsSlice";
import { subscribeToPosts } from "../../../../services/postsService";
import { normalizePosts } from "../recommendationUtils";

function DashboardLayout({ children }) {
    const [isMobileLayout, setIsMobileLayout] = useState(
        () => window.innerWidth < 1024
    );
    const [sidebarOpen, setSidebarOpen] = useState(
        () => window.innerWidth >= 1024
    );
    const { currentUser } = useUser();
    const dispatch = useDispatch();

    function toggleSidebar() {
        setSidebarOpen((previous) => !previous);
    }

    function closeMobileSidebar() {
        if (isMobileLayout) setSidebarOpen(false);
    }

    useEffect(() => {
        const syncLayout = () => {
            const mobile = window.innerWidth < 1024;
            setIsMobileLayout(mobile);
            setSidebarOpen(!mobile);
        };

        window.addEventListener("resize", syncLayout);
        return () => window.removeEventListener("resize", syncLayout);
    }, []);

    useEffect(() => {
        if (!isMobileLayout || !sidebarOpen) return undefined;

        const previousOverflow = document.body.style.overflow;
        const closeOnEscape = (event) => {
            if (event.key === "Escape") setSidebarOpen(false);
        };

        document.body.style.overflow = "hidden";
        window.addEventListener("keydown", closeOnEscape);

        return () => {
            document.body.style.overflow = previousOverflow;
            window.removeEventListener("keydown", closeOnEscape);
        };
    }, [isMobileLayout, sidebarOpen]);

    useEffect(() => {
        if (!currentUser?.uid) {
            dispatch(setPosts([]));
            return;
        }

        let unsubscribe;

        dispatch(setPostsLoading());

        try {
            unsubscribe = subscribeToPosts(
                (firestorePosts) => {
                    dispatch(setPosts(normalizePosts(firestorePosts)));
                },
                (error) => {
                    console.error("Failed to load community posts:", error);
                    dispatch(setPostsError(error.message));
                }
            );
        } catch (error) {
            console.error("Could not subscribe to community posts:", error);
            dispatch(setPostsError(error.message));
        }

        return () => {
            if (unsubscribe) {
                unsubscribe();
            }
        };
    }, [currentUser?.uid, dispatch]);

    return (
        <div className="dashboard">
            <Header toggleSidebar={toggleSidebar} />

            <div className={`dashboard_body ${!isMobileLayout && !sidebarOpen ? "sidebar-collapsed" : ""}`}>
                {isMobileLayout && sidebarOpen && (
                    <button
                        type="button"
                        className="sidebar-backdrop"
                        aria-label="Close navigation menu"
                        onClick={() => setSidebarOpen(false)}
                    />
                )}
                <Sidebar
                    sidebarOpen={sidebarOpen}
                    onNavigate={closeMobileSidebar}
                />

                <main className="dashboard_main">
                    {children}
                </main>
            </div>
        </div>
    );
}

export default DashboardLayout;
