import React, { useState } from 'react';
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
  Info,
} from 'lucide-react';
import { meetingService } from '../services/meetingService.js';
import { formatTime } from '../utils/dateFormatter.js';
import { downloadMeetingReportPdf } from '../utils/meetingReportPdf.js';
import { transliterateHindiToHinglish } from '../utils/hinglishTransliteration.js';

export const InMeetingTranscriptDrawer = ({
  isOpen,
  onClose,
  meetingId,
  meetingTitle = 'Meeting',
  isTranscribing,
  isSupported,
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
  const [activeTab, setActiveTab] = useState('transcript'); // 'transcript' | 'summary'

  if (!isOpen) return null;

  const handleCopyTranscript = () => {
    const text = transcripts
      .map((t) => `[${formatTime(t.timestamp)}] ${t.speaker}: ${transliterateHindiToHinglish(t.text)}`)
      .join('\n');
    navigator.clipboard.writeText(text);
    setCopiedTranscript(true);
    setTimeout(() => setCopiedTranscript(false), 2000);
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

  const handleDownloadTranscript = () => {
    // Primary download is high quality PDF report
    handleDownloadPdf();
  };

  const handleGenerateSummary = async () => {
    if (transcripts.length === 0) {
      setAiError('No actual transcript exists yet. Enable speech-to-text and speak to record conversation text before generating summary.');
      return;
    }

    setGeneratingAi(true);
    setAiError('');

    try {
      const combinedText = transcripts.map((t) => `${t.speaker}: ${t.text}`).join('\n');
      const res = await meetingService.generateAiSummary(meetingId, combinedText);

      // Standardize response payload (api interceptor unwraps response.data directly)
      const payload = res?.data?.success !== undefined ? res.data : res;
      const summaryObj =
        payload?.data?.aiSummary ||
        payload?.aiSummary ||
        (payload?.summary ? payload : null);

      if (payload?.success && summaryObj) {
        setAiSummary(summaryObj);
        onAiSummaryUpdate?.(summaryObj);
        setActiveTab('summary');
      } else if (payload?.message) {
        setAiError(payload.message);
      } else {
        setAiError('Unable to generate summary from transcript.');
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

  return (
    <div className="fixed inset-y-0 right-0 z-50 w-full sm:w-[450px] bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col animate-slideLeft pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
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
              Live speech-to-text capture & Gemini insights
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
          <span>Live Transcript ({transcripts.length})</span>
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
      </div>

      {/* Error & Info Alerts */}
      {(transcriptionError || aiError) && (
        <div className="p-3 m-3 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-amber-800 dark:text-amber-300 text-xs flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <div className="flex-1 leading-relaxed">
            <p>{transcriptionError || aiError}</p>
          </div>
        </div>
      )}

      {/* Tab 1: Live Transcript View */}
      {activeTab === 'transcript' && (
        <div className="flex-1 flex flex-col min-h-0">
          {/* Controls Bar */}
          <div className="p-3 bg-slate-50 dark:bg-slate-800/40 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {!isTranscribing ? (
                <button
                  onClick={onStartTranscription}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs shadow-sm transition cursor-pointer"
                >
                  <Mic className="w-3.5 h-3.5" />
                  <span>Start Transcribing</span>
                </button>
              ) : (
                <button
                  onClick={onStopTranscription}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-semibold text-xs shadow-sm transition cursor-pointer"
                >
                  <MicOff className="w-3.5 h-3.5" />
                  <span>Stop Transcribing</span>
                </button>
              )}

              {isTranscribing && (
                <span className="flex items-center gap-1.5 text-[11px] text-emerald-600 dark:text-emerald-400 font-bold">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
                  <span>Listening...</span>
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              {transcripts.length > 0 && (
                <>
                  <button
                    onClick={handleCopyTranscript}
                    className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-700 transition cursor-pointer"
                    title="Copy transcript to clipboard"
                  >
                    {copiedTranscript ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    onClick={handleDownloadPdf}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 text-indigo-600 dark:text-indigo-400 font-bold text-xs shadow-xs transition cursor-pointer border border-indigo-200/80 dark:border-indigo-800/60"
                    title="Download complete conversation as professional PDF"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download PDF</span>
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Transcript Log List */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {transcripts.length === 0 && !interimText ? (
              <div className="py-16 text-center text-slate-400 space-y-2">
                <FileText className="w-10 h-10 mx-auto text-slate-300 dark:text-slate-600" />
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  No transcripts recorded yet
                </p>
                <p className="text-[11px] text-slate-400 max-w-xs mx-auto">
                  Click "Start Transcribing" and speak. Transcripts are generated strictly from live microphone speech-to-text.
                </p>
              </div>
            ) : (
              <>
                {transcripts.map((t) => (
                  <div
                    key={t.id}
                    className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                      <span className="font-bold text-slate-800 dark:text-slate-200">
                        {t.speaker}
                      </span>
                      <span>{formatTime(t.timestamp)}</span>
                    </div>
                    <p className="text-slate-700 dark:text-slate-300 leading-relaxed font-normal">
                      {transliterateHindiToHinglish(t.text)}
                    </p>
                  </div>
                ))}

                {/* Interim Live Speech Segment */}
                {interimText && (
                  <div className="p-3 rounded-2xl bg-indigo-50/50 dark:bg-indigo-950/30 border border-indigo-200/50 dark:border-indigo-800/50 text-xs text-indigo-700 dark:text-indigo-300 italic animate-pulse">
                    <span className="font-bold mr-1">Speaking:</span>
                    <span>{transliterateHindiToHinglish(interimText)}</span>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Bottom Generate AI Summary CTA */}
          <div className="p-3 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900">
            <button
              onClick={handleGenerateSummary}
              disabled={generatingAi || transcripts.length === 0}
              className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-700 hover:to-indigo-700 text-white font-bold text-xs shadow-md shadow-violet-600/20 transition disabled:opacity-50 cursor-pointer"
            >
              {generatingAi ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Analyzing transcript with Gemini...</span>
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
          {!aiSummary ? (
            <div className="py-16 text-center text-slate-400 space-y-3">
              <Sparkles className="w-10 h-10 mx-auto text-violet-400" />
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                AI Summary has not been generated yet
              </p>
              <p className="text-[11px] text-slate-400 max-w-xs mx-auto">
                Once conversation transcripts are recorded, click "Generate AI Summary" to extract key points, decisions, and action items.
              </p>
              <button
                onClick={handleGenerateSummary}
                disabled={generatingAi || transcripts.length === 0}
                className="mt-2 px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold shadow transition disabled:opacity-50 cursor-pointer"
              >
                {generatingAi ? 'Generating...' : 'Generate Now'}
              </button>
            </div>
          ) : (
            <div className="space-y-4 text-xs text-slate-700 dark:text-slate-300 leading-relaxed animate-fadeIn">
              {/* Meeting Summary */}
              <div className="space-y-1.5">
                <h4 className="font-bold text-slate-900 dark:text-white text-xs uppercase tracking-wider text-indigo-600 dark:text-indigo-400 flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5" />
                  <span>Meeting Summary</span>
                </h4>
                <p className="bg-slate-50 dark:bg-slate-800/60 p-3.5 rounded-2xl border border-slate-100 dark:border-slate-800 whitespace-pre-wrap">
                  {aiSummary.summary}
                </p>
              </div>

              {/* Key Points */}
              {aiSummary.keyPoints?.length > 0 && (
                <div className="space-y-1.5">
                  <h4 className="font-bold text-slate-900 dark:text-white text-xs uppercase tracking-wider text-violet-600 dark:text-violet-400 flex items-center gap-1.5">
                    <ListCheck className="w-3.5 h-3.5" />
                    <span>Key Points</span>
                  </h4>
                  <ul className="list-disc pl-5 space-y-1">
                    {aiSummary.keyPoints.map((pt, i) => (
                      <li key={i}>{pt}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Decisions */}
              {aiSummary.decisions?.length > 0 && (
                <div className="space-y-1.5">
                  <h4 className="font-bold text-slate-900 dark:text-white text-xs uppercase tracking-wider text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Decisions</span>
                  </h4>
                  <ul className="list-disc pl-5 space-y-1">
                    {aiSummary.decisions.map((dec, i) => (
                      <li key={i}>{dec}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Action Items */}
              {aiSummary.actionItems?.length > 0 && (
                <div className="space-y-1.5">
                  <h4 className="font-bold text-slate-900 dark:text-white text-xs uppercase tracking-wider text-sky-600 dark:text-sky-400 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5" />
                    <span>Action Items</span>
                  </h4>
                  <ul className="list-disc pl-5 space-y-1">
                    {aiSummary.actionItems.map((act, i) => (
                      <li key={i}>{act}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Questions */}
              {aiSummary.questions?.length > 0 && (
                <div className="space-y-1.5">
                  <h4 className="font-bold text-slate-900 dark:text-white text-xs uppercase tracking-wider text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
                    <HelpCircle className="w-3.5 h-3.5" />
                    <span>Questions & Follow-ups</span>
                  </h4>
                  <ul className="list-disc pl-5 space-y-1">
                    {aiSummary.questions.map((q, i) => (
                      <li key={i}>{q}</li>
                    ))}
                  </ul>
                </div>
              )}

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
    </div>
  );
};

export default InMeetingTranscriptDrawer;
