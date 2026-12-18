import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import { useMessages } from "../../../../context/MessageContext";
import { useUser } from "../../../../context/UserContext";
import { subscribeStudentDirectory } from "../../../../services/studentDirectoryService";
import {
    acceptFirebaseConnectionRequest,
    sendFirebaseConnectionRequest,
    subscribeUserConnections,
} from "../../../../services/firebaseConnectionsService";
import "./MessagesPage.css";

function formatRelativeTime(dateString) {
    if (!dateString) return "";
    try {
        const date = new Date(dateString);
        const now = new Date();
        const diffMs = now - date;
        const diffMins = Math.floor(diffMs / 60000);
        const diffHours = Math.floor(diffMins / 60);
        const diffDays = Math.floor(diffHours / 24);

        if (diffDays > 0) return `${diffDays}d ago`;
        if (diffHours > 0) return `${diffHours}h ago`;
        if (diffMins > 0) return `${diffMins}m ago`;
        return "Just now";
    } catch {
        return "";
    }
}

function connectionStatusLabel(status) {
    if (status === "connected") return "Connected";
    if (status === "pending_outgoing") return "Request sent";
    if (status === "pending_incoming") return "Respond to invite";
    return "Not connected";
}

function MessagesPage() {
    const [searchParams] = useSearchParams();
    const navigate = useNavigate();
    const { currentUser, isPro, openUpgradeModal } = useUser();
    const myId = currentUser?.uid || currentUser?.id || "";

    const {
        messages,
        sendMessage,
        markConversationAsRead,
        clearConversation
    } = useMessages();

    const targetUserId = searchParams.get("user") || "";

    const [selectedConversationId, setSelectedConversationId] = useState(targetUserId);
    const [searchQuery, setSearchQuery] = useState("");
    const [messageInput, setMessageInput] = useState("");
    const [showMobileChat, setShowMobileChat] = useState(Boolean(targetUserId));
    const [directoryStudents, setDirectoryStudents] = useState([]);
    const [connectionState, setConnectionState] = useState({
        activeConnections: [],
        incomingRequests: [],
        outgoingRequests: [],
        statusByUserId: {},
        weeklyCount: 0,
    });
    const [connectionActionBusy, setConnectionActionBusy] = useState(false);

    const messagesEndRef = useRef(null);
    const inputRef = useRef(null);

    useEffect(() => {
        const unsubscribe = subscribeStudentDirectory(
            myId,
            (students) => setDirectoryStudents(students),
            (error) => console.error("Failed to load Firebase students for messaging:", error),
        );
        return unsubscribe;
    }, [myId]);

    useEffect(() => {
        const unsubscribe = subscribeUserConnections(
            myId,
            (state) => setConnectionState(state),
            (error) => console.error("Failed to load Firebase connections for messaging:", error),
        );
        return unsubscribe;
    }, [myId]);

    const peerDirectory = useMemo(() => {
        const map = new Map();
        directoryStudents.forEach((student) => {
            map.set(student.uid || student.id, student);
        });
        connectionState.activeConnections.forEach((conn) => {
            const existing = map.get(conn.id) || {};
            map.set(conn.id, { ...existing, ...conn });
        });
        connectionState.incomingRequests.forEach((req) => {
            const existing = map.get(req.studentId) || {};
            map.set(req.studentId, { ...existing, ...req.student });
        });
        connectionState.outgoingRequests.forEach((req) => {
            const existing = map.get(req.id) || {};
            map.set(req.id, { ...existing, ...req });
        });
        return map;
    }, [directoryStudents, connectionState]);

    const conversations = useMemo(() => {
        const convMap = new Map();

        // 1. Add all connected Firebase accounts first
        connectionState.activeConnections.forEach((conn) => {
            if (conn?.id && !convMap.has(conn.id)) {
                convMap.set(conn.id, []);
            }
        });

        // 2. Include explicit ?user=<uid> target if present
        if (targetUserId && !convMap.has(targetUserId)) {
            convMap.set(targetUserId, []);
        }

        // 3. Attach messages only to connected accounts (or explicit target), ignoring orphaned dummy IDs
        messages.forEach((msg) => {
            const peerId = msg.conversationId || (msg.senderId === myId ? msg.recipientId : msg.senderId);
            if (!peerId || !convMap.has(peerId)) return;
            convMap.get(peerId).push(msg);
        });

        const list = [];
        convMap.forEach((msgList, cId) => {
            const peer = peerDirectory.get(cId) || {
                id: cId,
                name: "Student",
                role: "Student",
                avatar: "",
                availability: "open"
            };

            const sortedMsgs = [...msgList].sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));
            const lastMsg = sortedMsgs[sortedMsgs.length - 1] || null;
            const unreadCount = sortedMsgs.filter((m) => !m.read && m.senderId !== myId).length;
            const connectionStatus = connectionState.statusByUserId[cId] || "none";

            list.push({
                conversationId: cId,
                peer,
                messages: sortedMsgs,
                lastMessage: lastMsg,
                unreadCount,
                connectionStatus,
                lastTimestamp: lastMsg ? new Date(lastMsg.timestamp).getTime() : 0
            });
        });

        // Sort connected peers with recent messages first, then connected peers, then other Firebase students
        list.sort((a, b) => {
            if (b.lastTimestamp !== a.lastTimestamp) return b.lastTimestamp - a.lastTimestamp;
            const aConnected = a.connectionStatus === "connected" ? 1 : 0;
            const bConnected = b.connectionStatus === "connected" ? 1 : 0;
            if (bConnected !== aConnected) return bConnected - aConnected;
            return (a.peer.name || "").localeCompare(b.peer.name || "");
        });

        return list;
    }, [messages, connectionState, targetUserId, peerDirectory, myId]);

    const activeConversationId = selectedConversationId
        || targetUserId
        || conversations.find((c) => c.connectionStatus === "connected")?.conversationId
        || conversations[0]?.conversationId
        || "";

    useEffect(() => {
        if (activeConversationId) {
            markConversationAsRead(activeConversationId);
        }
    }, [activeConversationId, markConversationAsRead]);

    const scrollToBottom = useCallback(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }, []);

    useEffect(() => {
        scrollToBottom();
    }, [activeConversationId, messages, scrollToBottom]);

    const filteredConversations = useMemo(() => {
        if (!searchQuery.trim()) return conversations;
        const q = searchQuery.toLowerCase().trim();
        return conversations.filter((c) => {
            const name = (c.peer.name || "").toLowerCase();
            const college = (c.peer.college || "").toLowerCase();
            const lastText = (c.lastMessage?.text || "").toLowerCase();
            return name.includes(q) || college.includes(q) || lastText.includes(q);
        });
    }, [conversations, searchQuery]);

    const activeConversation = useMemo(() => {
        return conversations.find((c) => c.conversationId === activeConversationId) || null;
    }, [conversations, activeConversationId]);

    const activePeer = activeConversation?.peer || peerDirectory.get(activeConversationId) || {
        id: activeConversationId,
        name: "Student",
        role: "Student",
        avatar: "",
        availability: "open"
    };

    const activeConnectionStatus = connectionState.statusByUserId[activeConversationId] || "none";
    const isConnectedToActivePeer = activeConnectionStatus === "connected";

    const handleSelectConversation = (cId) => {
        setSelectedConversationId(cId);
        setShowMobileChat(true);
        markConversationAsRead(cId);
    };

    const handleConnectActivePeer = async () => {
        if (!activePeer?.id || connectionActionBusy) return;
        setConnectionActionBusy(true);
        try {
            if (activeConnectionStatus === "pending_incoming") {
                const incoming = connectionState.incomingRequests.find((req) => req.studentId === activePeer.id);
                if (incoming?.connectionId) {
                    await acceptFirebaseConnectionRequest(myId, incoming.connectionId);
                }
                return;
            }

            const result = await sendFirebaseConnectionRequest(currentUser, activePeer, {
                isPro,
                weeklyCount: connectionState.weeklyCount,
            });
            if (!result.success && result.reason === "QUOTA_EXCEEDED") {
                openUpgradeModal?.("Unlimited Connect Requests (Weekly Free limit of 5 reached)");
            }
        } catch (error) {
            console.error("Connection action failed:", error);
            alert(error?.message || "Could not update connection.");
        } finally {
            setConnectionActionBusy(false);
        }
    };

    const handleSendMessage = (e) => {
        if (e) e.preventDefault();
        const text = messageInput.trim();
        if (!text || !activeConversationId || !isConnectedToActivePeer) return;

        sendMessage({
            conversationId: activeConversationId,
            recipientId: activePeer.id,
            recipientName: activePeer.name,
            recipientAvatar: activePeer.avatar,
            text
        });

        setMessageInput("");
        setTimeout(() => inputRef.current?.focus(), 50);
    };

    const handleKeyDown = (e) => {
        if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            handleSendMessage();
        }
    };

    const handleSuggestionClick = (suggestionText) => {
        setMessageInput(suggestionText);
        inputRef.current?.focus();
    };

    const handleScheduleCollab = () => {
        const studentName = encodeURIComponent(activePeer.name || "");
        navigate(`/schedule?collabWith=${studentName}`);
    };

    return (
        <div className="messages-page-wrapper" data-testid="messages-page">
            <div className="messages-hub-container">
                {/* Left Panel: Conversations & Firebase Students */}
                <aside className={`conversations-sidebar ${showMobileChat ? "hidden-mobile" : ""}`}>
                    <div className="conversations-header">
                        <div className="conversations-title-row">
                            <h2>
                                <i className="bi bi-chat-dots"></i>
                                <span>Messaging</span>
                            </h2>
                        </div>

                        <div className="conversations-search-box">
                            <i className="bi bi-search"></i>
                            <input
                                type="search"
                                className="conversations-search-input"
                                placeholder="Search Firebase students..."
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                aria-label="Search students and conversations"
                            />
                        </div>
                    </div>

                    <div className="conversations-list" data-testid="conversations-list">
                        {filteredConversations.length > 0 ? (
                            filteredConversations.map((conv) => {
                                const isActive = conv.conversationId === activeConversationId;
                                const avatar = conv.peer.avatar;
                                const avail = conv.peer.availability || "open";

                                return (
                                    <button
                                        key={conv.conversationId}
                                        type="button"
                                        className={`conversation-card-item ${isActive ? "active" : ""}`}
                                        onClick={() => handleSelectConversation(conv.conversationId)}
                                        data-testid={`conv-item-${conv.conversationId}`}
                                    >
                                        <div className="conversation-avatar-wrap">
                                            {avatar ? (
                                                <img
                                                    src={avatar}
                                                    alt={conv.peer.name}
                                                    className="conversation-avatar-img"
                                                    onError={(e) => {
                                                        e.target.style.display = "none";
                                                        if (e.target.nextSibling) {
                                                            e.target.nextSibling.style.display = "flex";
                                                        }
                                                    }}
                                                />
                                            ) : null}
                                            <div
                                                className="conversation-avatar-fallback"
                                                style={{ display: avatar ? "none" : "flex" }}
                                            >
                                                {(conv.peer.name || "U").charAt(0).toUpperCase()}
                                            </div>
                                            <span className={`conversation-avail-dot ${avail}`} />
                                        </div>

                                        <div className="conversation-details">
                                            <div className="conversation-name-time">
                                                <h4 className="conversation-name">{conv.peer.name}</h4>
                                                {conv.lastMessage ? (
                                                    <span className="conversation-time">
                                                        {formatRelativeTime(conv.lastMessage.timestamp)}
                                                    </span>
                                                ) : (
                                                    <span className={`conv-status-pill is-${conv.connectionStatus}`}>
                                                        {connectionStatusLabel(conv.connectionStatus)}
                                                    </span>
                                                )}
                                            </div>

                                            <div className="conversation-preview-row">
                                                <p className="conversation-last-msg">
                                                    {conv.lastMessage
                                                        ? (conv.lastMessage.senderId === myId ? "You: " : "") + conv.lastMessage.text
                                                        : conv.connectionStatus === "connected"
                                                            ? "Connected — click to start chatting!"
                                                            : "Connect to unlock messaging"}
                                                </p>
                                                {conv.unreadCount > 0 && (
                                                    <span className="conversation-unread-badge">
                                                        {conv.unreadCount}
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                    </button>
                                );
                            })
                        ) : (
                            <div className="conversations-empty-list">
                                {searchQuery ? "No matching students found." : "No other student accounts in Firebase yet."}
                            </div>
                        )}
                    </div>
                </aside>

                {/* Right Panel: Active Conversation View */}
                {activeConversationId ? (
                    <main className={`chat-window-panel ${!showMobileChat ? "hidden-mobile" : ""}`}>
                        {/* Header */}
                        <header className="chat-header">
                            <div className="chat-header-profile">
                                <button
                                    type="button"
                                    className="chat-back-btn"
                                    onClick={() => setShowMobileChat(false)}
                                    aria-label="Back to conversations list"
                                >
                                    <i className="bi bi-chevron-left"></i>
                                </button>

                                {activePeer.avatar ? (
                                    <img
                                        src={activePeer.avatar}
                                        alt={activePeer.name}
                                        className="chat-peer-avatar"
                                    />
                                ) : (
                                    <div className="conversation-avatar-fallback">
                                        {(activePeer.name || "U").charAt(0).toUpperCase()}
                                    </div>
                                )}

                                <div className="chat-peer-info">
                                    <div className="chat-peer-name-row">
                                        <h3 className="chat-peer-name">{activePeer.name}</h3>
                                        <span className={`connection-avail-badge ${activePeer.availability || "open"}`}>
                                            {(activePeer.availability || "open").replace(/_/g, " ")}
                                        </span>
                                    </div>
                                    <p className="chat-peer-role">
                                        {activePeer.role || activePeer.major || "Student"}
                                        {activePeer.college ? ` • ${activePeer.college}` : ""}
                                    </p>
                                </div>
                            </div>

                            <div className="chat-header-actions">
                                {isConnectedToActivePeer ? (
                                    <>
                                        <button
                                            type="button"
                                            className="chat-action-btn"
                                            onClick={handleScheduleCollab}
                                            title="Schedule 1-on-1 collaboration in Planner"
                                        >
                                            <i className="bi bi-calendar-event"></i>
                                            <span>Schedule Collab</span>
                                        </button>
                                        <button
                                            type="button"
                                            className="chat-action-btn"
                                            onClick={() => clearConversation(activeConversationId)}
                                            title="Clear conversation history"
                                        >
                                            <i className="bi bi-trash3"></i>
                                        </button>
                                    </>
                                ) : (
                                    <button
                                        type="button"
                                        className="chat-connect-btn"
                                        disabled={connectionActionBusy || activeConnectionStatus === "pending_outgoing"}
                                        onClick={handleConnectActivePeer}
                                    >
                                        <i className={
                                            activeConnectionStatus === "pending_incoming"
                                                ? "bi bi-person-check"
                                                : activeConnectionStatus === "pending_outgoing"
                                                    ? "bi bi-hourglass-split"
                                                    : "bi bi-person-plus"
                                        } />
                                        <span>
                                            {activeConnectionStatus === "pending_incoming"
                                                ? "Accept Request"
                                                : activeConnectionStatus === "pending_outgoing"
                                                    ? "Request Sent"
                                                    : "Connect"}
                                        </span>
                                    </button>
                                )}
                            </div>
                        </header>

                        {/* Stream or Connection Gate */}
                        {isConnectedToActivePeer ? (
                            <>
                                <div className="chat-messages-stream" data-testid="chat-messages-stream">
                                    <div className="chat-intro-banner">
                                        {activePeer.avatar && (
                                            <img
                                                src={activePeer.avatar}
                                                alt={activePeer.name}
                                                className="chat-intro-avatar"
                                            />
                                        )}
                                        <h3>{activePeer.name}</h3>
                                        <p>You are connected on TalentForge. Start collaborating!</p>
                                    </div>

                                    {activeConversation?.messages?.map((msg) => {
                                        const isMe = msg.senderId === myId;
                                        return (
                                            <div
                                                key={msg.id}
                                                className={`chat-bubble-row ${isMe ? "sent" : "received"}`}
                                            >
                                                <div className="chat-bubble">
                                                    {msg.text}
                                                </div>
                                                <span className="chat-bubble-time">
                                                    {formatRelativeTime(msg.timestamp)}
                                                </span>
                                            </div>
                                        );
                                    })}
                                    <div ref={messagesEndRef} />
                                </div>

                                <footer className="chat-composer-section">
                                    <div className="chat-suggestion-chips">
                                        <button
                                            type="button"
                                            className="chat-suggestion-chip"
                                            onClick={() => handleSuggestionClick("Interested in collaborating on a project together!")}
                                        >
                                            👋 Project Collaboration
                                        </button>
                                        <button
                                            type="button"
                                            className="chat-suggestion-chip"
                                            onClick={() => handleSuggestionClick("Let's schedule a quick call this week!")}
                                        >
                                            ☕ Schedule Chat
                                        </button>
                                        <button
                                            type="button"
                                            className="chat-suggestion-chip"
                                            onClick={() => handleSuggestionClick("Thanks for connecting with me on TalentForge!")}
                                        >
                                            ✨ Thanks for connecting!
                                        </button>
                                    </div>

                                    <form onSubmit={handleSendMessage} className="chat-composer-form">
                                        <textarea
                                            ref={inputRef}
                                            className="chat-textarea"
                                            rows={1}
                                            value={messageInput}
                                            onChange={(e) => setMessageInput(e.target.value)}
                                            onKeyDown={handleKeyDown}
                                            placeholder="Write a message... (Press Enter to send)"
                                            aria-label="Message input"
                                            maxLength={800}
                                        />
                                        <button
                                            type="submit"
                                            className="chat-send-btn"
                                            disabled={!messageInput.trim()}
                                            aria-label="Send message"
                                            data-testid="chat-send-btn"
                                        >
                                            <i className="bi bi-send-fill"></i>
                                        </button>
                                    </form>
                                </footer>
                            </>
                        ) : (
                            <div className="chat-connection-gate" data-testid="chat-connection-gate">
                                <div className="chat-empty-icon">
                                    <i className={
                                        activeConnectionStatus === "pending_incoming"
                                            ? "bi bi-person-check"
                                            : activeConnectionStatus === "pending_outgoing"
                                                ? "bi bi-hourglass-split"
                                                : "bi bi-people"
                                    } />
                                </div>
                                <h3>
                                    {activeConnectionStatus === "pending_incoming"
                                        ? `${activePeer.name} wants to connect`
                                        : activeConnectionStatus === "pending_outgoing"
                                            ? `Connection request sent to ${activePeer.name}`
                                            : `Connect with ${activePeer.name} to message`}
                                </h3>
                                <p>
                                    {activeConnectionStatus === "pending_incoming"
                                        ? "Accept their connection request to unlock direct messaging."
                                        : activeConnectionStatus === "pending_outgoing"
                                            ? "Once they accept your request, you can message each other in real time."
                                            : "Only connected students can message each other on TalentForge."}
                                </p>
                                {activeConnectionStatus !== "pending_outgoing" && (
                                    <button
                                        type="button"
                                        className="chat-gate-btn"
                                        disabled={connectionActionBusy}
                                        onClick={handleConnectActivePeer}
                                    >
                                        {connectionActionBusy
                                            ? "Updating..."
                                            : activeConnectionStatus === "pending_incoming"
                                                ? "Accept & Start Messaging"
                                                : "Send Connection Request"}
                                    </button>
                                )}
                            </div>
                        )}
                    </main>
                ) : (
                    <div className="chat-empty-panel">
                        <div className="chat-empty-icon">
                            <i className="bi bi-chat-heart"></i>
                        </div>
                        <h3>Select a student</h3>
                        <p>Choose a connected student or send a connection request from the list on the left.</p>
                    </div>
                )}
            </div>
        </div>
    );
}

export default MessagesPage;
