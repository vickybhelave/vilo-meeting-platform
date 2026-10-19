import React, { useState, useRef, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Video,
  Plus,
  LogIn,
  LogOut,
  Settings,
  ChevronDown,
  Moon,
  Sun,
  Shield,
  Activity,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth.js';
import UserAvatar from './UserAvatar.jsx';
import StatusBadge from './StatusBadge.jsx';
import NotificationsDropdown from './NotificationsDropdown.jsx';

export const Navbar = ({ invitations = [], onRespondInvite, onOpenCreate, onOpenJoin }) => {
  const { user, logout, updateStatus } = useAuth();
  const navigate = useNavigate();
  const [profileOpen, setProfileOpen] = useState(false);
  const profileMenuRef = useRef(null);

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

  return (
    <header className="sticky top-0 z-30 bg-white/80 dark:bg-slate-900/80 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Brand Logo */}
          <div className="flex items-center gap-6">
            <Link to="/dashboard" className="flex items-center gap-2.5 group">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-indigo-600 via-indigo-500 to-violet-500 text-white flex items-center justify-center shadow-md shadow-indigo-500/20 group-hover:scale-105 transition-transform">
                <Video className="w-5 h-5" />
              </div>
              <div className="flex flex-col">
                <span className="font-extrabold text-lg tracking-tight bg-gradient-to-r from-slate-900 to-indigo-900 dark:from-white dark:to-indigo-200 bg-clip-text text-transparent">
                  MeetFlow
                </span>
                <span className="text-[10px] uppercase font-bold tracking-widest text-indigo-600 dark:text-indigo-400 -mt-1">
                  Enterprise
                </span>
              </div>
            </Link>
          </div>

          {/* Center Quick Action Buttons */}
          <div className="hidden md:flex items-center gap-3">
            <button
              onClick={onOpenCreate}
              className="flex items-center gap-2 px-3.5 py-1.5 text-xs font-semibold rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm shadow-indigo-500/20 transition active:scale-95"
            >
              <Plus className="w-4 h-4" />
              <span>New Meeting</span>
            </button>
            <button
              onClick={onOpenJoin}
              className="flex items-center gap-2 px-3.5 py-1.5 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition active:scale-95"
            >
              <LogIn className="w-4 h-4 text-slate-500" />
              <span>Join via Code</span>
            </button>
          </div>

          {/* Right Action Icons & User Profile */}
          <div className="flex items-center gap-3 sm:gap-4">
            {/* Notification Dropdown */}
            <NotificationsDropdown
              invitations={invitations}
              onRespond={onRespondInvite}
            />

            {/* Profile Dropdown */}
            <div className="relative" ref={profileMenuRef}>
              <button
                onClick={() => setProfileOpen(!profileOpen)}
                className="flex items-center gap-2 p-1 pl-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 transition focus:outline-none"
              >
                <UserAvatar user={user} size="sm" showStatus={true} />
                <div className="hidden sm:flex flex-col text-left">
                  <span className="text-xs font-semibold text-slate-900 dark:text-white line-clamp-1 max-w-[120px]">
                    {user?.name || 'My Account'}
                  </span>
                  <span className="text-[10px] text-slate-400 font-medium capitalize">
                    {user?.status || 'active'}
                  </span>
                </div>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 hidden sm:block" />
              </button>

              {profileOpen && (
                <div className="absolute right-0 mt-2 w-64 bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 z-50 py-2 divide-y divide-slate-100 dark:divide-slate-800 animate-fadeIn">
                  {/* User info card */}
                  <div className="px-4 py-3">
                    <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                      {user?.name}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {user?.email}
                    </p>
                    <div className="mt-2 flex items-center justify-between">
                      <StatusBadge status={user?.status} />
                      <span className="text-[10px] font-mono text-slate-400 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded">
                        {user?.role || 'user'}
                      </span>
                    </div>
                  </div>

                  {/* Presence Status Selectors */}
                  <div className="px-2 py-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 px-2 block mb-1">
                      Set Status
                    </span>
                    <div className="grid grid-cols-3 gap-1">
                      <button
                        onClick={() => handleStatusChange('active')}
                        className={`text-[11px] py-1 px-2 rounded-lg font-medium transition ${
                          user?.status === 'active'
                            ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 font-bold'
                            : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        Online
                      </button>
                      <button
                        onClick={() => handleStatusChange('busy')}
                        className={`text-[11px] py-1 px-2 rounded-lg font-medium transition ${
                          user?.status === 'busy'
                            ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-600 font-bold'
                            : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        Busy
                      </button>
                      <button
                        onClick={() => handleStatusChange('away')}
                        className={`text-[11px] py-1 px-2 rounded-lg font-medium transition ${
                          user?.status === 'away'
                            ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-600 font-bold'
                            : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        Away
                      </button>
                    </div>
                  </div>

                  {/* Links */}
                  <div className="p-1">
                    <Link
                      to="/settings"
                      onClick={() => setProfileOpen(false)}
                      className="flex items-center gap-2.5 px-3 py-2 text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition"
                    >
                      <Settings className="w-4 h-4 text-slate-400" />
                      <span>Account Settings</span>
                    </Link>
                  </div>

                  {/* Logout */}
                  <div className="p-1">
                    <button
                      onClick={handleLogout}
                      className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-xl transition"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>Log Out</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </header>
  );
};

export default Navbar;
