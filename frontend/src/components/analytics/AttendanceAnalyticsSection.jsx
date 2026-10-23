import React from 'react';
import {
  Users,
  UserCheck,
  TrendingUp,
  Award,
  Calendar,
  Clock,
  Eye,
  ArrowRight,
  Sparkles,
} from 'lucide-react';
import { formatDate, formatTime } from '../../utils/dateFormatter.js';

export const AttendanceAnalyticsSection = ({
  overviewData,
  loading = false,
  onSelectMeeting,
}) => {
  const metrics = overviewData?.metrics || {};
  const topMeetings = metrics.topAttendedMeetings || [];
  const recentMeetings = metrics.recentMeetingsAttendance || [];

  if (loading) {
    return (
      <div className="bg-white dark:bg-[#12141a] border border-slate-200 dark:border-slate-800/80 rounded-2xl p-5 lg:p-6 shadow-sm space-y-5 animate-pulse">
        <div className="h-6 w-48 bg-slate-200 dark:bg-slate-800 rounded"></div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="h-64 bg-slate-100 dark:bg-slate-800/50 rounded-xl"></div>
          <div className="h-64 bg-slate-100 dark:bg-slate-800/50 rounded-xl"></div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white dark:bg-[#12141a] border border-slate-200 dark:border-slate-800/80 rounded-2xl p-5 lg:p-6 shadow-sm space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-emerald-500/10 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              Attendance Intelligence & Turnout
              <span className="text-[11px] font-normal px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300">
                {metrics.totalAttendanceInstances || 0} Total Instances
              </span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Unique participants deduplicated from server-side join and leave events
            </p>
          </div>
        </div>

        {/* Quick summary pill */}
        <div className="flex items-center gap-3 text-xs">
          <div className="flex items-center gap-1.5 px-3 py-1 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300">
            <UserCheck className="w-3.5 h-3.5 text-emerald-500" />
            <span>Avg Attendance: <strong>{metrics.averageAttendance || 0}</strong></span>
          </div>
          <div className="flex items-center gap-1.5 px-3 py-1 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300">
            <TrendingUp className="w-3.5 h-3.5 text-indigo-500" />
            <span>Turnout Rate: <strong>{metrics.averageAttendanceRate || 0}%</strong></span>
          </div>
        </div>
      </div>

      {/* Two-Column Grid: Highest Attendance Leaderboard & Recent Attendance Overview */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {/* Column 1: Meetings with Highest Attendance */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <Award className="w-4 h-4 text-amber-500" />
              Meetings with Highest Attendance
            </h4>
            <span className="text-[11px] text-slate-400">Top {topMeetings.length} Sessions</span>
          </div>

          {topMeetings.length === 0 ? (
            <div className="py-8 text-center bg-slate-50/60 dark:bg-slate-900/40 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 text-slate-400 text-xs">
              No meetings found for the selected period.
            </div>
          ) : (
            <div className="space-y-2.5">
              {topMeetings.map((m, index) => {
                const mId = m.meetingId || m.meetingCode;
                const isFirst = index === 0;

                return (
                  <div
                    key={mId || index}
                    className="p-3.5 rounded-xl border bg-white dark:bg-slate-900/40 border-slate-200 dark:border-slate-800 hover:border-indigo-300 dark:hover:border-indigo-800/80 transition shadow-xs flex flex-col justify-between gap-2.5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <span
                          className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold shrink-0 mt-0.5 ${
                            isFirst
                              ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/60 dark:text-amber-300 shadow-xs'
                              : index === 1
                              ? 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                              : 'bg-slate-100 text-slate-600 dark:bg-slate-800/60 dark:text-slate-400'
                          }`}
                        >
                          {index + 1}
                        </span>

                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                            {m.title}
                          </p>
                          <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            <span>{formatDate(m.date)}</span>
                            <span>•</span>
                            <span>{m.durationFormatted}</span>
                            <span>•</span>
                            <span className="truncate">{m.hostName}</span>
                          </div>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <div className="flex items-center justify-end gap-1 text-emerald-600 dark:text-emerald-400 font-bold text-xs">
                          <Users className="w-3.5 h-3.5" />
                          <span>{m.attendeesCount} attendees</span>
                        </div>
                        <span className="block text-[10px] text-slate-400 mt-0.5">
                          {m.attendanceRate}% turnout
                        </span>
                      </div>
                    </div>

                    {/* Turnout Progress Bar */}
                    <div className="w-full space-y-1">
                      <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-indigo-600 transition-all duration-500"
                          style={{ width: `${Math.min(100, m.attendanceRate)}%` }}
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-end pt-1">
                      <button
                        type="button"
                        onClick={() => onSelectMeeting && onSelectMeeting(mId)}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                      >
                        <Eye className="w-3 h-3" />
                        <span>View Analytics</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Column 2: Recent Meetings Attendance Table */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-indigo-500" />
              Recent Meetings Attendance
            </h4>
            <span className="text-[11px] text-slate-400">Latest {recentMeetings.length}</span>
          </div>

          {recentMeetings.length === 0 ? (
            <div className="py-8 text-center bg-slate-50/60 dark:bg-slate-900/40 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 text-slate-400 text-xs">
              No recent meeting sessions logged.
            </div>
          ) : (
            <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden divide-y divide-slate-100 dark:divide-slate-800/80 bg-white dark:bg-[#12141a]">
              {recentMeetings.map((m, idx) => {
                const mId = m.meetingId || m.meetingCode;
                return (
                  <div
                    key={mId || idx}
                    className="p-3 hover:bg-slate-50/80 dark:hover:bg-slate-900/40 transition flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-slate-900 dark:text-white truncate">
                        {m.title}
                      </p>
                      <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        <span className="flex items-center gap-1">
                          <Calendar className="w-3 h-3" />
                          {formatDate(m.date)}
                        </span>
                        <span>•</span>
                        <span className="flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {m.durationFormatted}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <div className="text-right">
                        <span className="font-bold text-slate-900 dark:text-white text-xs">
                          {m.attendeesCount}
                        </span>
                        <span className="block text-[10px] text-slate-400">
                          {m.invitedCount > 0 ? `/ ${m.invitedCount} inv` : 'attendees'}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => onSelectMeeting && onSelectMeeting(mId)}
                        className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 transition cursor-pointer"
                        title="View meeting details"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default AttendanceAnalyticsSection;
