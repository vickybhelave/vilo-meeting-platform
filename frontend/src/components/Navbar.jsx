import React, { useState, useRef, useEffect } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import {
  Plus,
  LogIn,
  LogOut,
  Settings,
  ChevronDown,
  Clock,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth.js';
import UserAvatar from './UserAvatar.jsx';
import NotificationsDropdown from './NotificationsDropdown.jsx';
import { ViloBrand } from './ViloLogo.jsx';

export const Navbar = ({ invitations = [], onRespondInvite, onOpenCreate, onOpenJoin }) => {
  const { user, logout, updateStatus } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [profileOpen, setProfileOpen] = useState(false);
  const profileMenuRef = useRef(null);

  const [currentTime, setCurrentTime] = useState(new Date());

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (profileMenuRef.current && !profileMenuRef.current.contains(e.target)) {
        setProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const handleStatusChange = async (status) => {
    try {
      await updateStatus(status);
      setProfileOpen(false);
    } catch (e) {
      console.error(e);
    }
  };

  // Compute page title for breadcrumb
  const getPageTitle = () => {
    const path = location.pathname;
    if (path.includes('/admin')) return 'Super Admin Console';
    if (path.includes('/meetings/schedule')) return 'Schedule Meeting';
    if (path.includes('/calendar')) return 'Calendar Schedule';
    if (path.includes('/history')) return 'Meeting History';
    if (path.includes('/invitations')) return 'Invitations';
    if (path.includes('/settings')) return 'Preferences & Settings';
    if (path.includes('/analytics')) return 'Platform Analytics';
    return 'Workspace Dashboard';
  };

  return (
    <header className="sticky top-0 z-40 bg-white/95 dark:bg-[#0c0e14]/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800/80 transition-colors h-16">
      <div className="w-full px-3 sm:px-6 h-full flex items-center justify-between gap-2 sm:gap-4">
        {/* Brand & Breadcrumb */}
        <div className="flex items-center gap-2 sm:gap-6 min-w-0">
          <Link
            to="/dashboard"
            className="flex items-center gap-3 group shrink-0"
            title="Vilo - Real-Time Meeting Platform"
          >
            <ViloBrand
              className="flex items-center gap-2 sm:gap-3"
              logoClassName="w-[34px] h-[34px] sm:w-[42px] sm:h-[42px] group-hover:scale-105 transition-transform duration-200 drop-shadow-md shrink-0"
              wordmarkClassName="h-5 sm:h-6 w-auto object-contain select-none drop-shadow-sm"
              variant="brand"
            />
          </Link>

          <div className="hidden sm:flex items-center gap-2.5 text-xs text-slate-400 pl-2 border-l border-slate-200 dark:border-slate-800">
            <span className="font-semibold text-slate-700 dark:text-slate-300 truncate text-sm">
              {getPageTitle()}
            </span>
          </div>
        </div>

        {/* Center / Right Actions */}
        <div className="flex items-center gap-3 sm:gap-4 shrink-0">
          {/* Live Date & Time Indicator */}
          <div className="hidden lg:flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-mono">
            <Clock className="w-3.5 h-3.5 text-indigo-500" />
            <span>
              {currentTime.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true })}
            </span>
            <span className="text-slate-300 dark:text-slate-700">·</span>
            <span className="font-sans font-medium text-slate-600 dark:text-slate-400">
              {currentTime.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}
            </span>
          </div>

          <div className="hidden sm:flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenCreate}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-sm transition active:scale-95 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Instant Call</span>
            </button>
            <button
              type="button"
              onClick={onOpenJoin}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900 text-slate-700 dark:text-slate-300 text-xs font-medium transition cursor-pointer"
            >
              <LogIn className="w-3.5 h-3.5 text-slate-400" />
              <span>Join</span>
            </button>
          </div>

          {/* Notifications Dropdown */}
          <NotificationsDropdown
            invitations={invitations}
            onRespond={onRespondInvite}
          />

          {/* Super Admin Top Button */}
          {user?.role === 'superadmin' && (
            <Link
              to="/admin"
              className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 text-amber-600 dark:text-amber-400 border border-amber-500/30 text-xs font-bold transition shadow-xs"
              title="Super Admin Platform Console"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-amber-500" />
              <span>Admin Console</span>
            </Link>
          )}

          {/* Profile Dropdown (Hidden on desktop responsive, accessible in sidebar on desktop) */}
          <div className="relative lg:hidden" ref={profileMenuRef}>
            <button
              type="button"
              onClick={() => {
                if (typeof window !== 'undefined' && window.innerWidth < 1024) {
                  navigate('/settings');
                  window.dispatchEvent(new CustomEvent('reset-settings-menu'));
                } else {
                  setProfileOpen(!profileOpen);
                }
              }}
              className="flex items-center gap-2 p-1 rounded-full hover:bg-slate-100 dark:hover:bg-slate-900 transition focus:outline-none cursor-pointer"
            >
              <UserAvatar user={user} size="sm" showStatus={true} />
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 hidden sm:block" />
            </button>

            {profileOpen && (
              <div className="absolute right-0 mt-2 w-[min(15rem,calc(100vw-1.5rem))] bg-white dark:bg-slate-900 rounded-2xl shadow-xl border border-slate-200 dark:border-slate-800 z-50 py-2 divide-y divide-slate-100 dark:divide-slate-800 animate-fadeIn text-xs">
                {/* User info card */}
                <div className="px-4 py-2.5 space-y-0.5">
                  <div className="flex items-center justify-between gap-1">
                    <p className="font-bold text-slate-900 dark:text-white truncate">
                      {user?.name}
                    </p>
                    {user?.role === 'superadmin' && (
                      <span className="px-1.5 py-0.2 rounded-md text-[9px] font-bold uppercase tracking-wider bg-amber-500/20 text-amber-600 dark:text-amber-400 border border-amber-500/30 shrink-0">
                        Super Admin
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-400 truncate">
                    {user?.email}
                  </p>
                </div>

                {/* Status Switcher */}
                <div className="px-3 py-2 space-y-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block px-1">
                    Set Presence
                  </span>
                  <div className="grid grid-cols-3 gap-1">
                    {['active', 'busy', 'away'].map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => handleStatusChange(st)}
                        className={`text-[11px] py-1 px-1.5 rounded-lg font-medium capitalize transition cursor-pointer ${user?.status === st
                            ? 'bg-slate-100 dark:bg-slate-800 font-bold text-indigo-600 dark:text-indigo-400'
                            : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                          }`}
                      >
                        {st === 'active' ? 'Online' : st}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Links */}
                <div className="p-1 space-y-0.5">
                  {user?.role === 'superadmin' && (
                    <Link
                      to="/admin"
                      onClick={() => setProfileOpen(false)}
                      className="flex items-center gap-2 px-3 py-2 rounded-xl text-amber-600 dark:text-amber-400 font-bold hover:bg-amber-50 dark:hover:bg-amber-950/40 transition"
                    >
                      <ShieldCheck className="w-3.5 h-3.5 text-amber-500" />
                      <span>Super Admin Console</span>
                    </Link>
                  )}
                  <Link
                    to="/settings"
                    onClick={() => setProfileOpen(false)}
                    className="flex items-center gap-2 px-3 py-2 rounded-xl text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                  >
                    <Settings className="w-3.5 h-3.5 text-slate-400" />
                    <span>Preferences & Settings</span>
                  </Link>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition cursor-pointer text-left"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Sign Out</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};

export default Navbar;
