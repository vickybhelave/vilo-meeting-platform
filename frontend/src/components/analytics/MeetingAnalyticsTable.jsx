import React, { useState } from 'react';
import {
  Search,
  Filter,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Eye,
  Copy,
  Check,
  Calendar,
  Clock,
  Users,
  Vote,
  ExternalLink,
} from 'lucide-react';
import { formatDate, formatTime } from '../../utils/dateFormatter.js';
import UserAvatar from '../UserAvatar.jsx';

export const MeetingAnalyticsTable = ({
  data,
  loading,
  error,
  search,
  onSearchChange,
  status,
  onStatusChange,
  sortBy,
  sortOrder,
  onSortChange,
  page,
  limit,
  onPageChange,
  onSelectMeeting,
}) => {
  const [copiedId, setCopiedId] = useState(null);

  const handleCopy = (id) => {
    navigator.clipboard.writeText(id);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const meetings = data?.meetings || [];
  const total = data?.total || 0;
  const totalPages = data?.totalPages || 1;

  const handleSortClick = (field) => {
    if (sortBy === field) {
      onSortChange(field, sortOrder === 'desc' ? 'asc' : 'desc');
    } else {
      onSortChange(field, 'desc');
    }
  };

  return (
    <div className="bg-white dark:bg-[#12141a] border border-slate-200 dark:border-slate-800/80 rounded-2xl p-5 lg:p-6 shadow-sm space-y-5">
      {/* Table Header Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            Meeting Analytics Directory
            <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
              {total} Meetings
            </span>
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Per-session duration, attendee turnouts, poll engagement, and status audits
          </p>
        </div>

        {/* Search & Status Filters */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-[200px] flex-1 sm:flex-initial">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search by title, ID, host..."
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 text-xs rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500 transition"
            />
          </div>

          <div className="relative">
            <select
              value={status}
              onChange={(e) => onStatusChange(e.target.value)}
              className="pl-3 pr-8 py-1.5 text-xs rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 focus:outline-none focus:border-indigo-500 cursor-pointer appearance-none"
            >
              <option value="all">All Statuses</option>
              <option value="completed">Completed</option>
              <option value="ongoing">Ongoing</option>
              <option value="scheduled">Scheduled</option>
              <option value="cancelled">Cancelled</option>
            </select>
            <Filter className="w-3.5 h-3.5 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400" />
          </div>
        </div>
      </div>

      {/* Table Data */}
      <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-900/80 text-slate-600 dark:text-slate-400 font-semibold border-b border-slate-200 dark:border-slate-800 select-none">
              <tr>
                <th className="py-3 px-4">
                  <button
                    type="button"
                    onClick={() => handleSortClick('title')}
                    className="flex items-center gap-1.5 hover:text-indigo-600 dark:hover:text-indigo-400 cursor-pointer"
                  >
                    <span>Meeting Title & ID</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-4">
                  <button
                    type="button"
                    onClick={() => handleSortClick('date')}
                    className="flex items-center gap-1.5 hover:text-indigo-600 dark:hover:text-indigo-400 cursor-pointer"
                  >
                    <span>Date & Time</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-4">
                  <button
                    type="button"
                    onClick={() => handleSortClick('duration')}
                    className="flex items-center gap-1.5 hover:text-indigo-600 dark:hover:text-indigo-400 cursor-pointer"
                  >
                    <span>Duration</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-4">Host</th>
                <th className="py-3 px-4">
                  <button
                    type="button"
                    onClick={() => handleSortClick('attendees')}
                    className="flex items-center gap-1.5 hover:text-indigo-600 dark:hover:text-indigo-400 cursor-pointer"
                  >
                    <span>Attendees</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-4">
                  <button
                    type="button"
                    onClick={() => handleSortClick('polls')}
                    className="flex items-center gap-1.5 hover:text-indigo-600 dark:hover:text-indigo-400 cursor-pointer"
                  >
                    <span>Polls / Votes</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {loading ? (
                [...Array(5)].map((_, i) => (
                  <tr key={i} className="animate-pulse">
                    <td className="py-4 px-4">
                      <div className="h-4 w-40 bg-slate-200 dark:bg-slate-800 rounded mb-1"></div>
                      <div className="h-3 w-20 bg-slate-100 dark:bg-slate-800/60 rounded"></div>
                    </td>
                    <td className="py-4 px-4">
                      <div className="h-4 w-28 bg-slate-200 dark:bg-slate-800 rounded"></div>
                    </td>
                    <td className="py-4 px-4">
                      <div className="h-4 w-16 bg-slate-200 dark:bg-slate-800 rounded"></div>
                    </td>
                    <td className="py-4 px-4">
                      <div className="h-4 w-24 bg-slate-200 dark:bg-slate-800 rounded"></div>
                    </td>
                    <td className="py-4 px-4">
                      <div className="h-4 w-16 bg-slate-200 dark:bg-slate-800 rounded"></div>
                    </td>
                    <td className="py-4 px-4">
                      <div className="h-4 w-16 bg-slate-200 dark:bg-slate-800 rounded"></div>
                    </td>
                    <td className="py-4 px-4">
                      <div className="h-5 w-20 bg-slate-200 dark:bg-slate-800 rounded-full"></div>
                    </td>
                    <td className="py-4 px-4 text-right">
                      <div className="h-7 w-16 bg-slate-200 dark:bg-slate-800 rounded ml-auto"></div>
                    </td>
                  </tr>
                ))
              ) : error ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-rose-500 font-medium">
                    {error}
                  </td>
                </tr>
              ) : meetings.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    <div className="space-y-1">
                      <Calendar className="w-8 h-8 mx-auto text-slate-300 dark:text-slate-600 mb-2" />
                      <p className="font-semibold text-slate-700 dark:text-slate-300">
                        No meeting records found
                      </p>
                      <p className="text-xs text-slate-400">
                        Try adjusting your search keywords, status filter, or date range.
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                meetings.map((m) => {
                  const mId = m.meetingId || m.meetingCode;
                  const isCopied = copiedId === mId;
                  return (
                    <tr
                      key={m._id || mId}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition"
                    >
                      {/* Title & ID */}
                      <td className="py-3 px-4 min-w-[200px]">
                        <p className="font-semibold text-slate-900 dark:text-white line-clamp-1">
                          {m.title}
                        </p>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <span className="font-mono text-[11px] text-slate-400">{mId}</span>
                          <button
                            type="button"
                            onClick={() => handleCopy(mId)}
                            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition cursor-pointer"
                            title="Copy meeting ID"
                          >
                            {isCopied ? (
                              <Check className="w-3 h-3 text-emerald-500" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                          </button>
                        </div>
                      </td>

                      {/* Date & Time */}
                      <td className="py-3 px-4 whitespace-nowrap text-slate-600 dark:text-slate-300">
                        <span>{formatDate(m.date)}</span>
                        <span className="block text-[11px] text-slate-400">
                          {m.startTime ? formatTime(m.startTime) : ''}
                        </span>
                      </td>

                      {/* Duration */}
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className="font-semibold text-slate-900 dark:text-white">
                          {m.durationFormatted}
                        </span>
                        {m.status === 'ongoing' && (
                          <span className="block text-[10px] text-emerald-500 font-bold uppercase tracking-wider animate-pulse">
                            Active
                          </span>
                        )}
                      </td>

                      {/* Host */}
                      <td className="py-3 px-4 min-w-[140px]">
                        <div className="flex items-center gap-2">
                          <UserAvatar
                            user={m.host}
                            name={m.host?.name || 'Host'}
                            className="w-6 h-6 rounded-full text-[10px] font-bold bg-indigo-600 text-white flex items-center justify-center shrink-0"
                          />
                          <span className="text-slate-800 dark:text-slate-200 truncate">
                            {m.host?.name || 'Host'}
                          </span>
                        </div>
                      </td>

                      {/* Attendees */}
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-1 text-slate-700 dark:text-slate-300 font-semibold">
                          <Users className="w-3.5 h-3.5 text-emerald-500" />
                          <span>{m.attendeesCount}</span>
                          {m.invitedCount > 0 && (
                            <span className="text-[11px] font-normal text-slate-400">
                              / {m.invitedCount}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Polls & Votes */}
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
                          <Vote className="w-3.5 h-3.5 text-purple-500" />
                          <span className="font-semibold">{m.pollsCount} polls</span>
                          <span className="text-[11px] text-slate-400">({m.pollVotesCount} votes)</span>
                        </div>
                      </td>

                      {/* Status */}
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                            m.status === 'completed'
                              ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-400'
                              : m.status === 'ongoing'
                              ? 'bg-emerald-500 text-white animate-pulse'
                              : m.status === 'cancelled'
                              ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-400'
                              : 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-400'
                          }`}
                        >
                          {m.status}
                        </span>
                      </td>

                      {/* Actions */}
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onSelectMeeting(mId)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 text-slate-700 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 transition text-xs font-semibold cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Details</span>
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="p-3 bg-slate-50/70 dark:bg-slate-900/60 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-400">
          <div>
            Showing{' '}
            <span className="font-semibold text-slate-900 dark:text-white">
              {meetings.length === 0 ? 0 : (page - 1) * limit + 1}
            </span>{' '}
            to{' '}
            <span className="font-semibold text-slate-900 dark:text-white">
              {Math.min(total, page * limit)}
            </span>{' '}
            of <span className="font-semibold text-slate-900 dark:text-white">{total}</span> meetings
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onPageChange(page - 1)}
              disabled={page <= 1}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-white dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
              title="Previous page"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <span className="font-semibold px-2">
              Page {page} of {totalPages}
            </span>

            <button
              type="button"
              onClick={() => onPageChange(page + 1)}
              disabled={page >= totalPages}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-white dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
              title="Next page"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default MeetingAnalyticsTable;
