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
import { sendMeetingInvitationsEmail, sendTestEmail, sendMeetingSummaryEmail } from '../services/emailService.js';
import Meeting, { inMemoryMeetings } from '../models/Meeting.js';
import ChatMessage, { inMemoryChatMessages } from '../models/ChatMessage.js';
import { getDbStatus } from '../config/db.js';
import { successResponse, errorResponse } from '../utils/apiResponse.js';
import { generateMeetingAiSummaryService, finalizeAndSummarizeMeeting } from '../services/aiSummaryService.js';
import { transcribeAudioChunk, validateTranscriptionCompleteness, finalizeMeetingTranscription } from '../services/sttService.js';
import { spoolAudioChunk } from '../services/audioSpoolService.js';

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
    const userEmail = (req.user?.email || '').toLowerCase().trim();
    const data = await getUserMeetings(req.firebaseUid, userEmail);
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
    const userEmail = (req.user?.email || '').toLowerCase().trim();
    const data = await getUserInvitationsCategorized(userEmail, req.firebaseUid);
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
 * @desc    Transcribe an audio chunk from a meeting participant (Sarvam Saaras V4 / Gemini Multimodal)
 * @route   POST /api/meetings/:id/transcribe-chunk
 * @access  Private
 */
export const transcribeMeetingAudioChunk = async (req, res, next) => {
  try {
    const { id } = req.params;
    const {
      audioBase64,
      mimeType = 'audio/webm',
      speaker,
      speakerId,
      chunkId,
      sequenceIndex = 0,
      timestamp,
      languageHint = 'multilingual',
    } = req.body;

    if (!audioBase64) {
      return errorResponse(res, 'audioBase64 payload is required', 400);
    }

    const meeting = await getMeetingByIdOrCode(id);
    if (!meeting) {
      return errorResponse(res, 'Meeting not found', 404);
    }

    const resolvedMid = meeting.meetingId || meeting.meetingCode || id;
    const finalChunkId = chunkId || `chk_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const finalSeq = Number(sequenceIndex) || 0;

    // STEP 1: Persist atomically to disk (Write-Ahead Log)
    try {
      await spoolAudioChunk({
        meetingId: resolvedMid,
        chunkId: finalChunkId,
        sequenceIndex: finalSeq,
        speaker: speaker || req.user?.name || 'Participant',
        speakerId: speakerId || req.firebaseUid || '',
        mimeType,
        languageHint,
        timestamp: timestamp ? new Date(timestamp) : new Date(),
        audioBase64,
      });
    } catch (spoolErr) {
      return errorResponse(res, `Durable storage failure: ${spoolErr.message}`, 500);
    }

    const audioBuffer = Buffer.from(audioBase64, 'base64');
    const segment = await transcribeAudioChunk({
      meetingId: resolvedMid,
      audioBuffer,
      mimeType,
      speakerName: speaker || req.user?.name || 'Participant',
      speakerId: speakerId || req.firebaseUid || '',
      chunkId: finalChunkId,
      sequenceIndex: finalSeq,
      timestamp: timestamp ? new Date(timestamp) : new Date(),
      languageHint,
    });

    if (segment && segment.text) {
      const formatted = {
        id: segment.id || `tr_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
        speaker: segment.speaker,
        speakerId: segment.speakerId,
        text: segment.text,
        timestamp: segment.timestamp,
        language: segment.language || 'auto',
        engine: segment.engine || 'multimodal',
        chunkId: segment.id,
        sequenceIndex: segment.sequenceIndex || 0,
        isVerbatim: true,
      };

      const { connected } = getDbStatus();
      if (connected) {
        await Meeting.findByIdAndUpdate(meeting._id, {
          $push: { transcripts: formatted },
        });
      } else {
        const memMeeting = inMemoryMeetings.find(
          (m) => m.meetingId === meeting.meetingId || m._id === meeting._id
        );
        if (memMeeting) {
          if (!memMeeting.transcripts) memMeeting.transcripts = [];
          memMeeting.transcripts.push(formatted);
        }
      }

      // Clean up WAL file upon verified persistence
      try {
        const { cleanupChunkWal } = await import('../services/audioSpoolService.js');
        await cleanupChunkWal(resolvedMid, finalChunkId);
      } catch (_) {}

      return successResponse(res, 'Chunk transcribed successfully', { segment: formatted });
    }

    const isQueued = Boolean(segment?.queued || segment?.rateLimited);
    if (!isQueued) {
      try {
        const { cleanupChunkWal } = await import('../services/audioSpoolService.js');
        await cleanupChunkWal(resolvedMid, finalChunkId);
      } catch (_) {}
    }

    return successResponse(res, isQueued ? 'Chunk queued for retry' : 'Chunk processed (silence)', {
      segment: null,
      isSilence: !isQueued,
      queued: isQueued,
      rateLimited: Boolean(segment?.rateLimited),
      chunkId: finalChunkId,
    });
  } catch (error) {
    if (
      error?.status === 429 ||
      error?.message?.includes('429') ||
      error?.message?.includes('quota') ||
      error?.message?.includes('RESOURCE_EXHAUSTED')
    ) {
      return successResponse(res, 'Free-tier quota throttled, chunk queued in WAL', {
        segment: null,
        isSilence: false,
        queued: true,
        rateLimited: true,
      });
    }
    next(error);
  }
};

/**
 * @desc    Validate transcription completeness and audio diagnostics before summary
 * @route   GET /api/meetings/:id/transcription-validation
 * @access  Private
 */
export const validateMeetingTranscriptionHandler = async (req, res, next) => {
  try {
    const { id } = req.params;
    const meeting = await getMeetingByIdOrCode(id);
    if (!meeting) {
      return errorResponse(res, 'Meeting not found', 404);
    }

    const validation = validateTranscriptionCompleteness({
      meetingId: meeting.meetingId || meeting.meetingCode || id,
      transcripts: meeting.transcripts || [],
      participants: meeting.participants || [],
    });

    return successResponse(res, 'Transcription validation report', { validation });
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
    const { transcriptText, transcripts: inputTranscripts, durationMinutes } = req.body;
    const meeting = await getMeetingByIdOrCode(id);

    if (!meeting) {
      return errorResponse(res, 'Meeting not found', 404);
    }

    // Consolidate transcripts
    let activeTranscripts = [];

    // 1. If explicit transcript objects array was sent
    if (Array.isArray(inputTranscripts) && inputTranscripts.length > 0) {
      activeTranscripts = inputTranscripts.map((t, idx) => ({
        id: t.id || `tr_${Date.now()}_${idx}`,
        speaker: t.speaker || 'Speaker',
        speakerId: t.speakerId || '',
        text: (t.text || '').trim(),
        timestamp: t.timestamp ? new Date(t.timestamp) : new Date(),
        offsetSeconds: typeof t.offsetSeconds === 'number' ? t.offsetSeconds : idx * 15,
      })).filter((t) => t.text.length > 0);
    }

    // 2. If free text was sent
    if (activeTranscripts.length === 0 && typeof transcriptText === 'string' && transcriptText.trim()) {
      const lines = transcriptText.trim().split('\n').filter(Boolean);
      activeTranscripts = lines.map((l, idx) => {
        const colonIdx = l.indexOf(':');
        let speaker = 'Participant';
        let text = l.trim();
        if (colonIdx !== -1) {
          speaker = l.slice(0, colonIdx).replace(/^\[.*?\]\s*/, '').trim();
          text = l.slice(colonIdx + 1).trim();
        }
        return {
          id: `tr_${Date.now()}_${idx}`,
          speaker,
          speakerId: '',
          text,
          timestamp: new Date(),
          offsetSeconds: idx * 20,
        };
      });
    }

    // 3. If no input transcripts sent, finalize and recover from active store
    if (activeTranscripts.length === 0) {
      const finalizeReport = await finalizeMeetingTranscription({
        meetingId: meeting.meetingId || meeting.meetingCode || id,
        maxWaitMs: 8000,
      });
      if (Array.isArray(finalizeReport?.transcripts) && finalizeReport.transcripts.length > 0) {
        activeTranscripts = finalizeReport.transcripts;
      }
    }

    // 4. If existing meeting transcripts exist in database
    if (activeTranscripts.length === 0 && Array.isArray(meeting.transcripts) && meeting.transcripts.length > 0) {
      activeTranscripts = meeting.transcripts.map((t, idx) => ({
        id: t.id || `tr_${idx}`,
        speaker: t.speaker || 'Participant',
        speakerId: t.speakerId || '',
        text: t.text || '',
        timestamp: t.timestamp || new Date(),
        offsetSeconds: typeof t.offsetSeconds === 'number' ? t.offsetSeconds : idx * 15,
      }));
    }

    if (activeTranscripts.length === 0) {
      return res.status(200).json({
        success: false,
        configured: true,
        message: 'No actual transcript exists for this meeting. Speech-to-text transcription must be recorded during the meeting before generating an AI summary.',
      });
    }

    // Calculate duration
    let meetingDuration = Number(durationMinutes) || Number(meeting.durationMinutes) || 30;
    if (meeting.startTime && meeting.endTime) {
      const diffMs = new Date(meeting.endTime).getTime() - new Date(meeting.startTime).getTime();
      if (diffMs > 0) meetingDuration = Math.round(diffMs / 60000);
    }

    // Generate Full-Duration AI Summary using our hierarchical Map-Reduce service
    const aiSummaryData = await generateMeetingAiSummaryService({
      meetingId: meeting.meetingId || meeting.meetingCode || id,
      title: meeting.title || 'Team Meeting',
      transcripts: activeTranscripts,
      participants: meeting.participants || [],
      durationMinutes: meetingDuration,
    });

    // Save transcripts and AI Summary to meeting record
    const { connected } = getDbStatus();
    if (connected) {
      await Meeting.findByIdAndUpdate(meeting._id, {
        $set: {
          aiSummary: aiSummaryData,
          transcripts: activeTranscripts,
        },
      });
    } else {
      const memMeeting = inMemoryMeetings.find(
        (m) => m.meetingId === meeting.meetingId || m._id === meeting._id
      );
      if (memMeeting) {
        memMeeting.aiSummary = aiSummaryData;
        memMeeting.transcripts = activeTranscripts;
      }
    }

    return successResponse(res, 'AI summary generated successfully', {
      aiSummary: aiSummaryData,
      transcripts: activeTranscripts,
      configured: true,
    });
  } catch (error) {
    console.error('[AI Summary Error]:', error);
    return errorResponse(res, `Failed to generate AI summary: ${error.message}`, 500);
  }
};

/**
 * @desc    Get complete meeting details, AI summary, transcripts, and insights
 * @route   GET /api/meetings/:id/summary
 * @access  Private
 */
export const getMeetingSummary = async (req, res, next) => {
  try {
    const { id } = req.params;
    const meeting = await getMeetingByIdOrCode(id);

    if (!meeting) {
      return errorResponse(res, 'Meeting not found', 404);
    }

    // Verify user authorization (Host, participant, or user has meeting access)
    const userUid = req.firebaseUid || req.user?.firebaseUid;
    const userEmail = (req.user?.email || '').toLowerCase();
    const isHost = meeting.hostId === userUid || meeting.host?.userId === userUid || meeting.host?.email?.toLowerCase() === userEmail;
    const isParticipant = Array.isArray(meeting.participants) && meeting.participants.some(
      (p) => p.userId === userUid || (p.email && p.email.toLowerCase() === userEmail)
    );

    // If meeting is completed or public, or user is host/participant, permit access
    if (!isHost && !isParticipant && meeting.status !== 'completed' && meeting.privacy === 'private') {
      return errorResponse(res, 'You are not authorized to view the summary for this meeting', 403);
    }

    return successResponse(res, 'Meeting summary retrieved successfully', {
      meeting: {
        id: meeting.meetingId || meeting._id,
        _id: meeting._id,
        meetingId: meeting.meetingId,
        meetingCode: meeting.meetingCode,
        title: meeting.title,
        description: meeting.description,
        scheduledDate: meeting.scheduledDate,
        startTime: meeting.startTime,
        endTime: meeting.endTime,
        durationMinutes: meeting.durationMinutes,
        status: meeting.status,
        host: meeting.host,
        participants: meeting.participants || [],
      },
      aiSummary: meeting.aiSummary || { isGenerated: false },
      transcripts: meeting.transcripts || [],
      recordings: meeting.recordings || [],
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Update action item completion status
 * @route   PATCH /api/meetings/:id/action-items/:itemId
 * @access  Private
 */
export const updateActionItemStatus = async (req, res, next) => {
  try {
    const { id, itemId } = req.params;
    const { status } = req.body; // 'pending' | 'in_progress' | 'completed'

    if (!['pending', 'in_progress', 'completed'].includes(status)) {
      return errorResponse(res, 'Invalid status value. Must be pending, in_progress, or completed.', 400);
    }

    const meeting = await getMeetingByIdOrCode(id);
    if (!meeting) {
      return errorResponse(res, 'Meeting not found', 404);
    }

    let updatedItem = null;
    const actionItems = meeting.aiSummary?.actionItems || [];

    const itemIdx = actionItems.findIndex((a) => a.id === itemId || String(a._id) === itemId);
    if (itemIdx === -1) {
      return errorResponse(res, 'Action item not found', 404);
    }

    actionItems[itemIdx].status = status;
    actionItems[itemIdx].completedAt = status === 'completed' ? new Date() : null;
    updatedItem = actionItems[itemIdx];

    const { connected } = getDbStatus();
    if (connected) {
      await Meeting.findByIdAndUpdate(meeting._id, {
        $set: { 'aiSummary.actionItems': actionItems },
      });
    } else {
      const memMeeting = inMemoryMeetings.find(
        (m) => m.meetingId === meeting.meetingId || m._id === meeting._id
      );
      if (memMeeting && memMeeting.aiSummary) {
        memMeeting.aiSummary.actionItems = actionItems;
      }
    }

    return successResponse(res, 'Action item status updated successfully', {
      actionItem: updatedItem,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Share meeting summary with participants via email
 * @route   POST /api/meetings/:id/share-summary
 * @access  Private
 */
export const shareMeetingSummary = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { recipients = [], note = '' } = req.body;

    const meeting = await getMeetingByIdOrCode(id);
    if (!meeting) {
      return errorResponse(res, 'Meeting not found', 404);
    }

    if (!meeting.aiSummary || !meeting.aiSummary.isGenerated) {
      return errorResponse(res, 'No AI summary generated for this meeting yet', 400);
    }

    // Default recipients to meeting participants if not explicitly provided
    let targetRecipients = recipients;
    if (!targetRecipients || targetRecipients.length === 0) {
      targetRecipients = (meeting.participants || [])
        .map((p) => p.email)
        .filter(Boolean);
    }

    if (targetRecipients.length === 0) {
      return errorResponse(res, 'No valid recipient email addresses found', 400);
    }

    const hostUser = req.user || meeting.host;
    const baseUrl = extractRequestBaseUrl(req);

    const emailResults = await sendMeetingSummaryEmail(
      meeting,
      targetRecipients,
      hostUser,
      meeting.aiSummary,
      note,
      { baseUrl }
    );

    return successResponse(res, 'Meeting summary shared successfully', {
      results: emailResults,
    });
  } catch (error) {
    next(error);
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

    // Auto-generate Full-Duration AI Summary (waits for in-flight chunks, recovers failed chunks, runs Map-Reduce)
    finalizeAndSummarizeMeeting(meeting._id || meeting.meetingId, {
      maxWaitMs: 10000,
    }).catch((aiErr) => {
      console.warn('[MeetingController] Auto Full-Duration AI Summary notice on end session:', aiErr.message);
    });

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


