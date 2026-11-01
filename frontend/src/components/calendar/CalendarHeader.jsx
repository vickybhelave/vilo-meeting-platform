import React, { useState, useRef, useEffect } from 'react';
import {
  Menu,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Search,
  HelpCircle,
  Settings,
  Calendar as CalendarIcon,
  CheckSquare,
  X,
} from 'lucide-react';

export const CalendarHeader = ({
  currentDate,
  selectedDate,
  view,
  onViewChange,
  onPrev,
  onNext,
  onToday,
  onToggleSidebar,
  sidebarOpen,
  onOpenSettings,
  searchQuery,
  onSearchChange,
  totalMeetingsCount = 0,
}) => {
  const [viewDropdownOpen, setViewDropdownOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const dropdownRef = useRef(null);

  // Close dropdown on outside click
  useEffect(() => {
    const handleClick = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setViewDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  // Format header title based on view
  const getHeaderDateTitle = () => {
    const months = [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December'
    ];
    const month = months[selectedDate.getMonth()];
    const year = selectedDate.getFullYear();
    const day = selectedDate.getDate();

    if (view === 'day') {
      return `${month} ${day}, ${year}`;
    }
    if (view === 'week') {
      const d = new Date(selectedDate);
      const dayOfWeek = d.getDay();
      const start = new Date(d);
      start.setDate(d.getDate() - dayOfWeek);
      const end = new Date(start);
      end.setDate(start.getDate() + 6);

      if (start.getMonth() === end.getMonth()) {
        return `${months[start.getMonth()]} ${start.getFullYear()}`;
      }
      return `${months[start.getMonth()].substring(0, 3)} – ${months[end.getMonth()].substring(0, 3)} ${end.getFullYear()}`;
    }
    return `${month} ${year}`;
  };

  const viewOptions = [
    { id: 'day', label: 'Day', shortcut: 'D' },
    { id: 'week', label: 'Week', shortcut: 'W' },
    { id: 'month', label: 'Month', shortcut: 'M' },
    { id: 'agenda', label: 'Schedule', shortcut: 'A' },
  ];

  const currentViewObj = viewOptions.find((v) => v.id === view) || viewOptions[0];
  const todayDayNum = new Date().getDate();

  return (
    <header className="flex items-center justify-between px-3 sm:px-4 py-2.5 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 select-none">
      {/* Left side: Hamburger, Logo icon with today's date, "Calendar", Today, < >, Title */}
      <div className="flex items-center gap-1 sm:gap-3 min-w-0">
        <button
          type="button"
          onClick={onToggleSidebar}
          className="p-2 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition cursor-pointer"
          title={sidebarOpen ? 'Hide main menu' : 'Show main menu'}
        >
          <Menu className="w-5 h-5" />
        </button>

        {/* Google Calendar-Style Logo with today's day number */}
        <div className="flex items-center gap-2 cursor-pointer" onClick={onToday} title="Go to Today">
          <div className="relative w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-blue-600 flex flex-col items-center justify-center text-white shadow-xs shrink-0 font-sans">
            <span className="text-[9px] font-bold uppercase leading-none opacity-90">
              {new Date().toLocaleString('en-US', { month: 'short' })}
            </span>
            <span className="text-base sm:text-lg font-black leading-tight">
              {todayDayNum}
            </span>
          </div>
          <span className="text-lg sm:text-xl font-medium tracking-tight text-slate-700 dark:text-slate-200 hidden md:inline">
            Calendar
          </span>
        </div>

        {/* Today Button */}
        <button
          type="button"
          onClick={onToday}
          className="ml-2 sm:ml-4 px-3 sm:px-4 py-1.5 rounded-full border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 transition cursor-pointer"
        >
          Today
        </button>

        {/* Prev / Next Arrows */}
        <div className="flex items-center gap-0.5 sm:gap-1">
          <button
            type="button"
            onClick={onPrev}
            className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition cursor-pointer"
            title="Previous"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={onNext}
            className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition cursor-pointer"
            title="Next"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>

        {/* Formatted Date Title */}
        <h2 className="text-sm sm:text-xl font-medium text-slate-800 dark:text-slate-100 ml-1 sm:ml-2 truncate max-w-[130px] xs:max-w-[190px] sm:max-w-none min-w-0">
          {getHeaderDateTitle()}
        </h2>
      </div>

      {/* Right side: Search, Help, Settings, View Dropdown, View Toggles */}
      <div className="flex items-center gap-1 sm:gap-2">
        {/* Search Bar / Icon */}
        {searchOpen ? (
          <div className="relative flex items-center">
            <input
              type="text"
              autoFocus
              placeholder="Search meetings..."
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              className="w-36 sm:w-60 pl-8 pr-7 py-1.5 text-xs rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
            />
            <Search className="w-4 h-4 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <button
              onClick={() => {
                setSearchOpen(false);
                onSearchChange('');
              }}
              className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 absolute right-1.5 top-1/2 -translate-y-1/2"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            className="p-2 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition cursor-pointer"
            title="Search meetings"
          >
            <Search className="w-5 h-5" />
          </button>
        )}

        {/* Help icon */}
        <button
          type="button"
          onClick={() => setHelpOpen(true)}
          className="p-2 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition cursor-pointer hidden sm:inline-flex"
          title="Support & Shortcuts"
        >
          <HelpCircle className="w-5 h-5" />
        </button>

        {/* Settings Gear */}
        <button
          type="button"
          onClick={onOpenSettings}
          className="p-2 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition cursor-pointer"
          title="Settings"
        >
          <Settings className="w-5 h-5" />
        </button>

        {/* View Switcher Dropdown */}
        <div className="relative" ref={dropdownRef}>
          <button
            type="button"
            onClick={() => setViewDropdownOpen(!viewDropdownOpen)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 transition cursor-pointer"
          >
            <span>{currentViewObj.label}</span>
            <ChevronDown className="w-4 h-4 text-slate-500" />
          </button>

          {viewDropdownOpen && (
            <div className="absolute right-0 mt-1.5 w-40 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xl py-1 z-50 animate-fadeIn">
              {viewOptions.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    onViewChange(opt.id);
                    setViewDropdownOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-3.5 py-2 text-xs sm:text-sm font-medium transition cursor-pointer ${
                    view === opt.id
                      ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 font-bold'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <span>{opt.label}</span>
                  <span className="text-[10px] text-slate-400 font-mono">{opt.shortcut}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Side Panel Toggle Buttons (Google Calendar right side pill) */}
        <div className="hidden lg:flex items-center border border-slate-200 dark:border-slate-800 rounded-xl p-0.5 bg-slate-100 dark:bg-slate-800">
          <button
            type="button"
            onClick={() => onViewChange('day')}
            className={`p-1.5 rounded-lg transition ${
              view === 'day' ? 'bg-white dark:bg-slate-900 text-blue-600 shadow-xs' : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
            }`}
            title="Day view"
          >
            <CalendarIcon className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onViewChange('agenda')}
            className={`p-1.5 rounded-lg transition ${
              view === 'agenda' ? 'bg-white dark:bg-slate-900 text-blue-600 shadow-xs' : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
            }`}
            title="Agenda / Schedule"
          >
            <CheckSquare className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Help & Shortcuts Modal */}
      {helpOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4 animate-fadeIn">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
                <HelpCircle className="w-5 h-5 text-blue-600" />
                <span>Calendar Shortcuts & Info</span>
              </h3>
              <button
                onClick={() => setHelpOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-2 text-xs text-slate-600 dark:text-slate-400">
              <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                <span>Switch to Day view</span>
                <kbd className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono font-bold text-slate-800 dark:text-slate-200">D</kbd>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                <span>Switch to Week view</span>
                <kbd className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono font-bold text-slate-800 dark:text-slate-200">W</kbd>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                <span>Switch to Month view</span>
                <kbd className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono font-bold text-slate-800 dark:text-slate-200">M</kbd>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                <span>Switch to Schedule / Agenda</span>
                <kbd className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono font-bold text-slate-800 dark:text-slate-200">A</kbd>
              </div>
              <div className="flex justify-between py-1">
                <span>Jump to Today</span>
                <kbd className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono font-bold text-slate-800 dark:text-slate-200">T</kbd>
              </div>
            </div>
            <div className="pt-2 text-right">
              <button
                type="button"
                onClick={() => setHelpOpen(false)}
                className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 cursor-pointer"
              >
                Got it
              </button>
            </div>
          </div>
        </div>
      )}
    </header>
  );
};
