import React, { useState } from 'react';
import { History, Copy, Check, Calendar, Users, Clock } from 'lucide-react';
import { useMeetings } from '../hooks/useMeetings.js';
import LoadingSpinner from '../components/LoadingSpinner.jsx';
import { formatDate, formatTime } from '../utils/dateFormatter.js';

export const MeetingHistoryPage = () => {
  const { meetings, loading } = useMeetings();
  const allMeetings = meetings?.all || [];
  const [copiedCode, setCopiedCode] = useState(null);

  const handleCopy = (code) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-12">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
          Meeting History
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          Complete log of all past and planned sessions associated with your account
        </p>
      </div>

      {loading ? (
        <div className="py-12 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
          <LoadingSpinner size="md" text="Loading meeting logs..." />
        </div>
      ) : allMeetings.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-12 text-center">
          <History className="w-12 h-12 text-slate-300 dark:text-slate-600 mx-auto mb-3" />
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">
            No meeting records found
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto mt-1">
            Your meeting history will accumulate here as you host or participate in meetings.
          </p>
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 font-semibold uppercase tracking-wider">
                <tr>
                  <th className="px-6 py-3.5">Meeting Title</th>
                  <th className="px-6 py-3.5">Date & Time</th>
                  <th className="px-6 py-3.5">Duration</th>
                  <th className="px-6 py-3.5">Host</th>
                  <th className="px-6 py-3.5">Meeting Code</th>
                  <th className="px-6 py-3.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-700 dark:text-slate-300">
                {allMeetings.map((item) => (
                  <tr key={item._id || item.meetingCode} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition">
                    <td className="px-6 py-4 font-semibold text-slate-900 dark:text-white">
                      {item.title}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div>{formatDate(item.scheduledDate)}</div>
                      <div className="text-[11px] text-slate-400">{formatTime(item.scheduledDate)}</div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      {item.durationMinutes || 45} mins
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap font-medium">
                      {item.hostName}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <code className="font-mono bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded text-indigo-600 dark:text-indigo-400">
                          {item.meetingCode}
                        </code>
                        <button
                          onClick={() => handleCopy(item.meetingCode)}
                          className="p-1 hover:text-indigo-600 dark:hover:text-indigo-400"
                        >
                          {copiedCode === item.meetingCode ? (
                            <Check className="w-3.5 h-3.5 text-emerald-500" />
                          ) : (
                            <Copy className="w-3.5 h-3.5 text-slate-400" />
                          )}
                        </button>
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className="capitalize px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                        {item.status || 'completed'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

export default MeetingHistoryPage;
