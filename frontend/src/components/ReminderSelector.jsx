import React, { useState } from 'react';
import { Bell, BellOff, Plus, X, Clock, ChevronDown } from 'lucide-react';

export const PRESET_OPTIONS = [
  { label: 'At time of event', minutesBefore: 0, unit: 'minute', value: 0 },
  { label: '5 minutes before', minutesBefore: 5, unit: 'minute', value: 5 },
  { label: '10 minutes before (Default)', minutesBefore: 10, unit: 'minute', value: 10 },
  { label: '15 minutes before', minutesBefore: 15, unit: 'minute', value: 15 },
  { label: '30 minutes before', minutesBefore: 30, unit: 'minute', value: 30 },
  { label: '1 hour before', minutesBefore: 60, unit: 'hour', value: 1 },
  { label: '2 hours before', minutesBefore: 120, unit: 'hour', value: 2 },
  { label: '1 day before', minutesBefore: 1440, unit: 'day', value: 1 },
];

export const formatReminderLabel = (reminder) => {
  if (!reminder) return '';
  const mins = Number(reminder.minutesBefore ?? reminder.value ?? 10);
  if (mins === 0) return 'At time of event';
  if (mins < 60) return `${mins} minute${mins === 1 ? '' : 's'} before`;
  if (mins < 1440) {
    const hours = Math.round(mins / 60);
    return `${hours} hour${hours === 1 ? '' : 's'} before`;
  }
  const days = Math.round(mins / 1440);
  return `${days} day${days === 1 ? '' : 's'} before`;
};

export const ReminderSelector = ({
  reminders = [{ minutesBefore: 10, unit: 'minute', value: 10 }],
  onChange,
  disabled = false,
  label = 'Reminders',
  compact = false,
}) => {
  const currentList = Array.isArray(reminders) ? reminders : [];
  const isEnabled = currentList.length > 0;

  const [addingCustom, setAddingCustom] = useState(false);
  const [customValue, setCustomValue] = useState(15);
  const [customUnit, setCustomUnit] = useState('minute'); // 'minute' | 'hour' | 'day'

  const handleToggleEnable = (e) => {
    e.stopPropagation();
    if (isEnabled) {
      onChange([]);
    } else {
      onChange([{ minutesBefore: 10, unit: 'minute', value: 10 }]);
    }
  };

  const handleAddPreset = (preset) => {
    // Avoid duplicate minutesBefore
    if (currentList.some((r) => Number(r.minutesBefore) === preset.minutesBefore)) {
      return;
    }
    const updated = [
      ...currentList,
      {
        minutesBefore: preset.minutesBefore,
        unit: preset.unit,
        value: preset.value,
        sent: false,
      },
    ];
    onChange(updated);
  };

  const handleAddCustom = () => {
    const val = Math.max(1, parseInt(customValue, 10) || 10);
    let totalMinutes = val;
    if (customUnit === 'hour') totalMinutes = val * 60;
    if (customUnit === 'day') totalMinutes = val * 1440;

    if (currentList.some((r) => Number(r.minutesBefore) === totalMinutes)) {
      setAddingCustom(false);
      return;
    }

    const updated = [
      ...currentList,
      {
        minutesBefore: totalMinutes,
        unit: customUnit,
        value: val,
        sent: false,
      },
    ];
    onChange(updated);
    setAddingCustom(false);
  };

  const handleRemoveReminder = (index) => {
    const updated = currentList.filter((_, idx) => idx !== index);
    onChange(updated);
  };

  const handleChangeReminderPreset = (index, presetMinutes) => {
    if (presetMinutes === 'custom') {
      setAddingCustom(true);
      return;
    }
    const mins = Number(presetMinutes);
    const preset = PRESET_OPTIONS.find((p) => p.minutesBefore === mins) || {
      minutesBefore: mins,
      unit: mins >= 1440 ? 'day' : mins >= 60 ? 'hour' : 'minute',
      value: mins >= 1440 ? Math.round(mins / 1440) : mins >= 60 ? Math.round(mins / 60) : mins,
    };

    const updated = [...currentList];
    updated[index] = {
      minutesBefore: preset.minutesBefore,
      unit: preset.unit,
      value: preset.value,
      sent: false,
    };
    onChange(updated);
  };

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between">
        <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
          <Bell className="w-3.5 h-3.5 text-indigo-500" />
          <span>{label}</span>
        </label>
        <button
          type="button"
          onClick={handleToggleEnable}
          disabled={disabled}
          className={`text-[11px] font-medium transition cursor-pointer flex items-center gap-1 px-2 py-0.5 rounded-full ${
            isEnabled
              ? 'text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100'
              : 'text-slate-400 dark:text-slate-500 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200'
          }`}
        >
          {isEnabled ? (
            <>
              <Bell className="w-3 h-3" />
              <span>Reminders On</span>
            </>
          ) : (
            <>
              <BellOff className="w-3 h-3" />
              <span>No Reminders</span>
            </>
          )}
        </button>
      </div>

      {isEnabled ? (
        <div className="space-y-2">
          {currentList.map((rem, idx) => {
            const currentMins = Number(rem.minutesBefore ?? rem.value ?? 10);
            const isKnownPreset = PRESET_OPTIONS.some((p) => p.minutesBefore === currentMins);

            return (
              <div
                key={idx}
                className="flex items-center gap-2 bg-slate-50 dark:bg-slate-800/60 p-2 rounded-xl border border-slate-200 dark:border-slate-700/80 text-xs"
              >
                <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <select
                  value={isKnownPreset ? currentMins : 'custom'}
                  onChange={(e) => handleChangeReminderPreset(idx, e.target.value)}
                  disabled={disabled}
                  className="bg-transparent text-slate-700 dark:text-slate-200 flex-1 outline-none font-medium text-xs cursor-pointer"
                >
                  {PRESET_OPTIONS.map((p) => (
                    <option key={p.minutesBefore} value={p.minutesBefore} className="dark:bg-slate-900">
                      {p.label}
                    </option>
                  ))}
                  {!isKnownPreset && (
                    <option value="custom" className="dark:bg-slate-900">
                      {formatReminderLabel(rem)} (Custom)
                    </option>
                  )}
                  <option value="custom" className="dark:bg-slate-900">
                    + Custom time...
                  </option>
                </select>

                <button
                  type="button"
                  onClick={() => handleRemoveReminder(idx)}
                  disabled={disabled}
                  className="text-slate-400 hover:text-rose-500 p-1 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 transition cursor-pointer"
                  title="Remove this reminder"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}

          {/* Custom entry panel */}
          {addingCustom ? (
            <div className="p-2.5 rounded-xl bg-indigo-50/60 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800/60 flex flex-wrap items-center gap-2 text-xs animate-fadeIn">
              <span className="text-slate-600 dark:text-slate-300 font-medium">Remind</span>
              <input
                type="number"
                min="1"
                max="365"
                value={customValue}
                onChange={(e) => setCustomValue(e.target.value)}
                className="w-16 px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-semibold text-center text-xs outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <select
                value={customUnit}
                onChange={(e) => setCustomUnit(e.target.value)}
                className="px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-medium text-xs outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="minute">Minutes before</option>
                <option value="hour">Hours before</option>
                <option value="day">Days before</option>
              </select>
              <button
                type="button"
                onClick={handleAddCustom}
                className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs transition cursor-pointer shadow-sm"
              >
                Add
              </button>
              <button
                type="button"
                onClick={() => setAddingCustom(false)}
                className="px-2 py-1 rounded-lg text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800 text-xs transition cursor-pointer"
              >
                Cancel
              </button>
            </div>
          ) : (
            currentList.length < 5 && (
              <div className="flex items-center gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => handleAddPreset(PRESET_OPTIONS[currentList.length === 0 ? 2 : 0])}
                  disabled={disabled}
                  className="text-xs text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300 font-medium inline-flex items-center gap-1 hover:underline cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add another reminder</span>
                </button>
                <span className="text-slate-300 dark:text-slate-700">·</span>
                <button
                  type="button"
                  onClick={() => setAddingCustom(true)}
                  disabled={disabled}
                  className="text-xs text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 font-medium cursor-pointer"
                >
                  Custom
                </button>
              </div>
            )
          )}
        </div>
      ) : (
        <p className="text-[11px] text-slate-400 dark:text-slate-500 italic">
          No notifications will be delivered for this item. Click "No Reminders" above to turn on.
        </p>
      )}
    </div>
  );
};

export default ReminderSelector;
