import React, { useState } from 'react';
import {
  Vote,
  BarChart2,
  Users,
  CheckCircle2,
  TrendingUp,
  ShieldCheck,
  ChevronDown,
  ChevronUp,
  HelpCircle,
  Clock,
  Sparkles,
} from 'lucide-react';
import { formatDate, formatTime } from '../../utils/dateFormatter.js';

export const PollAnalyticsSection = ({ data, loading, error, onSelectMeeting }) => {
  const [selectedPollId, setSelectedPollId] = useState(null);

  if (loading) {
    return (
      <div className="bg-white dark:bg-[#12141a] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-6 animate-pulse">
        <div className="flex items-center justify-between">
          <div className="h-6 w-48 bg-slate-200 dark:bg-slate-800 rounded"></div>
          <div className="h-6 w-32 bg-slate-200 dark:bg-slate-800 rounded"></div>
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="h-20 bg-slate-100 dark:bg-slate-800/60 rounded-xl"></div>
          ))}
        </div>
        <div className="h-64 bg-slate-100 dark:bg-slate-800/60 rounded-xl"></div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-white dark:bg-[#12141a] border border-rose-200 dark:border-rose-900/50 rounded-2xl p-6 text-center text-rose-500">
        <p className="font-semibold text-sm">Failed to load poll analytics</p>
        <p className="text-xs text-rose-400 mt-1">{error}</p>
      </div>
    );
  }

  const {
    totalPolls = 0,
    totalVotes = 0,
    averageVotesPerPoll = 0,
    uniqueVotersCount = 0,
    mostParticipatedPolls = [],
    polls = [],
  } = data || {};

  const activePoll =
    polls.find((p) => p.pollId === selectedPollId) ||
    mostParticipatedPolls[0] ||
    polls[0];

  return (
    <div className="bg-white dark:bg-[#12141a] border border-slate-200 dark:border-slate-800/80 rounded-2xl p-5 lg:p-6 shadow-sm space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-purple-500/10 dark:bg-purple-500/20 text-purple-600 dark:text-purple-400 flex items-center justify-center">
            <Vote className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              Live Polls & Audience Engagement
              <span className="text-[11px] font-normal px-2 py-0.5 rounded-full bg-purple-100 dark:bg-purple-900/40 text-purple-700 dark:text-purple-300">
                {totalPolls} Total Polls
              </span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Real-time voter turnouts, option breakdowns, and anonymity-safe statistics
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-3 py-1.5 rounded-xl border border-emerald-200 dark:border-emerald-800/40">
          <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
          <span className="font-medium">Strict Voter Anonymity Preserved</span>
        </div>
      </div>

      {/* Mini metric badges */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 lg:gap-4">
        <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/70 dark:border-slate-800/80">
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block mb-1">
            Total Polls Created
          </span>
          <div className="flex items-baseline gap-2">
            <span className="text-xl font-bold text-slate-900 dark:text-white">{totalPolls}</span>
            <span className="text-[11px] text-slate-400">in period</span>
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/70 dark:border-slate-800/80">
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block mb-1">
            Total Votes Cast
          </span>
          <div className="flex items-baseline gap-2">
            <span className="text-xl font-bold text-purple-600 dark:text-purple-400">{totalVotes}</span>
            <span className="text-[11px] text-slate-400">votes</span>
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/70 dark:border-slate-800/80">
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block mb-1">
            Avg Votes / Poll
          </span>
          <div className="flex items-baseline gap-2">
            <span className="text-xl font-bold text-indigo-600 dark:text-indigo-400">
              {averageVotesPerPoll}
            </span>
            <span className="text-[11px] text-slate-400">voters</span>
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/70 dark:border-slate-800/80">
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block mb-1">
            Unique Voters
          </span>
          <div className="flex items-baseline gap-2">
            <span className="text-xl font-bold text-emerald-600 dark:text-emerald-400">
              {uniqueVotersCount}
            </span>
            <span className="text-[11px] text-slate-400">participants</span>
          </div>
        </div>
      </div>

      {polls.length === 0 ? (
        <div className="py-12 text-center rounded-xl bg-slate-50/50 dark:bg-slate-900/40 border border-dashed border-slate-200 dark:border-slate-800">
          <Vote className="w-10 h-10 mx-auto text-slate-300 dark:text-slate-600 mb-2" />
          <h4 className="text-sm font-semibold text-slate-700 dark:text-slate-300">No Polls Found</h4>
          <p className="text-xs text-slate-500 dark:text-slate-500 max-w-sm mx-auto mt-1">
            No polls were created during meetings in this selected date range. Launch a live poll during your next meeting to see engagement statistics here.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Top Participated Polls List (Leaderboard) */}
          <div className="lg:col-span-5 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                Most Participated Polls
              </h4>
              <span className="text-[11px] text-slate-400">Top {mostParticipatedPolls.length}</span>
            </div>

            <div className="space-y-2">
              {mostParticipatedPolls.map((poll, index) => {
                const isSelected = activePoll?.pollId === poll.pollId;
                return (
                  <button
                    key={poll.pollId || index}
                    type="button"
                    onClick={() => setSelectedPollId(poll.pollId)}
                    className={`w-full text-left p-3.5 rounded-xl border transition cursor-pointer ${
                      isSelected
                        ? 'bg-purple-50/80 dark:bg-purple-950/30 border-purple-300 dark:border-purple-800 shadow-sm'
                        : 'bg-white dark:bg-slate-900/40 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2 min-w-0">
                        <span
                          className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 mt-0.5 ${
                            index === 0
                              ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/60 dark:text-amber-300'
                              : index === 1
                              ? 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                              : 'bg-slate-100 text-slate-600 dark:bg-slate-800/50 dark:text-slate-400'
                          }`}
                        >
                          {index + 1}
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-slate-900 dark:text-white line-clamp-1">
                            {poll.question}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                            {poll.meetingTitle || 'Meeting'} • {poll.meetingDate ? formatDate(poll.meetingDate) : ''}
                          </p>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <span className="text-xs font-bold text-purple-600 dark:text-purple-400">
                          {poll.totalVoters} votes
                        </span>
                        <span className="block text-[10px] text-slate-400">
                          {poll.participationRate}% turnout
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Active Poll Response Breakdown */}
          <div className="lg:col-span-7 bg-slate-50/70 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 space-y-4">
            {activePoll ? (
              <>
                <div className="space-y-2 border-b border-slate-200 dark:border-slate-800/80 pb-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-purple-600 dark:text-purple-400">
                      Poll Breakdown
                    </span>
                    <div className="flex items-center gap-2">
                      {activePoll.isAnonymous && (
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-medium flex items-center gap-1">
                          <ShieldCheck className="w-3 h-3" /> Anonymous
                        </span>
                      )}
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 capitalize font-medium">
                        {activePoll.type || 'Single'} Choice
                      </span>
                    </div>
                  </div>

                  <h4 className="text-sm lg:text-base font-bold text-slate-900 dark:text-white">
                    {activePoll.question}
                  </h4>

                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                    <span>
                      Meeting:{' '}
                      <button
                        type="button"
                        onClick={() => onSelectMeeting && onSelectMeeting(activePoll.meetingId)}
                        className="font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                      >
                        {activePoll.meetingTitle}
                      </button>
                    </span>
                    <span>•</span>
                    <span>{activePoll.totalVoters} total voters</span>
                    <span>•</span>
                    <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                      {activePoll.participationRate}% participation rate
                    </span>
                  </div>
                </div>

                {/* Options Bars */}
                <div className="space-y-3 pt-1">
                  {(activePoll.options || []).map((opt, idx) => {
                    const pct = opt.percentage || 0;
                    return (
                      <div key={opt.id || idx} className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-slate-800 dark:text-slate-200 flex items-center gap-2">
                            <span className="w-4 h-4 rounded-md bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400 text-[10px] flex items-center justify-center font-bold">
                              {String.fromCharCode(65 + idx)}
                            </span>
                            {opt.text}
                          </span>
                          <span className="font-semibold text-slate-700 dark:text-slate-300">
                            {opt.voteCount || 0} votes ({pct}%)
                          </span>
                        </div>
                        <div className="w-full h-2.5 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-gradient-to-r from-purple-500 to-indigo-600 rounded-full transition-all duration-500"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Footer security note */}
                <div className="text-[11px] text-slate-400 dark:text-slate-500 pt-2 border-t border-slate-200 dark:border-slate-800/80 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                  <span>
                    Individual voter names and emails are never tracked or exposed for anonymous polls.
                  </span>
                </div>
              </>
            ) : (
              <div className="py-8 text-center text-slate-400 text-xs">
                Select a poll from the list to view its response distribution.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default PollAnalyticsSection;
