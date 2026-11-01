import React, { useState, useEffect, useRef } from 'react';
import {
  User,
  Bell,
  Calendar,
  Volume2,
  Shield,
  Lock,
  Camera,
  Check,
  AlertCircle,
  LogOut,
  Sliders,
  Eye,
  Key,
  Mic,
  Video,
  Monitor,
  Moon,
  Clock,
  Smartphone,
  ArrowLeft,
  ChevronRight,
  X,
  Trash2,
  Upload,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth.js';
import { useNotifications } from '../hooks/useNotifications.js';
import soundService from '../services/soundService.js';
import UserAvatar from '../components/UserAvatar.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import ReminderSelector from '../components/ReminderSelector.jsx';
import ImageCropModal from '../components/ImageCropModal.jsx';
import { formatDate } from '../utils/dateFormatter.js';

export const SettingsPage = () => {
  const { user, updateProfile, updateStatus, logout } = useAuth();

  const [activeTab, setActiveTab] = useState('profile');
  const [mobileSelectedSection, setMobileSelectedSection] = useState(() => {
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      return null;
    }
    return 'profile';
  });
  const [saving, setSaving] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    const handleReset = () => {
      if (typeof window !== 'undefined' && window.innerWidth < 768) {
        setMobileSelectedSection(null);
      }
    };
    window.addEventListener('reset-settings-menu', handleReset);
    return () => window.removeEventListener('reset-settings-menu', handleReset);
  }, []);

  // 1. Profile State
  const [name, setName] = useState(user?.name || '');
  const [profilePhoto, setProfilePhoto] = useState(user?.profilePhoto || '');
  const [status, setStatus] = useState(user?.status || 'active');

  // Photo view/change modal, crop modal and file input ref
  const [showPhotoOptionsModal, setShowPhotoOptionsModal] = useState(false);
  const [showViewPhotoModal, setShowViewPhotoModal] = useState(false);
  const [showCropModal, setShowCropModal] = useState(false);
  const [imageToCrop, setImageToCrop] = useState('');
  const fileInputRef = useRef(null);

  const handlePhotoFileSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setErrorMsg('Please select a valid image file (PNG, JPG, WEBP).');
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      setImageToCrop(event.target.result);
      setShowCropModal(true);
      setErrorMsg('');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleCropComplete = (croppedDataUrl) => {
    setProfilePhoto(croppedDataUrl);
    setSuccessMsg('Photo adjusted & framed! Click "Save Settings" below to apply changes.');
    setErrorMsg('');
  };

  const { requestPushPermission, pushPermissionStatus } = useNotifications();

  // 2. Notification Preferences State
  const [notifPrefs, setNotifPrefs] = useState({
    invitations: true,
    responses: true,
    startingSoon: true,
    participantJoined: true,
    waitingRoom: true,
    soundAlerts: true,
    inApp: true,
    browserPush: false,
    email: true,
    defaultReminderMinutes: 10,
    defaultReminderUnit: 'minute',
    defaultReminders: [{ minutesBefore: 10, unit: 'minute', value: 10 }],
    quietHours: {
      enabled: false,
      start: '22:00',
      end: '08:00',
    },
    ...(user?.preferences?.notifications || {}),
  });

  // 3. Meeting Default Preferences State
  const [meetingPrefs, setMeetingPrefs] = useState({
    waitingRoom: false,
    participantScreenShare: true,
    chatEnabled: true,
    muteOnEntry: false,
    defaultDuration: 45,
    ...(user?.preferences?.meeting || {}),
  });

  // 4. Audio/Video Preferences State
  const [avPrefs, setAvPrefs] = useState({
    defaultAudio: true,
    defaultVideo: true,
    mirrorVideo: true,
    noiseSuppression: true,
    videoQuality: '720p',
    ...(user?.preferences?.audioVideo || {}),
  });

  // 5. Privacy State
  const [privacyPrefs, setPrivacyPrefs] = useState({
    searchVisibility: 'public',
    retentionDays: 'forever',
    showPresence: true,
    ...(user?.preferences?.privacy || {}),
  });

  // 6. Security State
  const [securityPrefs, setSecurityPrefs] = useState({
    requirePasscode: false,
    lockAfterLeave: true,
    ...(user?.preferences?.security || {}),
  });

  useEffect(() => {
    if (user) {
      setName(user.name || '');
      setProfilePhoto(user.profilePhoto || '');
      setStatus(user.status || 'active');
      if (user.preferences) {
        if (user.preferences.notifications) setNotifPrefs((p) => ({ ...p, ...user.preferences.notifications }));
        if (user.preferences.meeting) setMeetingPrefs((p) => ({ ...p, ...user.preferences.meeting }));
        if (user.preferences.audioVideo) setAvPrefs((p) => ({ ...p, ...user.preferences.audioVideo }));
        if (user.preferences.privacy) setPrivacyPrefs((p) => ({ ...p, ...user.preferences.privacy }));
        if (user.preferences.security) setSecurityPrefs((p) => ({ ...p, ...user.preferences.security }));
      }
    }
  }, [user]);

  const handleSaveAll = async (e) => {
    if (e) e.preventDefault();
    setSaving(true);
    setSuccessMsg('');
    setErrorMsg('');

    try {
      await updateProfile({
        name: name.trim(),
        profilePhoto: profilePhoto.trim(),
        status,
        preferences: {
          notifications: notifPrefs,
          meeting: meetingPrefs,
          audioVideo: avPrefs,
          privacy: privacyPrefs,
          security: securityPrefs,
        },
      });

      // Synchronize sound engine preferences with user soundAlerts toggle
      const soundEnabled = notifPrefs.soundAlerts !== false;
      soundService.savePreferences({
        enabled: soundEnabled,
        notificationsEnabled: soundEnabled,
      });

      setSuccessMsg('Settings updated successfully!');
      setTimeout(() => setSuccessMsg(''), 3000);
    } catch (err) {
      setErrorMsg(typeof err === 'string' ? err : 'Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  const navSections = [
    {
      key: 'profile',
      label: 'Profile',
      description: 'Display name, photo, and presence',
      icon: User,
    },
    {
      key: 'notifications',
      label: 'Notifications',
      description: 'Alerts, quiet hours, and reminders',
      icon: Bell,
    },
    {
      key: 'meeting',
      label: 'Meetings',
      description: 'Default duration, waiting room, and chat',
      icon: Calendar,
    },
    {
      key: 'audio',
      label: 'Audio',
      description: 'Microphone default and noise suppression',
      icon: Mic,
    },
    {
      key: 'video',
      label: 'Video',
      description: 'Camera default, mirror preview, quality',
      icon: Video,
    },
    {
      key: 'privacy',
      label: 'Privacy',
      description: 'Search visibility and online presence',
      icon: Eye,
    },
    {
      key: 'security',
      label: 'Security',
      description: 'Passcode protection and account info',
      icon: Shield,
    },
  ];

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-16">
      {/* Page Title */}
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">
          Settings & Preferences
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          Customize your profile, notification rules, meeting defaults, audio/video devices, and security
        </p>
      </div>

      {successMsg && (
        <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-400 text-xs flex items-center gap-2 animate-fadeIn">
          <Check className="w-4 h-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-400 text-xs flex items-center gap-2 animate-fadeIn">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Mobile Options Menu (Visible on mobile when no section is selected) */}
      {mobileSelectedSection === null && (
        <div className="md:hidden space-y-4 animate-fadeIn">
          {/* User Profile Card */}
          <div className="p-4 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm flex items-center justify-between">
            <div className="flex items-center gap-3 min-w-0">
              <UserAvatar user={{ ...user, profilePhoto, status }} size="lg" showStatus={true} />
              <div className="min-w-0">
                <h2 className="font-bold text-slate-900 dark:text-white text-sm truncate">
                  {name || user?.name || 'My Account'}
                </h2>
                <p className="text-xs text-slate-400 truncate">{user?.email}</p>
                <div className="mt-1 flex items-center gap-2">
                  <StatusBadge status={status} />
                  <span className="text-[10px] font-mono text-slate-400 bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded">
                    {user?.role || 'user'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Options List */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-sm divide-y divide-slate-100 dark:divide-slate-800/80 overflow-hidden">
            {navSections.map((sec) => {
              const Icon = sec.icon;
              return (
                <button
                  key={sec.key}
                  type="button"
                  onClick={() => {
                    setActiveTab(sec.key);
                    setMobileSelectedSection(sec.key);
                  }}
                  className="w-full flex items-center justify-between p-4 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition cursor-pointer text-left group"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-10 h-10 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                      <Icon className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <span className="text-sm font-bold text-slate-900 dark:text-white block truncate">
                        {sec.label}
                      </span>
                      <span className="text-xs text-slate-400 block truncate">
                        {sec.description}
                      </span>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0 ml-2 group-hover:translate-x-0.5 transition-transform" />
                </button>
              );
            })}
          </div>

          {/* Log Out Button */}
          <div className="pt-2">
            <button
              type="button"
              onClick={logout}
              className="w-full flex items-center justify-center gap-2 p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/30 text-rose-600 dark:text-rose-400 text-xs font-bold border border-rose-200 dark:border-rose-900/50 transition cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Log Out</span>
            </button>
          </div>
        </div>
      )}

      {/* Main Settings Container (Desktop always, Mobile when a section is selected) */}
      <div className={`bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-sm overflow-hidden flex flex-col md:flex-row ${
        mobileSelectedSection === null ? 'hidden md:flex' : 'flex'
      }`}>
        {/* Navigation Sidebar (Desktop only) */}
        <aside className="hidden md:block w-64 border-r border-slate-100 dark:border-slate-800 p-4 bg-slate-50/60 dark:bg-slate-900/60 shrink-0">
          <nav className="space-y-1">
            {navSections.map((sec) => {
              const Icon = sec.icon;
              const isActive = activeTab === sec.key;
              return (
                <button
                  key={sec.key}
                  type="button"
                  onClick={() => {
                    setActiveTab(sec.key);
                    setMobileSelectedSection(sec.key);
                  }}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition cursor-pointer text-left ${
                    isActive
                      ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-600/20'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{sec.label}</span>
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Section Content Pane */}
        <div className="flex-1 p-4 sm:p-6 lg:p-8 min-w-0">
          {/* Mobile Back to Options Button */}
          <div className="md:hidden mb-4">
            <button
              type="button"
              onClick={() => setMobileSelectedSection(null)}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 font-semibold text-xs transition cursor-pointer shadow-xs active:scale-95"
            >
              <ArrowLeft className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <span>Back to Options</span>
            </button>
          </div>

          <form onSubmit={handleSaveAll} className="space-y-6">
            {/* 1. PROFILE SECTION */}
            {activeTab === 'profile' && (
              <div className="space-y-6 animate-fadeIn">
                <div className="pb-4 border-b border-slate-100 dark:border-slate-800">
                  <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <User className="w-5 h-5 text-indigo-600" />
                    <span>Profile Settings</span>
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Manage your display name and appearance across the meeting platform
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5 pb-3">
                  {/* Clickable Profile Avatar with Hover Edit Overlay */}
                  <div
                    className="relative group cursor-pointer shrink-0"
                    onClick={() => setShowPhotoOptionsModal(true)}
                    title="Click to View or Change Photo"
                  >
                    <UserAvatar
                      user={{ ...user, profilePhoto, status }}
                      size="xl"
                      showStatus={true}
                    />
                    <div className="absolute inset-0 rounded-full bg-slate-950/50 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center text-white text-[10px] font-bold">
                      <Camera className="w-4 h-4 mb-0.5" />
                      <span>Edit</span>
                    </div>
                  </div>

                  <div className="space-y-1 min-w-0">
                    <h3 className="font-bold text-slate-900 dark:text-white text-base truncate">
                      {name || user?.name}
                    </h3>
                    <p className="text-xs text-slate-400 truncate">{user?.email}</p>
                    <div className="pt-0.5 flex items-center gap-2">
                      <StatusBadge status={status} />
                      <span className="text-[10px] font-mono text-slate-400 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded">
                        {user?.role || 'user'}
                      </span>
                    </div>

                    {/* Direct View / Change Action Buttons */}
                    <div className="flex items-center gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setShowViewPhotoModal(true)}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold transition cursor-pointer shadow-xs active:scale-95"
                      >
                        <Eye className="w-3.5 h-3.5 text-indigo-500" />
                        <span>View</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 border border-indigo-200 dark:border-indigo-800 text-indigo-600 dark:text-indigo-400 text-xs font-semibold transition cursor-pointer shadow-xs active:scale-95"
                      >
                        <Camera className="w-3.5 h-3.5" />
                        <span>Change</span>
                      </button>
                      {profilePhoto && (
                        <button
                          type="button"
                          onClick={() => {
                            setProfilePhoto('');
                            setSuccessMsg('Photo removed! Click "Save Settings" below to apply.');
                          }}
                          title="Remove custom photo"
                          className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-slate-400 hover:text-rose-500 text-xs font-medium transition cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">Remove</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Hidden File Input for Image Selection */}
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/jpg,image/webp"
                  onChange={handlePhotoFileSelect}
                  className="hidden"
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Display Name */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                      Display Name
                    </label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Your full name"
                      className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                    />
                  </div>

                  {/* Google Account Email (READ ONLY) */}
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                        Google Account Email
                      </label>
                      <span className="text-[10px] text-slate-400 flex items-center gap-1 font-semibold">
                        <Lock className="w-3 h-3 text-amber-500" /> Read-Only
                      </span>
                    </div>
                    <input
                      type="email"
                      disabled
                      readOnly
                      value={user?.email || ''}
                      className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800/50 text-slate-500 dark:text-slate-400 text-sm cursor-not-allowed select-none"
                    />
                    <p className="text-[11px] text-slate-400 mt-1">
                      Managed via Firebase Google Authentication. Cannot be altered.
                    </p>
                  </div>
                </div>

                {/* Status Selection */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-2">
                    Online Presence Status
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {[
                      { key: 'active', label: 'Online / Active' },
                      { key: 'busy', label: 'Busy' },
                      { key: 'away', label: 'Away' },
                      { key: 'inactive', label: 'Appear Offline' },
                    ].map((opt) => (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => setStatus(opt.key)}
                        className={`py-2 px-3 rounded-xl text-xs font-semibold border transition text-center cursor-pointer ${
                          status === opt.key
                            ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 shadow-sm'
                            : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* 2. NOTIFICATIONS & REMINDERS SECTION */}
            {activeTab === 'notifications' && (
              <div className="space-y-6 animate-fadeIn">
                <div className="pb-4 border-b border-slate-100 dark:border-slate-800">
                  <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Bell className="w-5 h-5 text-indigo-600" />
                    <span>Notifications & Automatic Reminders</span>
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Configure default calendar reminders, delivery channels, quiet hours, and alerts
                  </p>
                </div>

                {/* 1. DELIVERY CHANNELS */}
                <div className="space-y-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                    <Smartphone className="w-4 h-4 text-indigo-500" />
                    <span>Delivery Channels</span>
                  </h3>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {/* In-App Notifications */}
                    <label className="flex items-start justify-between p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition cursor-pointer">
                      <div className="pr-2">
                        <span className="text-xs font-bold text-slate-900 dark:text-white block">
                          In-App Notification Box
                        </span>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 block mt-0.5">
                          Receive alerts inside the single notification box in the header
                        </span>
                      </div>
                      <input
                        type="checkbox"
                        checked={notifPrefs.inApp !== false}
                        onChange={(e) =>
                          setNotifPrefs({ ...notifPrefs, inApp: e.target.checked })
                        }
                        className="w-4 h-4 text-indigo-600 rounded border-slate-300 focus:ring-indigo-500 mt-0.5 cursor-pointer"
                      />
                    </label>

                    {/* Browser Push Notifications */}
                    <div className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition flex flex-col justify-between">
                      <div className="flex items-start justify-between">
                        <div className="pr-2">
                          <span className="text-xs font-bold text-slate-900 dark:text-white block">
                            Browser Push Notifications
                          </span>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400 block mt-0.5">
                            Desktop alerts even when the browser tab is closed
                          </span>
                        </div>
                        <input
                          type="checkbox"
                          checked={Boolean(notifPrefs.browserPush)}
                          onChange={(e) =>
                            setNotifPrefs({ ...notifPrefs, browserPush: e.target.checked })
                          }
                          className="w-4 h-4 text-indigo-600 rounded border-slate-300 focus:ring-indigo-500 mt-0.5 cursor-pointer"
                        />
                      </div>
                      <div className="mt-2.5 pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                        <span className="text-[10px] font-semibold text-slate-400">
                          Status: <span className="capitalize text-slate-700 dark:text-slate-200">{pushPermissionStatus}</span>
                        </span>
                        {pushPermissionStatus !== 'granted' && pushPermissionStatus !== 'unsupported' && (
                          <button
                            type="button"
                            onClick={async () => {
                              const res = await requestPushPermission();
                              if (res.success) {
                                setNotifPrefs((p) => ({ ...p, browserPush: true }));
                              }
                            }}
                            className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                          >
                            Enable in Browser
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Email Reminders */}
                    <label className="flex items-start justify-between p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition cursor-pointer">
                      <div className="pr-2">
                        <span className="text-xs font-bold text-slate-900 dark:text-white block">
                          Email Reminders
                        </span>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 block mt-0.5">
                          Send email reminders prior to scheduled meetings & events
                        </span>
                      </div>
                      <input
                        type="checkbox"
                        checked={notifPrefs.email !== false}
                        onChange={(e) =>
                          setNotifPrefs({ ...notifPrefs, email: e.target.checked })
                        }
                        className="w-4 h-4 text-indigo-600 rounded border-slate-300 focus:ring-indigo-500 mt-0.5 cursor-pointer"
                      />
                    </label>

                    {/* Sound Alerts */}
                    <label className="flex items-start justify-between p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition cursor-pointer">
                      <div className="pr-2">
                        <span className="text-xs font-bold text-slate-900 dark:text-white block">
                          Audio Sound Chimes
                        </span>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 block mt-0.5">
                          Play subtle harmonic tones when new notifications arrive
                        </span>
                      </div>
                      <input
                        type="checkbox"
                        checked={notifPrefs.soundAlerts !== false}
                        onChange={(e) =>
                          setNotifPrefs({ ...notifPrefs, soundAlerts: e.target.checked })
                        }
                        className="w-4 h-4 text-indigo-600 rounded border-slate-300 focus:ring-indigo-500 mt-0.5 cursor-pointer"
                      />
                    </label>
                  </div>
                </div>

                {/* 2. DEFAULT CALENDAR REMINDERS */}
                <div className="p-4 rounded-2xl bg-slate-50/70 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/80 space-y-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-indigo-500" />
                    <span>Automatic Default Reminders</span>
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    These reminder times are automatically configured whenever you create meetings, goals, tasks, events, or focus time blocks.
                  </p>

                  <ReminderSelector
                    label="Default Reminders"
                    reminders={notifPrefs.defaultReminders || [{ minutesBefore: 10, unit: 'minute', value: 10 }]}
                    onChange={(updatedList) =>
                      setNotifPrefs({
                        ...notifPrefs,
                        defaultReminders: updatedList,
                        defaultReminderMinutes: updatedList[0]?.minutesBefore ?? 10,
                        defaultReminderUnit: updatedList[0]?.unit ?? 'minute',
                      })
                    }
                  />
                </div>

                {/* 3. QUIET HOURS */}
                <div className="p-4 rounded-2xl bg-slate-50/70 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/80 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                      <Moon className="w-4 h-4 text-indigo-500" />
                      <span>Quiet Hours</span>
                    </h3>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(notifPrefs.quietHours?.enabled)}
                        onChange={(e) =>
                          setNotifPrefs({
                            ...notifPrefs,
                            quietHours: {
                              ...notifPrefs.quietHours,
                              enabled: e.target.checked,
                            },
                          })
                        }
                        className="w-4 h-4 text-indigo-600 rounded border-slate-300 focus:ring-indigo-500"
                      />
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        {notifPrefs.quietHours?.enabled ? 'Quiet Hours Active' : 'Disabled'}
                      </span>
                    </label>
                  </div>

                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    During quiet hours, routine reminder chimes and browser alerts are silenced so you are not disturbed.
                  </p>

                  {notifPrefs.quietHours?.enabled && (
                    <div className="flex items-center gap-4 pt-1 animate-fadeIn">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                          Start Time
                        </label>
                        <input
                          type="time"
                          value={notifPrefs.quietHours?.start || '22:00'}
                          onChange={(e) =>
                            setNotifPrefs({
                              ...notifPrefs,
                              quietHours: {
                                ...notifPrefs.quietHours,
                                start: e.target.value,
                              },
                            })
                          }
                          className="px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-800 dark:text-slate-100"
                        />
                      </div>
                      <span className="text-slate-400 text-xs mt-5">to</span>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                          End Time
                        </label>
                        <input
                          type="time"
                          value={notifPrefs.quietHours?.end || '08:00'}
                          onChange={(e) =>
                            setNotifPrefs({
                              ...notifPrefs,
                              quietHours: {
                                ...notifPrefs.quietHours,
                                end: e.target.value,
                              },
                            })
                          }
                          className="px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-800 dark:text-slate-100"
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* 4. ACTIVITY NOTIFICATIONS */}
                <div className="space-y-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                    <Calendar className="w-4 h-4 text-indigo-500" />
                    <span>Meeting & Collaboration Alerts</span>
                  </h3>

                  <div className="space-y-2.5">
                    {[
                      {
                        key: 'invitations',
                        title: 'Meeting Invitations',
                        desc: 'Notify when another user invites you to a scheduled session',
                      },
                      {
                        key: 'responses',
                        title: 'Invitation Responses',
                        desc: 'Notify when invitees accept or decline your meeting proposals',
                      },
                      {
                        key: 'waitingRoom',
                        title: 'Waiting Room Requests',
                        desc: 'Notify host when participants knock or enter the waiting queue',
                      },
                      {
                        key: 'participantJoined',
                        title: 'Participant Joined Alerts',
                        desc: 'Notify host whenever attendees connect to live rooms',
                      },
                    ].map((item) => (
                      <label
                        key={item.key}
                        className="flex items-start justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition cursor-pointer"
                      >
                        <div className="pr-4">
                          <span className="text-xs font-bold text-slate-900 dark:text-white block">
                            {item.title}
                          </span>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400 block mt-0.5">
                            {item.desc}
                          </span>
                        </div>
                        <input
                          type="checkbox"
                          checked={Boolean(notifPrefs[item.key])}
                          onChange={(e) =>
                            setNotifPrefs({ ...notifPrefs, [item.key]: e.target.checked })
                          }
                          className="w-4 h-4 text-indigo-600 rounded border-slate-300 focus:ring-indigo-500 mt-0.5 cursor-pointer"
                        />
                      </label>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* 3. MEETING SECTION */}
            {activeTab === 'meeting' && (
              <div className="space-y-6 animate-fadeIn">
                <div className="pb-4 border-b border-slate-100 dark:border-slate-800">
                  <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Calendar className="w-5 h-5 text-indigo-600" />
                    <span>Meeting Defaults</span>
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Default settings applied when you create instant or scheduled meetings
                  </p>
                </div>

                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-2">
                      Default Scheduled Duration
                    </label>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      {[15, 30, 45, 60].map((mins) => (
                        <button
                          key={mins}
                          type="button"
                          onClick={() => setMeetingPrefs({ ...meetingPrefs, defaultDuration: mins })}
                          className={`py-2 px-3 rounded-xl text-xs font-semibold border transition text-center cursor-pointer ${
                            meetingPrefs.defaultDuration === mins
                              ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 shadow-sm'
                              : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {mins} Minutes
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-3 pt-2">
                    {[
                      {
                        key: 'waitingRoom',
                        title: 'Enable Waiting Room by Default',
                        desc: 'Participants must be admitted by the host before entering the call',
                      },
                      {
                        key: 'participantScreenShare',
                        title: 'Allow Participant Screen Sharing',
                        desc: 'Allow attendees to share screens without requiring explicit host grant',
                      },
                      {
                        key: 'chatEnabled',
                        title: 'Enable In-Meeting Chat',
                        desc: 'Allow text messaging and file exchanges during meetings',
                      },
                      {
                        key: 'muteOnEntry',
                        title: 'Mute Participants on Entry',
                        desc: 'Automatically mute microphones of joiners upon connection',
                      },
                    ].map((item) => (
                      <label
                        key={item.key}
                        className="flex items-start justify-between p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition cursor-pointer"
                      >
                        <div className="pr-4">
                          <span className="text-xs font-bold text-slate-900 dark:text-white block">
                            {item.title}
                          </span>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400 block mt-0.5">
                            {item.desc}
                          </span>
                        </div>
                        <input
                          type="checkbox"
                          checked={Boolean(meetingPrefs[item.key])}
                          onChange={(e) =>
                            setMeetingPrefs({ ...meetingPrefs, [item.key]: e.target.checked })
                          }
                          className="w-4 h-4 text-indigo-600 rounded border-slate-300 focus:ring-indigo-500 mt-0.5 cursor-pointer"
                        />
                      </label>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* 4. AUDIO SECTION */}
            {activeTab === 'audio' && (
              <div className="space-y-6 animate-fadeIn">
                <div className="pb-4 border-b border-slate-100 dark:border-slate-800">
                  <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Mic className="w-5 h-5 text-indigo-600" />
                    <span>Audio Preferences</span>
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Configure your microphone defaults, noise reduction, and sound feedback
                  </p>
                </div>

                <div className="space-y-3">
                  {[
                    {
                      key: 'defaultAudio',
                      title: 'Microphone Enabled on Join',
                      desc: 'Automatically activate microphone when entering meeting rooms',
                    },
                    {
                      key: 'noiseSuppression',
                      title: 'Noise Suppression & Echo Cancellation',
                      desc: 'Apply browser audio DSP to reduce background noise',
                    },
                  ].map((item) => (
                    <label
                      key={item.key}
                      className="flex items-start justify-between p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition cursor-pointer"
                    >
                      <div className="pr-4">
                        <span className="text-xs font-bold text-slate-900 dark:text-white block">
                          {item.title}
                        </span>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 block mt-0.5">
                          {item.desc}
                        </span>
                      </div>
                      <input
                        type="checkbox"
                        checked={Boolean(avPrefs[item.key])}
                        onChange={(e) =>
                          setAvPrefs({ ...avPrefs, [item.key]: e.target.checked })
                        }
                        className="w-4 h-4 text-indigo-600 rounded border-slate-300 focus:ring-indigo-500 mt-0.5 cursor-pointer"
                      />
                    </label>
                  ))}
                </div>

                {/* Audio Output Test */}
                <div className="p-4 rounded-2xl bg-slate-50/70 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/80 flex items-center justify-between">
                  <div>
                    <h3 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <Volume2 className="w-4 h-4 text-indigo-500" />
                      <span>Test Speaker & Sound Alerts</span>
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Verify that your speakers or headphones can play notification sounds
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => soundService.testSound('notification')}
                    className="px-3 py-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 text-indigo-600 dark:text-indigo-400 font-semibold text-xs border border-indigo-200 dark:border-indigo-800 transition cursor-pointer"
                  >
                    Play Test Chime
                  </button>
                </div>
              </div>
            )}

            {/* 5. VIDEO SECTION */}
            {activeTab === 'video' && (
              <div className="space-y-6 animate-fadeIn">
                <div className="pb-4 border-b border-slate-100 dark:border-slate-800">
                  <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Video className="w-5 h-5 text-indigo-600" />
                    <span>Video Preferences</span>
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Configure your camera defaults, mirror preview, and video stream quality
                  </p>
                </div>

                <div className="space-y-3">
                  {[
                    {
                      key: 'defaultVideo',
                      title: 'Camera Enabled on Join',
                      desc: 'Automatically start local video stream when entering meeting rooms',
                    },
                    {
                      key: 'mirrorVideo',
                      title: 'Mirror Local Video Preview',
                      desc: 'Flip your own camera view horizontally to match a mirror reflection',
                    },
                  ].map((item) => (
                    <label
                      key={item.key}
                      className="flex items-start justify-between p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition cursor-pointer"
                    >
                      <div className="pr-4">
                        <span className="text-xs font-bold text-slate-900 dark:text-white block">
                          {item.title}
                        </span>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 block mt-0.5">
                          {item.desc}
                        </span>
                      </div>
                      <input
                        type="checkbox"
                        checked={Boolean(avPrefs[item.key])}
                        onChange={(e) =>
                          setAvPrefs({ ...avPrefs, [item.key]: e.target.checked })
                        }
                        className="w-4 h-4 text-indigo-600 rounded border-slate-300 focus:ring-indigo-500 mt-0.5 cursor-pointer"
                      />
                    </label>
                  ))}
                </div>

                <div className="pt-2">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-2">
                    Preferred Video Resolution
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {[
                      { key: '720p', label: '720p HD (Recommended)' },
                      { key: '1080p', label: '1080p Full HD' },
                      { key: '360p', label: '360p Low Bandwidth' },
                    ].map((opt) => (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => setAvPrefs({ ...avPrefs, videoQuality: opt.key })}
                        className={`py-2 px-3 rounded-xl text-xs font-semibold border transition text-center cursor-pointer ${
                          avPrefs.videoQuality === opt.key
                            ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 shadow-sm'
                            : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* 5. PRIVACY SECTION */}
            {activeTab === 'privacy' && (
              <div className="space-y-6 animate-fadeIn">
                <div className="pb-4 border-b border-slate-100 dark:border-slate-800">
                  <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Eye className="w-5 h-5 text-indigo-600" />
                    <span>Privacy Controls</span>
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Control how other participants discover your account and visibility settings
                  </p>
                </div>

                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-2">
                      User Search Visibility
                    </label>
                    <div className="grid grid-cols-2 gap-2.5">
                      {[
                        { key: 'public', label: 'Public (Discoverable by email/name)' },
                        { key: 'hidden', label: 'Private (Hidden from global search)' },
                      ].map((opt) => (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() =>
                            setPrivacyPrefs({ ...privacyPrefs, searchVisibility: opt.key })
                          }
                          className={`py-2 px-3 rounded-xl text-xs font-semibold border transition text-center cursor-pointer ${
                            privacyPrefs.searchVisibility === opt.key
                              ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 shadow-sm'
                              : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <label className="flex items-start justify-between p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition cursor-pointer">
                    <div className="pr-4">
                      <span className="text-xs font-bold text-slate-900 dark:text-white block">
                        Share Online Presence
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 block mt-0.5">
                        Allow other users to see when you are active or in call
                      </span>
                    </div>
                    <input
                      type="checkbox"
                      checked={Boolean(privacyPrefs.showPresence)}
                      onChange={(e) =>
                        setPrivacyPrefs({ ...privacyPrefs, showPresence: e.target.checked })
                      }
                      className="w-4 h-4 text-indigo-600 rounded border-slate-300 focus:ring-indigo-500 mt-0.5 cursor-pointer"
                    />
                  </label>
                </div>
              </div>
            )}

            {/* 6. SECURITY SECTION */}
            {activeTab === 'security' && (
              <div className="space-y-6 animate-fadeIn">
                <div className="pb-4 border-b border-slate-100 dark:border-slate-800">
                  <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Shield className="w-5 h-5 text-indigo-600" />
                    <span>Security & Authentication</span>
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Security protocols, passcode enforcement, and Google Auth account credentials
                  </p>
                </div>

                <div className="space-y-3">
                  <label className="flex items-start justify-between p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition cursor-pointer">
                    <div className="pr-4">
                      <span className="text-xs font-bold text-slate-900 dark:text-white block">
                        Require Meeting Passcode by Default
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 block mt-0.5">
                        Generate 6-digit numeric passcode requirement for newly created meetings
                      </span>
                    </div>
                    <input
                      type="checkbox"
                      checked={Boolean(securityPrefs.requirePasscode)}
                      onChange={(e) =>
                        setSecurityPrefs({ ...securityPrefs, requirePasscode: e.target.checked })
                      }
                      className="w-4 h-4 text-indigo-600 rounded border-slate-300 focus:ring-indigo-500 mt-0.5 cursor-pointer"
                    />
                  </label>
                </div>

                {/* Identity Metadata */}
                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 space-y-3">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                    Firebase & Database Metadata
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div>
                      <span className="text-slate-400 block font-medium">Firebase UID</span>
                      <code className="font-mono text-slate-800 dark:text-slate-200 font-bold break-all">
                        {user?.firebaseUid}
                      </code>
                    </div>
                    <div>
                      <span className="text-slate-400 block font-medium">Joined On</span>
                      <span className="text-slate-800 dark:text-slate-200 font-bold">
                        {formatDate(user?.createdAt)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Bottom Actions Bar */}
            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <button
                type="button"
                onClick={logout}
                className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-semibold transition cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>Log Out</span>
              </button>

              <button
                type="submit"
                disabled={saving}
                className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs shadow-md shadow-indigo-500/20 transition disabled:opacity-50 cursor-pointer"
              >
                {saving ? 'Saving Changes...' : 'Save Settings'}
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* ========================================================
       * 1. Profile Photo Options Modal (View / Change / Remove)
       * ======================================================== */}
      {showPhotoOptionsModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm animate-fadeIn"
          onClick={() => setShowPhotoOptionsModal(false)}
        >
          <div
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-sm w-full p-5 shadow-2xl relative select-none"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                <Camera className="w-4 h-4 text-indigo-500" />
                <span>Profile Photo Options</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowPhotoOptionsModal(false)}
                className="p-1 rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Avatar Preview */}
            <div className="py-5 flex flex-col items-center justify-center gap-2">
              <div className="p-1 rounded-full border-2 border-indigo-500/20 shadow-md">
                <UserAvatar user={{ ...user, profilePhoto }} size="2xl" showStatus={false} />
              </div>
              <span className="text-xs font-bold text-slate-900 dark:text-white mt-1">
                {name || user?.name}
              </span>
              <span className="text-[11px] text-slate-400">
                Choose an action below
              </span>
            </div>

            {/* Actions: View / Change / Remove */}
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => {
                  setShowPhotoOptionsModal(false);
                  setShowViewPhotoModal(true);
                }}
                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-750 text-slate-900 dark:text-white text-xs font-bold transition cursor-pointer active:scale-[0.98]"
              >
                <Eye className="w-4 h-4 text-indigo-500" />
                <span>View Full Photo</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowPhotoOptionsModal(false);
                  fileInputRef.current?.click();
                }}
                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition cursor-pointer shadow-md shadow-indigo-600/25 active:scale-[0.98]"
              >
                <Camera className="w-4 h-4" />
                <span>Change Photo (Upload)</span>
              </button>

              {profilePhoto && (
                <button
                  type="button"
                  onClick={() => {
                    setProfilePhoto('');
                    setShowPhotoOptionsModal(false);
                    setSuccessMsg('Photo removed! Click "Save Settings" below to apply.');
                  }}
                  className="w-full flex items-center justify-center gap-2 py-2 px-4 rounded-xl text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-semibold transition cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Remove Custom Photo</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================
       * 2. View Photo Full Lightbox Modal
       * ======================================================== */}
      {showViewPhotoModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-fadeIn"
          onClick={() => setShowViewPhotoModal(false)}
        >
          <div
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-sm sm:max-w-md w-full p-6 shadow-2xl relative select-none flex flex-col items-center"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setShowViewPhotoModal(false)}
              className="absolute top-4 right-4 p-1.5 rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              title="Close"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="w-48 h-48 sm:w-56 sm:h-56 rounded-full overflow-hidden border-4 border-indigo-500/30 shadow-2xl my-3">
              <UserAvatar
                user={{ ...user, profilePhoto }}
                size="4xl"
                showStatus={false}
                className="w-full h-full"
              />
            </div>

            <h3 className="font-extrabold text-base text-slate-900 dark:text-white mt-2">
              {name || user?.name}
            </h3>
            <p className="text-xs text-slate-400 mb-5">{user?.email}</p>

            <div className="flex items-center gap-2.5 w-full">
              <button
                type="button"
                onClick={() => {
                  setShowViewPhotoModal(false);
                  fileInputRef.current?.click();
                }}
                className="flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition cursor-pointer shadow-md shadow-indigo-600/25 active:scale-[0.98]"
              >
                <Camera className="w-4 h-4" />
                <span>Change Photo</span>
              </button>
              <button
                type="button"
                onClick={() => setShowViewPhotoModal(false)}
                className="px-5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-semibold transition cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================
       * 3. Interactive Image Crop, Pan & Zoom Modal
       * ======================================================== */}
      <ImageCropModal
        isOpen={showCropModal}
        imageSrc={imageToCrop}
        onClose={() => setShowCropModal(false)}
        onCropComplete={handleCropComplete}
        userName={name || user?.name}
      />
    </div>
  );
};

export default SettingsPage;
