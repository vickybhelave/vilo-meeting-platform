import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import {
  Sparkles,
  FileText,
  CheckCircle2,
  Circle,
  Clock,
  Users,
  Share2,
  Copy,
  Download,
  ListTodo,
  BarChart3,
  Search,
  Play,
  Pause,
  ArrowLeft,
  Calendar,
  ShieldCheck,
  ChevronRight,
  ExternalLink,
  RefreshCw,
  Send,
  X,
  Volume2,
  Video,
  Check,
  Filter,
  Flame,
  Award,
  AlertCircle,
  UserCheck,
  HelpCircle,
  MessageSquare,
} from 'lucide-react';
import { meetingService } from '../services/meetingService.js';
import { useAuth } from '../hooks/useAuth.js';
import UserAvatar from '../components/UserAvatar.jsx';
import { getSocket } from '../services/socket.js';

export const MeetingSummaryPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [meeting, setMeeting] = useState(null);
  const [aiSummary, setAiSummary] = useState(null);
  const [transcripts, setTranscripts] = useState([]);
  const [recordings, setRecordings] = useState([]);

  // Active Tab: 'summary' | 'transcript' | 'highlights' | 'actions' | 'insights'
  const [activeTab, setActiveTab] = useState('summary');

  // Search & Filters
  const [transcriptSearch, setTranscriptSearch] = useState('');
  const [actionStatusFilter, setActionStatusFilter] = useState('all');
  const [actionAssigneeFilter, setActionAssigneeFilter] = useState('all');

  // Playback & Sync State
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [activeSegmentId, setActiveSegmentId] = useState(null);
  const mediaRef = useRef(null);

  // Sharing Modal
  const [shareOpen, setShareOpen] = useState(false);
  const [shareRecipients, setShareRecipients] = useState('');
  const [shareNote, setShareNote] = useState('');
  const [shareSending, setShareSending] = useState(false);
  const [shareSuccess, setShareSuccess] = useState(false);

  // Copy feedback
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [isRegenerating, setIsRegenerating] = useState(false);

  // Load Meeting Summary Data
  const loadSummaryData = async () => {
    try {
      setLoading(true);
      setError('');
      const res = await meetingService.getMeetingSummary(id);
      const data = res?.data || res;
      if (res?.success || data?.meeting || data?.aiSummary) {
        setMeeting(data.meeting || null);
        setAiSummary(data.aiSummary || null);
        setTranscripts(data.transcripts || []);
        setRecordings(data.recordings || []);
      } else {
        setError(res?.message || data?.message || 'Failed to load meeting summary');
      }
    } catch (err) {
      console.error('Error loading meeting summary:', err);
      setError(err.response?.data?.message || err.message || 'Unable to retrieve meeting summary.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (id) {
      loadSummaryData();
    }
  }, [id]);

  // Real-time socket & polling synchronization for summary generation progress
  useEffect(() => {
    const socket = getSocket();
    if (!socket || !id) return;

    const handleProgress = (prog) => {
      setAiSummary((prev) => ({
        ...prev,
        status: 'processing',
        progress: prog.progress !== undefined ? prog.progress : prev?.progress,
        currentStage: prog.stage || prev?.currentStage,
        completedBatches: prog['aiSummary.completedBatches'] || prev?.completedBatches,
        totalBatches: prog['aiSummary.totalBatches'] || prev?.totalBatches,
      }));
    };

    const handleReady = ({ summary }) => {
      if (summary) {
        setAiSummary(summary);
      }
    };

    socket.on('meeting:summary-progress', handleProgress);
    socket.on('meeting:summary-ready', handleReady);

    return () => {
      socket.off('meeting:summary-progress', handleProgress);
      socket.off('meeting:summary-ready', handleReady);
    };
  }, [id]);

  // Polling fallback while summary is actively processing in the background
  useEffect(() => {
    let pollInterval = null;
    if (aiSummary?.status === 'processing' || isRegenerating) {
      pollInterval = setInterval(async () => {
        try {
          const res = await meetingService.getMeetingSummary(id);
          const data = res?.data || res;
          if (data?.aiSummary) {
            setAiSummary(data.aiSummary);
            if (data.aiSummary.status !== 'processing') {
              setIsRegenerating(false);
              clearInterval(pollInterval);
            }
          }
        } catch (_) {}
      }, 3000);
    }
    return () => {
      if (pollInterval) clearInterval(pollInterval);
    };
  }, [id, aiSummary?.status, isRegenerating]);

  // Audio/Playback progress tracker
  useEffect(() => {
    let interval = null;
    if (isPlaying) {
      interval = setInterval(() => {
        setCurrentTime((prev) => {
          const next = prev + 1;
          // Match active transcript segment
          const matching = transcripts.find((t) => {
            const offset = t.offsetSeconds || 0;
            return next >= offset && next <= offset + 15;
          });
          if (matching) setActiveSegmentId(matching.id);
          return next;
        });
      }, 1000);
    } else {
      clearInterval(interval);
    }
    return () => clearInterval(interval);
  }, [isPlaying, transcripts]);

  // Seek audio/timeline to offset
  const handleSeek = (offsetSeconds, segmentId = null) => {
    const sec = Math.max(0, Number(offsetSeconds) || 0);
    setCurrentTime(sec);
    if (segmentId) setActiveSegmentId(segmentId);
    if (mediaRef.current) {
      mediaRef.current.currentTime = sec;
      if (!isPlaying) {
        mediaRef.current.play().catch(() => {});
        setIsPlaying(true);
      }
    } else {
      setIsPlaying(true);
    }
  };

  // Toggle Action Item Status
  const handleToggleActionItem = async (itemId, currentStatus) => {
    const newStatus = currentStatus === 'completed' ? 'pending' : 'completed';
    // Optimistic UI update
    setAiSummary((prev) => {
      if (!prev) return prev;
      const updatedActions = (prev.actionItems || []).map((item) =>
        item.id === itemId
          ? { ...item, status: newStatus, completedAt: newStatus === 'completed' ? new Date() : null }
          : item
      );
      return { ...prev, actionItems: updatedActions };
    });

    try {
      await meetingService.updateActionItemStatus(id, itemId, newStatus);
    } catch (err) {
      console.error('Failed to update action item status:', err);
      // Revert on failure
      loadSummaryData();
    }
  };

  // Re-generate AI Summary
  const handleRegenerateSummary = async () => {
    try {
      setIsRegenerating(true);
      const res = await meetingService.generateAiSummary(id, {
        transcripts,
        durationMinutes: meeting?.durationMinutes || 30,
      });
      if (res?.success) {
        setAiSummary(res.data?.aiSummary || res.data);
      }
    } catch (err) {
      console.error('Failed to re-generate AI summary:', err);
    } finally {
      setIsRegenerating(false);
    }
  };

  // Copy Formatted Summary
  const handleCopySummary = () => {
    if (!aiSummary) return;
    const cleanTitle = meeting?.title || 'Meeting Summary';
    const overview = aiSummary.overview || aiSummary.summary || '';
    const decisions = (aiSummary.decisions || []).map((d) => `• ${d}`).join('\n');
    const actions = (aiSummary.actionItems || [])
      .map((a) => `• [${a.status.toUpperCase()}] ${a.title} (Assigned: ${a.assignee}, Deadline: ${a.deadline})`)
      .join('\n');

    const formattedText = `# ${cleanTitle} - AI Meeting Summary\n\n## Overview\n${overview}\n\n## Key Decisions\n${decisions || 'None recorded'}\n\n## Action Items\n${actions || 'None recorded'}\n\nGenerated with Vilo AI`;

    navigator.clipboard.writeText(formattedText);
    setCopiedSummary(true);
    setTimeout(() => setCopiedSummary(false), 2200);
  };

  // Copy Share Link
  const handleCopyShareLink = () => {
    navigator.clipboard.writeText(window.location.href);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2200);
  };

  // Send Summary Email
  const handleSendSummaryEmail = async (e) => {
    e.preventDefault();
    setShareSending(true);
    setShareSuccess(false);

    try {
      const recipientList = shareRecipients
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      await meetingService.shareMeetingSummary(id, {
        recipients: recipientList,
        note: shareNote,
      });

      setShareSuccess(true);
      setTimeout(() => {
        setShareOpen(false);
        setShareSuccess(false);
        setShareRecipients('');
        setShareNote('');
      }, 1800);
    } catch (err) {
      console.error('Failed to share summary:', err);
      alert('Failed to send summary email: ' + (err.response?.data?.message || err.message));
    } finally {
      setShareSending(false);
    }
  };

  // Filtered Transcripts
  const filteredTranscripts = useMemo(() => {
    if (!transcriptSearch.trim()) return transcripts;
    const query = transcriptSearch.toLowerCase();
    return transcripts.filter(
      (t) =>
        (t.speaker && t.speaker.toLowerCase().includes(query)) ||
        (t.text && t.text.toLowerCase().includes(query))
    );
  }, [transcripts, transcriptSearch]);

  // Filtered Action Items
  const filteredActionItems = useMemo(() => {
    const items = aiSummary?.actionItems || [];
    return items.filter((item) => {
      const matchStatus = actionStatusFilter === 'all' || item.status === actionStatusFilter;
      const matchAssignee = actionAssigneeFilter === 'all' || item.assignee === actionAssigneeFilter;
      return matchStatus && matchAssignee;
    });
  }, [aiSummary?.actionItems, actionStatusFilter, actionAssigneeFilter]);

  // Unique Action Assignees
  const uniqueAssignees = useMemo(() => {
    const items = aiSummary?.actionItems || [];
    const set = new Set();
    items.forEach((i) => {
      if (i.assignee) set.add(i.assignee);
    });
    return Array.from(set);
  }, [aiSummary?.actionItems]);

  // Completed Actions Count
  const completedActionsCount = useMemo(() => {
    return (aiSummary?.actionItems || []).filter((a) => a.status === 'completed').length;
  }, [aiSummary?.actionItems]);

  // Formatted Time Helper
  const formatSeconds = (sec) => {
    const s = Math.max(0, Math.floor(sec || 0));
    const mins = Math.floor(s / 60);
    const secs = s % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  // Trigger Native PDF Print
  const handleDownloadPdf = () => {
    window.print();
  };

  // Loading Skeleton
  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 p-4 sm:p-8 animate-fadeIn">
        <div className="max-w-6xl mx-auto space-y-6">
          <div className="h-8 w-48 bg-slate-200 dark:bg-slate-800 rounded-lg animate-pulse" />
          <div className="h-28 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 animate-pulse" />
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="h-80 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 animate-pulse" />
            <div className="lg:col-span-2 h-80 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 animate-pulse" />
          </div>
        </div>
      </div>
    );
  }

  // Error State
  if (error || !meeting) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-8 text-center shadow-lg">
          <div className="w-14 h-14 rounded-2xl bg-rose-50 dark:bg-rose-950/40 text-rose-500 flex items-center justify-center mx-auto mb-4 border border-rose-200 dark:border-rose-900">
            <AlertCircle className="w-7 h-7" />
          </div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-2">Summary Unavailable</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mb-6 leading-relaxed">
            {error || 'Unable to locate meeting summary. Please ensure the meeting exists and transcription was recorded.'}
          </p>
          <div className="flex items-center justify-center gap-3">
            <button
              onClick={() => navigate('/history')}
              className="px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition"
            >
              Back to History
            </button>
            <button
              onClick={loadSummaryData}
              className="px-5 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold transition shadow-md shadow-purple-600/20"
            >
              Retry Loading
            </button>
          </div>
        </div>
      </div>
    );
  }

  const durationMin = meeting.durationMinutes || (aiSummary?.insights?.durationMinutes) || 30;
  const participantCount = meeting.participants?.length || (aiSummary?.insights?.totalParticipants) || 1;
  const totalActions = aiSummary?.actionItems?.length || 0;
  const totalDiscussionPoints = aiSummary?.keyPoints?.length || 0;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 pb-16 selection:bg-purple-500 selection:text-white">
      {/* Top Breadcrumb & Action Bar */}
      <header className="sticky top-0 z-30 bg-white/80 dark:bg-slate-900/80 backdrop-blur-md border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => navigate(-1)}
              className="p-2 rounded-xl text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              title="Go back"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-purple-600 dark:text-purple-400">
                  AI Meeting Intelligence
                </span>
                <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-50 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400 border border-purple-200 dark:border-purple-800">
                  <Sparkles className="w-3 h-3" />
                  Gemini Powered
                </span>
              </div>
              <h1 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate">
                {meeting.title || 'Untitled Meeting'}
              </h1>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopySummary}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition"
              title="Copy Summary Markdown"
            >
              {copiedSummary ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
              <span className="hidden sm:inline">{copiedSummary ? 'Copied' : 'Copy'}</span>
            </button>

            <button
              type="button"
              onClick={() => setShareOpen(true)}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition"
              title="Share Summary"
            >
              <Share2 className="w-4 h-4" />
              <span className="hidden sm:inline">Share</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadPdf}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white shadow-md shadow-purple-600/20 transition"
              title="Export as PDF"
            >
              <Download className="w-4 h-4" />
              <span className="hidden sm:inline">Download PDF</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-6">
        {/* Meeting Overview Info Card */}
        <section className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-xs relative overflow-hidden">
          <div className="absolute top-0 right-0 w-96 h-96 bg-purple-500/5 rounded-full blur-3xl pointer-events-none" />
          
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 relative">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-1 rounded-lg text-xs font-bold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-900/60">
                  Completed Meeting
                </span>
                <span className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                  Code: {meeting.meetingCode || meeting.meetingId}
                </span>
                <span className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-purple-50 dark:bg-purple-950/30 text-purple-600 dark:text-purple-400 border border-purple-200/50 dark:border-purple-900/40">
                  {transcripts.length} Speech Segments
                </span>
              </div>

              <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
                {meeting.title}
              </h2>

              <div className="flex flex-wrap items-center gap-y-2 gap-x-5 text-xs text-slate-500 dark:text-slate-400">
                <div className="flex items-center gap-1.5">
                  <Calendar className="w-4 h-4 text-purple-500" />
                  <span>
                    {meeting.scheduledDate
                      ? new Date(meeting.scheduledDate).toLocaleDateString('en-US', {
                          weekday: 'short',
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                        })
                      : 'Recent Meeting'}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-purple-500" />
                  <span>{durationMin} minutes</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-purple-500" />
                  <span>{participantCount} participants</span>
                </div>
              </div>
            </div>

            {/* Quick Stat Pill Widgets */}
            <div className="flex items-center gap-3">
              <div className="flex-1 sm:flex-none p-3.5 rounded-2xl bg-purple-50/60 dark:bg-purple-950/20 border border-purple-100 dark:border-purple-900/40 text-center min-w-[100px]">
                <span className="block text-xl font-black text-purple-600 dark:text-purple-400">
                  {totalDiscussionPoints}
                </span>
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Key Points</span>
              </div>

              <div className="flex-1 sm:flex-none p-3.5 rounded-2xl bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-100 dark:border-emerald-900/40 text-center min-w-[100px]">
                <span className="block text-xl font-black text-emerald-600 dark:text-emerald-400">
                  {completedActionsCount}/{totalActions}
                </span>
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Tasks Done</span>
              </div>

              <div className="flex-1 sm:flex-none p-3.5 rounded-2xl bg-indigo-50/60 dark:bg-indigo-950/20 border border-indigo-100 dark:border-indigo-900/40 text-center min-w-[100px]">
                <span className="block text-xl font-black text-indigo-600 dark:text-indigo-400">
                  {aiSummary?.insights?.engagementScore || 88}%
                </span>
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Engagement</span>
              </div>
            </div>
          </div>
        </section>

        {/* 5 Tab Navigation Bar (Horizontally scrollable on mobile) */}
        <div className="border-b border-slate-200 dark:border-slate-800">
          <nav className="flex items-center gap-2 overflow-x-auto no-scrollbar py-1">
            {[
              { id: 'summary', label: 'Summary', icon: Sparkles, count: null },
              { id: 'transcript', label: 'Transcript', icon: FileText, count: transcripts.length },
              { id: 'highlights', label: 'Highlights', icon: Flame, count: aiSummary?.highlights?.length },
              { id: 'actions', label: 'Action Items', icon: ListTodo, count: totalActions },
              { id: 'insights', label: 'Insights', icon: BarChart3, count: null },
            ].map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center gap-2 px-4 py-3 rounded-2xl text-xs sm:text-sm font-bold whitespace-nowrap transition cursor-pointer ${
                    isActive
                      ? 'bg-purple-600 text-white shadow-md shadow-purple-600/20'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{tab.label}</span>
                  {tab.count !== null && (
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                        isActive
                          ? 'bg-white/20 text-white'
                          : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {tab.count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* TAB 1: SUMMARY */}
        {activeTab === 'summary' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 animate-fadeIn">
            {/* Left 2 Cols: Executive Overview, Key Points, Decisions */}
            <div className="lg:col-span-2 space-y-6">
              {/* Live Full-Duration Summary Generation Progress Bar */}
              {(aiSummary?.status === 'processing' || isRegenerating) && (
                <div className="p-5 rounded-3xl bg-indigo-50/80 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <RefreshCw className="w-4 h-4 text-indigo-600 dark:text-indigo-400 animate-spin" />
                      <span className="font-bold text-slate-900 dark:text-white text-sm">
                        Generating Complete Full-Duration Meeting Summary
                      </span>
                    </div>
                    <span className="font-bold text-indigo-600 dark:text-indigo-400 text-xs">
                      {aiSummary?.progress || 25}%
                    </span>
                  </div>

                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    {aiSummary?.currentStage || 'Partitioning meeting into chronological discussion sections...'}
                  </p>

                  <div className="w-full bg-indigo-100 dark:bg-indigo-900/60 rounded-full h-2.5 overflow-hidden">
                    <div
                      className="bg-indigo-600 h-2.5 rounded-full transition-all duration-500 ease-out"
                      style={{ width: `${Math.max(8, aiSummary?.progress || 15)}%` }}
                    />
                  </div>

                  {aiSummary?.totalBatches > 1 && (
                    <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 pt-1">
                      <span>Section {aiSummary?.completedBatches || 0} of {aiSummary?.totalBatches} processed</span>
                      <span>Hierarchical Map-Reduce Batching Active</span>
                    </div>
                  )}
                </div>
              )}

              {/* Completeness & Honest Status Banner */}
              {aiSummary && aiSummary.status !== 'processing' && (
                <div
                  className={`p-4 rounded-2xl border text-xs flex items-center justify-between ${
                    aiSummary.status === 'partially_completed' || (aiSummary.completenessScore && aiSummary.completenessScore < 98)
                      ? 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-200/80 dark:border-amber-800/50 text-amber-900 dark:text-amber-200'
                      : 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200/80 dark:border-emerald-800/50 text-emerald-900 dark:text-emerald-200'
                  }`}
                >
                  <div className="flex items-center gap-2 font-semibold">
                    {aiSummary.status === 'partially_completed' || (aiSummary.completenessScore && aiSummary.completenessScore < 98) ? (
                      <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    )}
                    <span>
                      {aiSummary.status === 'partially_completed'
                        ? `Partially Completed Summary (${aiSummary.completenessScore || 90}% Audio Covered)`
                        : `Complete Full-Duration Summary (100% Transcript Covered)`}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    {aiSummary.isHeuristicFallback && (
                      <span className="px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-300 text-[10px] font-bold uppercase tracking-wide">
                        Heuristic NLP Fallback
                      </span>
                    )}
                    <span className="text-[11px] opacity-80">
                      {aiSummary.totalBatches ? `${aiSummary.totalBatches} discussion section(s) synthesized` : `${transcripts.length} dialogue turns analyzed`}
                    </span>
                  </div>
                </div>
              )}

              {/* Executive Overview Card */}
              <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 shadow-xs space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-purple-100 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400 flex items-center justify-center font-bold">
                      <Sparkles className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-slate-900 dark:text-white">
                        {aiSummary?.isHeuristicFallback ? 'Heuristic Executive Overview' : 'AI Executive Overview'}
                      </h3>
                      <p className="text-xs text-slate-400">
                        {aiSummary?.isHeuristicFallback
                          ? 'Synthesized via rule-based NLP fallback engine (AI quota exhausted or offline)'
                          : 'Synthesized from real conversation transcript'}
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={handleRegenerateSummary}
                    disabled={isRegenerating}
                    className="p-2 rounded-xl text-slate-400 hover:text-purple-600 dark:hover:text-purple-400 hover:bg-purple-50 dark:hover:bg-purple-950/30 transition cursor-pointer"
                    title="Regenerate Full Summary"
                  >
                    <RefreshCw className={`w-4 h-4 ${isRegenerating ? 'animate-spin' : ''}`} />
                  </button>
                </div>

                <div className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed space-y-3 font-normal">
                  <p>{aiSummary?.overview || aiSummary?.summary || 'No overview summary available.'}</p>
                </div>

                {/* Discussion Topics Pills */}
                {aiSummary?.discussionTopics?.length > 0 && (
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800/80">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block mb-2">
                      Main Discussion Topics
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {aiSummary.discussionTopics.map((topic, idx) => (
                        <span
                          key={idx}
                          className="px-3 py-1 rounded-xl text-xs font-semibold bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 border border-purple-200/60 dark:border-purple-800/50"
                        >
                          #{topic}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Complete Discussion Summary Timeline (Map-Reduce Section Breakdown) */}
              {aiSummary?.discussionTimeline?.length > 0 && (
                <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 shadow-xs space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-xl bg-indigo-100 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-bold">
                        <Calendar className="w-4 h-4" />
                      </div>
                      <div>
                        <h3 className="text-base font-bold text-slate-900 dark:text-white">
                          Complete Discussion Summary & Timeline
                        </h3>
                        <p className="text-xs text-slate-400">Chronological section-by-section breakdown across the entire meeting</p>
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 text-xs font-bold">
                      {aiSummary.discussionTimeline.length} Sections
                    </span>
                  </div>

                  <div className="space-y-4 pt-2">
                    {aiSummary.discussionTimeline.map((phase, idx) => (
                      <div
                        key={idx}
                        className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-800 space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <span className="px-2.5 py-0.5 rounded-lg bg-indigo-100 dark:bg-indigo-900/60 text-indigo-800 dark:text-indigo-300 font-mono text-[11px] font-bold">
                            {phase.timeRange}
                          </span>
                          <h4 className="text-xs font-bold text-slate-900 dark:text-white flex-1 truncate">
                            {phase.phaseTitle}
                          </h4>
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                          {phase.summary}
                        </p>
                        {phase.keyTopics?.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {phase.keyTopics.map((topic, tIdx) => (
                              <span
                                key={tIdx}
                                className="px-2 py-0.5 rounded-md text-[10px] font-medium bg-slate-200/60 dark:bg-slate-700/60 text-slate-700 dark:text-slate-300"
                              >
                                #{topic}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Key Discussion Points Card */}
              <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 shadow-xs space-y-4">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-blue-100 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center font-bold">
                    <FileText className="w-4 h-4" />
                  </div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    Important Discussion Points
                  </h3>
                </div>

                {aiSummary?.keyPoints?.length > 0 ? (
                  <ul className="space-y-2.5">
                    {aiSummary.keyPoints.map((point, idx) => (
                      <li key={idx} className="flex items-start gap-3 text-sm text-slate-700 dark:text-slate-300">
                        <CheckCircle2 className="w-4 h-4 text-blue-500 shrink-0 mt-0.5" />
                        <span>{point}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-slate-400">No key points flagged in this meeting.</p>
                )}
              </div>

              {/* Important Decisions Card */}
              <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 shadow-xs space-y-4">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-bold">
                    <ShieldCheck className="w-4 h-4" />
                  </div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    Decisions & Consensus
                  </h3>
                </div>

                {aiSummary?.decisions?.length > 0 ? (
                  <div className="space-y-2.5">
                    {aiSummary.decisions.map((dec, idx) => (
                      <div
                        key={idx}
                        className="p-3.5 rounded-2xl bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-100 dark:border-emerald-900/40 text-sm text-emerald-900 dark:text-emerald-200 font-medium flex items-start gap-3"
                      >
                        <Award className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                        <span>{dec}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-400">No explicit decisions recorded.</p>
                )}
              </div>

              {/* Questions & Answers Card */}
              {((aiSummary?.qaItems && aiSummary.qaItems.length > 0) || (aiSummary?.questions && aiSummary.questions.length > 0)) && (
                <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 shadow-xs space-y-4">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center font-bold">
                      <HelpCircle className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-slate-900 dark:text-white">
                        Questions & Answers
                      </h3>
                      <p className="text-xs text-slate-400">Questions raised during dialogue and their resolved consensus</p>
                    </div>
                  </div>

                  <div className="space-y-3">
                    {aiSummary?.qaItems?.length > 0 ? (
                      aiSummary.qaItems.map((qa, idx) => (
                        <div
                          key={idx}
                          className="p-3.5 rounded-2xl bg-amber-50/40 dark:bg-amber-950/20 border border-amber-200/60 dark:border-amber-900/40 space-y-2 text-xs"
                        >
                          <div className="flex items-start gap-2 font-semibold text-slate-900 dark:text-slate-100">
                            <span className="text-amber-600 font-bold shrink-0">Q:</span>
                            <p className="flex-1">{qa.question}</p>
                            {qa.askedBy && (
                              <span className="text-[10px] text-slate-400 font-normal shrink-0">
                                {qa.askedBy} {qa.timestamp ? `(${qa.timestamp})` : ''}
                              </span>
                            )}
                          </div>
                          {qa.answer && (
                            <div className="flex items-start gap-2 text-slate-700 dark:text-slate-300 pl-4 border-l-2 border-amber-300 dark:border-amber-700">
                              <span className="text-emerald-600 dark:text-emerald-400 font-bold shrink-0">A:</span>
                              <p className="flex-1">{qa.answer}</p>
                            </div>
                          )}
                        </div>
                      ))
                    ) : (
                      <ul className="space-y-2.5">
                        {aiSummary.questions.map((q, idx) => (
                          <li key={idx} className="flex items-start gap-3 text-sm text-slate-700 dark:text-slate-300">
                            <span className="text-amber-500 font-bold shrink-0 mt-0.5">•</span>
                            <span>{q}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              )}

              {/* Participant Key Contributions Card */}
              {(aiSummary?.participantContributions?.length > 0 || aiSummary?.insights?.speakers?.length > 0) && (
                <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 shadow-xs space-y-4">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-purple-100 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400 flex items-center justify-center font-bold">
                      <Users className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-slate-900 dark:text-white">
                        Participant Contributions
                      </h3>
                      <p className="text-xs text-slate-400">Speaker identification and core contributions across discussion phases</p>
                    </div>
                  </div>

                  <div className="space-y-3">
                    {(aiSummary.participantContributions || aiSummary.insights.speakers).map((sp, idx) => (
                      <div
                        key={idx}
                        className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-800 space-y-2.5"
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2.5">
                            <UserAvatar user={{ name: sp.name }} className="w-7 h-7 text-xs font-bold" />
                            <span className="text-xs font-bold text-slate-900 dark:text-white">{sp.name}</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="text-[11px] text-slate-400">
                              {sp.speakingTimeFormatted || formatSeconds(sp.durationSec)}
                            </span>
                            <span className="px-2 py-0.5 rounded-lg bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 text-[10px] font-bold">
                              {sp.percentage}%
                            </span>
                          </div>
                        </div>

                        {sp.keyContributions?.length > 0 && (
                          <ul className="space-y-1 pl-2 border-l-2 border-purple-200 dark:border-purple-800">
                            {sp.keyContributions.map((item, cIdx) => (
                              <li key={cIdx} className="text-xs text-slate-600 dark:text-slate-300">
                                • {item}
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Right Col: Next Steps & Immediate Action Items Preview */}
            <div className="space-y-6">
              {/* Next Steps Card */}
              <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 shadow-xs space-y-4">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center font-bold">
                    <Clock className="w-4 h-4" />
                  </div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">Next Steps</h3>
                </div>

                {aiSummary?.nextSteps?.length > 0 ? (
                  <div className="space-y-3">
                    {aiSummary.nextSteps.map((step, idx) => (
                      <div key={idx} className="flex items-start gap-3">
                        <span className="w-5 h-5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                          {idx + 1}
                        </span>
                        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed font-medium">
                          {step}
                        </p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-400">Follow up on designated action items.</p>
                )}
              </div>

              {/* Action Items Quick Peek */}
              <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 shadow-xs space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-purple-100 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400 flex items-center justify-center font-bold">
                      <ListTodo className="w-4 h-4" />
                    </div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">Tasks</h3>
                  </div>
                  <button
                    onClick={() => setActiveTab('actions')}
                    className="text-xs font-bold text-purple-600 dark:text-purple-400 hover:underline flex items-center gap-1"
                  >
                    View All ({totalActions}) <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                {aiSummary?.actionItems?.length > 0 ? (
                  <div className="space-y-2.5">
                    {aiSummary.actionItems.slice(0, 4).map((task) => (
                      <div
                        key={task.id}
                        onClick={() => handleToggleActionItem(task.id, task.status)}
                        className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-800 flex items-start gap-3 cursor-pointer hover:border-purple-300 dark:hover:border-purple-800 transition"
                      >
                        <button
                          type="button"
                          className="mt-0.5 text-slate-400 hover:text-purple-600 transition"
                        >
                          {task.status === 'completed' ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                          ) : (
                            <Circle className="w-4 h-4" />
                          )}
                        </button>
                        <div className="min-w-0 flex-1">
                          <p
                            className={`text-xs font-semibold truncate ${
                              task.status === 'completed'
                                ? 'line-through text-slate-400 dark:text-slate-500'
                                : 'text-slate-800 dark:text-slate-200'
                            }`}
                          >
                            {task.title}
                          </p>
                          <div className="flex items-center gap-2 mt-1 text-[11px] text-slate-400">
                            <span>Assignee: <strong className="text-slate-600 dark:text-slate-300">{task.assignee || 'Unassigned'}</strong></span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-400">No pending action items.</p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: TRANSCRIPT */}
        {activeTab === 'transcript' && (
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 shadow-xs space-y-6 animate-fadeIn">
            {/* Header & Search Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  Meeting Conversation Transcript
                </h3>
                <p className="text-xs text-slate-400">
                  Full dialogue with timestamps and speaker recognition ({filteredTranscripts.length} entries)
                </p>
              </div>

              <div className="relative w-full sm:w-72">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search speaker or words..."
                  value={transcriptSearch}
                  onChange={(e) => setTranscriptSearch(e.target.value)}
                  className="w-full pl-9 pr-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-hidden focus:border-purple-500"
                />
              </div>
            </div>

            {/* Transcript Lines */}
            {filteredTranscripts.length > 0 ? (
              <div className="divide-y divide-slate-100 dark:divide-slate-800/80 space-y-1 max-h-[600px] overflow-y-auto pr-2">
                {filteredTranscripts.map((t, idx) => {
                  const isCurrent = activeSegmentId === t.id;
                  const offsetSec = t.offsetSeconds !== undefined ? t.offsetSeconds : idx * 15;
                  const timeFormatted = formatSeconds(offsetSec);

                  return (
                    <div
                      key={t.id || idx}
                      onClick={() => handleSeek(offsetSec, t.id)}
                      className={`pt-3 pb-3 flex items-start gap-3.5 rounded-2xl px-3 transition cursor-pointer ${
                        isCurrent
                          ? 'bg-purple-50/80 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-900'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                      }`}
                    >
                      <UserAvatar
                        user={{ name: t.speaker }}
                        className="w-8 h-8 text-xs font-bold shrink-0 mt-0.5"
                      />

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-slate-900 dark:text-white">
                              {t.speaker || 'Participant'}
                            </span>
                            {t.language && (
                              <span className="text-[9px] uppercase px-1.5 py-0.2 rounded bg-purple-50 dark:bg-purple-950 text-purple-600 dark:text-purple-400 font-semibold">
                                {t.language === 'hi' ? 'Hindi' : t.language === 'mr' ? 'Marathi' : t.language === 'bho' ? 'Bhojpuri' : t.language === 'hinglish' ? 'Hinglish' : t.language === 'en' ? 'English' : t.language}
                              </span>
                            )}
                            <span className="text-[9px] px-1.5 py-0.2 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 font-medium">
                              Verbatim
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleSeek(offsetSec, t.id);
                            }}
                            className="text-[11px] font-mono text-purple-600 dark:text-purple-400 bg-purple-50 dark:bg-purple-950/50 hover:bg-purple-100 px-2 py-0.5 rounded-md border border-purple-200 dark:border-purple-900/50 transition"
                          >
                            {timeFormatted}
                          </button>
                        </div>
                        <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed font-normal">
                          {t.text}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="py-12 text-center text-slate-400">
                <FileText className="w-8 h-8 mx-auto mb-2 opacity-40" />
                <p className="text-xs font-medium">No dialogue matching "{transcriptSearch}"</p>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: HIGHLIGHTS */}
        {activeTab === 'highlights' && (
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 shadow-xs space-y-6 animate-fadeIn">
            <div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                Key Meeting Highlights & Moments
              </h3>
              <p className="text-xs text-slate-400">
                Click any timestamp to synchronize and listen to that exact discussion moment
              </p>
            </div>

            {aiSummary?.highlights?.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {aiSummary.highlights.map((hl) => {
                  const categoryColors = {
                    decision: 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 border-emerald-200 dark:border-emerald-900',
                    announcement: 'bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 border-amber-200 dark:border-amber-900',
                    key_moment: 'bg-purple-50 dark:bg-purple-950/40 text-purple-600 dark:text-purple-400 border-purple-200 dark:border-purple-900',
                    general: 'bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 border-blue-200 dark:border-blue-900',
                  };

                  const badgeClass = categoryColors[hl.category] || categoryColors.key_moment;

                  return (
                    <div
                      key={hl.id}
                      onClick={() => handleSeek(hl.offsetSeconds)}
                      className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-800 hover:border-purple-300 dark:hover:border-purple-700 transition cursor-pointer space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border ${badgeClass}`}>
                          {hl.category?.replace('_', ' ') || 'Moment'}
                        </span>
                        <div className="flex items-center gap-1.5 text-xs font-mono font-bold text-purple-600 dark:text-purple-400 bg-purple-50 dark:bg-purple-950/60 px-2 py-0.5 rounded-lg border border-purple-200 dark:border-purple-900">
                          <Play className="w-3 h-3 fill-current" />
                          <span>{hl.time || '00:00'}</span>
                        </div>
                      </div>

                      <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                        {hl.title}
                      </h4>

                      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed font-normal">
                        {hl.description}
                      </p>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="py-12 text-center text-slate-400">
                <Flame className="w-8 h-8 mx-auto mb-2 opacity-40 text-amber-500" />
                <p className="text-xs font-medium">No highlights recorded for this meeting.</p>
              </div>
            )}
          </div>
        )}

        {/* TAB 4: ACTION ITEMS */}
        {activeTab === 'actions' && (
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 shadow-xs space-y-6 animate-fadeIn">
            {/* Header & Filter Controls */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  Actionable Tasks & Assignments
                </h3>
                <p className="text-xs text-slate-400">
                  {completedActionsCount} of {totalActions} tasks completed
                </p>
              </div>

              {/* Filters */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1.5 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs">
                  <Filter className="w-3.5 h-3.5 text-slate-400" />
                  <select
                    value={actionStatusFilter}
                    onChange={(e) => setActionStatusFilter(e.target.value)}
                    className="bg-transparent text-slate-800 dark:text-slate-200 font-medium focus:outline-hidden"
                  >
                    <option value="all">All Statuses</option>
                    <option value="pending">Pending</option>
                    <option value="in_progress">In Progress</option>
                    <option value="completed">Completed</option>
                  </select>
                </div>

                {uniqueAssignees.length > 0 && (
                  <div className="flex items-center gap-1.5 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs">
                    <UserCheck className="w-3.5 h-3.5 text-slate-400" />
                    <select
                      value={actionAssigneeFilter}
                      onChange={(e) => setActionAssigneeFilter(e.target.value)}
                      className="bg-transparent text-slate-800 dark:text-slate-200 font-medium focus:outline-hidden"
                    >
                      <option value="all">All Assignees</option>
                      {uniqueAssignees.map((name) => (
                        <option key={name} value={name}>{name}</option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            </div>

            {/* Tasks List */}
            {filteredActionItems.length > 0 ? (
              <div className="space-y-3">
                {filteredActionItems.map((task) => {
                  const isDone = task.status === 'completed';
                  return (
                    <div
                      key={task.id}
                      className={`p-4 rounded-2xl border transition flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                        isDone
                          ? 'bg-slate-50/60 dark:bg-slate-800/30 border-slate-200/50 dark:border-slate-800 text-slate-400'
                          : 'bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700/80 shadow-xs'
                      }`}
                    >
                      <div className="flex items-start gap-3.5 min-w-0 flex-1">
                        <button
                          type="button"
                          onClick={() => handleToggleActionItem(task.id, task.status)}
                          className="mt-0.5 text-slate-400 hover:text-purple-600 transition cursor-pointer"
                        >
                          {isDone ? (
                            <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                          ) : (
                            <Circle className="w-5 h-5" />
                          )}
                        </button>

                        <div className="min-w-0 flex-1 space-y-1">
                          <h4
                            className={`text-sm font-bold ${
                              isDone ? 'line-through text-slate-400 dark:text-slate-500' : 'text-slate-900 dark:text-white'
                            }`}
                          >
                            {task.title}
                          </h4>
                          {task.description && (
                            <p className="text-xs text-slate-500 dark:text-slate-400 font-normal">
                              {task.description}
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Meta badges */}
                      <div className="flex items-center gap-3 shrink-0 pl-8 sm:pl-0">
                        <div className="text-left sm:text-right">
                          <span className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                            {task.assignee || 'Unassigned'}
                          </span>
                          <span className="text-[10px] text-slate-400">
                            Deadline: {task.deadline || 'Not specified'}
                          </span>
                        </div>

                        <span
                          className={`px-2.5 py-1 rounded-xl text-[10px] font-bold uppercase tracking-wider ${
                            isDone
                              ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-900'
                              : task.status === 'in_progress'
                              ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-900'
                              : 'bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 border border-amber-200 dark:border-amber-900'
                          }`}
                        >
                          {task.status?.replace('_', ' ') || 'Pending'}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="py-12 text-center text-slate-400">
                <CheckCircle2 className="w-8 h-8 mx-auto mb-2 opacity-40 text-emerald-500" />
                <p className="text-xs font-medium">No action items matching your filter.</p>
              </div>
            )}
          </div>
        )}

        {/* TAB 5: INSIGHTS */}
        {activeTab === 'insights' && (
          <div className="space-y-6 animate-fadeIn">
            {/* Top 4 Metric Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs space-y-1">
                <span className="text-xs font-semibold text-slate-400">Meeting Duration</span>
                <p className="text-2xl font-black text-slate-900 dark:text-white">{durationMin} min</p>
                <span className="text-[11px] text-emerald-500 font-medium">Recorded accurately</span>
              </div>

              <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs space-y-1">
                <span className="text-xs font-semibold text-slate-400">Participants</span>
                <p className="text-2xl font-black text-slate-900 dark:text-white">{participantCount}</p>
                <span className="text-[11px] text-purple-500 font-medium">Active attendees</span>
              </div>

              <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs space-y-1">
                <span className="text-xs font-semibold text-slate-400">Discussion Points</span>
                <p className="text-2xl font-black text-slate-900 dark:text-white">{totalDiscussionPoints}</p>
                <span className="text-[11px] text-blue-500 font-medium">Key facts extracted</span>
              </div>

              <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs space-y-1">
                <span className="text-xs font-semibold text-slate-400">Action Items</span>
                <p className="text-2xl font-black text-slate-900 dark:text-white">{totalActions}</p>
                <span className="text-[11px] text-amber-500 font-medium">{completedActionsCount} completed</span>
              </div>
            </div>

            {/* Speaker Participation Breakdown Card */}
            <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 shadow-xs space-y-6">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Speaker Participation & Engagement Analytics
                </h3>
                <p className="text-xs text-slate-400">
                  Individual speaking time and conversation balance across all participants
                </p>
              </div>

              {/* Stacked Percentage Progress Bar */}
              {aiSummary?.insights?.speakers?.length > 0 && (
                <div className="space-y-2">
                  <div className="h-4 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden flex">
                    {aiSummary.insights.speakers.map((sp, idx) => {
                      const colors = ['bg-purple-500', 'bg-blue-500', 'bg-emerald-500', 'bg-amber-500', 'bg-rose-500'];
                      const bg = colors[idx % colors.length];
                      return (
                        <div
                          key={sp.name}
                          style={{ width: `${sp.percentage}%` }}
                          className={`${bg} h-full transition-all duration-500`}
                          title={`${sp.name}: ${sp.percentage}%`}
                        />
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap items-center gap-4 text-xs">
                    {aiSummary.insights.speakers.map((sp, idx) => {
                      const colors = ['bg-purple-500', 'bg-blue-500', 'bg-emerald-500', 'bg-amber-500', 'bg-rose-500'];
                      const dot = colors[idx % colors.length];
                      return (
                        <div key={sp.name} className="flex items-center gap-1.5">
                          <span className={`w-2.5 h-2.5 rounded-full ${dot}`} />
                          <span className="font-semibold text-slate-700 dark:text-slate-300">{sp.name}</span>
                          <span className="text-slate-400">({sp.percentage}%)</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Speaker Stats Grid with Detailed Contributions */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 pt-2">
                {(aiSummary?.insights?.speakers || []).map((sp) => {
                  const contribObj = (aiSummary?.participantContributions || []).find(
                    (p) => p.name?.toLowerCase() === sp.name?.toLowerCase()
                  );
                  const contributions = contribObj?.keyContributions || sp.keyContributions || [];
                  const turns = contribObj?.turns || sp.turns || 0;
                  const words = contribObj?.words || sp.words || 0;

                  return (
                    <div
                      key={sp.name}
                      className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-800 space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <UserAvatar user={{ name: sp.name }} className="w-10 h-10 text-sm font-bold" />
                          <div>
                            <h4 className="text-xs font-bold text-slate-900 dark:text-white">{sp.name}</h4>
                            <span className="text-[11px] text-slate-400">
                              {sp.speakingTimeFormatted || formatSeconds(sp.durationSec)} spoken
                            </span>
                          </div>
                        </div>
                        <span className="text-sm font-black text-purple-600 dark:text-purple-400">
                          {sp.percentage}%
                        </span>
                      </div>

                      <div className="flex items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400 pt-1 border-t border-slate-200/60 dark:border-slate-700/60">
                        <span>{turns} dialogue turn{turns !== 1 ? 's' : ''}</span>
                        <span>•</span>
                        <span>{words} word{words !== 1 ? 's' : ''}</span>
                      </div>

                      {contributions.length > 0 && (
                        <div className="space-y-1 pt-1">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                            Key Focus & Contributions
                          </span>
                          <ul className="space-y-1">
                            {contributions.slice(0, 3).map((item, idx) => (
                              <li key={idx} className="text-xs text-slate-600 dark:text-slate-300 leading-snug">
                                • {item}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Share Summary Modal */}
      {shareOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 animate-fadeIn">
          <div className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 shadow-2xl relative">
            <button
              onClick={() => setShareOpen(false)}
              className="absolute top-5 right-5 p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3 mb-5">
              <div className="w-10 h-10 rounded-2xl bg-purple-50 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400 flex items-center justify-center font-bold">
                <Share2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Share Meeting Summary
                </h3>
                <p className="text-xs text-slate-400">Send executive recap to team members via email</p>
              </div>
            </div>

            {shareSuccess ? (
              <div className="py-8 text-center text-emerald-600 dark:text-emerald-400 space-y-2">
                <CheckCircle2 className="w-12 h-12 mx-auto animate-bounce" />
                <p className="text-sm font-bold">Meeting summary shared successfully!</p>
              </div>
            ) : (
              <form onSubmit={handleSendSummaryEmail} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                    Recipients (comma separated emails)
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="teammate@company.com, client@example.com"
                    value={shareRecipients}
                    onChange={(e) => setShareRecipients(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-hidden focus:border-purple-500"
                  />
                  <span className="text-[11px] text-slate-400 mt-1 block">
                    Defaults to meeting participants if left empty.
                  </span>
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                    Personal Note (Optional)
                  </label>
                  <textarea
                    rows={3}
                    placeholder="Please review the assigned action items and decisions from our sync..."
                    value={shareNote}
                    onChange={(e) => setShareNote(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-hidden focus:border-purple-500"
                  />
                </div>

                <div className="pt-2 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={handleCopyShareLink}
                    className="flex items-center gap-1.5 text-xs font-bold text-purple-600 dark:text-purple-400 hover:underline"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>{copiedLink ? 'Link Copied!' : 'Copy Summary Link'}</span>
                  </button>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShareOpen(false)}
                      className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={shareSending}
                      className="flex items-center gap-1.5 px-5 py-2 rounded-xl text-xs font-bold bg-purple-600 hover:bg-purple-700 text-white transition shadow-md shadow-purple-600/20 disabled:opacity-50"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{shareSending ? 'Sending...' : 'Send Summary'}</span>
                    </button>
                  </div>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default MeetingSummaryPage;

