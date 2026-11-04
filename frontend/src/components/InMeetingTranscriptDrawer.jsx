import React, { useState, useRef, useEffect } from 'react';
import {
  FileText,
  Sparkles,
  X,
  Mic,
  MicOff,
  Copy,
  Check,
  Download,
  AlertCircle,
  Clock,
  ListCheck,
  CheckCircle2,
  HelpCircle,
  RefreshCw,
  Search,
  ArrowRight,
  ShieldAlert,
  Globe,
  Activity,
  Layers,
} from 'lucide-react';
import { meetingService } from '../services/meetingService.js';
import { formatTime } from '../utils/dateFormatter.js';
import { downloadMeetingReportPdf } from '../utils/meetingReportPdf.js';

export const InMeetingTranscriptDrawer = ({
  isOpen,
  onClose,
  meetingId,
  meetingTitle = 'Meeting',
  isTranscribing = false,
  isAudioMuted = false,
  isSupported = true,
  isHost = false,
  currentLanguage = 'multilingual',
  audioDiagnostics = { chunksSent: 0, chunksProcessed: 0, failedChunks: [], completenessScore: 100 },
  onLanguageChange = null,
  transcripts = [],
  interimText = '',
  transcriptionError = '',
  chatMessages = [],
  participants = [],
  durationFormatted = '',
  hostName = 'Host',
  onStartTranscription,
  onStopTranscription,
  onClearTranscripts,
  onAiSummaryUpdate,
}) => {
  const [copiedTranscript, setCopiedTranscript] = useState(false);
  const [generatingAi, setGeneratingAi] = useState(false);
  const [aiSummary, setAiSummary] = useState(null);
  const [aiError, setAiError] = useState('');
  const [activeTab, setActiveTab] = useState('transcript'); // 'transcript' | 'summary' | 'diagnostics'
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedLanguage, setSelectedLanguage] = useState(currentLanguage || 'multilingual');
  const transcriptEndRef = useRef(null);

  useEffect(() => {
    if (currentLanguage) {
      setSelectedLanguage(currentLanguage);
    }
  }, [currentLanguage]);

  // Auto-scroll to latest speech segment whenever transcripts change
  useEffect(() => {
    if (activeTab === 'transcript') {
      transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [transcripts, interimText, activeTab]);

  if (!isOpen) return null;

  const handleCopyTranscript = () => {
    const text = transcripts
      .map((t) => `[${formatTime(t.timestamp)}] ${t.speaker}: ${t.text}`)
      .join('\n');
    navigator.clipboard.writeText(text);
    setCopiedTranscript(true);
    setTimeout(() => setCopiedTranscript(false), 2000);
  };

  const handleDownloadTxt = () => {
    const text = transcripts
      .map((t) => `[${formatTime(t.timestamp)}] ${t.speaker}:\n${t.text}\n`)
      .join('\n');
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(meetingTitle || 'Meeting').replace(/\s+/g, '_')}_Verbatim_Transcript.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadPdf = () => {
    downloadMeetingReportPdf({
      meeting: { title: meetingTitle, meetingCode: meetingId },
      transcripts,
      aiSummary,
      chatMessages,
      participants,
      durationFormatted,
      hostName,
    });
  };

  const handleLanguageSelect = (lang) => {
    setSelectedLanguage(lang);
    if (typeof onLanguageChange === 'function') {
      onLanguageChange(lang);
    }
  };

  const handleGenerateSummary = async () => {
    if (transcripts.length === 0) {
      setAiError('No transcripts recorded yet. Live speech-to-text must capture conversation before generating an AI summary.');
      return;
    }

    setGeneratingAi(true);
    setAiError('');

    try {
      const combinedText = transcripts.map((t) => `${t.speaker}: ${t.text}`).join('\n');
      const res = await meetingService.generateAiSummary(meetingId, combinedText);

      // Support all API response envelopes (res, res.data, res.data.aiSummary, res.aiSummary)
      const payload = res?.data || res;
      const summaryObj =
        payload?.aiSummary ||
        payload?.data?.aiSummary ||
        (payload?.overview ? payload : null);

      if (summaryObj) {
        setAiSummary(summaryObj);
        onAiSummaryUpdate?.(summaryObj);
        setActiveTab('summary');
        setAiError('');
      } else if (payload?.message) {
        setAiError(payload.message);
      } else {
        setAiError('Unable to generate summary from transcript. Please try again.');
      }
    } catch (err) {
      console.error('AI summary error:', err);
      const msg =
        typeof err === 'string'
          ? err
          : err?.response?.data?.message || err?.message || 'Unable to connect to AI summarization service.';
      setAiError(msg);
    } finally {
      setGeneratingAi(false);
    }
  };

  const filteredTranscripts = transcripts.filter((t) => {
    if (!searchTerm.trim()) return true;
    const term = searchTerm.toLowerCase();
    return (
      t.text?.toLowerCase().includes(term) ||
      t.speaker?.toLowerCase().includes(term)
    );
  });

  return (
    <div className="fixed inset-y-0 right-0 z-50 w-full sm:w-[480px] bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col animate-slideLeft pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
      {/* Header */}
      <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-violet-50 dark:bg-violet-950/60 text-violet-600 dark:text-violet-400">
            <FileText className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-bold text-sm text-slate-900 dark:text-white">
              Transcripts & AI Summary
            </h3>
            <p className="text-[11px] text-slate-400">
              Indian Multilingual Verbatim STT & Executive Insights
            </p>
          </div>
        </div>

        <button
          onClick={onClose}
          className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-white transition cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 text-xs px-3 pt-2">
        <button
          onClick={() => setActiveTab('transcript')}
          className={`flex items-center gap-1.5 px-3 py-2 font-bold border-b-2 transition cursor-pointer ${
            activeTab === 'transcript'
              ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
          }`}
        >
          <Mic className="w-3.5 h-3.5" />
          <span>Verbatim Transcript ({transcripts.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('summary')}
          className={`flex items-center gap-1.5 px-3 py-2 font-bold border-b-2 transition cursor-pointer ${
            activeTab === 'summary'
              ? 'border-violet-600 text-violet-600 dark:text-violet-400'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>AI Summary {aiSummary ? '✓' : ''}</span>
        </button>

        <button
          onClick={() => setActiveTab('diagnostics')}
          className={`flex items-center gap-1.5 px-3 py-2 font-bold border-b-2 transition cursor-pointer ${
            activeTab === 'diagnostics'
              ? 'border-emerald-600 text-emerald-600 dark:text-emerald-400'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
          }`}
        >
          <Activity className="w-3.5 h-3.5" />
          <span>Health ({audioDiagnostics.completenessScore}%)</span>
        </button>
      </div>

      {/* Live Status Pill & Transcription Controls Bar */}
      <div className="px-3 py-2 bg-slate-50 dark:bg-slate-800/40 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {isTranscribing && !isAudioMuted ? (
            <span className="flex items-center gap-1.5 text-[11px] text-emerald-600 dark:text-emerald-400 font-bold bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/60 px-2.5 py-0.5 rounded-full">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
              <span>STT Active (Verbatim)</span>
            </span>
          ) : isTranscribing && isAudioMuted ? (
            <span className="flex items-center gap-1.5 text-[11px] text-amber-600 dark:text-amber-400 font-bold bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/60 px-2.5 py-0.5 rounded-full">
              <span className="w-2 h-2 rounded-full bg-amber-500" />
              <span>Mic Muted (Paused)</span>
            </span>
          ) : (
            <span className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 font-semibold bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 rounded-full">
              <span className="w-2 h-2 rounded-full bg-slate-400" />
              <span>STT Inactive</span>
            </span>
          )}

          {/* Verbatim Mode Protection Badge */}
          <span className="hidden sm:inline-flex items-center text-[10px] font-semibold text-slate-600 dark:text-slate-400 bg-slate-200/60 dark:bg-slate-700/60 px-2 py-0.5 rounded-md">
            No Translation
          </span>
        </div>

        {/* Host Control Toggle */}
        {isHost && (
          <div>
            {!isTranscribing ? (
              <button
                onClick={onStartTranscription}
                className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-[11px] shadow-xs transition cursor-pointer"
                title="Turn live transcription on"
              >
                <Mic className="w-3 h-3" />
                <span>Turn ON</span>
              </button>
            ) : (
              <button
                onClick={onStopTranscription}
                className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold text-[11px] shadow-xs transition cursor-pointer"
                title="Pause transcription for this meeting"
              >
                <MicOff className="w-3 h-3" />
                <span>Pause</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Multilingual Language Mode Selector Bar */}
      <div className="px-3 py-1.5 bg-slate-100/70 dark:bg-slate-900 border-b border-slate-200/60 dark:border-slate-800 flex items-center justify-between text-[11px]">
        <div className="flex items-center gap-1 text-slate-600 dark:text-slate-400 font-medium">
          <Globe className="w-3 h-3 text-indigo-500" />
          <span>Speech Language:</span>
        </div>
        <select
          value={selectedLanguage}
          onChange={(e) => handleLanguageSelect(e.target.value)}
          className="bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 text-[11px] rounded-lg px-2 py-0.5 font-medium focus:outline-hidden focus:border-indigo-500 cursor-pointer"
        >
          <option value="multilingual">Auto Indian (Hindi, Marathi, English, Hinglish, Bhojpuri)</option>
          <option value="hi-IN">Hindi & Hinglish (हिंदी / Hinglish)</option>
          <option value="mr-IN">Marathi (मराठी)</option>
          <option value="en-IN">English (Indian / Global)</option>
          <option value="bho">Bhojpuri (भोजपुरी)</option>
        </select>
      </div>

      {/* Errors / Warnings */}
      {transcriptionError && (
        <div className="p-3 m-3 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-amber-800 dark:text-amber-300 text-xs flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <p className="flex-1 leading-relaxed">{transcriptionError}</p>
        </div>
      )}

      {aiError && (
        <div className="p-3 m-3 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-300 text-xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <p className="leading-relaxed">{aiError}</p>
          </div>
          <button
            onClick={handleGenerateSummary}
            disabled={generatingAi}
            className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold text-[11px] shrink-0 transition cursor-pointer"
          >
            Retry Summary
          </button>
        </div>
      )}

      {/* Tab 1: Live Transcript View */}
      {activeTab === 'transcript' && (
        <div className="flex-1 flex flex-col min-h-0">
          {/* Search & Actions Bar */}
          <div className="p-2.5 bg-slate-50 dark:bg-slate-800/30 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search verbatim transcript..."
                className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-hidden focus:border-indigo-500"
              />
              {searchTerm && (
                <button
                  onClick={() => setSearchTerm('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-xs"
                >
                  ✕
                </button>
              )}
            </div>

            <div className="flex items-center gap-1">
              <button
                onClick={handleCopyTranscript}
                disabled={transcripts.length === 0}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-700 transition cursor-pointer disabled:opacity-40"
                title="Copy entire verbatim transcript"
              >
                {copiedTranscript ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
              <button
                onClick={handleDownloadTxt}
                disabled={transcripts.length === 0}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-700 transition cursor-pointer disabled:opacity-40"
                title="Download transcript text (.txt)"
              >
                <Download className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Transcripts List */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {filteredTranscripts.length === 0 && !interimText ? (
              <div className="py-16 text-center text-slate-400 space-y-2">
                <FileText className="w-10 h-10 mx-auto text-slate-300 dark:text-slate-600" />
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {searchTerm ? 'No matching speech found' : 'Verbatim Transcription is Active'}
                </p>
                <p className="text-[11px] text-slate-400 max-w-xs mx-auto">
                  {searchTerm
                    ? 'Try searching for another word or clear the search.'
                    : 'Speak naturally in Hindi, Marathi, English, Hinglish, or Bhojpuri. Speech is captured verbatim with strict original language preservation.'}
                </p>
              </div>
            ) : (
              <>
                {filteredTranscripts.map((t) => (
                  <div
                    key={t.id}
                    className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 text-xs space-y-1.5 transition"
                  >
                    <div className="flex items-center justify-between text-[11px]">
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-slate-900 dark:text-white">
                          {t.speaker}
                        </span>
                        {t.language && (
                          <span className="text-[9px] uppercase px-1.5 py-0.2 rounded bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400 font-semibold">
                            {t.language === 'hi' ? 'Hindi' : t.language === 'mr' ? 'Marathi' : t.language === 'bho' ? 'Bhojpuri' : t.language === 'hinglish' ? 'Hinglish' : t.language === 'en' ? 'English' : t.language}
                          </span>
                        )}
                        <span className="text-[9px] px-1.5 py-0.2 rounded bg-slate-200/70 dark:bg-slate-700 text-slate-600 dark:text-slate-300 font-medium">
                          Verbatim
                        </span>
                      </div>
                      <span className="text-[10px] text-slate-400 font-mono">
                        {formatTime(t.timestamp)}
                      </span>
                    </div>
                    <p className="text-slate-800 dark:text-slate-200 leading-relaxed font-normal whitespace-pre-wrap">
                      {t.text}
                    </p>
                  </div>
                ))}

                {/* Live Interim Speech Bubble */}
                {interimText && (
                  <div className="p-3 rounded-2xl bg-indigo-50/60 dark:bg-indigo-950/40 border border-indigo-200/50 dark:border-indigo-800/50 text-xs text-indigo-700 dark:text-indigo-300 italic animate-pulse">
                    <span className="font-bold mr-1.5 not-italic">Speaking now:</span>
                    <span>{interimText}</span>
                  </div>
                )}
                <div ref={transcriptEndRef} />
              </>
            )}
          </div>

          {/* Bottom Summary CTA */}
          <div className="p-3 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900">
            <button
              onClick={handleGenerateSummary}
              disabled={generatingAi || transcripts.length === 0}
              className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-700 hover:to-indigo-700 text-white font-bold text-xs shadow-md shadow-violet-600/20 transition disabled:opacity-50 cursor-pointer"
            >
              {generatingAi ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Validating Transcripts & Generating AI Summary...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>Generate AI Summary from Transcript</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* Tab 2: AI Summary View */}
      {activeTab === 'summary' && (
        <div className="flex-1 overflow-y-auto p-4 space-y-5">
          {generatingAi ? (
            <div className="py-16 text-center space-y-3">
              <div className="w-10 h-10 border-3 border-violet-600/30 border-t-violet-600 rounded-full animate-spin mx-auto" />
              <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
                Generating Executive AI Summary...
              </p>
              <p className="text-[11px] text-slate-400 max-w-xs mx-auto">
                Validating completeness across all participants, extracting key discussion points, decisions, and action items.
              </p>
            </div>
          ) : !aiSummary ? (
            <div className="py-16 text-center text-slate-400 space-y-3">
              <Sparkles className="w-10 h-10 mx-auto text-violet-400" />
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                AI Summary has not been generated yet
              </p>
              <p className="text-[11px] text-slate-400 max-w-xs mx-auto">
                Once conversation transcripts are recorded, generate a structured executive summary with decisions and action items.
              </p>
              <button
                onClick={handleGenerateSummary}
                disabled={generatingAi || transcripts.length === 0}
                className="mt-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow transition disabled:opacity-50 cursor-pointer"
              >
                Generate Summary Now
              </button>
            </div>
          ) : (
            <div className="space-y-4 text-xs text-slate-700 dark:text-slate-300 leading-relaxed animate-fadeIn">
              {/* Completeness & Accuracy Validation Banner */}
              {aiSummary.validation && (
                <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 flex items-center justify-between text-[11px]">
                  <div className="flex items-center gap-1.5 text-emerald-800 dark:text-emerald-300 font-semibold">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span>Summary Accuracy Validated ({aiSummary.validation.completenessScore}% Audio Completeness)</span>
                  </div>
                  <span className="text-emerald-700 dark:text-emerald-400 text-[10px]">
                    {aiSummary.validation.uniqueSpeakersCount} speakers analyzed
                  </span>
                </div>
              )}

              {/* Meeting Overview */}
              <div className="space-y-1.5">
                <h4 className="font-bold text-slate-900 dark:text-white text-xs uppercase tracking-wider text-indigo-600 dark:text-indigo-400 flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5" />
                  <span>Overview</span>
                </h4>
                <p className="bg-slate-50 dark:bg-slate-800/60 p-3.5 rounded-2xl border border-slate-100 dark:border-slate-800 whitespace-pre-wrap leading-relaxed">
                  {aiSummary.overview || aiSummary.summary}
                </p>
              </div>

              {/* Discussion Topics */}
              {aiSummary.discussionTopics?.length > 0 && (
                <div className="space-y-1.5">
                  <h4 className="font-bold text-slate-900 dark:text-white text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Discussion Topics
                  </h4>
                  <div className="flex flex-wrap gap-1.5">
                    {aiSummary.discussionTopics.map((topic, i) => (
                      <span
                        key={i}
                        className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[11px] font-medium"
                      >
                        {topic}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Key Discussion Points */}
              {aiSummary.keyPoints?.length > 0 && (
                <div className="space-y-1.5">
                  <h4 className="font-bold text-slate-900 dark:text-white text-xs uppercase tracking-wider text-violet-600 dark:text-violet-400 flex items-center gap-1.5">
                    <ListCheck className="w-3.5 h-3.5" />
                    <span>Key Discussion Points</span>
                  </h4>
                  <ul className="list-disc pl-5 space-y-1">
                    {aiSummary.keyPoints.map((pt, i) => (
                      <li key={i}>{pt}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Important Decisions */}
              {aiSummary.decisions?.length > 0 && (
                <div className="space-y-1.5">
                  <h4 className="font-bold text-slate-900 dark:text-white text-xs uppercase tracking-wider text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Decisions Made</span>
                  </h4>
                  <ul className="list-disc pl-5 space-y-1">
                    {aiSummary.decisions.map((dec, i) => (
                      <li key={i} className="text-slate-800 dark:text-slate-200 font-medium">
                        {dec}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Action Items */}
              {aiSummary.actionItems?.length > 0 && (
                <div className="space-y-2">
                  <h4 className="font-bold text-slate-900 dark:text-white text-xs uppercase tracking-wider text-sky-600 dark:text-sky-400 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5" />
                    <span>Action Items ({aiSummary.actionItems.length})</span>
                  </h4>
                  <div className="space-y-2">
                    {aiSummary.actionItems.map((act, i) => {
                      const isObj = typeof act === 'object' && act !== null;
                      const title = isObj ? act.title : act;
                      const assignee = isObj ? act.assignee : 'Unassigned';
                      const deadline = isObj ? act.deadline : 'Not specified';
                      return (
                        <div
                          key={i}
                          className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 space-y-1.5"
                        >
                          <p className="font-semibold text-slate-900 dark:text-slate-100">{title}</p>
                          <div className="flex flex-wrap items-center gap-2 text-[11px]">
                            <span className="bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 px-2 py-0.5 rounded-md font-bold">
                              Assignee: {assignee}
                            </span>
                            <span className="text-slate-400">
                              Deadline: {deadline}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Questions & Unresolved Issues */}
              {aiSummary.questions?.length > 0 && (
                <div className="space-y-1.5">
                  <h4 className="font-bold text-slate-900 dark:text-white text-xs uppercase tracking-wider text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
                    <HelpCircle className="w-3.5 h-3.5" />
                    <span>Questions & Unresolved Issues</span>
                  </h4>
                  <ul className="list-disc pl-5 space-y-1">
                    {aiSummary.questions.map((q, i) => (
                      <li key={i}>{q}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Next Steps */}
              {aiSummary.nextSteps?.length > 0 && (
                <div className="space-y-1.5">
                  <h4 className="font-bold text-slate-900 dark:text-white text-xs uppercase tracking-wider text-indigo-600 dark:text-indigo-400 flex items-center gap-1.5">
                    <ArrowRight className="w-3.5 h-3.5" />
                    <span>Next Steps</span>
                  </h4>
                  <ul className="list-disc pl-5 space-y-1">
                    {aiSummary.nextSteps.map((step, i) => (
                      <li key={i}>{step}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Download Buttons */}
              <div className="pt-2 flex flex-col sm:flex-row gap-2">
                <button
                  onClick={handleDownloadPdf}
                  className="flex-1 py-2.5 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs shadow-sm transition cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download Full PDF Report</span>
                </button>
                <button
                  onClick={handleGenerateSummary}
                  disabled={generatingAi}
                  className="py-2.5 px-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300 transition cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${generatingAi ? 'animate-spin' : ''}`} />
                  <span>Regenerate Summary</span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Audio Diagnostics & Accuracy Health View */}
      {activeTab === 'diagnostics' && (
        <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-bold text-slate-900 dark:text-white">Audio Stream Processing</span>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300">
                {audioDiagnostics.completenessScore}% Complete
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2">
              <div className="p-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                <p className="text-[10px] text-slate-400">Total Chunks Sent</p>
                <p className="text-base font-bold text-slate-900 dark:text-white">{audioDiagnostics.chunksSent}</p>
              </div>
              <div className="p-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                <p className="text-[10px] text-slate-400">Processed Chunks</p>
                <p className="text-base font-bold text-emerald-600 dark:text-emerald-400">{audioDiagnostics.chunksProcessed}</p>
              </div>
            </div>

            <div className="space-y-1.5 pt-2 text-[11px] text-slate-600 dark:text-slate-400">
              <p className="flex items-center gap-1.5">
                <Check className="w-3.5 h-3.5 text-emerald-500" />
                <span>Multi-participant WebRTC audio streaming active</span>
              </p>
              <p className="flex items-center gap-1.5">
                <Check className="w-3.5 h-3.5 text-emerald-500" />
                <span>Strict verbatim speech capture (No translation)</span>
              </p>
              <p className="flex items-center gap-1.5">
                <Check className="w-3.5 h-3.5 text-emerald-500" />
                <span>Sarvam AI Saaras V4 / Gemini Multimodal STT engine</span>
              </p>
            </div>
          </div>

          {audioDiagnostics.queuedChunks > 0 && (
            <div className="p-3.5 rounded-2xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 space-y-1.5">
              <div className="flex items-center gap-1.5 text-indigo-800 dark:text-indigo-300 font-bold">
                <RefreshCw className="w-3.5 h-3.5 animate-spin text-indigo-500" />
                <span>Processing in Background WAL Spool ({audioDiagnostics.queuedChunks})</span>
              </div>
              <p className="text-[11px] text-indigo-800/80 dark:text-indigo-300/80">
                Spoken audio is durably preserved on disk and queued to protect against API rate limits. Transcripts will appear automatically.
              </p>
            </div>
          )}

          {audioDiagnostics.failedChunks.length > 0 && (
            <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 space-y-2">
              <div className="flex items-center gap-1.5 text-amber-800 dark:text-amber-300 font-bold">
                <AlertCircle className="w-4 h-4" />
                <span>Throttled or Retried Chunks ({audioDiagnostics.failedChunks.length})</span>
              </div>
              <p className="text-[11px] text-amber-800/80 dark:text-amber-300/80">
                Audio was temporarily throttled by Gemini free-tier rate limits (5 RPM). Voice Activity Detection is active to conserve quota.
              </p>
              <div className="space-y-1 max-h-36 overflow-y-auto">
                {audioDiagnostics.failedChunks.map((fc, i) => (
                  <p key={i} className="text-[11px] text-amber-700 dark:text-amber-400 font-mono">
                    Chunk {fc.chunkId}: {fc.error || 'Gemini 5 RPM free quota cooling down'}
                  </p>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default InMeetingTranscriptDrawer;
