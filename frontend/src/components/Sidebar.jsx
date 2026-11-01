import React from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Calendar,
  CalendarPlus,
  History,
  Mail,
  Settings,
  LogOut,
  Video,
  LogIn,
  ChevronRight,
  Shield,
  ShieldCheck,
  BarChart3,
  Download,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth.js';
import UserAvatar from './UserAvatar.jsx';

export const Sidebar = ({ onOpenCreate, onOpenJoin, onOpenSchedule }) => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const workspaceLinks = [
    { name: 'Dashboard', path: '/dashboard', icon: LayoutDashboard },
    { name: 'Analytics', path: '/analytics', icon: BarChart3 },
    { name: 'Calendar', path: '/calendar', icon: Calendar },
    { name: 'Schedule Meeting', path: '/meetings/schedule', icon: CalendarPlus },
    { name: 'Meeting History', path: '/history', icon: History },
  ];

  const commsLinks = [
    { name: 'Invitations', path: '/invitations', icon: Mail },
  ];

  const prefLinks = [
    { name: 'Download App', path: '/download', icon: Download },
    { name: 'Settings', path: '/settings', icon: Settings },
  ];

  return (
    <aside className="w-64 bg-white dark:bg-[#0c0e14] border-r border-slate-200 dark:border-slate-800/80 flex flex-col justify-between shrink-0 h-full overflow-hidden select-none">
      <div className="p-3.5 space-y-4 overflow-y-auto no-scrollbar flex-1 flex flex-col justify-start">
        {/* Quick Launch Buttons */}
        <div className="space-y-2">
          <button
            type="button"
            onClick={onOpenCreate}
            className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs transition shadow-sm shadow-indigo-600/20 active:scale-[0.98] cursor-pointer"
          >
            <Video className="w-4 h-4" />
            <span>New Meeting</span>
          </button>

          <button
            type="button"
            onClick={onOpenJoin}
            className="w-full flex items-center justify-center gap-2 py-2 px-4 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900 text-slate-700 dark:text-slate-300 font-medium text-xs transition cursor-pointer"
          >
            <LogIn className="w-3.5 h-3.5 text-slate-400" />
            <span>Join via Code</span>
          </button>
        </div>

        {/* Group 1: Workspace */}
        <div className="space-y-1">
          <span className="block px-3 text-[10px] font-bold tracking-wider uppercase text-slate-400 dark:text-slate-500 mb-1">
            Workspace
          </span>
          <nav className="space-y-0.5">
            {workspaceLinks.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.path}
                  to={item.path}
                  className={({ isActive }) =>
                    `flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-semibold transition ${
                      isActive
                        ? 'bg-slate-100 dark:bg-slate-800/80 text-indigo-600 dark:text-indigo-400 font-bold'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-900/60 hover:text-slate-900 dark:hover:text-slate-200'
                    }`
                  }
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.name}</span>
                </NavLink>
              );
            })}
          </nav>
        </div>

        {/* Group 2: Communications */}
        <div className="space-y-1">
          <span className="block px-3 text-[10px] font-bold tracking-wider uppercase text-slate-400 dark:text-slate-500 mb-1">
            Communication
          </span>
          <nav className="space-y-0.5">
            {commsLinks.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.path}
                  to={item.path}
                  className={({ isActive }) =>
                    `flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-semibold transition ${
                      isActive
                        ? 'bg-slate-100 dark:bg-slate-800/80 text-indigo-600 dark:text-indigo-400 font-bold'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-900/60 hover:text-slate-900 dark:hover:text-slate-200'
                    }`
                  }
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.name}</span>
                </NavLink>
              );
            })}
          </nav>
        </div>

        {/* Group 3: Preferences */}
        <div className="space-y-1">
          <span className="block px-3 text-[10px] font-bold tracking-wider uppercase text-slate-400 dark:text-slate-500 mb-1">
            Preferences
          </span>
          <nav className="space-y-0.5">
            {prefLinks.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.path}
                  to={item.path}
                  className={({ isActive }) =>
                    `flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-semibold transition ${
                      isActive
                        ? 'bg-slate-100 dark:bg-slate-800/80 text-indigo-600 dark:text-indigo-400 font-bold'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-900/60 hover:text-slate-900 dark:hover:text-slate-200'
                    }`
                  }
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.name}</span>
                </NavLink>
              );
            })}
          </nav>
        </div>

        {/* Group 4: Super Admin Console (Restricted to superadmin) */}
        {user?.role === 'superadmin' && (
          <div className="space-y-1 pt-2 border-t border-slate-200/60 dark:border-slate-800/60">
            <span className="block px-3 text-[10px] font-bold tracking-wider uppercase text-amber-500 dark:text-amber-400 mb-1 flex items-center gap-1.5">
              <ShieldCheck className="w-3 h-3 text-amber-500" />
              Administration
            </span>
            <nav className="space-y-0.5">
              <NavLink
                to="/admin"
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-semibold transition ${
                    isActive
                      ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400 font-bold border border-amber-500/20'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-amber-500/10 hover:text-amber-600 dark:hover:text-amber-300'
                  }`
                }
              >
                <ShieldCheck className="w-4 h-4 shrink-0 text-amber-500" />
                <span>Super Admin Console</span>
              </NavLink>
            </nav>
          </div>
        )}
      </div>

      {/* Bottom User Profile Section */}
      <div className="p-3 border-t border-slate-200/80 dark:border-slate-800/80 bg-slate-50/50 dark:bg-[#0a0c10]/50 shrink-0">
        <div className="flex items-center justify-between gap-2 p-1.5 rounded-xl hover:bg-white dark:hover:bg-slate-900 transition">
          <Link
            to="/settings"
            className="flex items-center gap-2.5 min-w-0 flex-1 group cursor-pointer"
            title="Profile & Settings"
          >
            <UserAvatar user={user} size="sm" showStatus={true} />
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1.5 truncate">
                <p className="text-xs font-bold text-slate-900 dark:text-white truncate group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                  {user?.name || 'Account'}
                </p>
                {user?.role === 'superadmin' && (
                  <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30 shrink-0">
                    Super Admin
                  </span>
                )}
              </div>
              <p className="text-[10px] text-slate-400 truncate">
                {user?.email}
              </p>
            </div>
          </Link>

          <button
            type="button"
            onClick={handleLogout}
            title="Sign Out"
            className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 transition cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </aside>
  );
};

export default Sidebar;
