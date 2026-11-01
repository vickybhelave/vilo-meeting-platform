import React, { useState, useEffect, useCallback } from 'react';
import {
  ShieldCheck,
  Users,
  Video,
  Bell,
  Sliders,
  Server,
  Search,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Trash2,
  Ban,
  Volume2,
  VolumeX,
  Clock,
  Calendar,
  Save,
  Check,
  X,
  ExternalLink,
  Play,
  Music,
  Download,
  Smartphone,
  Monitor,
  Apple,
  Upload,
  Globe,
  Edit3,
} from 'lucide-react';
import { adminService } from '../services/adminService.js';
import { useAuth } from '../hooks/useAuth.js';
import UserAvatar from '../components/UserAvatar.jsx';
import LoadingSpinner from '../components/LoadingSpinner.jsx';
import soundService, { SOUND_METADATA } from '../services/soundService.js';

export const AdminPage = () => {
  const { user: currentUser } = useAuth();
  const [activeTab, setActiveTab] = useState('overview'); // overview | users | meetings | settings | system
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [feedback, setFeedback] = useState(null);

  // Overview data
  const [overview, setOverview] = useState(null);

  // Users data
  const [users, setUsers] = useState([]);
  const [userQuery, setUserQuery] = useState('');
  const [userStatusFilter, setUserStatusFilter] = useState('all');

  // Meetings data
  const [meetings, setMeetings] = useState([]);
  const [meetingQuery, setMeetingQuery] = useState('');
  const [meetingStatusFilter, setMeetingStatusFilter] = useState('all');

  // Platform Settings data
  const [settings, setSettings] = useState({
    platformName: 'Vilo Meeting Platform',
    notifications: {
      soundAlertsEnabled: true,
      defaultReminderMinutes: 10,
      emailInvitesEnabled: true,
      browserPushEnabled: true,
      systemNotificationBanner: '',
    },
    meetings: {
      defaultDurationMinutes: 45,
      maxParticipantsDefault: 50,
      waitingRoomDefault: false,
      screenShareAllowedDefault: true,
      chatEnabledDefault: true,
    },
    calendar: {
      defaultReminderUnit: 'minute',
      defaultReminderValue: 10,
      defaultView: 'day',
      firstDayOfWeek: 0,
    },
  });

  // Live Sound Preview State for Super Admin
  const [activeSoundTest, setActiveSoundTest] = useState(null);
  const [soundPrefs, setSoundPrefs] = useState(() => soundService.loadPreferences());

  // Download Center Releases
  const [appReleases, setAppReleases] = useState([]);
  const [totalDownloads, setTotalDownloads] = useState(0);
  const [editingRelease, setEditingRelease] = useState(null);
  const [uploadPlatform, setUploadPlatform] = useState('windows');
  const [uploadFile, setUploadFile] = useState(null);
  const [uploadVersion, setUploadVersion] = useState('1.2.0');

  useEffect(() => {
    const unsub = soundService.subscribe((newPrefs) => {
      setSoundPrefs(newPrefs);
    });
    return () => unsub();
  }, []);

  const handlePreviewSound = async (key) => {
    setActiveSoundTest(key);
    try {
      await soundService.testSound(key);
    } catch (err) {
      showFeedback('error', err.message || `Failed to play audio preview for ${key}`);
    } finally {
      setTimeout(() => {
        setActiveSoundTest((curr) => (curr === key ? null : curr));
      }, 1200);
    }
  };

  const handleToggleSoundCategory = (categoryKey) => {
    soundService.savePreferences({ [categoryKey]: !soundPrefs[categoryKey] });
  };

  const handleSoundVolumeChange = (e) => {
    const vol = parseFloat(e.target.value);
    soundService.savePreferences({ volume: vol });
  };

  const showFeedback = (type, message) => {
    setFeedback({ type, message });
    setTimeout(() => setFeedback(null), 4500);
  };

  const fetchOverview = useCallback(async () => {
    try {
      const data = await adminService.getOverview();
      setOverview(data);
    } catch (err) {
      console.error('Failed to fetch overview:', err);
      showFeedback('error', 'Failed to load platform overview');
    }
  }, []);

  const fetchUsers = useCallback(async () => {
    try {
      const list = await adminService.getUsers({
        q: userQuery,
        status: userStatusFilter,
      });
      setUsers(list || []);
    } catch (err) {
      console.error('Failed to fetch users:', err);
      showFeedback('error', 'Failed to load user directory');
    }
  }, [userQuery, userStatusFilter]);

  const fetchMeetings = useCallback(async () => {
    try {
      const list = await adminService.getMeetings({
        q: meetingQuery,
        status: meetingStatusFilter,
      });
      setMeetings(list || []);
    } catch (err) {
      console.error('Failed to fetch meetings:', err);
      showFeedback('error', 'Failed to load platform meetings');
    }
  }, [meetingQuery, meetingStatusFilter]);

  const fetchSettings = useCallback(async () => {
    try {
      const data = await adminService.getSettings();
      if (data) {
        setSettings({
          platformName: data.platformName || 'Vilo Meeting Platform',
          notifications: {
            soundAlertsEnabled: data.notifications?.soundAlertsEnabled ?? true,
            defaultReminderMinutes: data.notifications?.defaultReminderMinutes ?? 10,
            emailInvitesEnabled: data.notifications?.emailInvitesEnabled ?? true,
            browserPushEnabled: data.notifications?.browserPushEnabled ?? true,
            systemNotificationBanner: data.notifications?.systemNotificationBanner || '',
          },
          meetings: {
            defaultDurationMinutes: data.meetings?.defaultDurationMinutes ?? 45,
            maxParticipantsDefault: data.meetings?.maxParticipantsDefault ?? 50,
            waitingRoomDefault: data.meetings?.waitingRoomDefault ?? false,
            screenShareAllowedDefault: data.meetings?.screenShareAllowedDefault ?? true,
            chatEnabledDefault: data.meetings?.chatEnabledDefault ?? true,
          },
          calendar: {
            defaultReminderUnit: data.calendar?.defaultReminderUnit || 'minute',
            defaultReminderValue: data.calendar?.defaultReminderValue ?? 10,
            defaultView: data.calendar?.defaultView || 'day',
            firstDayOfWeek: data.calendar?.firstDayOfWeek ?? 0,
          },
        });
      }
    } catch (err) {
      console.error('Failed to fetch settings:', err);
    }
  }, []);

  const fetchDownloads = useCallback(async () => {
    try {
      const res = await adminService.getAppReleases();
      if (res?.data?.releases) {
        setAppReleases(res.data.releases);
        setTotalDownloads(res.data.totalDownloads || 0);
      } else if (res?.releases) {
        setAppReleases(res.releases);
        setTotalDownloads(res.totalDownloads || 0);
      }
    } catch (err) {
      console.error('Failed to fetch downloads:', err);
    }
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    await Promise.all([fetchOverview(), fetchUsers(), fetchMeetings(), fetchSettings(), fetchDownloads()]);
    setLoading(false);
  }, [fetchOverview, fetchUsers, fetchMeetings, fetchSettings, fetchDownloads]);

  const handleUpdateRelease = async (release) => {
    try {
      setActionLoading(true);
      await adminService.updateAppRelease(release._id, {
        version: release.version,
        title: release.title,
        description: release.description,
        fileUrl: release.fileUrl,
        fileName: release.fileName,
        fileSize: release.fileSize,
        minOsVersion: release.minOsVersion,
        isPublished: release.isPublished,
        releaseNotes: Array.isArray(release.releaseNotes)
          ? release.releaseNotes
          : (release.releaseNotes || '').toString().split('\n').filter(Boolean),
      });
      showFeedback('success', `Updated release for ${release.platform} (v${release.version})`);
      setEditingRelease(null);
      fetchDownloads();
    } catch (err) {
      showFeedback('error', err.response?.data?.message || 'Failed to update release');
    } finally {
      setActionLoading(false);
    }
  };

  const handleTogglePublishRelease = async (release) => {
    try {
      setActionLoading(true);
      const newStatus = !release.isPublished;
      await adminService.updateAppRelease(release._id, { isPublished: newStatus });
      showFeedback('success', `${release.platform} release ${newStatus ? 'published' : 'unpublished'}`);
      fetchDownloads();
    } catch (err) {
      showFeedback('error', 'Failed to toggle publication status');
    } finally {
      setActionLoading(false);
    }
  };

  const handleUploadInstaller = async (e) => {
    e.preventDefault();
    if (!uploadFile) {
      showFeedback('error', 'Please choose an installer file to upload');
      return;
    }
    try {
      setActionLoading(true);
      const reader = new FileReader();
      reader.onload = async () => {
        try {
          const base64 = reader.result.split(',')[1];
          await adminService.uploadAppInstaller({
            platform: uploadPlatform,
            fileName: uploadFile.name,
            fileBase64: base64,
            version: uploadVersion || '1.2.0',
          });
          showFeedback('success', `Installer for ${uploadPlatform} uploaded and published successfully!`);
          setUploadFile(null);
          fetchDownloads();
        } catch (err) {
          showFeedback('error', err.response?.data?.message || 'Failed to upload installer file');
        } finally {
          setActionLoading(false);
        }
      };
      reader.readAsDataURL(uploadFile);
    } catch (err) {
      showFeedback('error', 'Failed to read file');
      setActionLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Handle user status toggle
  const handleToggleUserStatus = async (user) => {
    const newStatus = user.status === 'active' ? 'inactive' : 'active';
    try {
      setActionLoading(true);
      await adminService.updateUserStatus(user._id || user.firebaseUid, newStatus);
      showFeedback('success', `User status updated to ${newStatus}`);
      fetchUsers();
      fetchOverview();
    } catch (err) {
      showFeedback('error', err.response?.data?.message || 'Failed to update user status');
    } finally {
      setActionLoading(false);
    }
  };

  // Handle user delete
  const handleDeleteUser = async (user) => {
    if (!window.confirm(`Are you sure you want to permanently remove ${user.name} (${user.email}) from the platform?`)) {
      return;
    }
    try {
      setActionLoading(true);
      await adminService.deleteUser(user._id || user.firebaseUid);
      showFeedback('success', `User ${user.email} removed from directory`);
      fetchUsers();
      fetchOverview();
    } catch (err) {
      showFeedback('error', err.response?.data?.message || 'Failed to remove user');
    } finally {
      setActionLoading(false);
    }
  };

  // Handle meeting cancel
  const handleCancelMeeting = async (meeting) => {
    const reason = window.prompt('Enter cancellation reason for participants:', 'Cancelled by Super Administrator');
    if (reason === null) return;

    try {
      setActionLoading(true);
      await adminService.cancelMeeting(meeting._id || meeting.meetingId, reason);
      showFeedback('success', `Meeting ${meeting.meetingId} cancelled`);
      fetchMeetings();
      fetchOverview();
    } catch (err) {
      showFeedback('error', err.response?.data?.message || 'Failed to cancel meeting');
    } finally {
      setActionLoading(false);
    }
  };

  // Handle settings save
  const handleSaveSettings = async (e) => {
    e.preventDefault();
    try {
      setActionLoading(true);
      await adminService.updateSettings(settings);
      showFeedback('success', 'Global platform settings updated successfully');
    } catch (err) {
      showFeedback('error', err.response?.data?.message || 'Failed to update settings');
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="py-20 flex justify-center items-center">
        <LoadingSpinner size="lg" text="Loading Super Admin Console..." />
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12 animate-fadeIn">
      {/* Header Banner */}
      <div className="rounded-3xl p-6 sm:p-8 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 border border-indigo-500/30 shadow-2xl relative overflow-hidden">
        <div className="absolute right-0 top-0 bottom-0 w-1/3 bg-indigo-500/10 blur-3xl pointer-events-none" />
        
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2.5">
              <span className="px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-amber-500/20 text-amber-400 border border-amber-500/40 flex items-center gap-1.5 shadow-xs">
                <ShieldCheck className="w-3.5 h-3.5" />
                Super Admin Console
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                System Active
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              Vilo Platform Management
            </h1>
            <p className="text-xs sm:text-sm text-indigo-200/80 max-w-2xl">
              Authoritative control over registered users, meetings, notification sounds, reminder defaults, and system-wide configurations.
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="text-right hidden sm:block">
              <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Super Admin Identity</p>
              <p className="text-xs font-bold text-white font-mono">{overview?.superAdminEmail || currentUser?.email}</p>
            </div>
            <button
              type="button"
              onClick={loadAll}
              title="Refresh all metrics"
              className="p-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white transition cursor-pointer border border-white/10"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Global Feedback Alert */}
        {feedback && (
          <div
            className={`mt-4 p-3 rounded-xl text-xs font-semibold flex items-center justify-between gap-2 border animate-fadeIn ${
              feedback.type === 'success'
                ? 'bg-emerald-950/80 text-emerald-300 border-emerald-500/40'
                : 'bg-rose-950/80 text-rose-300 border-rose-500/40'
            }`}
          >
            <div className="flex items-center gap-2">
              {feedback.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
              )}
              <span>{feedback.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="p-1 hover:opacity-75"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 overflow-x-auto pb-1 text-xs font-bold">
        {[
          { id: 'overview', label: 'Platform Overview', icon: Server },
          { id: 'users', label: 'User Directory', icon: Users, badge: users.length },
          { id: 'meetings', label: 'Platform Meetings', icon: Video, badge: meetings.length },
          { id: 'downloads', label: 'Download Center', icon: Download, badge: appReleases.length },
          { id: 'settings', label: 'Platform & Sounds', icon: Sliders },
          { id: 'system', label: 'Security & Health', icon: ShieldCheck },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 px-4 py-3 border-b-2 transition cursor-pointer whitespace-nowrap ${
                isActive
                  ? 'border-indigo-600 text-indigo-600 dark:border-indigo-400 dark:text-indigo-400'
                  : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-300'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
              {tab.badge !== undefined && (
                <span className={`px-1.5 py-0.5 rounded-full text-[10px] ${
                  isActive
                    ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/60 dark:text-indigo-300'
                    : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                }`}>
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* TAB 1: OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* Quick Metrics Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-2">
              <div className="flex items-center justify-between text-slate-400">
                <span className="text-xs font-semibold uppercase tracking-wider">Total Users</span>
                <Users className="w-4 h-4 text-indigo-500" />
              </div>
              <p className="text-3xl font-black text-slate-900 dark:text-white">
                {overview?.metrics?.totalUsers ?? 0}
              </p>
              <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium flex items-center gap-1">
                <span>{overview?.metrics?.activeUsers ?? 0} active / online right now</span>
              </p>
            </div>

            <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-2">
              <div className="flex items-center justify-between text-slate-400">
                <span className="text-xs font-semibold uppercase tracking-wider">Platform Meetings</span>
                <Video className="w-4 h-4 text-blue-500" />
              </div>
              <p className="text-3xl font-black text-slate-900 dark:text-white">
                {overview?.metrics?.totalMeetings ?? 0}
              </p>
              <p className="text-[11px] text-slate-500 font-medium">
                {overview?.metrics?.upcomingMeetings ?? 0} scheduled / active
              </p>
            </div>

            <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-2">
              <div className="flex items-center justify-between text-slate-400">
                <span className="text-xs font-semibold uppercase tracking-wider">Super Admins</span>
                <ShieldCheck className="w-4 h-4 text-amber-500" />
              </div>
              <p className="text-3xl font-black text-amber-500">
                {overview?.metrics?.superAdminCount ?? 1}
              </p>
              <p className="text-[11px] text-amber-600 dark:text-amber-400 font-medium">
                Designated: {overview?.superAdminEmail}
              </p>
            </div>

            <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-2">
              <div className="flex items-center justify-between text-slate-400">
                <span className="text-xs font-semibold uppercase tracking-wider">System Status</span>
                <Server className="w-4 h-4 text-emerald-500" />
              </div>
              <p className="text-xl font-bold text-emerald-500 flex items-center gap-1.5 pt-1">
                <CheckCircle2 className="w-5 h-5" /> Operational
              </p>
              <p className="text-[11px] text-slate-500 font-medium">
                Uptime: {Math.floor((overview?.uptimeSeconds || 0) / 60)} minutes
              </p>
            </div>
          </div>

          {/* Super Admin Policy Card */}
          <div className="p-6 rounded-2xl bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200/80 dark:border-amber-900/40 space-y-3">
            <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300 font-bold text-sm">
              <ShieldCheck className="w-5 h-5 text-amber-600 dark:text-amber-400" />
              <span>Super Admin Authority & Role Structure</span>
            </div>
            <p className="text-xs text-amber-900/80 dark:text-amber-200/70 leading-relaxed">
              In accordance with security rules, regular <strong>admin</strong> accounts have been removed platform-wide. Only the designated email (<strong>{overview?.superAdminEmail}</strong>) is automatically granted the <strong>superadmin</strong> role upon Google login. All other accounts are strictly standard users, preventing privilege escalation.
            </p>
          </div>
        </div>
      )}

      {/* TAB 2: USER DIRECTORY MANAGEMENT */}
      {activeTab === 'users' && (
        <div className="space-y-4">
          {/* Search & Filter Bar */}
          <div className="flex flex-col sm:flex-row gap-3 items-center justify-between">
            <div className="relative w-full sm:w-80">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search user name or email..."
                value={userQuery}
                onChange={(e) => setUserQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-2 text-xs rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <select
                value={userStatusFilter}
                onChange={(e) => setUserStatusFilter(e.target.value)}
                className="px-3 py-2 text-xs rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 font-semibold focus:outline-none"
              >
                <option value="all">All Statuses</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
                <option value="busy">Busy</option>
                <option value="away">Away</option>
              </select>
              <button
                type="button"
                onClick={fetchUsers}
                className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold hover:bg-slate-200 dark:hover:bg-slate-700 transition cursor-pointer flex items-center gap-1"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Reload</span>
              </button>
            </div>
          </div>

          {/* User Table */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs divide-y divide-slate-100 dark:divide-slate-800">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 uppercase tracking-wider font-bold">
                  <tr>
                    <th className="p-4">User</th>
                    <th className="p-4">Role</th>
                    <th className="p-4">Status</th>
                    <th className="p-4">Last Login</th>
                    <th className="p-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {users.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="p-8 text-center text-slate-400">
                        No registered users match your search criteria.
                      </td>
                    </tr>
                  ) : (
                    users.map((u) => {
                      const isSuper = u.role === 'superadmin' || u.email === overview?.superAdminEmail;
                      return (
                        <tr key={u.firebaseUid || u._id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40 transition">
                          <td className="p-4">
                            <div className="flex items-center gap-3">
                              <UserAvatar user={u} size="sm" showStatus={true} />
                              <div className="min-w-0">
                                <p className="font-bold text-slate-900 dark:text-white truncate">
                                  {u.name}
                                </p>
                                <p className="text-[11px] text-slate-400 truncate">
                                  {u.email}
                                </p>
                              </div>
                            </div>
                          </td>

                          <td className="p-4">
                            {isSuper ? (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-500 border border-amber-500/30 inline-flex items-center gap-1">
                                <ShieldCheck className="w-3 h-3" /> Super Admin
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                                User
                              </span>
                            )}
                          </td>

                          <td className="p-4">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                              u.status === 'active'
                                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400'
                                : u.status === 'busy'
                                ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-400'
                                : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                            }`}>
                              {u.status || 'active'}
                            </span>
                          </td>

                          <td className="p-4 text-slate-500">
                            {u.lastLogin ? new Date(u.lastLogin).toLocaleDateString() : 'Never'}
                          </td>

                          <td className="p-4 text-right">
                            <div className="flex items-center justify-end gap-2">
                              {!isSuper && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleToggleUserStatus(u)}
                                    disabled={actionLoading}
                                    title={u.status === 'active' ? 'Deactivate user' : 'Activate user'}
                                    className="px-2.5 py-1 text-[11px] font-semibold rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                                  >
                                    {u.status === 'active' ? 'Deactivate' : 'Activate'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteUser(u)}
                                    disabled={actionLoading}
                                    title="Delete user"
                                    className="p-1 text-slate-400 hover:text-rose-600 transition cursor-pointer rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              )}
                              {isSuper && (
                                <span className="text-[11px] text-amber-500 font-bold italic">Protected</span>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: PLATFORM MEETINGS */}
      {activeTab === 'meetings' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3 items-center justify-between">
            <div className="relative w-full sm:w-80">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search meeting title, ID, or host..."
                value={meetingQuery}
                onChange={(e) => setMeetingQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-2 text-xs rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <select
                value={meetingStatusFilter}
                onChange={(e) => setMeetingStatusFilter(e.target.value)}
                className="px-3 py-2 text-xs rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 font-semibold focus:outline-none"
              >
                <option value="all">All Statuses</option>
                <option value="scheduled">Scheduled</option>
                <option value="ongoing">Ongoing</option>
                <option value="completed">Completed</option>
                <option value="cancelled">Cancelled</option>
              </select>
              <button
                type="button"
                onClick={fetchMeetings}
                className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold hover:bg-slate-200 dark:hover:bg-slate-700 transition cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs divide-y divide-slate-100 dark:divide-slate-800">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 uppercase tracking-wider font-bold">
                  <tr>
                    <th className="p-4">Meeting</th>
                    <th className="p-4">Host</th>
                    <th className="p-4">Schedule</th>
                    <th className="p-4">Status</th>
                    <th className="p-4 text-right">Super Admin Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {meetings.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="p-8 text-center text-slate-400">
                        No platform meetings found.
                      </td>
                    </tr>
                  ) : (
                    meetings.map((m) => (
                      <tr key={m._id || m.meetingId} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40 transition">
                        <td className="p-4">
                          <p className="font-bold text-slate-900 dark:text-white truncate max-w-xs">{m.title}</p>
                          <p className="text-[11px] font-mono text-indigo-500">ID: {m.meetingId}</p>
                        </td>
                        <td className="p-4">
                          <p className="font-semibold text-slate-800 dark:text-slate-200">{m.host?.name || m.hostEmail?.split('@')[0] || 'Host'}</p>
                          <p className="text-[11px] text-slate-400">{m.hostEmail || m.host?.email}</p>
                        </td>
                        <td className="p-4 text-slate-500">
                          {m.scheduledDate ? new Date(m.scheduledDate).toLocaleString() : 'Instant'}
                        </td>
                        <td className="p-4">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                            m.status === 'scheduled' || m.status === 'ongoing'
                              ? 'bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300'
                              : m.status === 'cancelled'
                              ? 'bg-rose-50 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
                              : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                          }`}>
                            {m.status}
                          </span>
                        </td>
                        <td className="p-4 text-right">
                          {m.status !== 'cancelled' ? (
                            <button
                              type="button"
                              onClick={() => handleCancelMeeting(m)}
                              disabled={actionLoading}
                              className="px-2.5 py-1 text-[11px] font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg border border-rose-200 dark:border-rose-900/40 transition cursor-pointer"
                            >
                              Cancel Meeting
                            </button>
                          ) : (
                            <span className="text-[11px] text-slate-400 italic">Cancelled</span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB: DOWNLOAD CENTER MANAGEMENT */}
      {activeTab === 'downloads' && (
        <div className="space-y-6 animate-fadeIn">
          {/* Downloads KPI Metrics */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
              <div className="flex items-center justify-between text-indigo-600 dark:text-indigo-400 mb-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Total Downloads</span>
                <Download className="w-4 h-4" />
              </div>
              <p className="text-2xl font-black text-slate-900 dark:text-white">
                {totalDownloads.toLocaleString()}
              </p>
              <p className="text-[11px] text-slate-400 mt-1">Across all desktop & mobile platforms</p>
            </div>

            <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
              <div className="flex items-center justify-between text-blue-500 mb-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Windows Clients</span>
                <Monitor className="w-4 h-4" />
              </div>
              <p className="text-2xl font-black text-slate-900 dark:text-white">
                {(appReleases.find((r) => r.platform === 'windows')?.downloadCount || 0).toLocaleString()}
              </p>
              <p className="text-[11px] text-slate-400 mt-1">v{appReleases.find((r) => r.platform === 'windows')?.version || '1.2.0'} installer</p>
            </div>

            <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
              <div className="flex items-center justify-between text-emerald-500 mb-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Android APKs</span>
                <Smartphone className="w-4 h-4" />
              </div>
              <p className="text-2xl font-black text-slate-900 dark:text-white">
                {(appReleases.find((r) => r.platform === 'android')?.downloadCount || 0).toLocaleString()}
              </p>
              <p className="text-[11px] text-slate-400 mt-1">Direct APK & AAB package</p>
            </div>

            <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
              <div className="flex items-center justify-between text-amber-500 mb-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Active Platforms</span>
                <Globe className="w-4 h-4" />
              </div>
              <p className="text-2xl font-black text-slate-900 dark:text-white">
                {appReleases.filter((r) => r.isPublished).length} / {appReleases.length || 4}
              </p>
              <p className="text-[11px] text-slate-400 mt-1">Published distribution channels</p>
            </div>
          </div>

          {/* Platform Releases Management */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">Platform Application Releases</h3>
                <p className="text-xs text-slate-500">Manage download links, published versions, and release notes for all client applications.</p>
              </div>
              <a
                href="/download"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 transition"
              >
                <span>Preview Download Center</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {appReleases.map((rel) => {
                const isEditing = editingRelease?._id === rel._id;
                const currentRel = isEditing ? editingRelease : rel;

                const getIcon = (p) => {
                  switch (p) {
                    case 'windows': return <Monitor className="w-5 h-5 text-blue-500" />;
                    case 'android': return <Smartphone className="w-5 h-5 text-emerald-500" />;
                    case 'ios': return <Apple className="w-5 h-5 text-slate-200" />;
                    default: return <Globe className="w-5 h-5 text-indigo-500" />;
                  }
                };

                return (
                  <div
                    key={rel._id || rel.platform}
                    className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800">
                          {getIcon(rel.platform)}
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <h4 className="text-sm font-bold text-slate-900 dark:text-white capitalize">
                              {rel.platform} Application
                            </h4>
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
                              v{currentRel.version}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-400">
                            {rel.fileName || `${rel.platform} package`} • {rel.fileSize || 'N/A'}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleTogglePublishRelease(rel)}
                          disabled={actionLoading}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                            rel.isPublished
                              ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                              : 'bg-slate-500/15 text-slate-400 border border-slate-500/30'
                          }`}
                        >
                          {rel.isPublished ? 'Published' : 'Draft'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingRelease(isEditing ? null : { ...rel })}
                          className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white transition cursor-pointer"
                          title="Edit Release Details"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {isEditing ? (
                      <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-400 mb-1">Version Number</label>
                          <input
                            type="text"
                            value={editingRelease.version || ''}
                            onChange={(e) => setEditingRelease({ ...editingRelease, version: e.target.value })}
                            className="w-full px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-400 mb-1">File Name</label>
                          <input
                            type="text"
                            value={editingRelease.fileName || ''}
                            onChange={(e) => setEditingRelease({ ...editingRelease, fileName: e.target.value })}
                            className="w-full px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-400 mb-1">Download URL or Path</label>
                          <input
                            type="text"
                            value={editingRelease.fileUrl || ''}
                            onChange={(e) => setEditingRelease({ ...editingRelease, fileUrl: e.target.value })}
                            className="w-full px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-400 mb-1">File Size Label</label>
                          <input
                            type="text"
                            value={editingRelease.fileSize || ''}
                            onChange={(e) => setEditingRelease({ ...editingRelease, fileSize: e.target.value })}
                            className="w-full px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-400 mb-1">Release Notes (one per line)</label>
                          <textarea
                            rows={3}
                            value={
                              Array.isArray(editingRelease.releaseNotes)
                                ? editingRelease.releaseNotes.join('\n')
                                : editingRelease.releaseNotes || ''
                            }
                            onChange={(e) =>
                              setEditingRelease({
                                ...editingRelease,
                                releaseNotes: e.target.value.split('\n'),
                              })
                            }
                            className="w-full px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-sans"
                          />
                        </div>
                        <div className="flex justify-end gap-2 pt-2">
                          <button
                            type="button"
                            onClick={() => setEditingRelease(null)}
                            className="px-3 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-800 text-xs font-semibold hover:opacity-80"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => handleUpdateRelease(editingRelease)}
                            disabled={actionLoading}
                            className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                          >
                            <Save className="w-3.5 h-3.5" />
                            <span>Save Changes</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                        <div className="flex items-center justify-between text-slate-500">
                          <span>Downloads Count</span>
                          <span className="font-bold text-slate-900 dark:text-white font-mono">
                            {(rel.downloadCount || 0).toLocaleString()}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-slate-500">
                          <span>Minimum OS Requirement</span>
                          <span className="font-mono">{rel.minOsVersion || 'Any standard'}</span>
                        </div>
                        {rel.releaseNotes && rel.releaseNotes.length > 0 && (
                          <div className="space-y-1">
                            <span className="text-[11px] font-semibold text-slate-400">Release Highlights:</span>
                            <ul className="list-disc list-inside text-[11px] text-slate-400 space-y-0.5">
                              {rel.releaseNotes.slice(0, 2).map((note, idx) => (
                                <li key={idx} className="truncate">{note}</li>
                              ))}
                            </ul>
                          </div>
                        )}
                        <div className="pt-2 flex items-center justify-between gap-2">
                          <a
                            href={rel.fileUrl ? (rel.fileUrl.startsWith('http') ? rel.fileUrl : rel.fileUrl) : `/api/downloads/${rel.platform}/file`}
                            target="_blank"
                            rel="noreferrer"
                            className="text-indigo-500 hover:text-indigo-400 text-xs font-semibold inline-flex items-center gap-1"
                          >
                            <span>Test Download Link</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                          <span className="text-[10px] text-slate-500">
                            Updated {new Date(rel.releaseDate || Date.now()).toLocaleDateString()}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Super Admin Installer Upload Utility */}
          <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
            <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400 font-bold text-sm">
              <Upload className="w-4 h-4" />
              <span>Deploy New Installer Binary Package</span>
            </div>
            <p className="text-xs text-slate-500">
              Upload compiled desktop setup executables (.exe) or Android APK packages (.apk). The system automatically saves them to the public downloads store, recalculates checksums, and updates the release record.
            </p>

            <form onSubmit={handleUploadInstaller} className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Target Platform</label>
                <select
                  value={uploadPlatform}
                  onChange={(e) => setUploadPlatform(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-semibold"
                >
                  <option value="windows">Windows (.exe installer)</option>
                  <option value="android">Android (.apk package)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Release Version</label>
                <input
                  type="text"
                  placeholder="e.g. 1.2.0"
                  value={uploadVersion}
                  onChange={(e) => setUploadVersion(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Select Binary File</label>
                <input
                  type="file"
                  accept=".exe,.apk,.zip,.msi"
                  onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
                  className="w-full text-xs text-slate-400 file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-indigo-600 file:text-white hover:file:bg-indigo-700 cursor-pointer"
                />
              </div>

              <div className="md:col-span-3 flex justify-end">
                <button
                  type="submit"
                  disabled={actionLoading || !uploadFile}
                  className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition flex items-center gap-2 shadow-sm cursor-pointer disabled:opacity-50"
                >
                  <Upload className="w-4 h-4" />
                  <span>{actionLoading ? 'Uploading & Distributing...' : 'Upload & Publish Package'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* TAB 4: PLATFORM SETTINGS & SOUNDS */}
      {activeTab === 'settings' && (
        <form onSubmit={handleSaveSettings} className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Notification & Sounds Card */}
            <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4 shadow-xs">
              <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400 font-bold text-sm">
                <Bell className="w-4 h-4" />
                <span>Notification Settings & Sound Alerts</span>
              </div>

              <div className="space-y-4 pt-2">
                <label className="flex items-center justify-between p-3 rounded-xl border border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer">
                  <div className="space-y-0.5">
                    <p className="text-xs font-bold text-slate-900 dark:text-white">Audible Notification Sounds</p>
                    <p className="text-[11px] text-slate-500">Play sound alert for upcoming reminders and invitations</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.notifications.soundAlertsEnabled}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        notifications: { ...settings.notifications, soundAlertsEnabled: e.target.checked },
                      })
                    }
                    className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500"
                  />
                </label>

                <label className="flex items-center justify-between p-3 rounded-xl border border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer">
                  <div className="space-y-0.5">
                    <p className="text-xs font-bold text-slate-900 dark:text-white">Email Delivery for Invites</p>
                    <p className="text-[11px] text-slate-500">Send automated invitation emails to participants</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.notifications.emailInvitesEnabled}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        notifications: { ...settings.notifications, emailInvitesEnabled: e.target.checked },
                      })
                    }
                    className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500"
                  />
                </label>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    System Broadcast Announcement Banner (Optional)
                  </label>
                  <input
                    type="text"
                    value={settings.notifications.systemNotificationBanner}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        notifications: { ...settings.notifications, systemNotificationBanner: e.target.value },
                      })
                    }
                    placeholder="e.g. Scheduled platform maintenance at 10 PM IST"
                    className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Meeting & Reminder Configurations */}
            <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4 shadow-xs">
              <div className="flex items-center gap-2 text-blue-600 dark:text-blue-400 font-bold text-sm">
                <Calendar className="w-4 h-4" />
                <span>Calendar & Meeting Configurations</span>
              </div>

              <div className="space-y-4 pt-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Default Meeting Duration (Minutes)
                  </label>
                  <select
                    value={settings.meetings.defaultDurationMinutes}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        meetings: { ...settings.meetings, defaultDurationMinutes: Number(e.target.value) },
                      })
                    }
                    className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:outline-none font-semibold"
                  >
                    <option value={15}>15 minutes (Quick Catchup)</option>
                    <option value={30}>30 minutes (Standard)</option>
                    <option value={45}>45 minutes (Default)</option>
                    <option value={60}>60 minutes (1 Hour)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Default Automatic Reminder Time
                  </label>
                  <select
                    value={settings.notifications.defaultReminderMinutes}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        notifications: { ...settings.notifications, defaultReminderMinutes: Number(e.target.value) },
                      })
                    }
                    className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:outline-none font-semibold"
                  >
                    <option value={5}>5 minutes before meeting</option>
                    <option value={10}>10 minutes before meeting (Standard)</option>
                    <option value={15}>15 minutes before meeting</option>
                    <option value={30}>30 minutes before meeting</option>
                  </select>
                </div>

                <label className="flex items-center justify-between p-3 rounded-xl border border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer">
                  <div className="space-y-0.5">
                    <p className="text-xs font-bold text-slate-900 dark:text-white">Waiting Room Enabled by Default</p>
                    <p className="text-[11px] text-slate-500">Require hosts to admit guests entering meeting rooms</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.meetings.waitingRoomDefault}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        meetings: { ...settings.meetings, waitingRoomDefault: e.target.checked },
                      })
                    }
                    className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500"
                  />
                </label>
              </div>
            </div>
          </div>

          {/* Full Width Audio Notification Soundboard Card */}
          <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-5 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-indigo-500/10 text-indigo-500 flex items-center justify-center shrink-0">
                  <Music className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <span>Platform Audio Notification System & Live Preview</span>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 font-semibold">
                      9 Native Audio Triggers
                    </span>
                  </h4>
                  <p className="text-xs text-slate-500">
                    Preview and configure live audio notification sounds for in-meeting and platform events
                  </p>
                </div>
              </div>

              {/* Master Volume Slider */}
              <div className="flex items-center gap-2.5 bg-slate-50 dark:bg-slate-800/80 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700/60 shrink-0">
                <Volume2 className="w-4 h-4 text-indigo-500" />
                <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">Volume:</span>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  value={soundPrefs.volume ?? 0.75}
                  onChange={handleSoundVolumeChange}
                  className="w-24 h-1.5 bg-slate-200 dark:bg-slate-700 rounded-lg appearance-none cursor-pointer accent-indigo-600"
                />
                <span className="text-[11px] font-mono font-bold text-indigo-600 dark:text-indigo-400 w-8 text-right">
                  {Math.round((soundPrefs.volume ?? 0.75) * 100)}%
                </span>
              </div>
            </div>

            {/* 9 Sounds Grid */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
              {SOUND_METADATA.map((sound) => {
                const isTesting = activeSoundTest === sound.key;
                const isCategoryEnabled = soundPrefs[sound.category] !== false && soundPrefs.enabled !== false;

                return (
                  <div
                    key={sound.key}
                    className={`p-3.5 rounded-xl border transition flex flex-col justify-between gap-3 ${
                      isTesting
                        ? 'bg-indigo-50/50 dark:bg-indigo-950/20 border-indigo-400 dark:border-indigo-500/50 ring-1 ring-indigo-400/30'
                        : 'bg-slate-50/50 dark:bg-slate-800/30 border-slate-200/80 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          {sound.name}
                        </span>
                        <span className="text-[9px] font-mono text-slate-400 truncate max-w-[130px]" title={sound.url}>
                          {sound.url}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 line-clamp-2">
                        {sound.description}
                      </p>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-200/40 dark:border-slate-800/60">
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={isCategoryEnabled}
                          onChange={() => handleToggleSoundCategory(sound.category)}
                          className="w-3.5 h-3.5 rounded text-indigo-600 focus:ring-indigo-500"
                        />
                        <span className="text-[10px] font-medium text-slate-600 dark:text-slate-400">
                          {isCategoryEnabled ? 'Active' : 'Muted'}
                        </span>
                      </label>

                      <button
                        type="button"
                        onClick={() => handlePreviewSound(sound.key)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer ${
                          isTesting
                            ? 'bg-indigo-600 text-white shadow-xs'
                            : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-750'
                        }`}
                        title={`Play ${sound.name} audio preview`}
                      >
                        <Play className={`w-3 h-3 fill-current ${isTesting ? 'animate-pulse' : ''}`} />
                        <span>{isTesting ? 'Playing...' : 'Preview'}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={actionLoading}
              className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition flex items-center gap-2 shadow-sm cursor-pointer disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              <span>{actionLoading ? 'Saving...' : 'Save Global Platform Settings'}</span>
            </button>
          </div>
        </form>
      )}

      {/* TAB 5: SYSTEM HEALTH & SECURITY */}
      {activeTab === 'system' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3 shadow-xs">
              <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                Environment & Authorization Architecture
              </h3>
              <div className="space-y-2 text-xs">
                <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                  <span className="text-slate-500">Super Admin Config Variable</span>
                  <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400">SUPER_ADMIN_EMAIL</span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                  <span className="text-slate-500">Authorized Super Admin</span>
                  <span className="font-mono font-bold text-slate-900 dark:text-white">{overview?.superAdminEmail}</span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                  <span className="text-slate-500">Regular Admin Role Status</span>
                  <span className="font-bold text-rose-500">Completely Removed</span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                  <span className="text-slate-500">Privilege Escalation Protection</span>
                  <span className="font-bold text-emerald-500">Strict Server Verification</span>
                </div>
              </div>
            </div>

            <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3 shadow-xs">
              <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                Database & Runtime Diagnostics
              </h3>
              <div className="space-y-2 text-xs">
                <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                  <span className="text-slate-500">Database Connection</span>
                  <span className="font-bold text-emerald-500">MongoDB Atlas Connected</span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                  <span className="text-slate-500">Server Platform</span>
                  <span className="font-mono text-slate-700 dark:text-slate-300">Node.js + Express + WebRTC</span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                  <span className="text-slate-500">Server Uptime</span>
                  <span className="text-slate-700 dark:text-slate-300">{Math.floor((overview?.uptimeSeconds || 0) / 60)} minutes</span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                  <span className="text-slate-500">Server Timestamp</span>
                  <span className="font-mono text-slate-700 dark:text-slate-300">{new Date().toISOString()}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminPage;
