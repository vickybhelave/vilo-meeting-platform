import React, { useState, useMemo, useEffect } from 'react';
import { Repeat, Calendar, Clock, X, Check, ChevronDown, Sparkles } from 'lucide-react';

const DAY_LABELS = [
  { id: 0, short: 'S', name: 'Sunday' },
  { id: 1, short: 'M', name: 'Monday' },
  { id: 2, short: 'T', name: 'Tuesday' },
  { id: 3, short: 'W', name: 'Wednesday' },
  { id: 4, short: 'T', name: 'Thursday' },
  { id: 5, short: 'F', name: 'Friday' },
  { id: 6, short: 'S', name: 'Saturday' },
];

/**
 * Reusable Google Calendar-style Repeat / Recurrence selector with Custom modal
 */
export const RecurrenceSelector = ({
  value,
  onChange,
  startDate = new Date(),
  className = '',
}) => {
  const [showCustomModal, setShowCustomModal] = useState(false);

  // Parse current date info
  const dateObj = useMemo(() => {
    const d = new Date(startDate);
    return isNaN(d.getTime()) ? new Date() : d;
  }, [startDate]);

  const dayOfWeek = dateObj.getDay();
  const dayName = DAY_LABELS[dayOfWeek]?.name || 'day';
  const dayOfMonth = dateObj.getDate();
  const monthName = dateObj.toLocaleDateString('en-US', { month: 'long' });

  // Custom configuration modal local state
  const [customInterval, setCustomInterval] = useState(1);
  const [customUnit, setCustomUnit] = useState('week'); // 'day' | 'week' | 'month' | 'year'
  const [customDaysOfWeek, setCustomDaysOfWeek] = useState([dayOfWeek]);
  const [customEndType, setCustomEndType] = useState('never'); // 'never' | 'date' | 'count'
  const [customCount, setCustomCount] = useState(10);
  const [customEndDate, setCustomEndDate] = useState(() => {
    const d = new Date(dateObj);
    d.setMonth(d.getMonth() + 3);
    return d.toISOString().split('T')[0];
  });

  // Keep day of week synced when startDate changes if customDaysOfWeek only had previous day
  useEffect(() => {
    if (!value || value.pattern === 'none') {
      setCustomDaysOfWeek([dayOfWeek]);
    }
  }, [dayOfWeek, value]);

  // Determine standard dropdown value
  const selectedDropdownValue = useMemo(() => {
    if (!value || value.pattern === 'none' || value === 'none') return 'none';
    if (typeof value === 'string') return value;
    if (value.pattern === 'custom') return 'custom';
    if (value.pattern === 'weekly' && value.interval === 1 && (!value.daysOfWeek?.length || (value.daysOfWeek.length === 1 && value.daysOfWeek[0] === dayOfWeek)) && value.endType === 'never') {
      return 'weekly';
    }
    if (value.pattern === 'biweekly' && (!value.daysOfWeek?.length || (value.daysOfWeek.length === 1 && value.daysOfWeek[0] === dayOfWeek)) && value.endType === 'never') {
      return 'biweekly';
    }
    if (value.pattern === 'daily' && value.interval === 1 && value.endType === 'never') {
      return 'daily';
    }
    if (value.pattern === 'weekday' && value.endType === 'never') {
      return 'weekday';
    }
    if (value.pattern === 'monthly' && value.interval === 1 && value.endType === 'never') {
      return 'monthly';
    }
    if (value.pattern === 'yearly' && value.interval === 1 && value.endType === 'never') {
      return 'yearly';
    }
    return 'custom';
  }, [value, dayOfWeek]);

  // Handle dropdown change
  const handleDropdownChange = (e) => {
    const val = e.target.value;
    if (val === 'none') {
      onChange({ pattern: 'none', summary: 'Does not repeat' });
      return;
    }

    if (val === 'custom') {
      // Initialize custom modal state from current value if custom
      if (value && typeof value === 'object') {
        setCustomInterval(value.interval || 1);
        setCustomUnit(value.unit || 'week');
        setCustomDaysOfWeek(value.daysOfWeek?.length ? value.daysOfWeek : [dayOfWeek]);
        setCustomEndType(value.endType || 'never');
        setCustomCount(value.count || 10);
        if (value.endDate) {
          setCustomEndDate(new Date(value.endDate).toISOString().split('T')[0]);
        }
      }
      setShowCustomModal(true);
      return;
    }

    // Predefined shortcuts
    if (val === 'daily') {
      onChange({
        pattern: 'daily',
        interval: 1,
        unit: 'day',
        daysOfWeek: [],
        endType: 'never',
        summary: 'Daily',
      });
    } else if (val === 'weekday') {
      onChange({
        pattern: 'weekday',
        interval: 1,
        unit: 'week',
        daysOfWeek: [1, 2, 3, 4, 5],
        endType: 'never',
        summary: 'Every weekday (Monday–Friday)',
      });
    } else if (val === 'weekly') {
      onChange({
        pattern: 'weekly',
        interval: 1,
        unit: 'week',
        daysOfWeek: [dayOfWeek],
        endType: 'never',
        summary: `Weekly on ${dayName}`,
      });
    } else if (val === 'biweekly') {
      onChange({
        pattern: 'biweekly',
        interval: 2,
        unit: 'week',
        daysOfWeek: [dayOfWeek],
        endType: 'never',
        summary: `Every 2 weeks on ${dayName}`,
      });
    } else if (val === 'monthly') {
      onChange({
        pattern: 'monthly',
        interval: 1,
        unit: 'month',
        daysOfWeek: [],
        endType: 'never',
        summary: `Monthly on day ${dayOfMonth}`,
      });
    } else if (val === 'yearly') {
      onChange({
        pattern: 'yearly',
        interval: 1,
        unit: 'year',
        daysOfWeek: [],
        endType: 'never',
        summary: `Yearly on ${monthName} ${dayOfMonth}`,
      });
    }
  };

  // Preview upcoming dates in custom modal
  const previewDates = useMemo(() => {
    if (!showCustomModal) return [];
    const occurrences = [];
    const step = Math.max(1, Number(customInterval) || 1);
    let curr = new Date(dateObj);

    if (customUnit === 'day') {
      for (let i = 0; i < 5; i++) {
        occurrences.push(new Date(curr));
        curr.setDate(curr.getDate() + step);
      }
    } else if (customUnit === 'week') {
      const selectedDays = customDaysOfWeek.length ? [...customDaysOfWeek].sort((a, b) => a - b) : [dayOfWeek];
      let weekStart = new Date(dateObj.getFullYear(), dateObj.getMonth(), dateObj.getDate());
      weekStart.setDate(weekStart.getDate() - weekStart.getDay());

      let weekIdx = 0;
      while (occurrences.length < 5 && weekIdx < 20) {
        const sunday = new Date(weekStart.getTime());
        sunday.setDate(sunday.getDate() + weekIdx * 7);

        for (const dNum of selectedDays) {
          const occDate = new Date(sunday.getTime());
          occDate.setDate(occDate.getDate() + dNum);
          if (occDate.getTime() >= dateObj.getTime()) {
            occurrences.push(occDate);
            if (occurrences.length >= 5) break;
          }
        }
        weekIdx += step;
      }
    } else if (customUnit === 'month') {
      for (let i = 0; i < 5; i++) {
        const occMonth = new Date(dateObj.getFullYear(), dateObj.getMonth() + i * step, dateObj.getDate());
        occurrences.push(occMonth);
      }
    } else if (customUnit === 'year') {
      for (let i = 0; i < 5; i++) {
        const occYear = new Date(dateObj.getFullYear() + i * step, dateObj.getMonth(), dateObj.getDate());
        occurrences.push(occYear);
      }
    }
    return occurrences;
  }, [showCustomModal, customInterval, customUnit, customDaysOfWeek, dateObj, dayOfWeek]);

  // Confirm custom recurrence
  const handleApplyCustom = () => {
    const interval = Math.max(1, Number(customInterval) || 1);
    const days = customUnit === 'week' ? (customDaysOfWeek.length ? customDaysOfWeek : [dayOfWeek]) : [];

    let summary = '';
    if (customUnit === 'day') {
      summary = interval === 1 ? 'Daily' : `Every ${interval} days`;
    } else if (customUnit === 'week') {
      const dayNames = days.map((d) => DAY_LABELS[d].name).join(', ');
      summary = interval === 1 ? `Weekly on ${dayNames}` : `Every ${interval} weeks on ${dayNames}`;
    } else if (customUnit === 'month') {
      summary = interval === 1 ? `Monthly on day ${dayOfMonth}` : `Every ${interval} months on day ${dayOfMonth}`;
    } else if (customUnit === 'year') {
      summary = interval === 1 ? `Yearly on ${monthName} ${dayOfMonth}` : `Every ${interval} years on ${monthName} ${dayOfMonth}`;
    }

    if (customEndType === 'count') {
      summary += `, ${customCount} occurrences`;
    } else if (customEndType === 'date' && customEndDate) {
      summary += ` until ${new Date(customEndDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`;
    }

    onChange({
      pattern: 'custom',
      interval,
      unit: customUnit,
      daysOfWeek: days,
      endType: customEndType,
      count: customEndType === 'count' ? Number(customCount) : null,
      endDate: customEndType === 'date' ? customEndDate : null,
      summary,
    });

    setShowCustomModal(false);
  };

  const toggleDayOfWeek = (dayId) => {
    setCustomDaysOfWeek((prev) => {
      if (prev.includes(dayId)) {
        if (prev.length === 1) return prev; // Keep at least one day selected
        return prev.filter((d) => d !== dayId);
      }
      return [...prev, dayId].sort((a, b) => a - b);
    });
  };

  return (
    <div className={`relative ${className}`}>
      <div className="flex items-center gap-2">
        <select
          value={selectedDropdownValue}
          onChange={handleDropdownChange}
          className="px-3 py-1.5 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-300 focus:outline-hidden focus:border-blue-500 cursor-pointer shadow-2xs hover:bg-slate-100 dark:hover:bg-slate-800 transition"
        >
          <option value="none">Does not repeat</option>
          <option value="daily">Daily</option>
          <option value="weekday">Every weekday (Monday–Friday)</option>
          <option value="weekly">Weekly on {dayName}</option>
          <option value="biweekly">Every 2 weeks on {dayName}</option>
          <option value="monthly">Monthly on day {dayOfMonth}</option>
          <option value="yearly">Yearly on {monthName} {dayOfMonth}</option>
          <option value="custom">
            {selectedDropdownValue === 'custom' && value?.summary
              ? `Custom: ${value.summary}`
              : 'Custom...'}
          </option>
        </select>

        {selectedDropdownValue === 'custom' && (
          <button
            type="button"
            onClick={() => setShowCustomModal(true)}
            title="Edit custom repeat settings"
            className="px-2 py-1 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 rounded-lg border border-blue-200 dark:border-blue-800 transition"
          >
            Edit
          </button>
        )}
      </div>

      {/* Google Calendar-Style Custom Recurrence Modal */}
      {showCustomModal && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-fadeIn">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full shadow-2xl overflow-hidden flex flex-col">
            {/* Modal Header */}
            <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-800/30">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-blue-100 dark:bg-blue-950 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                  <Repeat className="w-4 h-4" />
                </div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Custom recurrence
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowCustomModal(false)}
                className="p-1 rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 space-y-6 text-sm text-slate-700 dark:text-slate-300">
              {/* Repeat every [X] [units] */}
              <div className="flex items-center gap-3">
                <span className="font-medium shrink-0">Repeat every</span>
                <input
                  type="number"
                  min="1"
                  max="99"
                  value={customInterval}
                  onChange={(e) => setCustomInterval(Math.max(1, Number(e.target.value) || 1))}
                  className="w-16 px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-center font-bold text-slate-900 dark:text-white focus:outline-hidden focus:border-blue-500"
                />
                <select
                  value={customUnit}
                  onChange={(e) => setCustomUnit(e.target.value)}
                  className="px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-semibold text-slate-900 dark:text-white focus:outline-hidden focus:border-blue-500"
                >
                  <option value="day">{customInterval === 1 ? 'day' : 'days'}</option>
                  <option value="week">{customInterval === 1 ? 'week' : 'weeks'}</option>
                  <option value="month">{customInterval === 1 ? 'month' : 'months'}</option>
                  <option value="year">{customInterval === 1 ? 'year' : 'years'}</option>
                </select>
              </div>

              {/* Repeat on (Only if unit === 'week') */}
              {customUnit === 'week' && (
                <div className="space-y-2">
                  <span className="text-xs font-bold text-slate-500 uppercase tracking-wider block">
                    Repeat on
                  </span>
                  <div className="flex items-center justify-between gap-1 sm:gap-2">
                    {DAY_LABELS.map((d) => {
                      const isSelected = customDaysOfWeek.includes(d.id);
                      return (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() => toggleDayOfWeek(d.id)}
                          className={`w-9 h-9 rounded-full text-xs font-bold transition flex items-center justify-center ${
                            isSelected
                              ? 'bg-blue-600 text-white shadow-xs'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700'
                          }`}
                          title={d.name}
                        >
                          {d.short}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Ends setting */}
              <div className="space-y-3">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider block">
                  Ends
                </span>

                {/* Never */}
                <label className="flex items-center gap-3 cursor-pointer">
                  <input
                    type="radio"
                    name="endType"
                    checked={customEndType === 'never'}
                    onChange={() => setCustomEndType('never')}
                    className="w-4 h-4 text-blue-600 focus:ring-blue-500 border-slate-300"
                  />
                  <div>
                    <span className="font-semibold text-slate-800 dark:text-slate-200">Never</span>
                    <span className="text-xs text-slate-400 block">
                      Max platform series limit applies (up to 52 occurrences)
                    </span>
                  </div>
                </label>

                {/* On Date */}
                <label className="flex items-center gap-3 cursor-pointer">
                  <input
                    type="radio"
                    name="endType"
                    checked={customEndType === 'date'}
                    onChange={() => setCustomEndType('date')}
                    className="w-4 h-4 text-blue-600 focus:ring-blue-500 border-slate-300"
                  />
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-slate-800 dark:text-slate-200">On</span>
                    <input
                      type="date"
                      value={customEndDate}
                      disabled={customEndType !== 'date'}
                      onChange={(e) => setCustomEndDate(e.target.value)}
                      className="px-2.5 py-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-semibold text-slate-900 dark:text-white disabled:opacity-50"
                    />
                  </div>
                </label>

                {/* After occurrences */}
                <label className="flex items-center gap-3 cursor-pointer">
                  <input
                    type="radio"
                    name="endType"
                    checked={customEndType === 'count'}
                    onChange={() => setCustomEndType('count')}
                    className="w-4 h-4 text-blue-600 focus:ring-blue-500 border-slate-300"
                  />
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-slate-800 dark:text-slate-200">After</span>
                    <input
                      type="number"
                      min="1"
                      max="100"
                      value={customCount}
                      disabled={customEndType !== 'count'}
                      onChange={(e) => setCustomCount(Math.max(1, Math.min(100, Number(e.target.value) || 1)))}
                      className="w-16 px-2 py-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-center text-xs font-bold text-slate-900 dark:text-white disabled:opacity-50"
                    />
                    <span className="text-slate-700 dark:text-slate-300 font-medium">occurrences</span>
                  </div>
                </label>
              </div>

              {/* Live Preview of upcoming dates */}
              <div className="p-3.5 rounded-xl bg-blue-50/60 dark:bg-blue-950/20 border border-blue-100 dark:border-blue-900/40 space-y-1.5">
                <span className="text-xs font-bold text-blue-700 dark:text-blue-300 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" />
                  Upcoming dates preview
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {previewDates.map((pDate, idx) => (
                    <span
                      key={idx}
                      className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-800 border border-blue-200/80 dark:border-blue-800/80 text-[11px] font-semibold text-slate-700 dark:text-slate-200"
                    >
                      {pDate.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {/* Modal Actions */}
            <div className="p-4 bg-slate-50 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setShowCustomModal(false)}
                className="px-4 py-2 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800 rounded-xl transition"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleApplyCustom}
                className="px-5 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-xs transition"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default RecurrenceSelector;
