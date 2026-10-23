import React from 'react';
import {
  Video,
  Clock,
  Hourglass,
  Users,
  UserCheck,
  BarChart2,
  Vote,
  TrendingUp,
  ArrowUpRight,
  ArrowDownRight,
  Minus,
  Sparkles,
} from 'lucide-react';

export const AnalyticsOverviewCards = ({
  data,
  loading = false,
  error = null,
}) => {
  const metrics = data?.metrics || {};
  const trends = metrics.trends || {};
  const prevStats = metrics.previousPeriodStats || {};

  const cards = [
    {
      id: 'totalMeetings',
      title: 'Total Meetings',
      value: loading ? null : (metrics.totalMeetings || 0).toLocaleString(),
      subtext: `${metrics.completedMeetingsCount || 0} completed`,
      trend: trends.totalMeetings,
      prevValue: `${prevStats.totalMeetings || 0} prev`,
      icon: Video,
      color: 'text-indigo-400',
      bgColor: 'bg-indigo-500/10',
      borderColor: 'border-indigo-500/20',
      trendSuffix: '%',
    },
    {
      id: 'totalHours',
      title: 'Total Meeting Hours',
      value: loading ? null : `${metrics.totalMeetingHours || 0} hrs`,
      subtext: metrics.totalMeetingHoursFormatted || '0 mins',
      trend: trends.totalMeetingHours,
      prevValue: `${prevStats.totalMeetingHours || 0}h prev`,
      icon: Clock,
      color: 'text-blue-400',
      bgColor: 'bg-blue-500/10',
      borderColor: 'border-blue-500/20',
      trendSuffix: '%',
    },
    {
      id: 'avgDuration',
      title: 'Average Meeting Duration',
      value: loading ? null : metrics.averageMeetingDurationFormatted || '0 mins',
      subtext: `Across ${metrics.completedMeetingsCount || metrics.totalMeetings || 0} meetings`,
      trend: trends.averageMeetingDuration,
      prevValue: `${prevStats.averageMeetingDurationMinutes || 0}m prev`,
      icon: Hourglass,
      color: 'text-cyan-400',
      bgColor: 'bg-cyan-500/10',
      borderColor: 'border-cyan-500/20',
      trendSuffix: '%',
    },
    {
      id: 'totalParticipants',
      title: 'Total Participants',
      value: loading ? null : (metrics.uniqueParticipantsCount || 0).toLocaleString(),
      subtext: `${(metrics.totalAttendanceInstances || 0).toLocaleString()} attendance instances`,
      trend: trends.totalParticipants,
      prevValue: `${prevStats.uniqueParticipantsCount || 0} prev`,
      icon: Users,
      color: 'text-purple-400',
      bgColor: 'bg-purple-500/10',
      borderColor: 'border-purple-500/20',
      trendSuffix: '%',
    },
    {
      id: 'avgAttendance',
      title: 'Average Attendance',
      value: loading ? null : `${metrics.averageAttendance || 0}`,
      subtext: `${metrics.averageAttendanceRate || 0}% attendance rate`,
      trend: trends.averageAttendance,
      prevValue: `${prevStats.averageAttendance || 0} prev`,
      icon: UserCheck,
      color: 'text-emerald-400',
      bgColor: 'bg-emerald-500/10',
      borderColor: 'border-emerald-500/20',
      trendSuffix: '%',
    },
    {
      id: 'totalPolls',
      title: 'Total Polls Created',
      value: loading ? null : (metrics.totalPollsCreated || 0).toLocaleString(),
      subtext: 'In active & closed sessions',
      trend: trends.totalPollsCreated,
      prevValue: `${prevStats.totalPollsCreated || 0} prev`,
      icon: BarChart2,
      color: 'text-amber-400',
      bgColor: 'bg-amber-500/10',
      borderColor: 'border-amber-500/20',
      trendSuffix: '%',
    },
    {
      id: 'totalVotes',
      title: 'Total Votes Submitted',
      value: loading ? null : (metrics.totalVotesSubmitted || 0).toLocaleString(),
      subtext: 'Across all audience options',
      trend: trends.totalVotesSubmitted,
      prevValue: `${prevStats.totalVotesSubmitted || 0} prev`,
      icon: Vote,
      color: 'text-rose-400',
      bgColor: 'bg-rose-500/10',
      borderColor: 'border-rose-500/20',
      trendSuffix: '%',
    },
    {
      id: 'pollParticipation',
      title: 'Poll Participation Rate',
      value: loading ? null : `${metrics.pollParticipationRate || 0}%`,
      subtext: 'Eligible attendee voter ratio',
      trend: trends.pollParticipationRate,
      prevValue: `${prevStats.pollParticipationRate || 0}% prev`,
      icon: TrendingUp,
      color: 'text-teal-400',
      bgColor: 'bg-teal-500/10',
      borderColor: 'border-teal-500/20',
      trendSuffix: '% pts',
    },
  ];

  if (error) {
    return (
      <div className="p-4 bg-rose-500/10 border border-rose-500/20 rounded-2xl text-rose-300 text-xs flex items-center justify-between">
        <span>Failed to load overview analytics: {error}</span>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
      {cards.map((card) => {
        const Icon = card.icon;
        const trendVal = card.trend;
        const hasTrend = typeof trendVal === 'number' && !isNaN(trendVal);
        const isPositive = hasTrend && trendVal > 0;
        const isNegative = hasTrend && trendVal < 0;

        return (
          <div
            key={card.id}
            className="bg-white dark:bg-[#12141a] border border-slate-200 dark:border-slate-800/80 rounded-2xl p-4 shadow-sm hover:shadow-md transition duration-200 relative overflow-hidden group"
          >
            {/* Top Row: Icon + Trend Badge */}
            <div className="flex items-center justify-between mb-3">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center ${card.bgColor} ${card.color} border ${card.borderColor} shadow-inner`}
              >
                <Icon className="w-5 h-5" />
              </div>

              {loading ? (
                <div className="w-14 h-5 rounded-full bg-slate-200 dark:bg-slate-800 animate-pulse" />
              ) : hasTrend ? (
                <div
                  className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                    isPositive
                      ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
                      : isNegative
                      ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20'
                      : 'bg-slate-500/10 text-slate-500 dark:text-slate-400 border-slate-500/20'
                  }`}
                  title={`vs. equivalent previous period (${card.prevValue})`}
                >
                  {isPositive && <ArrowUpRight className="w-3 h-3" />}
                  {isNegative && <ArrowDownRight className="w-3 h-3" />}
                  {!isPositive && !isNegative && <Minus className="w-3 h-3" />}
                  <span>
                    {isPositive ? `+${trendVal}` : trendVal}
                    {card.trendSuffix}
                  </span>
                </div>
              ) : (
                <span className="text-[10px] text-slate-400">No prior data</span>
              )}
            </div>

            {/* Metric Value */}
            {loading ? (
              <div className="space-y-2">
                <div className="w-24 h-7 rounded-lg bg-slate-200 dark:bg-slate-800 animate-pulse" />
                <div className="w-32 h-3.5 rounded bg-slate-200 dark:bg-slate-800/60 animate-pulse" />
              </div>
            ) : (
              <div>
                <div className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                  {card.value}
                </div>
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mt-1 flex items-center justify-between">
                  <span className="truncate">{card.title}</span>
                </div>
                <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5 truncate">
                  {card.subtext}
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};

export default AnalyticsOverviewCards;
