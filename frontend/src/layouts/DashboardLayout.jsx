import React, { useState } from 'react';
import { Outlet, useNavigate, useLocation } from 'react-router-dom';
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

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col font-sans transition-colors">
      {/* Top Navbar */}
      <Navbar
        invitations={invitations}
        onRespondInvite={respondToInvitation}
        onOpenCreate={() => setCreateOpen(true)}
        onOpenJoin={() => setJoinOpen(true)}
      />

      <div className={`flex-1 flex w-full ${isCalendar ? '' : 'max-w-7xl mx-auto'}`}>
        {/* Left Sidebar - Sticky & Fixed, never scrolls with the page */}
        <div className="hidden lg:block shrink-0 sticky top-16 h-[calc(100vh-4rem)]">
          <Sidebar
            onOpenCreate={() => setCreateOpen(true)}
            onOpenJoin={() => setJoinOpen(true)}
            onOpenSchedule={() => navigate('/meetings/schedule')}
          />
        </div>

        {/* Main Content Area */}
        <main className={`flex-1 min-w-0 ${isCalendar ? 'p-0 h-[calc(100vh-4rem)] overflow-hidden' : 'p-4 sm:p-6 lg:p-8'}`}>
          <Outlet
            context={{
              onOpenCreate: () => setCreateOpen(true),
              onOpenJoin: () => setJoinOpen(true),
              onOpenSchedule: () => navigate('/meetings/schedule'),
            }}
          />
        </main>
      </div>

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
