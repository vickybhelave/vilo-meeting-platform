import React, { useState, useMemo, useEffect } from 'react';
import {
  X,
  BarChart2,
  Plus,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Eye,
  EyeOff,
  Lock,
  Vote,
  Users,
  Clock,
  Sparkles,
  Play,
  StopCircle,
  RefreshCw,
} from 'lucide-react';
import { formatTime } from '../utils/dateFormatter.js';

export const InMeetingPollsDrawer = ({
  isOpen,
  onClose,
  polls = [],
  loading = false,
  error = null,
  clearError,
  isHost = false,
  currentUserId = null,
  onCreatePoll,
  onCastVote,
  onLaunchPoll,
  onClosePoll,
  onToggleLiveResults,
  onDeletePoll,
}) => {
  const [activeTab, setActiveTab] = useState('active'); // 'active' | 'create' | 'past'
  
  // Create Poll Form State
  const [question, setQuestion] = useState('');
  const [options, setOptions] = useState(['', '']);
  const [pollType, setPollType] = useState('single'); // 'single' | 'multiple'
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [showResultsLive, setShowResultsLive] = useState(true);
  const [allowChangeVote, setAllowChangeVote] = useState(false);
  const [closingMode, setClosingMode] = useState('manual'); // 'manual' | 'duration'
  const [durationMinutes, setDurationMinutes] = useState(5); // 1, 2, 5, 10, 15, 30
  const [formError, setFormError] = useState('');
  const [submittingCreate, setSubmittingCreate] = useState(false);

  // Voting state: map of pollId => Array of selected option IDs
  const [selectedOptionsMap, setSelectedOptionsMap] = useState({});
  const [votingPollId, setVotingPollId] = useState(null);
  const [successNotice, setSuccessNotice] = useState('');

  // Segregate polls
  const activePolls = useMemo(() => polls.filter((p) => p.status === 'active'), [polls]);
  const draftPolls = useMemo(() => polls.filter((p) => p.status === 'draft'), [polls]);
  const pastPolls = useMemo(() => polls.filter((p) => p.status === 'closed'), [polls]);

  if (!isOpen) return null;

  // Option input handlers
  const handleOptionChange = (index, value) => {
    const updated = [...options];
    updated[index] = value;
    setOptions(updated);
  };

  const handleAddOption = () => {
    if (options.length < 10) {
      setOptions([...options, '']);
    }
  };

  const handleRemoveOption = (index) => {
    if (options.length > 2) {
      const updated = options.filter((_, i) => i !== index);
      setOptions(updated);
    }
  };

  // Create Poll Submission
  const handleCreateSubmit = async (statusToSet = 'active') => {
    setFormError('');
    if (!question.trim()) {
      setFormError('Please enter a poll question');
      return;
    }

    const validOptions = options.map((o) => o.trim()).filter(Boolean);
    if (validOptions.length < 2) {
      setFormError('Please provide at least 2 valid options');
      return;
    }

    try {
      setSubmittingCreate(true);
      await onCreatePoll({
        question: question.trim(),
        options: validOptions,
        type: pollType,
        isAnonymous,
        showResultsLive,
        allowChangeVote,
        closingMode,
        durationMinutes: closingMode === 'duration' ? Number(durationMinutes) : null,
        status: statusToSet,
      });

      // Reset form
      setQuestion('');
      setOptions(['', '']);
      setPollType('single');
      setIsAnonymous(false);
      setShowResultsLive(true);
      setAllowChangeVote(false);
      setClosingMode('manual');
      setDurationMinutes(5);
      setActiveTab('active');
      setSuccessNotice(statusToSet === 'active' ? 'Poll launched to participants!' : 'Poll saved as draft');
      setTimeout(() => setSuccessNotice(''), 3000);
    } catch (err) {
      setFormError(err.message || 'Failed to create poll');
    } finally {
      setSubmittingCreate(false);
    }
  };

  // Option selection for a poll
  const handleToggleOptionSelection = (poll, optionId) => {
    const currentSelected = selectedOptionsMap[poll.pollId] || (poll.userVote?.optionIds ? [...poll.userVote.optionIds] : []);

    if (poll.type === 'single') {
      setSelectedOptionsMap({
        ...selectedOptionsMap,
        [poll.pollId]: [optionId],
      });
    } else {
      let updated;
      if (currentSelected.includes(optionId)) {
        updated = currentSelected.filter((id) => id !== optionId);
      } else {
        updated = [...currentSelected, optionId];
      }
      setSelectedOptionsMap({
        ...selectedOptionsMap,
        [poll.pollId]: updated,
      });
    }
  };

  // Cast vote
  const handleVoteSubmit = async (poll) => {
    const selected = selectedOptionsMap[poll.pollId];
    if (!selected || selected.length === 0) return;

    try {
      setVotingPollId(poll.pollId);
      await onCastVote(poll.pollId, selected);
      setSuccessNotice('Your vote has been recorded!');
      setTimeout(() => setSuccessNotice(''), 3000);
    } catch (err) {
      // Handled by hook error state
    } finally {
      setVotingPollId(null);
    }
  };

  return (
    <aside className="w-full sm:w-[410px] bg-[#1e1f20] border-l border-white/10 flex flex-col h-full z-50 sm:z-40 fixed sm:relative right-0 top-0 text-white shadow-2xl animate-fadeIn pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3.5 border-b border-white/10 bg-[#1e1f20]">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-indigo-500/20 text-indigo-400 flex items-center justify-center">
            <BarChart2 className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm font-semibold tracking-wide flex items-center gap-2">
              <span>Live Polls</span>
              {activePolls.length > 0 && (
                <span className="text-[10px] bg-emerald-500/20 text-emerald-400 font-bold px-1.5 py-0.5 rounded-full border border-emerald-500/30 flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  {activePolls.length} Active
                </span>
              )}
            </h2>
            <p className="text-[11px] text-slate-400">Real-time audience voting & results</p>
          </div>
        </div>

        <button
          onClick={onClose}
          type="button"
          className="p-1.5 text-slate-400 hover:text-white rounded-full hover:bg-white/10 transition cursor-pointer"
          title="Close Polls"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Tabs */}
      <div className="flex items-center border-b border-white/10 bg-[#242526] px-3 gap-1">
        <button
          type="button"
          onClick={() => setActiveTab('active')}
          className={`px-3 py-2 text-xs font-medium border-b-2 transition cursor-pointer flex items-center gap-1.5 ${
            activeTab === 'active'
              ? 'border-indigo-400 text-indigo-300 font-semibold'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <span>Active & Drafts</span>
          {(activePolls.length > 0 || (isHost && draftPolls.length > 0)) && (
            <span className="px-1.5 py-0.2 text-[10px] bg-indigo-600/60 text-white rounded-full">
              {activePolls.length + (isHost ? draftPolls.length : 0)}
            </span>
          )}
        </button>

        {isHost && (
          <button
            type="button"
            onClick={() => setActiveTab('create')}
            className={`px-3 py-2 text-xs font-medium border-b-2 transition cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'create'
                ? 'border-indigo-400 text-indigo-300 font-semibold'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Create Poll</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => setActiveTab('past')}
          className={`px-3 py-2 text-xs font-medium border-b-2 transition cursor-pointer flex items-center gap-1.5 ${
            activeTab === 'past'
              ? 'border-indigo-400 text-indigo-300 font-semibold'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <span>Closed Polls</span>
          {pastPolls.length > 0 && (
            <span className="px-1.5 py-0.2 text-[10px] bg-slate-800 text-slate-400 rounded-full">
              {pastPolls.length}
            </span>
          )}
        </button>
      </div>

      {/* Error or Success notification banners */}
      {error && (
        <div className="m-3 p-2.5 bg-rose-500/15 border border-rose-500/30 rounded-xl flex items-center justify-between text-xs text-rose-300 animate-fadeIn">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
            <span>{error}</span>
          </div>
          {clearError && (
            <button onClick={clearError} className="text-rose-400 hover:text-rose-200">
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}

      {successNotice && (
        <div className="m-3 p-2.5 bg-emerald-500/15 border border-emerald-500/30 rounded-xl flex items-center gap-2 text-xs text-emerald-300 animate-fadeIn">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
          <span>{successNotice}</span>
        </div>
      )}

      {/* Drawer Body Content */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* TAB 1: CREATE POLL FORM */}
        {activeTab === 'create' && isHost && (
          <div className="space-y-4 animate-fadeIn">
            {formError && (
              <div className="p-2.5 bg-rose-500/15 border border-rose-500/30 rounded-xl flex items-center gap-2 text-xs text-rose-300">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            {/* Question */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-300">
                Poll Question <span className="text-rose-400">*</span>
              </label>
              <textarea
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="e.g., Which feature should we prioritize next quarter?"
                rows={2}
                maxLength={300}
                className="w-full bg-[#28292a] border border-white/10 rounded-xl p-3 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-500 transition resize-none"
              />
              <div className="text-[10px] text-right text-slate-500">{question.length}/300</div>
            </div>

            {/* Answer Options */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-300 flex items-center justify-between">
                <span>Options (2 to 10) <span className="text-rose-400">*</span></span>
                <span className="text-[10px] text-slate-400">{options.length} options</span>
              </label>

              <div className="space-y-2">
                {options.map((opt, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <span className="text-xs font-mono text-slate-500 w-4 text-right">
                      {idx + 1}.
                    </span>
                    <input
                      type="text"
                      value={opt}
                      onChange={(e) => handleOptionChange(idx, e.target.value)}
                      placeholder={`Option ${idx + 1}`}
                      maxLength={120}
                      className="flex-1 bg-[#28292a] border border-white/10 rounded-xl px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-500 transition"
                    />
                    {options.length > 2 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveOption(idx)}
                        className="p-1.5 text-slate-400 hover:text-rose-400 rounded-lg hover:bg-rose-500/10 transition cursor-pointer"
                        title="Remove option"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              {options.length < 10 && (
                <button
                  type="button"
                  onClick={handleAddOption}
                  className="w-full py-2 border border-dashed border-white/15 hover:border-indigo-500/50 rounded-xl text-xs text-indigo-300 hover:text-indigo-200 bg-indigo-500/5 hover:bg-indigo-500/10 transition flex items-center justify-center gap-1.5 cursor-pointer mt-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add another option</span>
                </button>
              )}
            </div>

            {/* Closing Control & Voting Duration */}
            <div className="space-y-2.5 pt-2 border-t border-white/10">
              <div className="text-xs font-semibold text-slate-300 flex items-center justify-between">
                <span>Closing Control</span>
                <span className="text-[10px] text-slate-400">
                  {closingMode === 'duration' ? `${durationMinutes}m duration` : 'Manual close'}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setClosingMode('manual')}
                  className={`p-2.5 rounded-xl text-left border transition cursor-pointer flex flex-col gap-1 ${
                    closingMode === 'manual'
                      ? 'border-indigo-500 bg-indigo-500/15 text-white'
                      : 'border-white/5 bg-[#28292a] text-slate-400 hover:text-slate-200 hover:border-white/10'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-semibold">
                    <StopCircle className="w-3.5 h-3.5 text-indigo-400" />
                    <span>Close Manually</span>
                  </div>
                  <span className="text-[10px] text-slate-400 leading-tight">
                    Stays open until you click "Close Poll"
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setClosingMode('duration')}
                  className={`p-2.5 rounded-xl text-left border transition cursor-pointer flex flex-col gap-1 ${
                    closingMode === 'duration'
                      ? 'border-indigo-500 bg-indigo-500/15 text-white'
                      : 'border-white/5 bg-[#28292a] text-slate-400 hover:text-slate-200 hover:border-white/10'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-semibold">
                    <Clock className="w-3.5 h-3.5 text-indigo-400" />
                    <span>Set a Duration</span>
                  </div>
                  <span className="text-[10px] text-slate-400 leading-tight">
                    Closes automatically on deadline
                  </span>
                </button>
              </div>

              {/* Duration selector pill buttons if duration mode */}
              {closingMode === 'duration' && (
                <div className="p-3 bg-[#242526] rounded-xl border border-white/10 space-y-2 animate-fadeIn">
                  <div className="text-[11px] font-medium text-slate-300 flex items-center justify-between">
                    <span>Keep voting open for:</span>
                    <span className="text-indigo-400 font-bold">{durationMinutes} minutes</span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[1, 2, 5, 10, 15, 30].map((mins) => (
                      <button
                        key={mins}
                        type="button"
                        onClick={() => setDurationMinutes(mins)}
                        className={`py-1.5 px-2 rounded-lg text-xs font-semibold transition cursor-pointer border ${
                          durationMinutes === mins
                            ? 'bg-indigo-600 border-indigo-500 text-white shadow-sm'
                            : 'bg-[#28292a] border-white/5 text-slate-300 hover:bg-[#323336]'
                        }`}
                      >
                        {mins} min{mins > 1 ? 's' : ''}
                      </button>
                    ))}
                  </div>
                  <p className="text-[10px] text-slate-400 italic">
                    Remaining time countdown will be shown to participants, and voting will close automatically when it reaches zero.
                  </p>
                </div>
              )}
            </div>

            {/* Poll Configuration Options */}
            <div className="space-y-2.5 pt-2 border-t border-white/10">
              <div className="text-xs font-semibold text-slate-300">Poll Settings</div>

              {/* Multiple Choice Toggle */}
              <label className="flex items-center justify-between p-2.5 bg-[#28292a] rounded-xl cursor-pointer hover:bg-[#303134] transition">
                <div>
                  <div className="text-xs font-medium text-white">Multiple Choice</div>
                  <div className="text-[11px] text-slate-400">Allow participants to select more than one option</div>
                </div>
                <input
                  type="checkbox"
                  checked={pollType === 'multiple'}
                  onChange={(e) => setPollType(e.target.checked ? 'multiple' : 'single')}
                  className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500 cursor-pointer accent-indigo-500"
                />
              </label>

              {/* Anonymous Voting */}
              <label className="flex items-center justify-between p-2.5 bg-[#28292a] rounded-xl cursor-pointer hover:bg-[#303134] transition">
                <div>
                  <div className="text-xs font-medium text-white">Anonymous Poll</div>
                  <div className="text-[11px] text-slate-400">Do not reveal participant identities</div>
                </div>
                <input
                  type="checkbox"
                  checked={isAnonymous}
                  onChange={(e) => setIsAnonymous(e.target.checked)}
                  className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500 cursor-pointer accent-indigo-500"
                />
              </label>

              {/* Show Live Results */}
              <label className="flex items-center justify-between p-2.5 bg-[#28292a] rounded-xl cursor-pointer hover:bg-[#303134] transition">
                <div>
                  <div className="text-xs font-medium text-white">Live Results</div>
                  <div className="text-[11px] text-slate-400">Show percentages to participants before poll closes</div>
                </div>
                <input
                  type="checkbox"
                  checked={showResultsLive}
                  onChange={(e) => setShowResultsLive(e.target.checked)}
                  className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500 cursor-pointer accent-indigo-500"
                />
              </label>

              {/* Allow Changing Votes */}
              <label className="flex items-center justify-between p-2.5 bg-[#28292a] rounded-xl cursor-pointer hover:bg-[#303134] transition">
                <div>
                  <div className="text-xs font-medium text-white">Allow Vote Changes</div>
                  <div className="text-[11px] text-slate-400">Participants can change choice while poll is open</div>
                </div>
                <input
                  type="checkbox"
                  checked={allowChangeVote}
                  onChange={(e) => setAllowChangeVote(e.target.checked)}
                  className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500 cursor-pointer accent-indigo-500"
                />
              </label>
            </div>

            {/* Action Buttons */}
            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                disabled={submittingCreate}
                onClick={() => handleCreateSubmit('draft')}
                className="flex-1 py-2.5 px-3 bg-[#28292a] hover:bg-[#333537] text-slate-300 hover:text-white rounded-xl text-xs font-medium transition cursor-pointer border border-white/5"
              >
                Save Draft
              </button>
              <button
                type="button"
                disabled={submittingCreate}
                onClick={() => handleCreateSubmit('active')}
                className="flex-1 py-2.5 px-3 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-semibold shadow-lg shadow-indigo-600/30 transition cursor-pointer flex items-center justify-center gap-1.5"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Launch Now</span>
              </button>
            </div>
          </div>
        )}

        {/* TAB 2: ACTIVE & DRAFT POLLS */}
        {activeTab === 'active' && (
          <div className="space-y-4">
            {loading && polls.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-slate-400 text-xs">
                <RefreshCw className="w-6 h-6 animate-spin text-indigo-400 mb-2" />
                <span>Loading live polls...</span>
              </div>
            ) : activePolls.length === 0 && (!isHost || draftPolls.length === 0) ? (
              <div className="flex flex-col items-center justify-center py-12 text-center text-slate-400 px-4">
                <div className="w-12 h-12 rounded-2xl bg-slate-800/80 border border-white/5 flex items-center justify-center text-slate-500 mb-3">
                  <Vote className="w-6 h-6" />
                </div>
                <div className="text-sm font-medium text-slate-300">No active polls right now</div>
                <p className="text-xs text-slate-500 mt-1 max-w-[240px]">
                  {isHost
                    ? 'Create a poll to gather feedback or ask questions from your meeting participants in real time.'
                    : 'When the meeting host launches a poll, it will appear here instantly for you to vote.'}
                </p>
                {isHost && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('create')}
                    className="mt-4 px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold rounded-xl transition cursor-pointer flex items-center gap-1.5 shadow-md shadow-indigo-600/30"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Create a Poll</span>
                  </button>
                )}
              </div>
            ) : (
              <>
                {/* Active Polls */}
                {activePolls.map((poll) => (
                  <PollCard
                    key={poll.pollId}
                    poll={poll}
                    isHost={isHost}
                    currentUserId={currentUserId}
                    selectedOptions={
                      selectedOptionsMap[poll.pollId] || (poll.userVote?.optionIds ? [...poll.userVote.optionIds] : [])
                    }
                    onToggleOption={(optId) => handleToggleOptionSelection(poll, optId)}
                    onVote={() => handleVoteSubmit(poll)}
                    isVoting={votingPollId === poll.pollId}
                    onClosePoll={() => onClosePoll(poll.pollId)}
                    onToggleLiveResults={(val) => onToggleLiveResults(poll.pollId, val)}
                    onDeletePoll={() => onDeletePoll(poll.pollId)}
                  />
                ))}

                {/* Draft Polls (Host only) */}
                {isHost && draftPolls.length > 0 && (
                  <div className="pt-2 space-y-3">
                    <div className="text-xs font-semibold text-slate-400 flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5" />
                      <span>Draft Polls ({draftPolls.length})</span>
                    </div>
                    {draftPolls.map((poll) => (
                      <PollCard
                        key={poll.pollId}
                        poll={poll}
                        isHost={isHost}
                        currentUserId={currentUserId}
                        isDraft={true}
                        onLaunchPoll={() => onLaunchPoll(poll.pollId)}
                        onDeletePoll={() => onDeletePoll(poll.pollId)}
                      />
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* TAB 3: PAST POLLS */}
        {activeTab === 'past' && (
          <div className="space-y-4">
            {pastPolls.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-center text-slate-400 px-4">
                <Clock className="w-8 h-8 text-slate-600 mb-2" />
                <div className="text-sm font-medium text-slate-400">No closed polls yet</div>
                <p className="text-xs text-slate-500 mt-1">
                  Closed polls and their final vote tallies will be archived here.
                </p>
              </div>
            ) : (
              pastPolls.map((poll) => (
                <PollCard
                  key={poll.pollId}
                  poll={poll}
                  isHost={isHost}
                  currentUserId={currentUserId}
                  isClosed={true}
                  onDeletePoll={() => onDeletePoll(poll.pollId)}
                />
              ))
            )}
          </div>
        )}
      </div>
    </aside>
  );
};

/**
 * Live Countdown Timer for Polls with Duration Configured
 */
const PollCountdown = ({ expiresAt, status }) => {
  const [secondsLeft, setSecondsLeft] = useState(() => {
    if (!expiresAt) return 0;
    return Math.max(0, Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000));
  });

  useEffect(() => {
    if (!expiresAt || status !== 'active') return;

    const tick = () => {
      const remaining = Math.max(0, Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000));
      setSecondsLeft(remaining);
    };

    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [expiresAt, status]);

  if (!expiresAt) return null;

  if (status === 'closed' || secondsLeft <= 0) {
    return (
      <span className="bg-slate-800 text-slate-400 text-[10px] font-medium px-2 py-0.5 rounded-full border border-white/5 flex items-center gap-1">
        <Clock className="w-3 h-3 text-slate-500" />
        <span>Time expired</span>
      </span>
    );
  }

  const mins = Math.floor(secondsLeft / 60);
  const secs = secondsLeft % 60;
  const formatted = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  const isUrgent = secondsLeft <= 60;

  return (
    <span
      className={`text-[10px] font-bold px-2 py-0.5 rounded-full border flex items-center gap-1 transition ${
        isUrgent
          ? 'bg-rose-500/20 text-rose-300 border-rose-500/40 animate-pulse'
          : 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30'
      }`}
      title={`Poll will automatically close at ${new Date(expiresAt).toLocaleTimeString()}`}
    >
      <Clock className={`w-3 h-3 ${isUrgent ? 'text-rose-400' : 'text-indigo-400'}`} />
      <span>{formatted} left</span>
    </span>
  );
};

/**
 * Individual Poll Card
 */
const PollCard = ({
  poll,
  isHost = false,
  currentUserId = null,
  isDraft = false,
  isClosed = false,
  selectedOptions = [],
  onToggleOption,
  onVote,
  isVoting = false,
  onLaunchPoll,
  onClosePoll,
  onToggleLiveResults,
  onDeletePoll,
}) => {
  const hasVoted = Boolean(poll.hasVoted);
  const allowChangeVote = Boolean(poll.allowChangeVote);
  const canVote = poll.status === 'active' && (!hasVoted || allowChangeVote);
  const showResults = Boolean(poll.canViewResults || poll.status === 'closed' || isHost);

  const isCreator = Boolean(currentUserId && poll.createdBy?.userId === currentUserId);
  const canManage = isHost || isCreator;

  const selectedSet = new Set(selectedOptions);

  return (
    <div className="bg-[#28292a] border border-white/10 rounded-2xl p-4 space-y-3.5 shadow-lg transition hover:border-white/15">
      {/* Header Badges */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
          {poll.status === 'active' && (
            <span className="bg-emerald-500/15 text-emerald-400 font-bold px-2 py-0.5 rounded-full border border-emerald-500/30 flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              Poll is open
            </span>
          )}
          {poll.status === 'draft' && (
            <span className="bg-amber-500/15 text-amber-300 font-bold px-2 py-0.5 rounded-full border border-amber-500/30">
              Draft
            </span>
          )}
          {poll.status === 'closed' && (
            <span className="bg-slate-700/60 text-slate-300 font-medium px-2 py-0.5 rounded-full border border-white/5 flex items-center gap-1">
              <Lock className="w-3 h-3 text-slate-400" />
              Poll is closed
            </span>
          )}

          {/* Countdown timer only when duration is configured */}
          {poll.closingMode === 'duration' && poll.expiresAt && (
            <PollCountdown expiresAt={poll.expiresAt} status={poll.status} />
          )}

          <span className="bg-white/5 text-slate-300 px-2 py-0.5 rounded-full border border-white/5">
            {poll.type === 'multiple' ? 'Multiple choice' : 'Single choice'}
          </span>

          {poll.isAnonymous && (
            <span className="bg-purple-500/15 text-purple-300 px-2 py-0.5 rounded-full border border-purple-500/30">
              Anonymous
            </span>
          )}

          {hasVoted && (
            <span className="bg-indigo-500/20 text-indigo-300 font-semibold px-2 py-0.5 rounded-full border border-indigo-500/30 flex items-center gap-1">
              <CheckCircle2 className="w-3 h-3 text-indigo-400" />
              Voted
            </span>
          )}
        </div>

        {/* Host / Creator Quick Actions */}
        {canManage && (
          <div className="flex items-center gap-1">
            {poll.status === 'active' && onToggleLiveResults && (
              <button
                type="button"
                onClick={() => onToggleLiveResults(!poll.showResultsLive)}
                className="p-1 text-slate-400 hover:text-white rounded hover:bg-white/10 transition cursor-pointer"
                title={poll.showResultsLive ? 'Hide results from participants' : 'Show live results to participants'}
              >
                {poll.showResultsLive ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5 text-amber-400" />}
              </button>
            )}

            {poll.status === 'active' && onClosePoll && (
              <button
                type="button"
                onClick={onClosePoll}
                className="px-2 py-0.5 bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 rounded-lg text-[10px] font-semibold flex items-center gap-1 transition cursor-pointer"
                title="Close poll now"
              >
                <StopCircle className="w-3.5 h-3.5 text-amber-400" />
                <span>Close Poll</span>
              </button>
            )}

            {poll.status === 'draft' && onLaunchPoll && (
              <button
                type="button"
                onClick={onLaunchPoll}
                className="px-2 py-0.5 bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 rounded-lg text-[10px] font-semibold flex items-center gap-1 transition cursor-pointer"
                title="Launch poll"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Launch</span>
              </button>
            )}

            {onDeletePoll && (
              <button
                type="button"
                onClick={onDeletePoll}
                className="p-1 text-slate-400 hover:text-rose-400 rounded hover:bg-rose-500/10 transition cursor-pointer"
                title="Delete poll"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Question */}
      <h3 className="text-sm font-semibold text-white leading-snug">
        {poll.question}
      </h3>

      {/* Options List */}
      <div className="space-y-2">
        {poll.options.map((opt) => {
          const isSelected = selectedSet.has(opt.id);
          const userVotedThis = poll.userVote?.optionIds?.includes(opt.id);
          const pct = opt.percentage || 0;

          return (
            <div
              key={opt.id}
              onClick={() => {
                if (canVote && onToggleOption) {
                  onToggleOption(opt.id);
                }
              }}
              className={`relative overflow-hidden rounded-xl p-3 border transition ${
                canVote ? 'cursor-pointer' : ''
              } ${
                isSelected
                  ? 'border-indigo-500 bg-indigo-500/10'
                  : 'border-white/5 bg-[#1e1f20] hover:border-white/15'
              }`}
            >
              {/* Animated Progress Bar fill behind text */}
              {showResults && (
                <div
                  className="absolute left-0 top-0 bottom-0 bg-indigo-600/25 transition-all duration-700 ease-out"
                  style={{ width: `${pct}%` }}
                />
              )}

              <div className="relative flex items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2.5 flex-1 min-w-0">
                  {/* Radio / Checkbox Indicator when voting allowed */}
                  {canVote && (
                    <div
                      className={`w-4 h-4 rounded-full flex items-center justify-center border transition shrink-0 ${
                        poll.type === 'multiple' ? 'rounded-md' : 'rounded-full'
                      } ${
                        isSelected
                          ? 'border-indigo-500 bg-indigo-500 text-white'
                          : 'border-slate-500 bg-transparent'
                      }`}
                    >
                      {isSelected && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                    </div>
                  )}

                  <span className={`break-words ${userVotedThis ? 'font-bold text-indigo-300' : 'text-slate-200'}`}>
                    {opt.text}
                  </span>

                  {userVotedThis && (
                    <span className="text-[10px] bg-indigo-500/30 text-indigo-200 font-semibold px-1.5 py-0.2 rounded shrink-0">
                      Your vote
                    </span>
                  )}
                </div>

                {/* Percentage & Vote Count (when results visible) */}
                {showResults ? (
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-slate-400 text-[11px] font-mono">
                      {opt.voteCount} {opt.voteCount === 1 ? 'vote' : 'votes'}
                    </span>
                    <span className="font-semibold text-white text-xs w-9 text-right font-mono">
                      {pct}%
                    </span>
                  </div>
                ) : (
                  <span className="text-[10px] text-slate-500 italic">Results hidden</span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Voting Submission Footer */}
      {canVote && onVote ? (
        <div className="pt-1 flex items-center justify-between">
          <div className="text-[11px] text-slate-400">
            {poll.type === 'multiple' ? 'Select all that apply' : 'Select one option'}
          </div>

          <button
            type="button"
            disabled={selectedOptions.length === 0 || isVoting}
            onClick={onVote}
            className="px-4 py-1.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-semibold rounded-xl transition cursor-pointer shadow-md"
          >
            {isVoting ? 'Submitting...' : hasVoted ? 'Update Vote' : 'Submit Vote'}
          </button>
        </div>
      ) : poll.status === 'active' && hasVoted && !allowChangeVote ? (
        <div className="pt-1 flex items-center justify-between text-[11px] text-emerald-400 font-medium bg-emerald-500/10 border border-emerald-500/20 rounded-xl px-3 py-1.5">
          <div className="flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            <span>Your vote is recorded. Poll remains open for other participants.</span>
          </div>
        </div>
      ) : poll.status === 'closed' ? (
        <div className="pt-1 text-[11px] text-slate-400 flex items-center gap-1.5 bg-slate-800/50 border border-white/5 rounded-xl px-3 py-1.5">
          <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
          <span>Voting for this poll has ended. Final results shown above.</span>
        </div>
      ) : null}

      {/* Metadata & Total stats footer */}
      <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1 border-t border-white/5">
        <div className="flex items-center gap-1.5">
          <Users className="w-3.5 h-3.5 text-slate-500" />
          <span>
            {poll.totalVoters || 0} {poll.totalVoters === 1 ? 'participant voted' : 'participants voted'}
          </span>
        </div>

        <div className="text-[10px] text-slate-500">
          {poll.createdBy?.name ? `By ${poll.createdBy.name}` : ''}
        </div>
      </div>
    </div>
  );
};

export default InMeetingPollsDrawer;
