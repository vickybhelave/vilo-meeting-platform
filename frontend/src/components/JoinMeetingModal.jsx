import React, { useState } from 'react';
import { X, LogIn, AlertCircle } from 'lucide-react';
import { meetingService } from '../services/meetingService.js';

export const JoinMeetingModal = ({ isOpen, onClose, onJoinSuccess }) => {
  const [meetingCode, setMeetingCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    const cleanCode = meetingCode.trim().toLowerCase().replace(/https?:\/\/[^\/]+\/meeting\//, '');

    if (!cleanCode) {
      setError('Please enter a valid meeting code');
      return;
    }

    setLoading(true);
    setError('');

    try {
      // Support 6-digit numeric codes, meet-xxx IDs, or full meeting links
      const clean = cleanCode.replace(/^https?:\/\/[^\/]+\/(?:meet|meeting)\//, '').trim();
      const meeting = await meetingService.getMeetingDetails(clean);
      if (meeting) {
        onJoinSuccess?.(meeting.meetingId || meeting.meetingCode || clean);
        onClose();
      } else {
        setError('Meeting not found. Please check your 6-digit code or link.');
      }
    } catch (err) {
      setError(typeof err === 'string' ? err : 'Unable to find meeting with this code');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm animate-fadeIn">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-md w-full p-6 shadow-2xl relative">
        <button
          onClick={onClose}
          className="absolute top-5 right-5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 transition"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-3 mb-5">
          <div className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-indigo-950/80 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
            <LogIn className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">
              Join a Meeting
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Enter the meeting code or invite link
            </p>
          </div>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-rose-600 dark:text-rose-400 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
              Meeting Code or URL
            </label>
            <input
              type="text"
              placeholder="e.g. 583921"
              value={meetingCode}
              onChange={(e) => {
                setMeetingCode(e.target.value);
                if (error) setError('');
              }}
              className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm font-mono tracking-wide focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              autoFocus
            />
            <p className="text-[11px] text-slate-400 mt-1">
              6-digit numeric meeting code (e.g. 583921) or meeting link
            </p>
          </div>

          <div className="pt-2 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading || !meetingCode.trim()}
              className="px-5 py-2.5 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl transition shadow-md shadow-indigo-500/20 disabled:opacity-50 flex items-center gap-2"
            >
              {loading ? 'Verifying...' : 'Join Meeting'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default JoinMeetingModal;
