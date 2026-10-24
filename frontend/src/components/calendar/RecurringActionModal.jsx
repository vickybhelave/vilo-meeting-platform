import React, { useState } from 'react';
import { Repeat, X, AlertTriangle, Check } from 'lucide-react';

export const RecurringActionModal = ({
  isOpen,
  onClose,
  actionType = 'cancel', // 'cancel' | 'edit'
  meetingTitle = '',
  onConfirm,
}) => {
  const [selectedScope, setSelectedScope] = useState('this'); // 'this' | 'following' | 'all'

  if (!isOpen) return null;

  const isCancel = actionType === 'cancel';

  return (
    <div className="fixed inset-0 z-70 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-fadeIn">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-md w-full shadow-2xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between bg-slate-50/50 dark:bg-slate-800/30">
          <div className="flex items-center gap-3">
            <div
              className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                isCancel
                  ? 'bg-rose-100 dark:bg-rose-950 text-rose-600 dark:text-rose-400'
                  : 'bg-blue-100 dark:bg-blue-950 text-blue-600 dark:text-blue-400'
              }`}
            >
              <Repeat className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {isCancel ? 'Cancel recurring meeting' : 'Edit recurring meeting'}
              </h3>
              {meetingTitle && (
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-[240px]">
                  "{meetingTitle}"
                </p>
              )}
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

        {/* Options */}
        <div className="p-6 space-y-3.5 text-sm">
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
            {isCancel ? 'Choose which occurrences to cancel:' : 'Apply changes to:'}
          </p>

          {/* Option 1: This event only */}
          <label
            className={`flex items-start gap-3 p-3.5 rounded-2xl border transition cursor-pointer ${
              selectedScope === 'this'
                ? 'bg-blue-50/60 dark:bg-blue-950/30 border-blue-500 dark:border-blue-500'
                : 'bg-white dark:bg-slate-800/40 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            <input
              type="radio"
              name="scope"
              checked={selectedScope === 'this'}
              onChange={() => setSelectedScope('this')}
              className="mt-1 text-blue-600 focus:ring-blue-500 border-slate-300"
            />
            <div>
              <span className="font-bold text-slate-900 dark:text-white block">
                This event only
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {isCancel
                  ? 'Cancel only this occurrence. All other meetings in the series remain unchanged.'
                  : 'Modify only this occurrence. All other meetings in the series remain unchanged.'}
              </span>
            </div>
          </label>

          {/* Option 2: This and all following events */}
          <label
            className={`flex items-start gap-3 p-3.5 rounded-2xl border transition cursor-pointer ${
              selectedScope === 'following'
                ? 'bg-blue-50/60 dark:bg-blue-950/30 border-blue-500 dark:border-blue-500'
                : 'bg-white dark:bg-slate-800/40 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            <input
              type="radio"
              name="scope"
              checked={selectedScope === 'following'}
              onChange={() => setSelectedScope('following')}
              className="mt-1 text-blue-600 focus:ring-blue-500 border-slate-300"
            />
            <div>
              <span className="font-bold text-slate-900 dark:text-white block">
                This and all following events
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {isCancel
                  ? 'Cancel this occurrence and all future scheduled ones. Past completed meetings remain untouched.'
                  : 'Apply changes from this occurrence forward. Past completed meetings remain untouched.'}
              </span>
            </div>
          </label>

          {/* Option 3: All events */}
          <label
            className={`flex items-start gap-3 p-3.5 rounded-2xl border transition cursor-pointer ${
              selectedScope === 'all'
                ? 'bg-blue-50/60 dark:bg-blue-950/30 border-blue-500 dark:border-blue-500'
                : 'bg-white dark:bg-slate-800/40 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            <input
              type="radio"
              name="scope"
              checked={selectedScope === 'all'}
              onChange={() => setSelectedScope('all')}
              className="mt-1 text-blue-600 focus:ring-blue-500 border-slate-300"
            />
            <div>
              <span className="font-bold text-slate-900 dark:text-white block">
                All events in the series
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {isCancel
                  ? 'Cancel all future occurrences across the entire series. Historical past meetings are preserved.'
                  : 'Update all occurrences across the series. Historical past meetings are preserved.'}
              </span>
            </div>
          </label>
        </div>

        {/* Footer */}
        <div className="p-4 bg-slate-50 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800 rounded-xl transition"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => onConfirm(selectedScope)}
            className={`px-5 py-2 text-xs font-bold text-white rounded-xl shadow-xs transition ${
              isCancel ? 'bg-rose-600 hover:bg-rose-700' : 'bg-blue-600 hover:bg-blue-700'
            }`}
          >
            {isCancel ? 'Confirm Cancellation' : 'Confirm Changes'}
          </button>
        </div>
      </div>
    </div>
  );
};

export default RecurringActionModal;
