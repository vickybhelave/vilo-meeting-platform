import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  CalendarHeader,
} from '../components/calendar/CalendarHeader.jsx';
import {
  CalendarSidebar,
} from '../components/calendar/CalendarSidebar.jsx';
import { DayView } from '../components/calendar/DayView.jsx';
import { WeekView } from '../components/calendar/WeekView.jsx';
import { MonthView } from '../components/calendar/MonthView.jsx';
import { AgendaView } from '../components/calendar/AgendaView.jsx';
import { CreateEventModal } from '../components/calendar/CreateEventModal.jsx';
import { EventDetailsModal } from '../components/calendar/EventDetailsModal.jsx';
import { BookMeetingModal } from '../components/calendar/BookMeetingModal.jsx';
import { CalendarSettingsModal } from '../components/calendar/CalendarSettingsModal.jsx';
import { EditMeetingModal } from '../components/EditMeetingModal.jsx';

import { useMeetings } from '../hooks/useMeetings.js';
import { useAuth } from '../hooks/useAuth.js';
import { calendarService } from '../services/calendarService.js';
import { getSocket, connectSocket } from '../services/socket.js';
import {
  User,
  Users,
  Shield,
  Lock,
  Calendar as CalendarIcon,
  X,
  ExternalLink,
  Plus,
} from 'lucide-react';
import UserAvatar from '../components/UserAvatar.jsx';

export const CalendarPage = ({ initialScheduleOpen = false }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const {
    meetings,
    loading: meetingsLoading,
    refreshMeetings,
    scheduleMeeting,
    updateMeeting,
    cancelMeeting,
  } = useMeetings();

  // Current calendar state
  const [currentDate] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [view, setView] = useState('day'); // 'day' | 'week' | 'month' | 'agenda'
  const [sidebarOpen, setSidebarOpen] = useState(() => (typeof window !== 'undefined' ? window.innerWidth >= 1024 : true));
  const [searchQuery, setSearchQuery] = useState('');

  // Shared calendar / "Meet with..." state
  const [activePerson, setActivePerson] = useState(null);
  const [sharedEvents, setSharedEvents] = useState([]);
  const [sharedLoading, setSharedLoading] = useState(false);
  const [sharingPermission, setSharingPermission] = useState('details');

  // User calendar preferences
  const [userSettings, setUserSettings] = useState({
    sharingPermission: 'details',
    defaultView: 'day',
    firstDayOfWeek: 0,
    timezone: 'GMT+05:30',
    workingHours: { enabled: true, start: '09:00', end: '17:00', days: [0, 1, 2, 3, 4, 5, 6] },
  });

  // Type filter checkboxes state
  const [typeFilters, setTypeFilters] = useState({
    meeting: true,
    goal: true,
    task: true,
    event: true,
    focus: true,
  });

  const handleToggleTypeFilter = (typeId) => {
    setTypeFilters((prev) => ({ ...prev, [typeId]: !prev[typeId] }));
  };

  // Modals state
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [createSlotData, setCreateSlotData] = useState({
    date: new Date(),
    hour: 9,
    minutes: 0,
    eventType: 'meeting',
    title: '',
    durationMinutes: 60,
  });
  const [detailsModalOpen, setDetailsModalOpen] = useState(false);
  const [selectedMeeting, setSelectedMeeting] = useState(null);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editingMeeting, setEditingMeeting] = useState(null);
  const [bookModalOpen, setBookModalOpen] = useState(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);

  // Load calendar settings on mount
  useEffect(() => {
    let isMounted = true;
    calendarService
      .getCalendarSettings()
      .then((res) => {
        if (isMounted && res.settings) {
          setUserSettings(res.settings);
          if (res.settings.defaultView) {
            setView(res.settings.defaultView);
          }
        }
      })
      .catch((err) => {
        console.warn('Calendar settings fetch notice:', err.message);
      });

    return () => {
      isMounted = false;
    };
  }, []);

  // Fetch shared calendar for activePerson
  const loadSharedCalendar = useCallback(async (person) => {
    if (!person) return;
    setSharedLoading(true);
    try {
      const targetId = person._id || person.id || person.firebaseUid;
      const res = await calendarService.getSharedCalendar(targetId);
      setSharedEvents(res.meetings || []);
      setSharingPermission(res.sharingPermission || 'details');
    } catch (err) {
      console.error('Failed to load shared calendar:', err);
      alert(err.message || 'Unable to view this calendar');
    } finally {
      setSharedLoading(false);
    }
  }, []);

  // Live real-time Socket.IO synchronization on 'calendar:update'
  useEffect(() => {
    const socket = connectSocket();

    const handleCalendarUpdate = (payload) => {
      console.log('[CalendarPage] Real-time calendar:update event received:', payload);
      refreshMeetings();
      if (activePerson) {
        loadSharedCalendar(activePerson);
      }
    };

    socket.on('calendar:update', handleCalendarUpdate);

    return () => {
      socket.off('calendar:update', handleCalendarUpdate);
    };
  }, [refreshMeetings, activePerson, loadSharedCalendar]);

  // Handle activePerson selection
  const handleSelectPerson = (person) => {
    setActivePerson(person);
    loadSharedCalendar(person);
  };

  const handleClearPerson = () => {
    setActivePerson(null);
    setSharedEvents([]);
  };

  // Base list of all meetings
  const allUserMeetings = useMemo(() => {
    return meetings?.all || [];
  }, [meetings]);

  // Combined or targeted event list
  const activeEvents = useMemo(() => {
    let list = [];
    if (activePerson) {
      list = sharedEvents;
    } else {
      list = allUserMeetings;
    }

    // Filter by type checkboxes (meeting, goal, task, event, focus)
    list = list.filter((m) => {
      let type = m.eventType || 'meeting';
      if (type === 'booking') type = 'meeting';
      return typeFilters[type] !== false;
    });

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter((m) => {
        const titleMatch = (m.title || '').toLowerCase().includes(q);
        const descMatch = (m.description || '').toLowerCase().includes(q);
        const hostMatch = (m.hostName || '').toLowerCase().includes(q);
        return titleMatch || descMatch || hostMatch;
      });
    }

    return list;
  }, [activePerson, sharedEvents, allUserMeetings, searchQuery, typeFilters]);

  // Navigation handlers
  const handleToday = () => {
    setSelectedDate(new Date());
  };

  const handlePrev = () => {
    setSelectedDate((prev) => {
      const next = new Date(prev);
      if (view === 'day') {
        next.setDate(next.getDate() - 1);
      } else if (view === 'week') {
        next.setDate(next.getDate() - 7);
      } else if (view === 'month') {
        next.setMonth(next.getMonth() - 1);
      } else if (view === 'agenda') {
        next.setDate(next.getDate() - 7);
      }
      return next;
    });
  };

  const handleNext = () => {
    setSelectedDate((prev) => {
      const next = new Date(prev);
      if (view === 'day') {
        next.setDate(next.getDate() + 1);
      } else if (view === 'week') {
        next.setDate(next.getDate() + 7);
      } else if (view === 'month') {
        next.setMonth(next.getMonth() + 1);
      } else if (view === 'agenda') {
        next.setDate(next.getDate() + 7);
      }
      return next;
    });
  };

  const handleSelectDateFromMini = (d) => {
    setSelectedDate(d);
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setSidebarOpen(false);
    }
  };

  // Open create modal with prefilled data or eventType
  const handleOpenCreate = useCallback((slotOrType = {}) => {
    setCreateSlotData({
      date: slotOrType.date || selectedDate,
      hour: slotOrType.hour !== undefined ? slotOrType.hour : 9,
      minutes: slotOrType.minutes !== undefined ? slotOrType.minutes : 0,
      eventType: slotOrType.eventType || 'meeting',
      title: slotOrType.title || '',
      durationMinutes: slotOrType.durationMinutes || 60,
    });
    setCreateModalOpen(true);
  }, [selectedDate]);

  // Sync route /meetings/schedule or /schedule to auto-open Schedule Meeting modal
  useEffect(() => {
    const isSchedule = initialScheduleOpen || location.pathname.startsWith('/meetings/schedule') || location.pathname.startsWith('/schedule');
    if (isSchedule) {
      handleOpenCreate({ eventType: 'meeting' });
    }
  }, [initialScheduleOpen, location.pathname, handleOpenCreate]);

  const handleCloseCreateModal = useCallback(() => {
    setCreateModalOpen(false);
    if (location.pathname.startsWith('/meetings/schedule') || location.pathname.startsWith('/schedule')) {
      navigate('/calendar', { replace: true });
    }
  }, [location.pathname, navigate]);

  // Click on empty time slot to create
  const handleCreateAtTime = (date, hour, minutes = 0) => {
    handleOpenCreate({ date, hour, minutes });
  };

  // Click on event card to view details
  const handleSelectEvent = (event) => {
    setSelectedMeeting(event);
    setDetailsModalOpen(true);
  };

  // Join meeting action
  const handleJoinMeeting = (meeting) => {
    const code = meeting.meetingId || meeting.meetingCode;
    navigate(`/meet/${code}`);
  };

  // Open edit modal
  const handleEditMeeting = (meeting) => {
    setEditingMeeting(meeting);
    setEditModalOpen(true);
  };

  // Save edit
  const handleSaveEdit = async (meetingId, updateData) => {
    await updateMeeting(meetingId, updateData);
    refreshMeetings();
  };

  // Cancel meeting
  const handleCancelMeeting = async (meetingId) => {
    await cancelMeeting(meetingId);
    refreshMeetings();
  };

  return (
    <div className="flex flex-col h-[calc(100vh-4rem)] w-full bg-white dark:bg-slate-900 border-0 rounded-none shadow-none overflow-hidden animate-fadeIn">
      {/* Top Google Calendar-style Header */}
      <CalendarHeader
        currentDate={currentDate}
        selectedDate={selectedDate}
        view={view}
        onViewChange={setView}
        onPrev={handlePrev}
        onNext={handleNext}
        onToday={handleToday}
        onToggleSidebar={() => setSidebarOpen((prev) => !prev)}
        sidebarOpen={sidebarOpen}
        onOpenSettings={() => setSettingsModalOpen(true)}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        totalMeetingsCount={allUserMeetings.length}
      />

      {/* Main Area: Sidebar + Calendar View */}
      <div className="flex-1 flex min-h-0 overflow-hidden relative">
        {/* Mobile Backdrop for Calendar Sidebar */}
        {sidebarOpen && (
          <div
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden fixed inset-0 top-16 bg-black/50 z-20 backdrop-blur-xs"
          />
        )}

        {/* Left Sidebar */}
        <div
          className={`shrink-0 transition-all duration-300 ease-in-out border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-y-auto ${
            sidebarOpen
              ? 'fixed inset-y-16 left-0 z-30 shadow-2xl w-64 sm:w-72 lg:static lg:inset-auto lg:shadow-none lg:w-76 translate-x-0'
              : '-translate-x-full w-0 overflow-hidden border-none pointer-events-none'
          }`}
        >
          {sidebarOpen && (
            <CalendarSidebar
              currentDate={currentDate}
              selectedDate={selectedDate}
              onSelectDate={handleSelectDateFromMini}
              onOpenCreate={handleOpenCreate}
              activePerson={activePerson}
              onSelectPerson={handleSelectPerson}
              onClearPerson={handleClearPerson}
              allMeetings={allUserMeetings}
              firstDayOfWeek={userSettings.firstDayOfWeek || 0}
              typeFilters={typeFilters}
              onToggleTypeFilter={handleToggleTypeFilter}
            />
          )}
        </div>

        {/* Right Main Calendar Area */}
        <div className="flex-1 flex flex-col min-w-0 bg-white dark:bg-slate-900 overflow-hidden">
          {/* Active Person Shared Calendar Banner */}
          {activePerson && (
            <div className="flex items-center justify-between px-4 sm:px-6 py-2.5 bg-blue-50 dark:bg-blue-950/40 border-b border-blue-200/80 dark:border-blue-900/40 text-blue-900 dark:text-blue-100 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <UserAvatar
                  name={activePerson.name || activePerson.displayName || activePerson.email}
                  avatar={activePerson.avatar || activePerson.photoURL}
                  size="sm"
                />
                <div className="truncate">
                  <p className="text-xs font-bold truncate">
                    Viewing Calendar for{' '}
                    <span className="underline decoration-blue-400 font-extrabold">
                      {activePerson.name || activePerson.displayName || activePerson.email}
                    </span>
                  </p>
                  <p className="text-[11px] text-blue-600 dark:text-blue-300 flex items-center gap-1.5">
                    {sharingPermission === 'availability_only' ? (
                      <>
                        <Lock className="w-3 h-3 text-amber-500" />
                        <span>Showing availability only (Free/Busy)</span>
                      </>
                    ) : (
                      <>
                        <Shield className="w-3 h-3 text-blue-500" />
                        <span>Showing shared meeting details</span>
                      </>
                    )}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setBookModalOpen(true)}
                  className="px-3 py-1.5 rounded-xl font-bold text-xs bg-blue-600 text-white hover:bg-blue-700 active:scale-95 shadow-xs transition flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Book Meeting
                </button>
                <button
                  type="button"
                  onClick={handleClearPerson}
                  title="Back to my calendar"
                  className="p-1.5 rounded-xl hover:bg-blue-100 dark:hover:bg-blue-900/60 text-blue-700 dark:text-blue-300 transition"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* Views */}
          {view === 'day' && (
            <DayView
              selectedDate={selectedDate}
              events={activeEvents}
              onSelectEvent={handleSelectEvent}
              onCreateAtTime={handleCreateAtTime}
              timezone={userSettings.timezone || 'GMT+05:30'}
            />
          )}

          {view === 'week' && (
            <WeekView
              selectedDate={selectedDate}
              events={activeEvents}
              onSelectEvent={handleSelectEvent}
              onCreateAtTime={handleCreateAtTime}
              timezone={userSettings.timezone || 'GMT+05:30'}
              firstDayOfWeek={userSettings.firstDayOfWeek || 0}
            />
          )}

          {view === 'month' && (
            <MonthView
              selectedDate={selectedDate}
              events={activeEvents}
              onSelectEvent={handleSelectEvent}
              onSelectDate={(d) => {
                setSelectedDate(d);
                setView('day');
              }}
              firstDayOfWeek={userSettings.firstDayOfWeek || 0}
            />
          )}

          {view === 'agenda' && (
            <AgendaView
              events={activeEvents}
              selectedDate={selectedDate}
              onSelectEvent={handleSelectEvent}
              onSelectDate={(d) => {
                setSelectedDate(d);
                setView('day');
              }}
            />
          )}
        </div>
      </div>

      {/* Create Event Modal */}
      <CreateEventModal
        isOpen={createModalOpen}
        onClose={handleCloseCreateModal}
        initialDate={createSlotData.date}
        initialHour={createSlotData.hour}
        initialMinutes={createSlotData.minutes}
        initialEventType={createSlotData.eventType}
        initialTitle={createSlotData.title}
        initialDuration={createSlotData.durationMinutes}
        onSchedule={async (payload) => {
          const res = await scheduleMeeting(payload);
          await refreshMeetings();
          if (location.pathname.startsWith('/meetings/schedule') || location.pathname.startsWith('/schedule')) {
            navigate('/calendar', { replace: true });
          }
          return res;
        }}
      />

      {/* Event Details Popover/Modal */}
      <EventDetailsModal
        isOpen={detailsModalOpen}
        onClose={() => setDetailsModalOpen(false)}
        meeting={selectedMeeting}
        currentUser={user}
        onJoin={handleJoinMeeting}
        onEdit={handleEditMeeting}
        onCancel={handleCancelMeeting}
        onSave={handleSaveEdit}
      />

      {/* Edit Meeting Modal */}
      <EditMeetingModal
        isOpen={editModalOpen}
        onClose={() => setEditModalOpen(false)}
        meeting={editingMeeting}
        onSave={handleSaveEdit}
      />

      {/* Book Meeting with Person Modal */}
      {activePerson && (
        <BookMeetingModal
          isOpen={bookModalOpen}
          onClose={() => setBookModalOpen(false)}
          targetPerson={activePerson}
          initialDate={selectedDate}
          onBookingSuccess={() => {
            refreshMeetings();
            loadSharedCalendar(activePerson);
          }}
        />
      )}

      {/* Calendar Settings Modal */}
      <CalendarSettingsModal
        isOpen={settingsModalOpen}
        onClose={() => setSettingsModalOpen(false)}
        onSettingsSaved={(newSettings) => {
          setUserSettings(newSettings);
          if (newSettings.defaultView) {
            setView(newSettings.defaultView);
          }
        }}
      />
    </div>
  );
};

export default CalendarPage;
