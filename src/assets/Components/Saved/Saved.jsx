import { useEffect, useMemo, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import PostCard from "../Dashboard/PostCard";
import { useUser } from "../../../context/UserContext";
import { updatePost as updatePostInStore } from "../../../features/posts/postsSlice";
import { getUserVotes, togglePostVote } from "../../../services/postsService";
import { useTranslation } from "react-i18next";
import "./Saved.css";

function Saved() {
    const { t } = useTranslation();
    const { currentUser } = useUser();
    const dispatch = useDispatch();
    const allPosts = useSelector((state) => state.posts.items);
    const [savedIds, setSavedIds] = useState([]);
    const [likedPosts, setLikedPosts] = useState(() => new Set());
    const [pendingVotes, setPendingVotes] = useState(() => new Set());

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

    const savedPosts = useMemo(
        () => allPosts.filter((post) => savedIds.includes(post.id)),
        [allPosts, savedIds]
    );

    const savedPostIdsKey = useMemo(
        () => savedPosts.map((post) => post.id).filter(Boolean).join(","),
        [savedPosts]
    );

    useEffect(() => {
        if (!currentUser?.uid || !savedPostIdsKey) {
            return;
        }

        let cancelled = false;
        getUserVotes(savedPostIdsKey.split(","))
            .then((votes) => {
                if (!cancelled) {
                    setLikedPosts(votes);
                }
            })
            .catch((error) => {
                console.error("Failed to load saved post likes:", error);
            });

        return () => {
            cancelled = true;
        };
    }, [currentUser?.uid, savedPostIdsKey]);

    const handleToggleUpvote = async (postId) => {
        if (!postId || pendingVotes.has(postId)) return;

        const targetPost = allPosts.find((item) => item.id === postId);
        const previousCount = Number(targetPost?.upvoteCount) || 0;
        const wasLiked = likedPosts.has(postId);
        const optimisticCount = wasLiked
            ? Math.max(0, previousCount - 1)
            : previousCount + 1;

        setPendingVotes((prev) => new Set(prev).add(postId));
        setLikedPosts((prev) => {
            const next = new Set(prev);
            if (wasLiked) {
                next.delete(postId);
            } else {
                next.add(postId);
            }
            return next;
        });
        dispatch(updatePostInStore({ id: postId, updates: { upvoteCount: optimisticCount } }));

        try {
            const result = await togglePostVote(postId);
            setLikedPosts((prev) => {
                const next = new Set(prev);
                if (result.liked) {
                    next.add(postId);
                } else {
                    next.delete(postId);
                }
                return next;
            });
            dispatch(updatePostInStore({ id: postId, updates: { upvoteCount: result.upvoteCount } }));
        } catch (error) {
            console.error("Failed to toggle post like:", error);
            setLikedPosts((prev) => {
                const next = new Set(prev);
                if (wasLiked) {
                    next.add(postId);
                } else {
                    next.delete(postId);
                }
                return next;
            });
            dispatch(updatePostInStore({ id: postId, updates: { upvoteCount: previousCount } }));
        } finally {
            setPendingVotes((prev) => {
                const next = new Set(prev);
                next.delete(postId);
                return next;
            });
        }
    };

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
                            currentUser={currentUser}
                            upvoteCount={Number(post.upvoteCount) || 0}
                            hasUpvoted={Boolean(currentUser?.uid && likedPosts.has(post.id))}
                            votePending={pendingVotes.has(post.id)}
                            onToggleUpvote={() => handleToggleUpvote(post.id)}
                        />
                    ))}
                </div>
            )}
        </div>
    );
}

export default Saved;
