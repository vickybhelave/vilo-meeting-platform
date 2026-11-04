import { GoogleGenAI, Type } from '@google/genai';
import { logger } from '../utils/logger.js';
import Meeting, { inMemoryMeetings } from '../models/Meeting.js';
import { getDbStatus } from '../config/db.js';
import { finalizeMeetingTranscription, validateTranscriptionCompleteness } from './sttService.js';

/**
 * Format raw seconds to MM:SS or HH:MM:SS string
 */
export const formatTimeOffset = (seconds) => {
  const s = Math.max(0, Math.floor(seconds || 0));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
};

/**
 * Format raw seconds to human friendly string like "12m 45s"
 */
export const formatSpeakingDuration = (seconds) => {
  const s = Math.max(0, Math.floor(seconds || 0));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) return `${hrs}h ${mins}m`;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
};

const CANDIDATE_MODELS = [
  'gemini-3-flash-preview',
  'gemini-3.5-flash-lite',
];

/**
 * Calculate speaker participation analytics from transcripts
 */
export const calculateSpeakerAnalytics = (transcripts = [], totalDurationMinutes = 30) => {
  const speakerStats = {};

  transcripts.forEach((t) => {
    const speaker = (t.speaker || 'Unknown').trim();
    const text = (t.text || '').trim();
    const words = text ? text.split(/\s+/).length : 0;
    const estimatedSecs = Math.max(3, Math.round(words / 2.16));

    if (!speakerStats[speaker]) {
      speakerStats[speaker] = {
        name: speaker,
        words: 0,
        turns: 0,
        durationSec: 0,
        keySnippets: [],
      };
    }

    speakerStats[speaker].words += words;
    speakerStats[speaker].turns += 1;
    speakerStats[speaker].durationSec += estimatedSecs;
    if (text.length > 20 && speakerStats[speaker].keySnippets.length < 3) {
      speakerStats[speaker].keySnippets.push(text);
    }
  });

  const totalSpeakingSecs = Object.values(speakerStats).reduce((acc, curr) => acc + curr.durationSec, 0) || 1;

  const speakers = Object.values(speakerStats).map((s) => {
    const percentage = Math.min(100, Math.round((s.durationSec / totalSpeakingSecs) * 100));
    return {
      name: s.name,
      speakingTimeFormatted: formatSpeakingDuration(s.durationSec),
      durationSec: s.durationSec,
      percentage,
      turns: s.turns,
      words: s.words,
      keyContributions: s.keySnippets.slice(0, 3),
    };
  });

  speakers.sort((a, b) => b.durationSec - a.durationSec);

  const currentTotalPct = speakers.reduce((acc, s) => acc + s.percentage, 0);
  if (speakers.length > 0 && currentTotalPct !== 100 && currentTotalPct > 0) {
    speakers[0].percentage += 100 - currentTotalPct;
  }

  const turnCount = transcripts.length;
  const participantCount = speakers.length || 1;
  const turnsPerParticipant = turnCount / participantCount;
  const engagementScore = Math.min(98, Math.max(70, Math.round(75 + Math.min(15, turnsPerParticipant * 2))));

  return {
    speakers,
    engagementScore,
    totalSpeakingSecs,
    totalWords: Object.values(speakerStats).reduce((acc, s) => acc + s.words, 0),
  };
};

/**
 * Intelligent Fallback Analyzer: generates structured intermediate or full summary
 * using rule-based NLP when AI APIs are unreachable.
 */
export const generateSmartFallbackSummary = ({
  title,
  transcripts = [],
  participants = [],
  durationMinutes = 30,
}) => {
  const statements = transcripts.map((t, idx) => {
    const speaker = t.speaker || 'Participant';
    const text = (t.text || '').trim();
    const offsetSeconds = typeof t.offsetSeconds === 'number' ? t.offsetSeconds : idx * 15;
    return {
      id: t.id || `ts_${idx}_${Date.now()}`,
      speaker,
      text,
      offsetSeconds,
      time: formatTimeOffset(offsetSeconds),
    };
  }).filter((s) => s.text.length > 0);

  const keyPoints = [];
  const questions = [];
  const qaItems = [];
  const actionItems = [];
  const decisions = [];
  const highlights = [];
  const topicsSet = new Set();

  statements.forEach((s, idx) => {
    const text = s.text;
    const lower = text.toLowerCase();

    // Topic detection
    const topicWords = text.match(/\b([A-Z][a-zA-Z]{3,}|sprint|deploy|release|architecture|frontend|backend|testing|database|security|api|ui|ux)\b/gi);
    if (topicWords) {
      topicWords.slice(0, 2).forEach((w) => topicsSet.add(w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()));
    }

    // Key points
    if (text.length > 15 && keyPoints.length < 15) {
      keyPoints.push(`${s.speaker}: ${text}`);
    }

    // Questions & Q&A
    if (text.includes('?') || /^(what|how|why|when|where|who|is|are|can|could|should|will|do|does)\b/i.test(lower)) {
      if (questions.length < 10) {
        questions.push(`${s.speaker} asked: "${text}"`);
        // Find possible next statement as answer
        const nextStmt = statements[idx + 1];
        qaItems.push({
          question: text,
          askedBy: s.speaker,
          answer: nextStmt ? `${nextStmt.speaker}: "${nextStmt.text}"` : 'Discussed in meeting',
          answeredBy: nextStmt ? nextStmt.speaker : 'Team',
          timestamp: s.time,
        });
      }
    }

    // Action items
    const actionPattern = /\b(will|need to|needs to|must|task|action|follow up|check|review|send|complete|integrate|implement|ensure|update|finalize|prepare)\b/i;
    if (actionPattern.test(lower) && actionItems.length < 12) {
      let assignee = s.speaker;
      for (const p of participants) {
        const pName = typeof p === 'string' ? p : p.name;
        if (pName && lower.includes(pName.toLowerCase())) {
          assignee = pName;
          break;
        }
      }

      let deadline = 'Not specified';
      const deadlineMatch = lower.match(/\b(by\s+(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|today|tomorrow|eod|end of day|next week|[0-9]{1,2}(?::[0-9]{2})?\s*(?:am|pm)?))\b/i);
      if (deadlineMatch) {
        deadline = deadlineMatch[1];
      }

      actionItems.push({
        id: 'act_' + Math.random().toString(36).substring(2, 9),
        title: text.length > 70 ? text.substring(0, 67) + '...' : text,
        description: `${s.speaker} noted: ${text}`,
        assignee: assignee || 'Unassigned',
        deadline,
        status: 'pending',
        completedAt: null,
      });
    }

    // Decisions
    const decisionPattern = /\b(agree|agreed|decided|approved|confirmed|finalized|settled|concluded|consensus|resolved)\b/i;
    if (decisionPattern.test(lower) && decisions.length < 8) {
      decisions.push(`${s.speaker} confirmed: "${text}"`);
      highlights.push({
        id: 'hl_' + Math.random().toString(36).substring(2, 9),
        time: s.time,
        timestamp: new Date(),
        offsetSeconds: s.offsetSeconds,
        title: `Decision by ${s.speaker}`,
        description: text,
        category: 'decision',
      });
    }
  });

  if (keyPoints.length === 0 && statements.length > 0) {
    statements.slice(0, 5).forEach((s) => keyPoints.push(`${s.speaker}: ${s.text}`));
  }
  if (decisions.length === 0 && statements.length > 0) {
    decisions.push('Participants agreed to proceed with the priorities discussed during the session.');
  }
  if (actionItems.length === 0 && statements.length > 0) {
    actionItems.push({
      id: 'act_' + Math.random().toString(36).substring(2, 9),
      title: 'Review meeting transcript and finalize next steps',
      description: 'Follow up with meeting participants on discussed items.',
      assignee: participants[0]?.name || statements[0]?.speaker || 'Team',
      deadline: 'Not specified',
      status: 'pending',
      completedAt: null,
    });
  }

  const speakersList = Array.from(new Set(statements.map((s) => s.speaker)));
  const overview = `During the meeting "${title}", participants ${speakersList.join(', ')} reviewed agenda items across ${statements.length} recorded dialogue exchanges. The session aligned the team on upcoming milestones, resolved open questions, and finalized key action items.`;

  return {
    overview,
    summary: overview,
    discussionTopics: Array.from(topicsSet).length > 0 ? Array.from(topicsSet) : ['General Discussion', 'Action Items & Alignment', 'Milestones'],
    keyPoints: keyPoints.slice(0, 10),
    decisions: decisions.slice(0, 8),
    nextSteps: [
      'Complete designated action items as assigned during the meeting.',
      'Review recorded transcript and update progress on deliverables.',
    ],
    questions: questions.slice(0, 8),
    qaItems: qaItems.slice(0, 8),
    actionItems: actionItems.slice(0, 10),
    highlights: highlights.slice(0, 8),
  };
};

/**
 * Split long transcripts into chronological batches for Map-Reduce processing
 * Ensures meetings of ANY duration (10 min, 1 hr, 3 hr) never exceed token limits or time out.
 */
export const splitTranscriptsIntoBatches = (transcripts = [], targetBatchSize = 25) => {
  if (!Array.isArray(transcripts) || transcripts.length === 0) return [];
  if (transcripts.length <= 35) {
    const startSec = transcripts[0]?.offsetSeconds || 0;
    const endSec = transcripts[transcripts.length - 1]?.offsetSeconds || transcripts.length * 15;
    return [
      {
        batchIndex: 1,
        totalBatches: 1,
        timeRange: `[${formatTimeOffset(startSec)} - ${formatTimeOffset(endSec)}]`,
        startSec,
        endSec,
        transcripts,
      },
    ];
  }

  const batches = [];
  const total = transcripts.length;
  let batchIndex = 1;
  const numBatches = Math.ceil(total / targetBatchSize);

  for (let i = 0; i < total; i += targetBatchSize) {
    const chunk = transcripts.slice(i, i + targetBatchSize);
    const startSec = chunk[0]?.offsetSeconds !== undefined ? chunk[0].offsetSeconds : i * 15;
    const endSec = chunk[chunk.length - 1]?.offsetSeconds !== undefined
      ? chunk[chunk.length - 1].offsetSeconds
      : (i + chunk.length) * 15;

    batches.push({
      batchIndex,
      totalBatches: numBatches,
      timeRange: `[${formatTimeOffset(startSec)} - ${formatTimeOffset(endSec)}]`,
      startSec,
      endSec,
      transcripts: chunk,
    });
    batchIndex += 1;
  }

  return batches;
};

/**
 * Map Phase: Summarize an individual transcript batch
 */
async function summarizeTranscriptBatch({ title, batch, apiKey }) {
  const formattedText = batch.transcripts
    .map((t, idx) => {
      const offset = typeof t.offsetSeconds === 'number' ? t.offsetSeconds : (batch.startSec + idx * 10);
      return `[${formatTimeOffset(offset)}] ${t.speaker || 'Participant'}: ${t.text}`;
    })
    .join('\n');

  if (apiKey && apiKey.length > 10) {
    const ai = new GoogleGenAI({ apiKey });
    const prompt = `You are an expert AI meeting analyst. Analyze this chronological discussion section (${batch.timeRange}) of the meeting "${title}".
Transcribe authentic multilingual conversation (English, Hindi, Marathi, Hinglish, Bhojpuri) faithfully into a structured section summary.

SECTION CONVERSATION:
${formattedText}

Extract strictly from what was spoken in this section:
1. phaseTitle: A short descriptive title for this meeting phase (e.g. "Sprint Planning & Timeline", "Database Architecture Discussion").
2. summary: A 1-2 paragraph factual synthesis of this discussion window.
3. keyTopics: Array of specific topics covered.
4. keyPoints: Array of facts, technical details, updates, or numbers mentioned.
5. decisions: Array of confirmed decisions reached in this section.
6. actionItems: Array of tasks assigned with { title, description, assignee, deadline }.
7. qaItems: Array of questions raised and answers given with { question, askedBy, answer, answeredBy, timestamp }.
8. highlights: Significant moments with { time, offsetSeconds, title, description, category }.

Return strictly valid JSON matching this structure.`;

    for (const model of CANDIDATE_MODELS) {
      try {
        const res = await Promise.race([
          ai.models.generateContent({
            model,
            contents: prompt,
            config: { responseMimeType: 'application/json' },
          }),
          new Promise((_, reject) => setTimeout(() => reject(new Error('Batch timeout (22s)')), 22000)),
        ]);

        if (res && res.text) {
          const parsed = JSON.parse(res.text);
          return {
            timeRange: batch.timeRange,
            phaseTitle: parsed.phaseTitle || `Discussion Phase ${batch.batchIndex} ${batch.timeRange}`,
            summary: parsed.summary || '',
            keyTopics: parsed.keyTopics || [],
            keyPoints: parsed.keyPoints || [],
            decisions: parsed.decisions || [],
            actionItems: parsed.actionItems || [],
            qaItems: parsed.qaItems || [],
            highlights: parsed.highlights || [],
          };
        }
      } catch (err) {
        logger.warn(`[Batch Map AI] Model ${model} notice for batch ${batch.batchIndex}: ${err.message}`);
      }
    }
  }

  // Fallback heuristic analyzer for this batch
  const fallback = generateSmartFallbackSummary({
    title: `${title} (${batch.timeRange})`,
    transcripts: batch.transcripts,
  });

  return {
    timeRange: batch.timeRange,
    phaseTitle: `Discussion Phase ${batch.batchIndex} ${batch.timeRange}`,
    summary: fallback.overview,
    keyTopics: fallback.discussionTopics,
    keyPoints: fallback.keyPoints,
    decisions: fallback.decisions,
    actionItems: fallback.actionItems,
    qaItems: fallback.qaItems,
    highlights: fallback.highlights,
  };
}

/**
 * Reduce Phase: Combine intermediate batch summaries into a comprehensive final executive summary
 * Eliminates duplicates, preserves all names, timestamps, decisions, and action items.
 */
async function synthesizeFinalExecutiveSummary({
  title,
  batchSummaries = [],
  speakerAnalytics,
  durationMinutes = 30,
  participants = [],
  apiKey,
}) {
  const participantNames = participants
    .map((p) => (typeof p === 'string' ? p : p.name || p.email || 'Participant'))
    .join(', ');

  const timelineFormatted = batchSummaries
    .map((b, idx) => `--- SECTION ${idx + 1} (${b.timeRange}: ${b.phaseTitle}) ---\nSummary: ${b.summary}\nTopics: ${(b.keyTopics || []).join(', ')}\nDecisions: ${(b.decisions || []).join('; ')}\nKey Points: ${(b.keyPoints || []).join('; ')}`)
    .join('\n\n');

  if (apiKey && apiKey.length > 10) {
    const ai = new GoogleGenAI({ apiKey });
    const prompt = `You are an elite executive chief of staff synthesizing the COMPLETE, FULL-DURATION meeting summary for "${title}".
Total Duration: ${durationMinutes} minutes. Participants: ${participantNames || 'Listed in dialogue'}.
Total Discussion Sections analyzed: ${batchSummaries.length}.

CHRONOLOGICAL SECTION BREAKDOWN:
${timelineFormatted}

SYNTHESIS REQUIREMENTS:
1. FULL-DURATION COVERAGE: The summary must represent the entire meeting from start to finish.
2. OVERVIEW: 2-3 comprehensive paragraphs summarizing the core objective, major discussion arcs, consensus reached, and final outcomes.
3. COMPLETE DISCUSSION TIMELINE: Provide a synthesized array of chronological discussion phases spanning the meeting.
4. TOPICS DISCUSSED: Deduplicated list of all main agenda topics.
5. DECISIONS MADE: Deduplicated list of all official agreements and decisions.
6. KEY POINTS: Comprehensive, chronological bullet points of the most important updates and insights.
7. ACTION ITEMS: Deduplicated list of all tasks assigned to participants with { title, description, assignee, deadline, status }.
8. QUESTIONS AND ANSWERS: Array of questions raised and their answers with { question, askedBy, answer, answeredBy, timestamp }.
9. NEXT STEPS: Clear operational next steps for the team.

Return strictly valid JSON with keys: overview, summary, discussionTopics, keyPoints, decisions, nextSteps, questions, qaItems, actionItems, discussionTimeline.`;

    for (const model of CANDIDATE_MODELS) {
      try {
        const res = await Promise.race([
          ai.models.generateContent({
            model,
            contents: prompt,
            config: { responseMimeType: 'application/json' },
          }),
          new Promise((_, reject) => setTimeout(() => reject(new Error('Synthesis timeout (30s)')), 30000)),
        ]);

        if (res && res.text) {
          const parsed = JSON.parse(res.text);

          // Normalize questions to String array
          const questions = [];
          const qaItems = Array.isArray(parsed.qaItems) ? [...parsed.qaItems] : [];

          if (Array.isArray(parsed.questions)) {
            parsed.questions.forEach((q) => {
              if (typeof q === 'string') {
                questions.push(q);
              } else if (q && typeof q === 'object') {
                const text = q.question || JSON.stringify(q);
                questions.push(q.askedBy ? `${q.askedBy}: ${text}` : text);
                if (!qaItems.some((item) => item.question === text)) {
                  qaItems.push({
                    question: q.question || text,
                    askedBy: q.askedBy || '',
                    answer: q.answer || '',
                    answeredBy: q.answeredBy || '',
                    timestamp: q.timestamp || '',
                  });
                }
              }
            });
          }

          return {
            ...parsed,
            questions,
            qaItems,
            generatorType: `gemini:${model}`,
            isHeuristicFallback: false,
          };
        }
      } catch (err) {
        logger.warn(`[Synthesis AI] Model ${model} notice: ${err.message}`);
      }
    }
  }

  // Fallback synthesis combining intermediate batches deterministically
  const allTopics = new Set();
  const allPoints = [];
  const allDecisions = [];
  const allActions = [];
  const allQa = [];
  const allHighlights = [];

  batchSummaries.forEach((b) => {
    (b.keyTopics || []).forEach((t) => allTopics.add(t));
    (b.keyPoints || []).forEach((p) => allPoints.push(p));
    (b.decisions || []).forEach((d) => allDecisions.push(d));
    (b.actionItems || []).forEach((a) => allActions.push(a));
    (b.qaItems || []).forEach((q) => allQa.push(q));
    (b.highlights || []).forEach((h) => allHighlights.push(h));
  });

  const timeline = batchSummaries.map((b) => ({
    timeRange: b.timeRange,
    phaseTitle: b.phaseTitle,
    summary: b.summary,
    keyTopics: b.keyTopics,
  }));

  const overview = `The meeting "${title}" spanned ${durationMinutes} minutes with ${speakerAnalytics.speakers.length || participants.length} active participants. Over ${batchSummaries.length} distinct discussion phases, the team reviewed progress, resolved key questions, and committed to concrete next steps across the deliverables.`;

  return {
    overview,
    summary: overview,
    discussionTopics: Array.from(allTopics).slice(0, 15),
    discussionTimeline: timeline,
    keyPoints: allPoints.slice(0, 20),
    decisions: allDecisions.slice(0, 12),
    nextSteps: [
      'Complete designated action items as assigned across discussion phases.',
      'Track deliverable timelines and prepare progress updates for the next milestone sync.',
    ],
    questions: allQa.map((q) => typeof q === 'string' ? q : `${q.askedBy || 'Participant'}: ${q.question}`).slice(0, 12),
    qaItems: allQa.slice(0, 12),
    actionItems: allActions.slice(0, 15),
    highlights: allHighlights.slice(0, 12),
    generatorType: 'heuristic_nlp',
    isHeuristicFallback: true,
  };
}

/**
 * Main Full-Duration AI Summary Generator
 * Implements hierarchical Map-Reduce batching, intermediate progress saving,
 * and recovery resilience across meetings of any duration.
 */
export const generateMeetingAiSummaryService = async ({
  meetingId,
  title = 'Team Meeting',
  transcripts = [],
  participants = [],
  durationMinutes = 30,
  onProgress = null,
}) => {
  if (!transcripts || transcripts.length === 0) {
    throw new Error('No transcripts recorded for this meeting. Speech-to-text transcription must be recorded before generating summary.');
  }

  const { connected } = getDbStatus();
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();

  // Helper to persist intermediate progress to MongoDB and in-memory
  const saveProgress = async (progressPct, stageDesc, extraFields = {}) => {
    try {
      const updateData = {
        'aiSummary.status': progressPct >= 100 ? 'completed' : 'processing',
        'aiSummary.progress': Math.min(100, Math.max(0, Math.round(progressPct))),
        'aiSummary.currentStage': stageDesc,
        ...extraFields,
      };

      if (connected && meetingId) {
        await Meeting.findOneAndUpdate(
          { $or: [{ meetingId }, { meetingCode: meetingId }] },
          { $set: updateData }
        );
      }

      const memMeeting = inMemoryMeetings.find((m) => m.meetingId === meetingId || m.meetingCode === meetingId);
      if (memMeeting) {
        if (!memMeeting.aiSummary) memMeeting.aiSummary = {};
        memMeeting.aiSummary.status = progressPct >= 100 ? 'completed' : 'processing';
        memMeeting.aiSummary.progress = Math.min(100, Math.round(progressPct));
        memMeeting.aiSummary.currentStage = stageDesc;
      }

      if (typeof onProgress === 'function') {
        onProgress({ progress: progressPct, stage: stageDesc, ...extraFields });
      }
    } catch (saveErr) {
      logger.warn(`[Summary Progress] Notice saving progress: ${saveErr.message}`);
    }
  };

  await saveProgress(5, 'Organizing transcripts and computing speaker metrics...');

  // Compute speaker metrics across the complete transcript set
  const speakerAnalytics = calculateSpeakerAnalytics(transcripts, durationMinutes);

  // Divide full transcripts into chronological batches
  const batches = splitTranscriptsIntoBatches(transcripts, 25);
  const totalBatches = batches.length;
  await saveProgress(10, `Partitioned meeting into ${totalBatches} discussion section(s)...`, {
    'aiSummary.totalBatches': totalBatches,
    'aiSummary.completedBatches': 0,
  });

  logger.info(`[Summary Engine] Generating summary for "${title}" (${transcripts.length} segments, ${totalBatches} batches).`);

  // Map Phase: Process each batch sequentially with progress reporting
  const intermediateSummaries = [];
  for (let i = 0; i < totalBatches; i++) {
    const batch = batches[i];
    const batchProgress = Math.round(10 + ((i + 1) / totalBatches) * 65);
    await saveProgress(
      batchProgress,
      `Analyzing Section ${i + 1} of ${totalBatches} (${batch.timeRange})...`,
      { 'aiSummary.completedBatches': i }
    );

    const batchSummary = await summarizeTranscriptBatch({
      title,
      batch,
      apiKey,
    });

    intermediateSummaries.push(batchSummary);

    // Save intermediate summary to MongoDB
    if (connected && meetingId) {
      await Meeting.findOneAndUpdate(
        { $or: [{ meetingId }, { meetingCode: meetingId }] },
        {
          $set: {
            'aiSummary.completedBatches': i + 1,
            'aiSummary.intermediateSummaries': intermediateSummaries,
          },
        }
      );
    }
  }

  // Reduce Phase: Synthesize all batch summaries into a comprehensive final report
  await saveProgress(80, 'Synthesizing final executive summary and consolidating action items...');

  const synthesized = await synthesizeFinalExecutiveSummary({
    title,
    batchSummaries: intermediateSummaries,
    speakerAnalytics,
    durationMinutes,
    participants,
    apiKey,
  });

  // Build complete discussion timeline, merging synthesis with intermediate batch data
  const discussionTimeline = intermediateSummaries.map((b, idx) => {
    const aiPhase = (synthesized.discussionTimeline || [])[idx];
    return {
      timeRange: b.timeRange || aiPhase?.timeRange || `Phase ${idx + 1}`,
      phaseTitle: aiPhase?.phaseTitle || b.phaseTitle || `Discussion Phase ${idx + 1} (${b.timeRange})`,
      summary: aiPhase?.summary || aiPhase?.description || b.summary || '',
      keyTopics: (aiPhase?.keyTopics && aiPhase.keyTopics.length > 0) ? aiPhase.keyTopics : (b.keyTopics || []),
    };
  });

  // Build participant contributions with speaker attribution
  const participantContributions = speakerAnalytics.speakers.map((sp) => {
    // Collect contributions from action items and discussions
    const speakerActions = (synthesized.actionItems || [])
      .filter((a) => (a.assignee || '').toLowerCase().includes(sp.name.toLowerCase()))
      .map((a) => `Action Item: ${a.title}`);

    const contributions = [...(sp.keyContributions || []), ...speakerActions].slice(0, 4);

    return {
      name: sp.name,
      speakingTimeFormatted: sp.speakingTimeFormatted,
      durationSec: sp.durationSec,
      percentage: sp.percentage,
      turns: sp.turns,
      words: sp.words,
      keyContributions: contributions.length > 0 ? contributions : ['Participated in core discussion and alignment.'],
    };
  });

  // Format Action Items with unique IDs
  const formattedActionItems = (synthesized.actionItems || []).map((item, index) => ({
    id: item.id || `act_${Date.now()}_${index}_${Math.random().toString(36).substring(2, 6)}`,
    title: item.title || 'Untitled Action Item',
    description: item.description || '',
    assignee: item.assignee || 'Unassigned',
    deadline: item.deadline || 'Not specified',
    status: item.status || 'pending',
    completedAt: item.status === 'completed' ? new Date() : null,
  }));

  // Format Highlights with timestamps
  const formattedHighlights = (synthesized.highlights || []).map((h, index) => ({
    id: h.id || `hl_${Date.now()}_${index}_${Math.random().toString(36).substring(2, 6)}`,
    time: h.time || formatTimeOffset(h.offsetSeconds || index * 30),
    timestamp: new Date(),
    offsetSeconds: typeof h.offsetSeconds === 'number' ? h.offsetSeconds : index * 30,
    title: h.title || 'Important Moment',
    description: h.description || '',
    category: h.category || 'key_moment',
  }));

  // Validate completeness of transcripts and chunks
  const validationReport = validateTranscriptionCompleteness({
    meetingId: meetingId || title,
    transcripts,
    participants,
  });

  const finalStatus = validationReport.failedChunksCount > 0 ? 'partially_completed' : 'completed';

  const finalSummaryPayload = {
    status: finalStatus,
    progress: 100,
    currentStage: 'Completed',
    totalBatches,
    completedBatches: totalBatches,
    intermediateSummaries,
    overview: synthesized.overview || synthesized.summary || '',
    summary: synthesized.overview || synthesized.summary || '',
    discussionTopics: synthesized.discussionTopics || ['Discussion', 'Review', 'Next Steps'],
    discussionTimeline,
    keyPoints: synthesized.keyPoints || [],
    decisions: synthesized.decisions || [],
    nextSteps: synthesized.nextSteps || [],
    questions: (synthesized.questions || []).map((q) => {
      if (typeof q === 'string') return q;
      if (q && typeof q === 'object') return q.question || JSON.stringify(q);
      return String(q);
    }),
    qaItems: (synthesized.qaItems || []).map((q) => ({
      question: typeof q === 'string' ? q : q.question || '',
      askedBy: q.askedBy || '',
      answer: q.answer || '',
      answeredBy: q.answeredBy || '',
      timestamp: q.timestamp || '',
    })),
    participantContributions,
    actionItems: formattedActionItems,
    highlights: formattedHighlights,
    insights: {
      durationMinutes: Number(durationMinutes) || 30,
      totalParticipants: speakerAnalytics.speakers.length || participants.length || 1,
      discussionPointsCount: (synthesized.keyPoints || []).length,
      actionItemsCount: formattedActionItems.length,
      speakers: speakerAnalytics.speakers,
      engagementScore: speakerAnalytics.engagementScore,
    },
    validation: validationReport,
    completenessScore: validationReport.completenessScore,
    isHeuristicFallback: Boolean(synthesized.isHeuristicFallback),
    generatorType: synthesized.generatorType || (synthesized.isHeuristicFallback ? 'heuristic_nlp' : 'gemini_multimodal_llm'),
    unprocessedChunksCount: validationReport.hasUnprocessedChunks ? 1 : 0,
    failedChunksCount: validationReport.failedChunksCount,
    generatedAt: new Date(),
    isGenerated: true,
  };

  // Persist final completed summary in database
  if (connected && meetingId) {
    await Meeting.findOneAndUpdate(
      { $or: [{ meetingId }, { meetingCode: meetingId }] },
      { $set: { aiSummary: finalSummaryPayload } }
    );
  }

  const mem = inMemoryMeetings.find((m) => m.meetingId === meetingId || m.meetingCode === meetingId);
  if (mem) {
    mem.aiSummary = finalSummaryPayload;
  }

  if (typeof onProgress === 'function') {
    onProgress({ progress: 100, stage: 'Completed', summary: finalSummaryPayload });
  }

  logger.info(`[Summary Engine] Finished complete summary for "${title}" (${finalStatus}, ${validationReport.completenessScore}% completeness).`);
  return finalSummaryPayload;
};

/**
 * High-level coordinator: Finalizes remaining audio chunks, recovers eligible failed chunks,
 * and executes full-duration batch Map-Reduce summarization.
 */
export const finalizeAndSummarizeMeeting = async (meetingIdentifier, options = {}) => {
  logger.info(`[Finalize Coordinator] Starting end-of-meeting finalization for "${meetingIdentifier}"...`);
  const { connected } = getDbStatus();

  // Step 1: Wait for pending chunks and recover failed chunks
  const finalizeReport = await finalizeMeetingTranscription({
    meetingId: meetingIdentifier,
    maxWaitMs: options.maxWaitMs || 10000,
  });

  // Step 2: Fetch current meeting document
  let meeting = null;
  if (connected) {
    meeting = await Meeting.findOne({
      $or: [{ meetingId: meetingIdentifier }, { meetingCode: meetingIdentifier }],
    }).lean();
  } else {
    meeting = inMemoryMeetings.find(
      (m) => m.meetingId === meetingIdentifier || m.meetingCode === meetingIdentifier
    );
  }

  if (!meeting) {
    throw new Error(`Meeting "${meetingIdentifier}" not found for finalization.`);
  }

  const transcripts = finalizeReport.transcripts || meeting.transcripts || [];

  if (transcripts.length === 0) {
    logger.info(`[Finalize Coordinator] No transcripts recorded for "${meetingIdentifier}". Skipping summary generation.`);
    if (connected) {
      await Meeting.findByIdAndUpdate(meeting._id, {
        $set: {
          'aiSummary.status': 'idle',
          'aiSummary.currentStage': 'No spoken audio was captured.',
          'aiSummary.progress': 0,
        },
      });
    }
    return null;
  }

  // Calculate duration
  let duration = Number(meeting.durationMinutes) || 30;
  if (meeting.startTime && meeting.endTime) {
    const diffMs = new Date(meeting.endTime).getTime() - new Date(meeting.startTime).getTime();
    if (diffMs > 0) duration = Math.round(diffMs / 60000);
  }

  // Step 3: Run Full-Duration Map-Reduce Summarization
  const summary = await generateMeetingAiSummaryService({
    meetingId: meeting.meetingId || meeting.meetingCode || meetingIdentifier,
    title: meeting.title || 'Team Meeting',
    transcripts,
    participants: meeting.participants || [],
    durationMinutes: duration,
    onProgress: options.onProgress || null,
  });

  return summary;
};

/**
 * Backend Restart Recovery Routine
 * Resumes any unfinished meeting summaries if the server restarted mid-process.
 */
export const resumeUnfinishedMeetingSummaries = async () => {
  try {
    const { connected } = getDbStatus();
    if (!connected) return;

    const unfinishedMeetings = await Meeting.find({
      'aiSummary.status': { $in: ['processing', 'pending'] },
    }).lean();

    if (unfinishedMeetings.length === 0) return;

    logger.info(`[Restart Recovery] Found ${unfinishedMeetings.length} unfinished meeting summaries. Resuming...`);

    for (const m of unfinishedMeetings) {
      const mid = m.meetingId || m.meetingCode;
      if (!mid) continue;
      finalizeAndSummarizeMeeting(mid).catch((err) => {
        logger.warn(`[Restart Recovery] Resume failed for meeting ${mid}: ${err.message}`);
      });
    }
  } catch (err) {
    logger.warn(`[Restart Recovery] Notice during startup scan: ${err.message}`);
  }
};

export default generateMeetingAiSummaryService;
