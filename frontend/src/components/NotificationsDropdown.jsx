import React, { useState, useRef, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell,
  Check,
  X,
  Calendar,
  Video,
  Clock,
  ExternalLink,
  CheckCircle2,
  XCircle,
  CalendarX,
  CalendarClock,
  Target,
  CheckSquare,
  Sparkles,
  CheckCheck,
  Trash2,
  RefreshCw,
  AlertCircle,
  Eye,
} from 'lucide-react';
import { formatRelativeTime } from '../utils/dateFormatter.js';
import { useNotifications } from '../hooks/useNotifications.js';

export const NotificationsDropdown = ({ invitations = [], onRespond }) => {
  const navigate = useNavigate();
  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState('all'); // 'all' | 'unread'
  const [showAllModal, setShowAllModal] = useState(false);
  const [respondedMap, setRespondedMap] = useState({});
  const dropdownRef = useRef(null);

  const {
    notifications,
    unreadCount,
    loading,
    error,
    markAsRead,
    markAllAsRead,
    dismissNotification,
    refreshNotifications,
  } = useNotifications();

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // When dropdown opens, automatically mark unread notifications as seen / read
  const handleToggleDropdown = () => {
    const nextState = !isOpen;
    setIsOpen(nextState);
    if (nextState && unreadCount > 0) {
      markAllAsRead();
    }
  };

  // Handle accepting / declining meeting invitations
  const handleRespondInvite = async (n, status) => {
    const notifId = n._id || n.id;
    setRespondedMap((prev) => ({ ...prev, [notifId]: status }));
    markAsRead(notifId);

    // Resolve target invitation id: metadata.invitationId -> invitations prop -> notifId/meetingId
    let targetInvId = n.metadata?.invitationId;
    if (!targetInvId && Array.isArray(invitations) && invitations.length > 0) {
      const matched = invitations.find(
        (i) =>
          String(i.meetingId) === String(n.meetingId) ||
          i.meetingIdString === n.meetingId ||
          (i.meetingCode && i.meetingCode === n.metadata?.meetingCode)
      );
      if (matched) targetInvId = matched._id || matched.id;
    }
    const finalId = targetInvId || n.meetingId || notifId;

    if (onRespond) {
      try {
        await onRespond(finalId, status);
      } catch (err) {
        console.warn('[NotificationsDropdown] Respond error:', err);
      }
    }
  };

  // Icon based on notification type
  const getNotificationIcon = (type) => {
    switch (type) {
      case 'meeting_reminder':
        return <Clock className="w-4 h-4 text-indigo-500" />;
      case 'meeting_invitation':
      case 'invitation_received':
        return <Video className="w-4 h-4 text-blue-500" />;
      case 'meeting_updated':
      case 'meeting_rescheduled':
        return <CalendarClock className="w-4 h-4 text-amber-500" />;
      case 'meeting_cancelled':
        return <CalendarX className="w-4 h-4 text-rose-500" />;
      case 'task_reminder':
        return <CheckSquare className="w-4 h-4 text-emerald-500" />;
      case 'goal_reminder':
        return <Target className="w-4 h-4 text-purple-500" />;
      case 'event_reminder':
        return <Calendar className="w-4 h-4 text-sky-500" />;
      case 'event_updated':
        return <Sparkles className="w-4 h-4 text-teal-500" />;
      case 'invitation_accepted':
        return <CheckCircle2 className="w-4 h-4 text-emerald-500" />;
      case 'invitation_declined':
        return <XCircle className="w-4 h-4 text-rose-500" />;
      default:
        return <Bell className="w-4 h-4 text-indigo-500" />;
    }
  };

  // Format schedule text for items
  const formatScheduleBadge = (itemDate, itemTimeStr) => {
    if (!itemDate && !itemTimeStr) return null;
    const d = itemDate ? new Date(itemDate) : null;
    const isValidDate = d && !isNaN(d.getTime());

    let dateText = '';
    if (isValidDate) {
      const today = new Date();
      if (d.toDateString() === today.toDateString()) {
        dateText = 'Today';
      } else {
        dateText = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      }
    }

    const timeText = itemTimeStr || (isValidDate ? d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true }) : '');

    if (dateText && timeText) return `${dateText} • ${timeText}`;
    return dateText || timeText;
  };

  // Handle clicking on notification card to navigate to target item
  const handleItemClick = (notif) => {
    const notifId = notif._id || notif.id;
    if (!notif.read) {
      markAsRead(notifId);
    }
    setIsOpen(false);

    const itemType = notif.itemType || 'meeting';
    const targetId = notif.itemId || notif.meetingId;

    if (itemType === 'meeting' && targetId) {
      navigate(`/meet/${targetId}`);
    } else {
      navigate('/calendar');
    }
  };

  // Filter out participant joins/leaves and deduplicate invitation notifications by meetingId
  const displayNotifications = useMemo(() => {
    const seenInvites = new Set();
    return notifications.filter((n) => {
      // Exclude participant join and leave events
      if (
        n.type === 'participant_joined' ||
        n.type === 'participant_left' ||
        String(n.type || '').toLowerCase().includes('participant')
      ) {
        return false;
      }
      const isInvite = n.type === 'meeting_invitation' || n.type === 'invitation_received';
      if (isInvite && n.meetingId) {
        const key = `invite_${n.meetingId}`;
        if (seenInvites.has(key)) return false;
        seenInvites.add(key);
      }
      return true;
    });
  }, [notifications]);

  const filteredNotifications = displayNotifications.filter((n) => {
    if (activeTab === 'unread') return !n.read;
    return true;
  });

  return (
    <div className="relative" ref={dropdownRef}>
      {/* Header Bell Trigger Button */}
      <button
        type="button"
        onClick={handleToggleDropdown}
        aria-label="Open notifications"
        aria-expanded={isOpen}
        className="relative p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition focus:outline-none cursor-pointer"
      >
        <Bell className="w-5 h-5" />
        {unreadCount > 0 && !isOpen && (
          <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 bg-indigo-600 text-white text-[10px] font-bold rounded-full flex items-center justify-center shadow-sm animate-pulse">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {/* Single Notification Dropdown Panel */}
      {isOpen && (
        <div className="absolute right-0 mt-2 w-[calc(100vw-1.5rem)] max-w-sm sm:w-96 bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 z-50 overflow-hidden animate-fadeIn flex flex-col max-h-[85vh]">
          {/* Panel Header */}
          <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-900/50 shrink-0">
            <div className="flex items-center gap-2">
              <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                Notifications
              </h3>
              {unreadCount > 0 && (
                <span className="text-[11px] bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 font-bold px-2 py-0.5 rounded-full">
                  {unreadCount} unread
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={markAllAsRead}
                  className="text-xs text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 font-semibold hover:underline flex items-center gap-1 cursor-pointer"
                  title="Mark all as read"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  <span>Mark all read</span>
                </button>
              )}
            </div>
          </div>

          {/* Filter Tabs */}
          <div className="flex border-b border-slate-100 dark:border-slate-800 bg-slate-50/30 dark:bg-slate-900/30 text-xs px-3 pt-1 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('all')}
              className={`px-3 py-1.5 font-semibold border-b-2 transition cursor-pointer ${
                activeTab === 'all'
                  ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400'
                  : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              All ({displayNotifications.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('unread')}
              className={`px-3 py-1.5 font-semibold border-b-2 transition cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'unread'
                  ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400'
                  : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <span>Unread</span>
              {unreadCount > 0 && (
                <span className="w-2 h-2 rounded-full bg-indigo-600" />
              )}
            </button>
          </div>

          {/* List Area */}
          <div className="overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80 flex-1">
            {loading ? (
              <div className="p-8 text-center space-y-3">
                <div className="w-6 h-6 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto" />
                <p className="text-xs text-slate-400 font-medium">Loading notifications...</p>
              </div>
            ) : error ? (
              <div className="p-6 text-center">
                <AlertCircle className="w-8 h-8 mx-auto text-amber-500 mb-2" />
                <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  {error}
                </p>
                <button
                  type="button"
                  onClick={refreshNotifications}
                  className="mt-2 text-xs text-indigo-600 hover:underline flex items-center gap-1 mx-auto cursor-pointer font-medium"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Retry</span>
                </button>
              </div>
            ) : filteredNotifications.length === 0 ? (
              <div className="p-8 text-center text-slate-500 dark:text-slate-400">
                <div className="w-12 h-12 rounded-full bg-indigo-50 dark:bg-indigo-950/50 flex items-center justify-center mx-auto mb-2 text-indigo-500">
                  <Bell className="w-6 h-6" />
                </div>
                <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                  {activeTab === 'unread' ? 'No unread notifications' : 'No notifications'}
                </p>
                <p className="text-xs text-slate-400 mt-1">
                  You're all caught up on your reminders and calendar updates.
                </p>
              </div>
            ) : (
              filteredNotifications.map((n) => {
                const notifId = n._id || n.id;
                const scheduleBadge = formatScheduleBadge(n.itemDate, n.itemTimeStr);
                const isInvite = n.type === 'meeting_invitation' || n.type === 'invitation_received';

                return (
                  <div
                    key={notifId}
                    onClick={() => handleItemClick(n)}
                    className={`p-3.5 transition group cursor-pointer relative ${
                      !n.read
                        ? 'bg-indigo-50/40 dark:bg-indigo-950/25 hover:bg-indigo-50/70 dark:hover:bg-indigo-950/40'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      {/* Icon */}
                      <div className="w-8 h-8 rounded-xl bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80 flex items-center justify-center shrink-0 mt-0.5 shadow-2xs">
                        {getNotificationIcon(n.type)}
                      </div>

                      {/* Content */}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-1.5">
                          <p className="text-xs font-bold text-slate-900 dark:text-white truncate flex items-center gap-1.5">
                            {!n.read && (
                              <span className="w-1.5 h-1.5 rounded-full bg-indigo-600 shrink-0" />
                            )}
                            <span>{n.title}</span>
                          </p>
                          <span className="text-[10px] text-slate-400 shrink-0 font-medium">
                            {formatRelativeTime(n.createdAt)}
                          </span>
                        </div>

                        <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
                          {n.message}
                        </p>

                        {/* Schedule badge (Date & Start Time) */}
                        {scheduleBadge && (
                          <div className="inline-flex items-center gap-1 mt-1.5 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                            <Clock className="w-2.5 h-2.5 text-indigo-500" />
                            <span>{scheduleBadge}</span>
                          </div>
                        )}

                        {/* Meeting Invitation Actions */}
                        {isInvite && (
                          <div
                            className="mt-2 pt-1"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {respondedMap[notifId] === 'accepted' || n.metadata?.invitationStatus === 'accepted' ? (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 rounded-lg">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Invitation Accepted</span>
                              </span>
                            ) : respondedMap[notifId] === 'declined' || n.metadata?.invitationStatus === 'declined' ? (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 border border-rose-500/20 rounded-lg">
                                <XCircle className="w-3.5 h-3.5" />
                                <span>Invitation Declined</span>
                              </span>
                            ) : (
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => handleRespondInvite(n, 'accepted')}
                                  className="px-2.5 py-1 text-[11px] font-semibold bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg transition shadow-2xs flex items-center gap-1 cursor-pointer"
                                >
                                  <Check className="w-3 h-3" />
                                  <span>Accept</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleRespondInvite(n, 'declined')}
                                  className="px-2.5 py-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition cursor-pointer"
                                >
                                  <X className="w-3 h-3" />
                                  <span>Decline</span>
                                </button>
                              </div>
                            )}
                          </div>
                        )}

                        {/* Card Footer Controls */}
                        <div
                          className="flex items-center justify-between mt-2 pt-1 border-t border-slate-100 dark:border-slate-800/60"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {n.meetingId ? (
                            <button
                              type="button"
                              onClick={() => handleItemClick(n)}
                              className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                            >
                              <span>Open Session</span>
                              <ExternalLink className="w-3 h-3" />
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setIsOpen(false);
                                navigate('/calendar');
                              }}
                              className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                            >
                              <span>View in Calendar</span>
                              <ExternalLink className="w-3 h-3" />
                            </button>
                          )}

                          <div className="flex items-center gap-2">
                            {!n.read && (
                              <button
                                type="button"
                                onClick={() => markAsRead(notifId)}
                                className="text-[10px] text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 font-semibold cursor-pointer"
                                title="Mark as read"
                              >
                                Mark read
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => dismissNotification(notifId)}
                              className="text-slate-400 hover:text-rose-500 p-1 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                              title="Dismiss notification"
                              aria-label="Dismiss notification"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Panel Footer: View All Notifications Option */}
          <div className="p-2.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 flex items-center justify-between text-xs shrink-0">
            <button
              type="button"
              onClick={() => {
                setShowAllModal(true);
                setIsOpen(false);
              }}
              className="text-xs text-indigo-600 dark:text-indigo-400 font-semibold hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>View All Notifications ({displayNotifications.length})</span>
            </button>
            <span className="text-[10px] text-slate-400">
              Vilo Calendar Reminders
            </span>
          </div>
        </div>
      )}

      {/* Full-view Modal for "View All Notifications" */}
      {showAllModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fadeIn">
          <div className="w-full max-w-2xl bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col max-h-[85vh]">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-800/50">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Bell className="w-5 h-5 text-indigo-600" />
                  <span>All Notifications</span>
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Complete chronological history of reminders, invitations, and calendar updates
                </p>
              </div>
              <div className="flex items-center gap-2">
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={markAllAsRead}
                    className="px-3 py-1 text-xs font-semibold bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-300 rounded-lg hover:bg-indigo-100 transition cursor-pointer"
                  >
                    Mark all read
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowAllModal(false)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 p-2 flex-1">
              {displayNotifications.length === 0 ? (
                <div className="p-12 text-center text-slate-400">
                  <Bell className="w-10 h-10 mx-auto text-slate-300 mb-2" />
                  <p className="font-semibold text-slate-600 dark:text-slate-300">
                    No notifications stored
                  </p>
                </div>
              ) : (
                displayNotifications.map((n) => {
                  const notifId = n._id || n.id;
                  const scheduleBadge = formatScheduleBadge(n.itemDate, n.itemTimeStr);
                  return (
                    <div
                      key={notifId}
                      className={`p-4 rounded-xl transition ${
                        !n.read
                          ? 'bg-indigo-50/40 dark:bg-indigo-950/20'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0">
                          {getNotificationIcon(n.type)}
                        </div>
                        <div className="flex-1">
                          <div className="flex items-center justify-between">
                            <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                              {n.title}
                            </h4>
                            <span className="text-xs text-slate-400">
                              {formatRelativeTime(n.createdAt)}
                            </span>
                          </div>
                          <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                            {n.message}
                          </p>
                          {scheduleBadge && (
                            <span className="inline-flex items-center gap-1 mt-2 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                              <Clock className="w-3 h-3 text-indigo-500" />
                              <span>{scheduleBadge}</span>
                            </span>
                          )}
                          <div className="flex items-center justify-between mt-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                            {n.meetingId ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setShowAllModal(false);
                                  handleItemClick(n);
                                }}
                                className="text-xs font-semibold text-indigo-600 hover:underline flex items-center gap-1 cursor-pointer"
                              >
                                <span>Open meeting room</span>
                                <ExternalLink className="w-3 h-3" />
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setShowAllModal(false);
                                  navigate('/calendar');
                                }}
                                className="text-xs font-semibold text-indigo-600 hover:underline flex items-center gap-1 cursor-pointer"
                              >
                                <span>Open Calendar</span>
                                <ExternalLink className="w-3 h-3" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => dismissNotification(notifId)}
                              className="text-xs text-rose-500 hover:underline flex items-center gap-1 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Dismiss</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default NotificationsDropdown;
