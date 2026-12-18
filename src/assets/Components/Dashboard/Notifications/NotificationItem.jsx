import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useNotifications } from '../../../../context/NotificationContext';
import { useApplications } from '../../../../context/ApplicationContext';
import { useUser } from '../../../../context/UserContext';
import {
    acceptFirebaseConnectionRequest,
    removeOrDeclineFirebaseConnection,
} from '../../../../services/firebaseConnectionsService';
import { useTranslation } from 'react-i18next';

function NotificationItem({ notification }) {
    const { t } = useTranslation();
    const { toggleReadStatus, deleteNotification, markAsRead } = useNotifications();
    const { openApplication } = useApplications();
    const { currentUser } = useUser();
    const navigate = useNavigate();
    const [responding, setResponding] = useState(false);
    const [respondedState, setRespondedState] = useState('');

    const getTypeDetails = (type) => {
        switch (type) {
            case 'applications':
                return {
                    icon: 'bi-person-badge-fill',
                    badgeClass: 'badge-applications',
                    label: t('notifications.tabs.applications', 'Application')
                };
            case 'messages':
                return {
                    icon: 'bi-chat-dots-fill',
                    badgeClass: 'badge-messages',
                    label: t('notifications.tabs.messages', 'Message')
                };
            case 'posts':
                return {
                    icon: 'bi-megaphone-fill',
                    badgeClass: 'badge-posts',
                    label: t('notifications.tabs.posts', 'Post')
                };
            case 'connections':
            default:
                return {
                    icon: 'bi-people-fill',
                    badgeClass: 'badge-connections',
                    label: t('notifications.tabs.connections', 'Connection')
                };
        }
    };

    const details = getTypeDetails(notification.type);
    const canAcceptInline = Boolean(
        notification.type === 'connections'
        && notification.connectionId
        && notification.canRespond
        && !respondedState,
    );

    const handleAccept = async () => {
        if (!notification.connectionId || responding) return;
        setResponding(true);
        try {
            await acceptFirebaseConnectionRequest(currentUser?.uid, notification.connectionId);
            setRespondedState('accepted');
            markAsRead(notification.id);
        } catch (error) {
            console.error('Failed to accept connection from notification:', error);
            alert(error?.message || 'Could not accept connection request.');
        } finally {
            setResponding(false);
        }
    };

    const handleDecline = async () => {
        if (!notification.connectionId || responding) return;
        setResponding(true);
        try {
            await removeOrDeclineFirebaseConnection(notification.connectionId);
            setRespondedState('declined');
            markAsRead(notification.id);
        } catch (error) {
            console.error('Failed to decline connection from notification:', error);
            alert(error?.message || 'Could not decline connection request.');
        } finally {
            setResponding(false);
        }
    };

    const handleActionClick = () => {
        if (!notification.read) {
            markAsRead(notification.id);
        }
        if (notification.applicationId) {
            openApplication(notification.applicationId);
        } else if (notification.actionUrl && typeof notification.actionUrl === 'string' && notification.actionUrl.startsWith('/') && !notification.actionUrl.includes('://')) {
            navigate(notification.actionUrl);
        }
    };

    return (
        <div className={`notification-card ${!notification.read ? 'unread' : ''}`}>
            <div className="card-left">
                <div className={`icon-avatar ${details.badgeClass}`}>
                    <i className={`bi ${details.icon}`}></i>
                </div>
            </div>

            <div className="card-center">
                <div className="card-header-row">
                    <span className={`type-badge ${details.badgeClass}`}>
                        <i className={`bi ${details.icon}`}></i> {details.label}
                    </span>
                    <span className="card-time">{notification.timestamp || (notification.createdAt ? new Date(notification.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '')}</span>
                </div>

                <h3 className="card-title">{notification?.title || "Notification"}</h3>
                <p className="card-message">{notification?.message || ""}</p>

                {notification?.user && (
                    <div className="user-subtitle">
                        <i className="bi bi-person"></i> {notification.user.name || "User"} • {notification.user.role || ""}
                    </div>
                )}
            </div>

            <div className="card-right">
                {canAcceptInline && (
                    <>
                        <button
                            type="button"
                            className="btn-action btn-notif-accept"
                            disabled={responding}
                            onClick={handleAccept}
                        >
                            <i className="bi bi-check-lg" aria-hidden="true"></i> Accept
                        </button>
                        <button
                            type="button"
                            className="btn-action btn-notif-decline"
                            disabled={responding}
                            onClick={handleDecline}
                        >
                            <i className="bi bi-x-lg" aria-hidden="true"></i> Decline
                        </button>
                    </>
                )}

                {respondedState === 'accepted' && (
                    <span className="notif-responded-pill is-accepted">Accepted</span>
                )}
                {respondedState === 'declined' && (
                    <span className="notif-responded-pill is-declined">Declined</span>
                )}

                {(notification.actionUrl || notification.applicationId) && !canAcceptInline && (
                    <button className="btn-action" onClick={handleActionClick}>
                        {notification.type === 'messages'
                            ? t('notifications.reply', 'Reply')
                            : t('notifications.viewDetails', 'View Details')} <i className="bi bi-arrow-right-short"></i>
                    </button>
                )}

                <button
                    className="btn-icon-action"
                    onClick={() => toggleReadStatus(notification.id)}
                    title={notification.read ? t('notifications.markAsUnread', 'Mark as unread') : t('notifications.markAsRead', 'Mark as read')}
                    aria-label={notification.read ? t('notifications.markAsUnread', 'Mark as unread') : t('notifications.markAsRead', 'Mark as read')}
                >
                    <i className={`bi ${notification.read ? 'bi-envelope' : 'bi-envelope-open'}`}></i>
                </button>

                <button
                    className="btn-icon-action delete"
                    onClick={() => deleteNotification(notification.id)}
                    title={t('notifications.delete', 'Delete notification')}
                    aria-label={t('notifications.delete', 'Delete notification')}
                >
                    <i className="bi bi-trash"></i>
                </button>
            </div>
        </div>
    );
}

export default NotificationItem;
