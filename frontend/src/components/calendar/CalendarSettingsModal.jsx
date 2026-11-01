import React, { useState, useEffect } from 'react';
import {
  X,
  Settings,
  Globe,
  Clock,
  Shield,
  Calendar,
  Check,
  AlertCircle,
} from 'lucide-react';
import { calendarService } from '../../services/calendarService.js';

const DAYS_OF_WEEK = [
  { id: 0, label: 'Sun' },
  { id: 1, label: 'Mon' },
  { id: 2, label: 'Tue' },
  { id: 3, label: 'Wed' },
  { id: 4, label: 'Thu' },
  { id: 5, label: 'Fri' },
  { id: 6, label: 'Sat' },
];

export const CalendarSettingsModal = ({
  isOpen,
  onClose,
  onSettingsSaved,
}) => {
  const [sharingPermission, setSharingPermission] = useState('details');
  const [defaultView, setDefaultView] = useState('day');
  const [firstDayOfWeek, setFirstDayOfWeek] = useState(0);
  const [timezone, setTimezone] = useState('GMT+05:30');
  const [workingHoursEnabled, setWorkingHoursEnabled] = useState(true);
  const [workStart, setWorkStart] = useState('08:00');
  const [workEnd, setWorkEnd] = useState('23:30');
  const [workDays, setWorkDays] = useState([0, 1, 2, 3, 4, 5, 6]);

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState('');

  // Load existing user settings
  useEffect(() => {
    if (!isOpen) return;

    let isMounted = true;
    const fetchSettings = async () => {
      setLoading(true);
      setError('');
      try {
        const res = await calendarService.getCalendarSettings();
        const s = res.settings || {};
        if (isMounted) {
          if (s.sharingPermission) setSharingPermission(s.sharingPermission);
          if (s.defaultView) setDefaultView(s.defaultView);
          if (s.firstDayOfWeek !== undefined) setFirstDayOfWeek(s.firstDayOfWeek);
          if (s.timezone) setTimezone(s.timezone);
          if (s.workingHours) {
            setWorkingHoursEnabled(s.workingHours.enabled ?? true);
            setWorkStart(s.workingHours.start || '08:00');
            setWorkEnd(s.workingHours.end || '23:30');
            setWorkDays(s.workingHours.days || [0, 1, 2, 3, 4, 5, 6]);
          }
        }
      } catch (err) {
        if (isMounted) {
          console.warn('Could not load settings:', err);
        }
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    fetchSettings();
    return () => {
      isMounted = false;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const toggleWorkDay = (dayId) => {
    if (workDays.includes(dayId)) {
      if (workDays.length > 1) {
        setWorkDays(workDays.filter((d) => d !== dayId));
      }
    } else {
      setWorkDays([...workDays, dayId].sort());
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');

    try {
      const payload = {
        sharingPermission,
        defaultView,
        firstDayOfWeek: Number(firstDayOfWeek),
        timezone,
        workingHours: {
          enabled: workingHoursEnabled,
          start: workStart,
          end: workEnd,
          days: workDays,
        },
      };

      const res = await calendarService.updateCalendarSettings(payload);
      setSuccess(true);
      if (onSettingsSaved) {
        onSettingsSaved(res.settings);
      }
      setTimeout(() => {
        setSuccess(false);
        onClose();
      }, 1000);
    } catch (err) {
      console.error(err);
      setError(typeof err === 'string' ? err : err.message || 'Failed to save calendar settings');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-xs animate-fadeIn">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-lg w-full shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="p-5 sm:p-6 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center">
              <Settings className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                Calendar Settings
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Manage your calendar preferences, privacy, and working hours
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-6">
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 text-xs font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {success && (
            <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300 text-xs font-semibold flex items-center gap-2">
              <Check className="w-4 h-4 shrink-0" />
              <span>Calendar preferences saved successfully!</span>
            </div>
          )}

          {/* Calendar Privacy & Sharing */}
          <div className="space-y-2">
            <label className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
              <Shield className="w-4 h-4 text-blue-500" />
              Calendar Sharing & Privacy
            </label>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Choose what other registered Vilo users see when they search for your calendar:
            </p>

            <div className="space-y-2 pt-1">
              {[
                {
                  id: 'details',
                  title: 'Show all meeting details',
                  desc: 'Others can view event titles, times, and descriptions of non-private meetings.',
                },
                {
                  id: 'availability_only',
                  title: 'Show availability only (Free/Busy)',
                  desc: 'Others only see neutral Busy blocks and cannot see meeting titles or descriptions.',
                },
                {
                  id: 'private',
                  title: 'Private (Hide from others)',
                  desc: 'Nobody can view your calendar slots or schedule meetings through shared view.',
                },
              ].map((opt) => (
                <label
                  key={opt.id}
                  onClick={() => setSharingPermission(opt.id)}
                  className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition ${
                    sharingPermission === opt.id
                      ? 'border-blue-600 bg-blue-50/40 dark:bg-blue-950/20'
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <input
                    type="radio"
                    name="sharing"
                    checked={sharingPermission === opt.id}
                    onChange={() => setSharingPermission(opt.id)}
                    className="mt-1 text-blue-600 focus:ring-blue-500"
                  />
                  <div>
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-100 block">
                      {opt.title}
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 leading-tight block">
                      {opt.desc}
                    </span>
                  </div>
                </label>
              ))}
            </div>
          </div>

          {/* View & Start of Week */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 mb-1">
                Default View
              </label>
              <select
                value={defaultView}
                onChange={(e) => setDefaultView(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-100 focus:outline-hidden focus:border-blue-500"
              >
                <option value="day">Day View</option>
                <option value="week">Week View</option>
                <option value="month">Month View</option>
                <option value="agenda">Schedule / Agenda View</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 mb-1">
                Start of the Week
              </label>
              <select
                value={firstDayOfWeek}
                onChange={(e) => setFirstDayOfWeek(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-100 focus:outline-hidden focus:border-blue-500"
              >
                <option value={0}>Sunday</option>
                <option value={1}>Monday</option>
                <option value={6}>Saturday</option>
              </select>
            </div>
          </div>

          {/* Working Hours & Availability */}
          <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <div>
                <label className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-2">
                  <Clock className="w-4 h-4 text-blue-500" />
                  Working Hours & Booking
                </label>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Allow other users to book meetings only during your active hours
                </p>
              </div>
              <input
                type="checkbox"
                checked={workingHoursEnabled}
                onChange={(e) => setWorkingHoursEnabled(e.target.checked)}
                className="w-4 h-4 text-blue-600 rounded-sm focus:ring-blue-500 cursor-pointer"
              />
            </div>

            {workingHoursEnabled && (
              <div className="space-y-3 p-3.5 bg-slate-50 dark:bg-slate-800/50 rounded-2xl border border-slate-200 dark:border-slate-700/60">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs text-slate-600 dark:text-slate-300 font-medium">Days:</span>
                  {DAYS_OF_WEEK.map((d) => {
                    const active = workDays.includes(d.id);
                    return (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => toggleWorkDay(d.id)}
                        className={`w-7 h-7 text-xs font-bold rounded-lg transition ${
                          active
                            ? 'bg-blue-600 text-white shadow-2xs'
                            : 'bg-white dark:bg-slate-700 text-slate-400 hover:text-slate-700 dark:hover:text-white'
                        }`}
                      >
                        {d.label[0]}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-xs text-slate-600 dark:text-slate-300 font-medium">Hours:</span>
                  <input
                    type="time"
                    value={workStart}
                    onChange={(e) => setWorkStart(e.target.value)}
                    className="px-2.5 py-1 text-xs rounded-lg bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 font-medium"
                  />
                  <span className="text-xs text-slate-400 font-medium">to</span>
                  <input
                    type="time"
                    value={workEnd}
                    onChange={(e) => setWorkEnd(e.target.value)}
                    className="px-2.5 py-1 text-xs rounded-lg bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 font-medium"
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 sm:p-5 bg-slate-50 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800 rounded-xl transition"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="px-6 py-2.5 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 active:scale-95 shadow-md shadow-blue-500/20 rounded-xl transition flex items-center gap-2"
          >
            {saving ? (
              <>
                <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                Saving...
              </>
            ) : (
              'Save Preferences'
            )}
          </button>
        </div>
      </div>
    </div>
  );
};

export default CalendarSettingsModal;
