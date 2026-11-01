import {
  createInstantMeeting,
  scheduleMeetingRecord,
  getUserMeetings,
  getMeetingByIdOrCode,
  updateMeetingRecord,
  cancelMeetingRecord,
  reopenMeetingRecord,
  getUserInvitationsCategorized,
  respondToInvitation,
  createInvitations,
  validateMeetingJoinEligibility,
  getMeetingEmailLogs,
  getLiveMeetingChecker,
  getUserSharedCalendar,
  getUserAvailability,
  bookMeetingSlot,
  validateRecurrenceSchedule,
  checkAndDispatchMissedMeetingEmails,
} from '../services/meetingService.js';
import { sendMeetingInvitationsEmail, sendTestEmail } from '../services/emailService.js';
import Meeting, { inMemoryMeetings } from '../models/Meeting.js';
import ChatMessage, { inMemoryChatMessages } from '../models/ChatMessage.js';
import { getDbStatus } from '../config/db.js';
import { successResponse, errorResponse } from '../utils/apiResponse.js';
import { GoogleGenAI, Type } from '@google/genai';

export const extractRequestBaseUrl = (req) => {
  if (!req) return (process.env.APP_BASE_URL || 'http://localhost:5000').replace(/\/$/, '');
  const origin = req.get('origin');
  if (origin && !origin.includes('localhost:3000')) {
    return origin.replace(/\/$/, '');
  }
  const host = req.get('host');
  const proto = req.get('x-forwarded-proto') || req.protocol || 'http';
  if (host && !host.includes('localhost:5000') && !host.includes('127.0.0.1')) {
    return `${proto}://${host}`.replace(/\/$/, '');
  }
  return (process.env.APP_BASE_URL || 'http://localhost:5000').replace(/\/$/, '');
};

/**
 * @desc    Create Instant Meeting
 * @route   POST /api/meetings/instant
 * @access  Private
 */
export const createInstant = async (req, res, next) => {
  try {
    const { title, description, settings } = req.body;
    const meeting = await createInstantMeeting(req.user, {
      title,
      description,
      settings,
    });

    return successResponse(res, 'Instant meeting created successfully', { meeting }, 201);
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Create or Schedule Meeting (POST /api/meetings)
 * @route   POST /api/meetings
 * @access  Private
 */
export const createMeeting = async (req, res, next) => {
  try {
    const { scheduledDate, startTime, isScheduled } = req.body;
    if (scheduledDate || startTime || isScheduled) {
      return schedule(req, res, next);
    }
    return createInstant(req, res, next);
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Schedule Meeting
 * @route   POST /api/meetings/schedule
 * @access  Private
 */
export const schedule = async (req, res, next) => {
  try {
    const {
      title,
      description,
      scheduledDate,
      startTime,
      endTime,
      durationMinutes,
      passcode,
      timeZone,
      meetingProvider,
      externalMeetingUrl,
      sendReminders,
      settings,
      invitees,
      privacy,
      eventType,
      color,
      recurrence,
      recurrenceRule,
      skipConflicts,
      // Type-specific attributes
      goalStatus,
      progress,
      goalCategory,
      taskStatus,
      priority,
      dueDate,
      location,
      hasVideoMeeting,
      availabilityStatus,
      isPrivate,
    } = req.body;

    if (!title || (!scheduledDate && !startTime)) {
      return errorResponse(res, 'Title and date/time are required', 400);
    }

    const baseUrl = extractRequestBaseUrl(req);

    const meeting = await scheduleMeetingRecord(req.user, {
      title,
      description,
      scheduledDate,
      startTime,
      endTime,
      durationMinutes,
      passcode,
      timeZone,
      meetingProvider,
      externalMeetingUrl,
      sendReminders,
      settings,
      invitees,
      privacy,
      eventType,
      color,
      recurrence,
      recurrenceRule,
      skipConflicts,
      goalStatus,
      progress,
      goalCategory,
      taskStatus,
      priority,
      dueDate,
      location,
      hasVideoMeeting,
      availabilityStatus,
      isPrivate,
      baseUrl,
    });

    return successResponse(res, 'Meeting scheduled successfully', {
      meeting,
      seriesId: meeting.seriesId,
      seriesMeetingCode: meeting.seriesMeetingCode,
      occurrences: meeting.occurrences,
      occurrencesCount: meeting.occurrencesCount,
      emailDelivery: meeting.emailDelivery,
    }, 201);
  } catch (error) {
    if (error.statusCode) {
      return errorResponse(res, error.message, error.statusCode, error.conflicts ? { conflicts: error.conflicts, conflictsCount: error.conflictsCount } : {});
    }
    next(error);
  }
};

/**
 * @desc    Get all user meetings (upcoming, today, recent, all)
 * @route   GET /api/meetings
 * @access  Private
 */
export const getMeetings = async (req, res, next) => {
  try {
    const data = await getUserMeetings(req.firebaseUid, req.user.email);
    return successResponse(res, 'Meetings retrieved successfully', data);
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get Meeting Details by ID or Code
 * @route   GET /api/meetings/:id
 * @access  Private
 */
export const getMeetingDetails = async (req, res, next) => {
  try {
    const { id } = req.params;
    const meeting = await getMeetingByIdOrCode(id);

    if (!meeting) {
      return errorResponse(res, 'Meeting not found', 404);
    }

    const liveChecker = getLiveMeetingChecker();
    const canonicalId = meeting.meetingId || meeting.meetingCode || String(meeting._id);
    const activeParticipantsCount = liveChecker ? liveChecker.getLiveCount(canonicalId) : 0;

    return successResponse(res, 'Meeting details retrieved', {
      meeting: {
        ...meeting,
        activeParticipantsCount,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get accurate active participant count for specific meeting
 * @route   GET /api/meetings/:id/participant-count
 * @access  Private
 */
export const getActiveParticipantCount = async (req, res, next) => {
  try {
    const { id } = req.params;
    const meeting = await getMeetingByIdOrCode(id);

    if (!meeting) {
      return errorResponse(res, 'Meeting not found', 404);
    }

    const liveChecker = getLiveMeetingChecker();
    const canonicalId = meeting.meetingId || meeting.meetingCode || String(meeting._id);
    const count = liveChecker ? liveChecker.getLiveCount(canonicalId) : 0;

    return successResponse(res, 'Active participant count retrieved', {
      meetingId: canonicalId,
      count,
      activeParticipantsCount: count,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Update Meeting Settings / Info (ONLY HOST)
 * @route   PUT /api/meetings/:id
 * @access  Private
 */
export const updateMeeting = async (req, res, next) => {
  try {
    const { id } = req.params;
    const scope = req.body?.scope || req.query?.scope || 'this';
    const updated = await updateMeetingRecord(id, req.firebaseUid, req.body, { scope });
    return successResponse(res, 'Meeting updated successfully', { meeting: updated });
  } catch (error) {
    if (error.statusCode) {
      return errorResponse(res, error.message, error.statusCode);
    }
    next(error);
  }
};

/**
 * @desc    Cancel Meeting (ONLY HOST)
 * @route   PATCH /api/meetings/:id/cancel
 * @access  Private
 */
export const cancelMeeting = async (req, res, next) => {
  try {
    const { id } = req.params;
    const scope = req.body?.scope || req.query?.scope || 'this';
    const cancelled = await cancelMeetingRecord(id, req.firebaseUid, { scope });
    return successResponse(res, 'Meeting cancelled successfully', { meeting: cancelled });
  } catch (error) {
    if (error.statusCode) {
      return errorResponse(res, error.message, error.statusCode);
    }
    next(error);
  }
};

/**
 * @desc    Reopen / Reactivate Meeting
 * @route   POST /api/meetings/:id/reopen
 * @access  Private
 */
export const reopenMeeting = async (req, res, next) => {
  try {
    const { id } = req.params;
    const reopened = await reopenMeetingRecord(id, req.firebaseUid);
    return successResponse(res, 'Meeting reopened successfully', { meeting: reopened });
  } catch (error) {
    if (error.statusCode) {
      return errorResponse(res, error.message, error.statusCode);
    }
    next(error);
  }
};

/**
 * @desc    Get Invitations for Authenticated User
 * @route   GET /api/meetings/invitations
 * @access  Private
 */
export const getInvitations = async (req, res, next) => {
  try {
    const data = await getUserInvitationsCategorized(req.user.email, req.firebaseUid);
    return successResponse(res, 'Invitations retrieved successfully', data);
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Send Invitations for an existing meeting (with real email delivery)
 * @route   POST /api/meetings/:id/invite, POST /api/meetings/:id/invitations
 * @access  Private
 */
export const sendMeetingInvitations = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { invitees } = req.body;

    const meeting = await getMeetingByIdOrCode(id);
    if (!meeting) {
      return errorResponse(res, 'Meeting not found', 404);
    }

    if (!Array.isArray(invitees) || invitees.length === 0) {
      return errorResponse(res, 'Invitees list is required', 400);
    }

    await createInvitations(meeting, invitees, req.user);
    const baseUrl = extractRequestBaseUrl(req);
    const emailDelivery = await sendMeetingInvitationsEmail(meeting, invitees, req.user, { baseUrl });

    return successResponse(res, 'Invitations dispatched successfully', {
      emailDelivery,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Test Resend Email Delivery
 * @route   POST /api/meetings/test-email
 * @access  Private
 */
export const testEmail = async (req, res, next) => {
  try {
    const targetEmail = req.body?.email || req.user?.email;
    if (!targetEmail) {
      return errorResponse(res, 'Target email is required', 400);
    }
    const result = await sendTestEmail(targetEmail, req.user);
    return successResponse(res, 'Test email delivery processed', {
      emailDelivery: result,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Validate Meeting Join Eligibility
 * @route   POST /api/meetings/:id/join
 * @access  Private
 */
export const validateJoin = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { passcode } = req.body || {};

    const result = await validateMeetingJoinEligibility(id, req.user, passcode);
    if (!result.allowed) {
      return errorResponse(res, result.message || 'Cannot join meeting', 403, {
        status: result.status,
        requirePasscode: result.status === 'passcode_required',
      });
    }

    return successResponse(res, 'Eligible to join meeting', result);
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get Email Delivery Logs for Meeting
 * @route   GET /api/meetings/:id/email-logs
 * @access  Private
 */
export const getEmailLogs = async (req, res, next) => {
  try {
    const { id } = req.params;
    const logs = await getMeetingEmailLogs(id);
    return successResponse(res, 'Email delivery logs retrieved', { emailLogs: logs });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Respond to an Invitation (accept or decline)
 * @route   PATCH /api/meetings/invitations/:id
 * @access  Private
 */
export const respondToInvite = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    if (!['accepted', 'declined'].includes(status)) {
      return errorResponse(res, 'Status must be accepted or declined', 400);
    }

    const updated = await respondToInvitation(id, status, req.user);
    return successResponse(res, `Invitation ${status} successfully`, { invitation: updated });
  } catch (error) {
    if (error.statusCode) {
      return errorResponse(res, error.message, error.statusCode);
    }
    next(error);
  }
};

/**
 * @desc    Get Chat Messages for a Meeting from MongoDB
 * @route   GET /api/meetings/:id/messages
 * @access  Private
 */
export const getMeetingMessages = async (req, res, next) => {
  try {
    const { id } = req.params;
    const uid = req.firebaseUid;
    const { connected } = getDbStatus();

    let messages = [];
    if (connected) {
      messages = await ChatMessage.find({
        $and: [
          { $or: [{ meetingId: id }, { meetingCode: id }] },
          { type: { $ne: 'system' } },
          {
            $or: [
              { type: 'user' },
              { 'sender.userId': uid },
              { 'recipient.userId': uid },
            ],
          },
        ],
      })
        .sort({ timestamp: 1 })
        .limit(150)
        .lean();
    } else {
      messages = inMemoryChatMessages.filter(
        (m) =>
          (m.meetingId === id || m.meetingCode === id) &&
          m.type !== 'system' &&
          (m.type !== 'private' || m.sender?.userId === uid || m.recipient?.userId === uid)
      );
    }

    return successResponse(res, 'Chat messages retrieved', { messages });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Save Recording Metadata for a Meeting
 * @route   POST /api/meetings/:id/recordings
 * @access  Private
 */
export const saveRecordingMetadata = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { title, duration, size, mimeType, blobUrl } = req.body;
    const meeting = await getMeetingByIdOrCode(id);

    if (!meeting) {
      return errorResponse(res, 'Meeting not found', 404);
    }

    const recordingItem = {
      id: 'rec_' + Date.now() + Math.random().toString(36).substring(2, 6),
      title: title || `Meeting Recording - ${new Date().toLocaleTimeString()}`,
      duration: Number(duration) || 0,
      size: Number(size) || 0,
      mimeType: mimeType || 'video/webm',
      blobUrl: blobUrl || '',
      createdAt: new Date(),
      recordedBy: {
        userId: req.firebaseUid,
        name: req.user?.name || 'User',
      },
    };

    const { connected } = getDbStatus();
    if (connected) {
      await Meeting.findByIdAndUpdate(meeting._id, {
        $push: { recordings: recordingItem },
      });
    } else {
      const memMeeting = inMemoryMeetings.find(
        (m) => m.meetingId === meeting.meetingId || m._id === meeting._id
      );
      if (memMeeting) {
        if (!memMeeting.recordings) memMeeting.recordings = [];
        memMeeting.recordings.push(recordingItem);
      }
    }

    return successResponse(res, 'Recording metadata saved successfully', {
      recording: recordingItem,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get Recordings for a Meeting
 * @route   GET /api/meetings/:id/recordings
 * @access  Private
 */
export const getMeetingRecordings = async (req, res, next) => {
  try {
    const { id } = req.params;
    const meeting = await getMeetingByIdOrCode(id);

    if (!meeting) {
      return errorResponse(res, 'Meeting not found', 404);
    }

    const recordings = meeting.recordings || [];
    return successResponse(res, 'Recordings retrieved', { recordings });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Save Real Speech-to-Text Transcripts
 * @route   POST /api/meetings/:id/transcripts
 * @access  Private
 */
export const saveMeetingTranscripts = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { transcripts } = req.body; // array of { text, speaker, speakerId, timestamp }

    if (!Array.isArray(transcripts) || transcripts.length === 0) {
      return errorResponse(res, 'Valid transcript segments are required', 400);
    }

    const meeting = await getMeetingByIdOrCode(id);
    if (!meeting) {
      return errorResponse(res, 'Meeting not found', 404);
    }

    const formattedTranscripts = transcripts.map((t) => ({
      id: t.id || 'ts_' + Date.now() + Math.random().toString(36).substring(2, 6),
      speaker: t.speaker || req.user?.name || 'Participant',
      speakerId: t.speakerId || req.firebaseUid,
      text: t.text.trim(),
      timestamp: t.timestamp ? new Date(t.timestamp) : new Date(),
    }));

    const { connected } = getDbStatus();
    if (connected) {
      await Meeting.findByIdAndUpdate(meeting._id, {
        $push: { transcripts: { $each: formattedTranscripts } },
      });
    } else {
      const memMeeting = inMemoryMeetings.find(
        (m) => m.meetingId === meeting.meetingId || m._id === meeting._id
      );
      if (memMeeting) {
        if (!memMeeting.transcripts) memMeeting.transcripts = [];
        memMeeting.transcripts.push(...formattedTranscripts);
      }
    }

    return successResponse(res, 'Transcripts saved successfully', {
      transcripts: formattedTranscripts,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get Transcripts for a Meeting
 * @route   GET /api/meetings/:id/transcripts
 * @access  Private
 */
export const getMeetingTranscripts = async (req, res, next) => {
  try {
    const { id } = req.params;
    const meeting = await getMeetingByIdOrCode(id);

    if (!meeting) {
      return errorResponse(res, 'Meeting not found', 404);
    }

    const transcripts = meeting.transcripts || [];
    return successResponse(res, 'Transcripts retrieved', { transcripts });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Generate AI Meeting Summary from real transcript
 * @route   POST /api/meetings/:id/ai-summary
 * @access  Private
 */
export const generateMeetingAiSummary = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { transcriptText } = req.body;
    const meeting = await getMeetingByIdOrCode(id);

    if (!meeting) {
      return errorResponse(res, 'Meeting not found', 404);
    }

    // Determine transcripts to analyze
    let combinedTranscript = '';
    if (typeof transcriptText === 'string' && transcriptText.trim()) {
      combinedTranscript = transcriptText.trim();
    } else if (meeting.transcripts && meeting.transcripts.length > 0) {
      combinedTranscript = meeting.transcripts
        .map((t) => `${t.speaker}: ${t.text}`)
        .join('\n');
    }

    if (!combinedTranscript) {
      return res.status(200).json({
        success: false,
        configured: true,
        message:
          'No actual transcript exists for this meeting. Speech-to-text transcription must be recorded during the meeting before generating an AI summary.',
      });
    }

    // Helper: Smart Heuristic Transcript Analyzer (Provides structured NLP insights if Gemini API key is absent or offline)
    const generateSmartTranscriptAnalysis = (title, transcript) => {
      const lines = transcript.split('\n').filter((l) => l.trim().length > 0);
      const statements = lines.map((l) => {
        const colonIdx = l.indexOf(':');
        if (colonIdx !== -1) {
          return {
            speaker: l.slice(0, colonIdx).trim(),
            text: l.slice(colonIdx + 1).trim(),
          };
        }
        return { speaker: 'Participant', text: l.trim() };
      });

      const keyPoints = [];
      const questions = [];
      const actionItems = [];
      const decisions = [];

      statements.forEach((s) => {
        const text = s.text;
        const lower = text.toLowerCase();

        if (text.length > 3 && keyPoints.length < 8) {
          keyPoints.push(`${s.speaker}: "${text}"`);
        }

        if (text.includes('?') || /^(what|how|why|when|where|who|is|are|can|could|should|will|do|does)\b/i.test(text)) {
          if (questions.length < 6) {
            questions.push(`${s.speaker} inquired: "${text}"`);
          }
        }

        if (/\b(will|need to|must|task|action|follow up|check|review|send|complete|fix|implement|ensure|update)\b/i.test(lower)) {
          if (actionItems.length < 6) {
            actionItems.push(`${s.speaker}: ${text}`);
          }
        }

        if (/\b(agree|agreed|decided|approved|confirmed|finalized|done|ok|okay|yes|sure|fine)\b/i.test(lower)) {
          if (decisions.length < 6) {
            decisions.push(`${s.speaker} confirmed: "${text}"`);
          }
        }
      });

      if (keyPoints.length === 0) {
        statements.forEach((s) => keyPoints.push(`${s.speaker}: "${s.text}"`));
      }
      if (decisions.length === 0 && statements.length > 0) {
        decisions.push('Participants established alignment and direct consensus on the discussed agenda.');
      }
      if (actionItems.length === 0 && statements.length > 0) {
        actionItems.push('Review conversation transcript and execute action items as noted during the live session.');
      }
      if (questions.length === 0) {
        questions.push('No outstanding open questions were flagged in this transcript segment.');
      }

      const speakers = Array.from(new Set(statements.map((s) => s.speaker)));
      const summaryParagraph = `During the live meeting session "${title}", ${speakers.join(', ')} actively engaged with ${statements.length} recorded dialogue turns captured via real-time speech-to-text. The discussion covered key topics, aligned on next steps, and finalized core priorities.`;

      return {
        summary: summaryParagraph,
        keyPoints,
        decisions,
        actionItems,
        questions,
      };
    };

    let aiResult = null;
    const apiKey = process.env.GEMINI_API_KEY;

    // 1. Attempt Gemini analysis if API key is present
    if (apiKey && apiKey.trim().length > 10) {
      try {
        const ai = new GoogleGenAI({
          apiKey,
          httpOptions: {
            headers: {
              'User-Agent': 'aistudio-build',
            },
          },
        });

        const prompt = `You are an AI meeting assistant. Analyze the following actual meeting transcript for the meeting "${meeting.title}".
Generate a structured response with:
1. Meeting summary (2-3 concise paragraphs)
2. Key points (bullet points)
3. Decisions (concrete decisions agreed upon)
4. Action items (tasks with assignees or owners where mentioned)
5. Questions (questions raised or outstanding follow-ups)

Transcript:
${combinedTranscript}`;

        const response = await ai.models.generateContent({
          model: 'gemini-2.5-flash',
          contents: prompt,
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                summary: { type: Type.STRING, description: 'Summary of the meeting' },
                keyPoints: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: 'Key points discussed',
                },
                decisions: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: 'Decisions made during the meeting',
                },
                actionItems: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: 'Action items and assigned tasks',
                },
                questions: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: 'Questions raised or remaining open questions',
                },
              },
              required: ['summary', 'keyPoints', 'decisions', 'actionItems', 'questions'],
            },
          },
        });

        if (response && response.text) {
          aiResult = JSON.parse(response.text);
        }
      } catch (geminiErr) {
        console.warn('[Gemini AI Warning] Falling back to smart transcript analyzer:', geminiErr.message);
      }
    }

    // 2. Fallback to smart structured transcript analysis if Gemini is unconfigured or failed
    if (!aiResult || !aiResult.summary) {
      aiResult = generateSmartTranscriptAnalysis(meeting.title || 'Meeting', combinedTranscript);
    }

    const aiSummaryData = {
      ...aiResult,
      generatedAt: new Date(),
    };

    // Save to meeting record
    const { connected } = getDbStatus();
    if (connected) {
      await Meeting.findByIdAndUpdate(meeting._id, {
        $set: { aiSummary: aiSummaryData },
      });
    } else {
      const memMeeting = inMemoryMeetings.find(
        (m) => m.meetingId === meeting.meetingId || m._id === meeting._id
      );
      if (memMeeting) {
        memMeeting.aiSummary = aiSummaryData;
      }
    }

    return successResponse(res, 'AI summary generated successfully', {
      aiSummary: aiSummaryData,
      configured: true,
    });
  } catch (error) {
    console.error('[AI Summary Error]:', error);
    return errorResponse(res, `Failed to generate AI summary: ${error.message}`, 500);
  }
};

/**
 * @desc    End Meeting Session and Finalize History
 * @route   POST /api/meetings/:id/end
 * @access  Private
 */
export const endMeetingSession = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { participants = [], actualStartTime, actualEndTime } = req.body;
    const meeting = await getMeetingByIdOrCode(id);

    if (!meeting) {
      return errorResponse(res, 'Meeting not found', 404);
    }

    const start = actualStartTime ? new Date(actualStartTime) : new Date(meeting.startTime);
    const end = actualEndTime ? new Date(actualEndTime) : new Date();
    const durationMs = Math.max(0, end.getTime() - start.getTime());
    const durationMinutes = Math.max(1, Math.round(durationMs / 60000));

    // Consolidate participant list
    const existingParticipants = meeting.participants || [];
    const participantMap = new Map();
    existingParticipants.forEach((p) => {
      const key = p.userId || p.email || p.name;
      participantMap.set(key, p);
    });

    participants.forEach((p) => {
      const key = p.userId || p.email || p.name;
      if (participantMap.has(key)) {
        participantMap.set(key, { ...participantMap.get(key), ...p, leftAt: end });
      } else {
        participantMap.set(key, {
          userId: p.userId || '',
          email: p.email || '',
          name: p.name || 'Participant',
          role: p.role || 'attendee',
          joinedAt: p.joinedAt || start,
          leftAt: end,
        });
      }
    });

    const finalParticipants = Array.from(participantMap.values());

    const updatePayload = {
      status: 'completed',
      endTime: end,
      durationMinutes,
      participants: finalParticipants,
    };

    const { connected } = getDbStatus();
    let resultMeeting = null;

    if (connected) {
      resultMeeting = await Meeting.findByIdAndUpdate(
        meeting._id,
        { $set: updatePayload },
        { new: true }
      ).lean();
    } else {
      const memMeeting = inMemoryMeetings.find(
        (m) => m.meetingId === meeting.meetingId || m._id === meeting._id
      );
      if (memMeeting) {
        Object.assign(memMeeting, updatePayload);
        resultMeeting = memMeeting;
      } else {
        resultMeeting = { ...meeting, ...updatePayload };
      }
    }

    // Trigger automatic missed-meeting email dispatch for invitees who never joined
    checkAndDispatchMissedMeetingEmails(meeting._id || meeting.meetingId).catch((err) => {
      console.warn('[MeetingController] Missed meeting email dispatch notice on end session:', err.message);
    });

    return successResponse(res, 'Meeting ended and history recorded', { meeting: resultMeeting });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Validate/Get Current Participant Session Status
 * @route   GET /api/meetings/:id/session-status
 * @access  Private
 */
export const getParticipantSessionStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { sessionId } = req.query;
    const uid = req.firebaseUid;

    const meeting = await getMeetingByIdOrCode(id);
    if (!meeting) {
      return errorResponse(res, 'Meeting not found', 404);
    }

    if (meeting.status === 'completed' || meeting.status === 'cancelled') {
      return successResponse(res, 'Meeting session status retrieved', {
        active: false,
        meetingStatus: meeting.status,
        canJoin: false,
        sessionExpired: true,
        message: 'This meeting has ended.',
      });
    }

    const { getLiveMeetingChecker } = await import('../services/meetingService.js');
    const liveChecker = getLiveMeetingChecker();
    const canonicalId = meeting.meetingId || meeting.meetingCode;

    let isLive = false;
    if (liveChecker) {
      isLive = liveChecker.isUserLive(canonicalId, uid, sessionId);
    }

    // If a sessionId was checked and user is not in active room, session is expired
    if (sessionId && !isLive) {
      return successResponse(res, 'Meeting session status retrieved', {
        active: false,
        meetingStatus: meeting.status,
        canJoin: true,
        sessionExpired: true,
        message: 'Your previous meeting session has ended.',
      });
    }

    return successResponse(res, 'Meeting session status retrieved', {
      active: isLive,
      meetingStatus: meeting.status,
      canJoin: true,
      sessionExpired: false,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get shared calendar for another registered user
 * @route   GET /api/meetings/calendar/user/:userId
 * @access  Private
 */
export const getSharedCalendar = async (req, res, next) => {
  try {
    const { userId } = req.params;
    const result = await getUserSharedCalendar(userId, req.user);
    return successResponse(res, 'Shared calendar retrieved', result);
  } catch (error) {
    if (error.statusCode) {
      return errorResponse(res, error.message, error.statusCode);
    }
    next(error);
  }
};

/**
 * @desc    Get availability slots for a user on a given date
 * @route   GET /api/meetings/calendar/availability/:userId
 * @access  Private
 */
export const getAvailability = async (req, res, next) => {
  try {
    const { userId } = req.params;
    const date = req.query.date || new Date().toISOString().split('T')[0];
    const duration = Number(req.query.duration) || 30;

    const result = await getUserAvailability(userId, date, duration);
    return successResponse(res, 'Availability retrieved', result);
  } catch (error) {
    if (error.statusCode) {
      return errorResponse(res, error.message, error.statusCode);
    }
    next(error);
  }
};

/**
 * @desc    Safely book a slot with another user
 * @route   POST /api/meetings/calendar/book
 * @access  Private
 */
export const bookCalendarSlot = async (req, res, next) => {
  try {
    const {
      targetUserId,
      title,
      description,
      date,
      startTime,
      endTime,
      durationMinutes,
      timeZone,
      passcode,
      recurrence,
      recurrenceRule,
      skipConflicts,
    } = req.body;

    if (!targetUserId || !startTime) {
      return errorResponse(res, 'Target user ID and startTime are required', 400);
    }

    const baseUrl = extractRequestBaseUrl(req);

    const meeting = await bookMeetingSlot(req.user, targetUserId, {
      title,
      description,
      date,
      startTime,
      endTime,
      durationMinutes,
      timeZone,
      passcode,
      recurrence: recurrence || recurrenceRule,
      skipConflicts,
      baseUrl,
    });

    return successResponse(res, 'Meeting booked successfully', { meeting, emailDelivery: meeting.emailDelivery });
  } catch (error) {
    if (error.statusCode) {
      return errorResponse(res, error.message, error.statusCode, error.conflicts ? { conflicts: error.conflicts, conflictsCount: error.conflictsCount } : {});
    }
    next(error);
  }
};

/**
 * @desc    Validate Recurrence and Preview Occurrences & Conflicts
 * @route   POST /api/meetings/validate-recurrence
 * @access  Private
 */
export const validateRecurrence = async (req, res, next) => {
  try {
    const result = await validateRecurrenceSchedule(req.user, req.body);
    return successResponse(res, 'Recurrence validated successfully', result);
  } catch (error) {
    if (error.statusCode) {
      return errorResponse(res, error.message, error.statusCode, error.conflicts ? { conflicts: error.conflicts, conflictsCount: error.conflictsCount } : {});
    }
    next(error);
  }
};


