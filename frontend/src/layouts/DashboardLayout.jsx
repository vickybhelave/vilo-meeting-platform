import React, { useState } from 'react';
import { Outlet, useNavigate, useLocation, Link } from 'react-router-dom';
import { BarChart3, Calendar, History, Mail, CalendarPlus } from 'lucide-react';
import Navbar from '../components/Navbar.jsx';
import Sidebar from '../components/Sidebar.jsx';
import CreateMeetingModal from '../components/CreateMeetingModal.jsx';
import JoinMeetingModal from '../components/JoinMeetingModal.jsx';
import ScheduleMeetingModal from '../components/ScheduleMeetingModal.jsx';
import { useMeetings } from '../hooks/useMeetings.js';

export const DashboardLayout = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const isCalendar = location.pathname.startsWith('/calendar');
  const isSchedule = location.pathname.startsWith('/meetings/schedule') || location.pathname.startsWith('/schedule');
  const {
    invitations,
    respondToInvitation,
    createInstantMeeting,
    scheduleMeeting,
  } = useMeetings();

  const [createOpen, setCreateOpen] = useState(false);
  const [joinOpen, setJoinOpen] = useState(false);
  const [scheduleOpen, setScheduleOpen] = useState(false);

  const handleJoinSuccess = (meetingCode) => {
    navigate(`/meet/${meetingCode}`);
  };

  const handleJoinInstant = (meetingId) => {
    navigate(`/meet/${meetingId}`);
  };

  const mobileNavItems = [
    {
      name: 'Calendar',
      path: '/calendar',
      icon: Calendar,
    },
    {
      name: 'Schedule',
      fullName: 'Schedule Meeting',
      path: '/meetings/schedule',
      icon: CalendarPlus,
    },
    {
      name: 'Invitations',
      path: '/invitations',
      icon: Mail,
      badge: invitations?.length || 0,
    },
    {
      name: 'Analytics',
      path: '/analytics',
      icon: BarChart3,
    },
    {
      name: 'History',
      fullName: 'Meeting History',
      path: '/history',
      icon: History,
    },
  ];

  const isItemActive = (path) => {
    if (path === '/history') {
      return location.pathname === '/history' || location.pathname.startsWith('/meetings/history');
    }
    if (path === '/meetings/schedule' || path === '/schedule') {
      return location.pathname.startsWith('/meetings/schedule') || location.pathname.startsWith('/schedule');
    }
    return location.pathname.startsWith(path);
  };

  return (
    <div className="h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col font-sans transition-colors overflow-hidden w-full max-w-full">
      {/* Top Navbar */}
      <Navbar
        invitations={invitations}
        onRespondInvite={respondToInvitation}
        onOpenCreate={() => setCreateOpen(true)}
        onOpenJoin={() => setJoinOpen(true)}
      />

      <div className="flex-1 flex w-full overflow-hidden min-h-0">
        {/* Left Sidebar - 100% Fixed & Frozen in Place, never scrolls with the page */}
        <div className="hidden lg:block shrink-0 w-64 h-full">
          <Sidebar
            onOpenCreate={() => setCreateOpen(true)}
            onOpenJoin={() => setJoinOpen(true)}
            onOpenSchedule={() => navigate('/meetings/schedule')}
          />
        </div>

        {/* Main Content Area - Independently scrollable */}
        <main className={`flex-1 min-w-0 h-full overflow-y-auto ${isCalendar ? 'p-0 overflow-hidden' : isSchedule ? 'p-3 sm:p-5 lg:p-6 pb-20 lg:pb-8' : 'p-3 sm:p-6 lg:p-8 pb-20 lg:pb-8'}`}>
          <div className={`w-full ${isCalendar || isSchedule ? '' : 'max-w-7xl mx-auto'}`}>
            <Outlet
              context={{
                onOpenCreate: () => setCreateOpen(true),
                onOpenJoin: () => setJoinOpen(true),
                onOpenSchedule: () => navigate('/meetings/schedule'),
              }}
            />
          </div>
        </main>
      </div>

      {/* Sticky Mobile Bottom Navigation Footer (Mobile Only: lg:hidden) */}
      <footer className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-[#0c0e14]/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800/80 px-2 py-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] shadow-[0_-4px_16px_rgba(0,0,0,0.06)] dark:shadow-[0_-4px_16px_rgba(0,0,0,0.5)]">
        <nav className="flex items-center justify-around max-w-md mx-auto">
          {mobileNavItems.map((item) => {
            const active = isItemActive(item.path);
            const Icon = item.icon;
            return (
              <Link
                key={item.path}
                to={item.path}
                className={`flex flex-col items-center justify-center flex-1 py-1 px-1 rounded-xl transition-all duration-150 relative cursor-pointer ${active
                    ? 'text-indigo-600 dark:text-indigo-400 font-semibold'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
              >
                <div
                  className={`p-1 rounded-lg transition-colors relative ${active
                      ? 'bg-indigo-50 dark:bg-indigo-950/60'
                      : 'hover:bg-slate-100 dark:hover:bg-slate-800/50'
                    }`}
                >
                  <Icon className="w-5 h-5 shrink-0" />
                  {item.badge > 0 && (
                    <span className="absolute -top-1 -right-1 bg-rose-500 text-white text-[9px] font-bold rounded-full min-w-[16px] h-4 px-1 flex items-center justify-center shadow-xs">
                      {item.badge > 9 ? '9+' : item.badge}
                    </span>
                  )}
                </div>
                <span className="text-[10px] leading-tight font-medium mt-0.5 text-center truncate max-w-full">
                  {item.fullName ? (
                    <>
                      <span className="sm:hidden">{item.name}</span>
                      <span className="hidden sm:inline">{item.fullName}</span>
                    </>
                  ) : (
                    item.name
                  )}
                </span>
              </Link>
            );
          })}
        </nav>
      </footer>

      {/* Global Modals */}
      <CreateMeetingModal
        isOpen={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreateInstant={createInstantMeeting}
        onJoin={handleJoinInstant}
      />

      <JoinMeetingModal
        isOpen={joinOpen}
        onClose={() => setJoinOpen(false)}
        onJoinSuccess={handleJoinSuccess}
      />

      <ScheduleMeetingModal
        isOpen={scheduleOpen}
        onClose={() => setScheduleOpen(false)}
        onSchedule={scheduleMeeting}
      />
    </div>
  );
};

export default DashboardLayout;
