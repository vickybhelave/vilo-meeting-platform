import React from 'react';
import { AlertCircle, Calendar, Clock, X, Check, ArrowRight } from 'lucide-react';

export const ConflictReviewModal = ({
  isOpen,
  onClose,
  conflicts = [],
  onProceedWithSkip,
  onSkipConflicts,
  onAdjust,
  onAdjustSchedule,
}) => {
  if (!isOpen || !conflicts || conflicts.length === 0) return null;

  return (
    <div className="fixed inset-0 z-70 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-fadeIn">
      <div className="bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-900/60 rounded-3xl max-w-lg w-full shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Top colored alert banner */}
        <div className="bg-amber-500 h-2.5 w-full" />

        <div className="p-6 overflow-y-auto space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-amber-100 dark:bg-amber-950/80 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                <AlertCircle className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  Scheduling Conflict Detected
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {conflicts.length} occurrence{conflicts.length > 1 ? 's' : ''} conflict with existing bookings
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <p className="text-sm text-slate-600 dark:text-slate-300">
            The following occurrences in your requested recurring schedule overlap with meetings already scheduled on the calendar:
          </p>

          {/* Conflict items list */}
          <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
            {conflicts.map((c, idx) => (
              <div
                key={idx}
                className="p-3 rounded-2xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-900/50 flex items-start justify-between gap-2 text-xs"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2 font-bold text-amber-900 dark:text-amber-200">
                    <Calendar className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                    <span>{c.date}</span>
                    <span className="text-slate-400 font-normal">•</span>
                    <span>{c.time}</span>
                  </div>
                  <p className="text-slate-600 dark:text-slate-300">
                    Conflicts with: <strong className="text-slate-800 dark:text-slate-100">"{c.conflictingMeetingTitle}"</strong>
                  </p>
                </div>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-200/70 dark:bg-amber-900/60 text-amber-800 dark:text-amber-200 shrink-0">
                  Busy
                </span>
              </div>
            ))}
          </div>

          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/60 text-xs text-slate-600 dark:text-slate-300">
            <strong>Choose an action:</strong>
            <ul className="list-disc list-inside mt-1 space-y-0.5 text-slate-500 dark:text-slate-400">
              <li><strong>Skip conflicting dates</strong> to schedule only the free dates in the series.</li>
              <li><strong>Adjust time</strong> to pick an open time slot that fits all occurrences.</li>
            </ul>
          </div>
        </div>

        {/* Action buttons */}
        <div className="p-4 sm:p-5 bg-slate-50 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="w-full sm:w-auto px-4 py-2 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800 rounded-xl transition cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onAdjust || onAdjustSchedule || onClose}
            className="w-full sm:w-auto px-4 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 rounded-xl transition cursor-pointer"
          >
            Adjust Time / Date
          </button>
          <button
            type="button"
            onClick={onProceedWithSkip || onSkipConflicts}
            className="w-full sm:w-auto px-5 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-xs transition cursor-pointer flex items-center justify-center gap-1.5"
          >
            <span>Schedule Anyway</span>
            <Check className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};

export default ConflictReviewModal;
