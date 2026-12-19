import { useEffect, useState } from "react";
import { useSelector } from "react-redux";
import PostCard from "../Dashboard/PostCard";
import { useTranslation } from "react-i18next";
import "./Saved.css";

function Saved() {
    const { t } = useTranslation();
    const allPosts = useSelector((state) => state.posts.items);
    const [savedIds, setSavedIds] = useState([]);

    useEffect(() => {
        const loadSavedIds = () => {
            try {
                const ids = JSON.parse(
                    localStorage.getItem("talentforge_saved_posts") || "[]"
                );
                setSavedIds(Array.isArray(ids) ? ids : []);
            } catch (error) {
                console.error("Error loading saved post IDs:", error);
                setSavedIds([]);
            }
        };

        loadSavedIds();

        window.addEventListener("postsUpdated", loadSavedIds);
        window.addEventListener("storage", loadSavedIds);

        return () => {
            window.removeEventListener("postsUpdated", loadSavedIds);
            window.removeEventListener("storage", loadSavedIds);
        };
    }, []);

    const savedPosts = allPosts.filter((post) => savedIds.includes(post.id));

    return (
        <div className="saved-page">
            <div className="saved-header">
                <h1>{t("saved.title", "Saved Posts")}</h1>
                <p>{t("saved.subtitle", "Access your bookmarked opportunities and project listings.")}</p>
            </div>

            {savedPosts.length === 0 ? (
                <div className="saved-empty-state">
                    <div className="empty-icon-circle">
                        <i className="bi bi-bookmark"></i>
                    </div>
                    <h3>{t("saved.emptyTitle", "No Saved Posts")}</h3>
                    <p>{t("saved.emptySubtitle", "Click the bookmark button on any post to save it for later.")}</p>
                </div>
            ) : (
                <div className="saved-posts-grid">
                    {savedPosts.map(post => (
                        <PostCard
                            key={post.id}
                            post={post}
                        />
                    ))}
                </div>
            )}
        </div>
    );
}

export default Saved;
