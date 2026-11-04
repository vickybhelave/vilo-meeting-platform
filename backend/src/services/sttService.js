import axios from 'axios';
import { GoogleGenAI } from '@google/genai';
import { logger } from '../utils/logger.js';
import Meeting, { inMemoryMeetings } from '../models/Meeting.js';
import { getDbStatus } from '../config/db.js';

/**
 * Sarvam AI Saaras V4 Configuration
 * Supports 23 languages (22 official Indian languages + English), with auto language detection.
 * Verbatim mode ensures exact word-to-word preservation of Hindi, Marathi, English, Hinglish, etc.
 * Note on Bhojpuri: Bhojpuri is not an official scheduled language with a distinct BCP-47 tag in Sarvam;
 * passing language_code: 'unknown' (or fallback 'hi-IN') with mode: 'verbatim' captures Bhojpuri verbatim.
 */
const SARVAM_STT_URL = 'https://api.sarvam.ai/speech-to-text';
const CANDIDATE_GEMINI_MODELS = [
  'gemini-3-flash-preview',
  'gemini-3.5-flash-lite',
  'gemini-3.8-flash',
  'gemini-flash-latest',
];

const modelCooldowns = new Map();

/**
 * Socket.IO instance reference for real-time background transcription broadcasting
 */
let socketIoInstance = null;

export const setSocketIoInstance = (io) => {
  socketIoInstance = io;
};

/**
 * In-memory chunk tracking and diagnostics per meeting
 * meetingId => { chunks: Map(chunkId => chunkInfo), failedChunks: [] }
 */
const meetingTranscriptionStore = new Map();

/**
 * Initialize or get store for a meeting
 */
export const getMeetingTranscriptionStore = (meetingId) => {
  if (!meetingTranscriptionStore.has(meetingId)) {
    meetingTranscriptionStore.set(meetingId, {
      totalChunksReceived: 0,
      totalChunksProcessed: 0,
      failedChunks: [],
      processedChunkIds: new Set(),
      inFlightChunks: new Set(),
      retryPool: new Map(), // chunkId => { audioBuffer, mimeType, speakerName, speakerId, sequenceIndex, timestamp, languageHint, retryCount }
      participantSegmentsCount: new Map(), // speakerId => count
    });
  }
  return meetingTranscriptionStore.get(meetingId);
};

/**
 * Transcribe audio using Sarvam AI Saaras V4
 * @param {Buffer} audioBuffer - Audio buffer (WAV, WebM, MP3, OGG)
 * @param {string} mimeType - e.g. 'audio/webm', 'audio/wav', 'audio/ogg'
 * @param {string} languageCode - 'unknown' (auto-detect), 'hi-IN', 'mr-IN', 'en-IN'
 * @param {string} mode - 'verbatim' | 'codemix' | 'transcribe'
 */
export const transcribeWithSarvamSaaras = async ({
  audioBuffer,
  mimeType = 'audio/webm',
  languageCode = 'unknown',
  mode = 'verbatim',
}) => {
  const apiKey = (process.env.SARVAM_API_KEY || '').trim();
  if (!apiKey || apiKey.length < 5) {
    throw new Error('SARVAM_API_KEY is not configured');
  }

  // Determine file extension
  let ext = 'webm';
  if (mimeType.includes('wav')) ext = 'wav';
  else if (mimeType.includes('mp3')) ext = 'mp3';
  else if (mimeType.includes('ogg')) ext = 'ogg';

  // Construct Multipart Form Data natively using standard FormData and Blob
  const formData = new FormData();
  const audioBlob = new Blob([audioBuffer], { type: mimeType });
  formData.append('file', audioBlob, `audio_${Date.now()}.${ext}`);
  formData.append('model', 'saaras:v4');
  formData.append('language_code', languageCode || 'unknown');
  formData.append('mode', mode || 'verbatim');

  const response = await axios.post(SARVAM_STT_URL, formData, {
    headers: {
      'api-subscription-key': apiKey,
    },
    timeout: 15000,
  });

  if (response.data && response.data.transcript !== undefined) {
    const rawTranscript = (response.data.transcript || '').trim();
    return {
      text: rawTranscript,
      languageCode: response.data.language_code || languageCode,
      detectedLanguage: response.data.language_code || 'auto',
      engine: 'sarvam-saaras:v4',
      requestId: response.data.request_id || null,
    };
  }

  throw new Error('Invalid response structure from Sarvam AI');
};

/**
 * Transcribe audio using Google Gemini Multimodal Audio (Verbatim Multilingual)
 * Accurately transcribes Hindi, Marathi, English, Hinglish, Bhojpuri, and regional accents.
 * Strictly adheres to VERBATIM transcription rules: NO translation, NO rewriting, NO skipping.
 * @param {Buffer} audioBuffer
 * @param {string} mimeType
 * @param {string} speakerName
 * @param {string} languageHint
 */
export const transcribeWithGeminiMultimodal = async ({
  audioBuffer,
  mimeType = 'audio/webm',
  speakerName = 'Participant',
  languageHint = 'multilingual',
}) => {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey || apiKey.length < 5) {
    throw new Error('GEMINI_API_KEY is not configured');
  }

  const ai = new GoogleGenAI({ apiKey });
  const base64Audio = audioBuffer.toString('base64');

  // Normalize mimeType for Gemini accepted audio formats
  let acceptedMime = 'audio/webm';
  if (mimeType.includes('wav')) acceptedMime = 'audio/wav';
  else if (mimeType.includes('mp3')) acceptedMime = 'audio/mp3';
  else if (mimeType.includes('ogg')) acceptedMime = 'audio/ogg';
  else if (mimeType.includes('aac')) acceptedMime = 'audio/aac';
  else if (mimeType.includes('webm')) acceptedMime = 'audio/webm';

  const systemPrompt = `You are a strict, verbatim Speech-to-Text transcription engine for an Indian multilingual meeting platform.
Speaker Name: "${speakerName}". Language hint: "${languageHint}".

CRITICAL INSTRUCTIONS:
1. STRICT VERBATIM PRESERVATION:
   - Transcribe EXACTLY what was spoken word-for-word in the audio.
   - If Hindi is spoken, write Hindi (in Devanagari or Hinglish exactly as pronounced).
   - If Marathi is spoken, write Marathi (in Devanagari or Romanized Marathi).
   - If English is spoken, write English.
   - If Bhojpuri is spoken, write Bhojpuri verbatim (e.g. "Hamni ke", "Kari", "Bujhla", etc.).
   - If Hinglish / code-mixed speech is spoken (e.g. "Kal hum project ka backend complete karenge"), preserve the exact words.
2. ABSOLUTELY NEVER TRANSLATE:
   - Do NOT convert Hindi into English.
   - Do NOT convert Marathi into Hindi.
   - Do NOT convert Bhojpuri into Hindi or English.
3. NEVER REWRITE OR SUMMARIZE:
   - Do not paraphrase or fix grammar. Keep spoken colloquialisms.
4. NEVER DISCARD SHORT PHRASES:
   - Short sentences like "Haan", "Theek hai", "Bilkul", "Chalega", "Yes", "Done", "Ho", "Aamhi karu" MUST be transcribed.
5. NO SPEECH DETECTION:
   - If the audio is pure silence, background room noise, clicks, or contains no human speech, reply strictly with: "[NO_SPEECH]".
6. OUTPUT FORMAT:
   - Return ONLY the exact transcribed text. Do NOT add quotes, speaker labels, or conversational responses.`;

  let lastError = null;
  const now = Date.now();

  // Prioritize models that are not currently in 429 rate limit cooldown
  const modelsToTry = [...CANDIDATE_GEMINI_MODELS].sort((a, b) => {
    const cdA = modelCooldowns.get(a) || 0;
    const cdB = modelCooldowns.get(b) || 0;
    return cdA - cdB;
  });

  let rateLimitHit = false;

  for (const model of modelsToTry) {
    const cooldownUntil = modelCooldowns.get(model) || 0;
    if (cooldownUntil > now) {
      continue;
    }

    try {
      const response = await ai.models.generateContent({
        model,
        contents: [
          { text: systemPrompt },
          {
            inlineData: {
              mimeType: acceptedMime,
              data: base64Audio,
            },
          },
        ],
      });

      const text = (response.text || '').trim();
      if (!text || text === '[NO_SPEECH]' || text.toLowerCase() === 'no speech') {
        return {
          text: '',
          engine: `gemini:${model}`,
          isSilence: true,
        };
      }

      // Detect primary language heuristically from characters
      let detectedLanguage = 'en';
      const devanagariCount = (text.match(/[\u0900-\u097F]/g) || []).length;
      if (devanagariCount > text.length * 0.25) {
        // Devanagari script: could be Hindi, Marathi, or Bhojpuri
        if (text.includes('आम्ही') || text.includes('आहे') || text.includes('करणार') || text.includes('होय')) {
          detectedLanguage = 'mr';
        } else if (text.includes('हमनी') || text.includes('रउआ') || text.includes('बा') || text.includes('कइल')) {
          detectedLanguage = 'bho';
        } else {
          detectedLanguage = 'hi';
        }
      } else if (/\b(hum|aaj|kal|karenge|ho|gaya|kar|diya|hai|nahi|toh|theek)\b/i.test(text)) {
        detectedLanguage = 'hinglish';
      }

      return {
        text,
        detectedLanguage,
        engine: `gemini:${model}`,
        isSilence: false,
      };
    } catch (err) {
      lastError = err;
      const is429 =
        err?.status === 429 ||
        err?.message?.includes('429') ||
        err?.message?.includes('quota') ||
        err?.message?.includes('RESOURCE_EXHAUSTED');

      if (is429) {
        rateLimitHit = true;
        let cooldownMs = 15000;
        const retryAfterHdr = err?.response?.headers?.['retry-after'];
        if (retryAfterHdr) {
          const parsed = parseInt(retryAfterHdr, 10);
          if (!isNaN(parsed) && parsed > 0) cooldownMs = parsed * 1000;
        } else if (err?.message) {
          const match = err.message.match(/retry\s+in\s+([0-9.]+)\s*s/i);
          if (match && match[1]) {
            const sec = parseFloat(match[1]);
            if (!isNaN(sec) && sec > 0) cooldownMs = Math.ceil(sec * 1000);
          }
        }
        logger.warn(`[Gemini STT] Model ${model} rate-limited (429). Setting ${cooldownMs}ms cooldown on this model (Retry-After respected).`);
        modelCooldowns.set(model, Date.now() + cooldownMs);
      } else {
        logger.warn(`[Gemini STT] Model ${model} notice: ${err.message}. Trying next candidate...`);
      }
    }
  }

  // If ALL candidate models are currently cooling down, signal rate-limit backoff
  const allModelsInCooldown = modelsToTry.every((m) => (modelCooldowns.get(m) || 0) > now);
  if (rateLimitHit || allModelsInCooldown || lastError?.message?.includes('429') || lastError?.message?.includes('quota') || lastError?.message?.includes('RESOURCE_EXHAUSTED')) {
    logger.warn('[Gemini STT] All Gemini models cooling down. Queuing chunk for automatic retry.');
    return {
      text: '',
      engine: 'gemini:rate-limit-backoff',
      isSilence: false,
      rateLimited: true,
    };
  }

  throw lastError || new Error('All Gemini candidate models failed for audio transcription');
};

/**
 * Unified Speech-to-Text Pipeline:
 * Tries Sarvam AI Saaras V4 first if SARVAM_API_KEY is present.
 * Seamlessly falls back to Gemini Multimodal Audio STT (with GEMINI_API_KEY).
 * Tracks chunk sequences, deduplication, and failure diagnostics.
 */
export const transcribeAudioChunk = async ({
  meetingId,
  audioBuffer,
  mimeType = 'audio/webm',
  speakerName = 'Participant',
  speakerId = '',
  chunkId = '',
  sequenceIndex = 0,
  timestamp = null,
  languageHint = 'multilingual',
}) => {
  const store = getMeetingTranscriptionStore(meetingId);
  const id = chunkId || `chk_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const time = timestamp ? new Date(timestamp) : new Date();

  store.totalChunksReceived += 1;

  // Deduplication check
  if (store.processedChunkIds.has(id)) {
    logger.info(`[STT Service] Chunk ${id} already processed, skipping duplicate.`);
    return { skipped: true, chunkId: id };
  }

  // Register in-flight tracking
  store.inFlightChunks.add(id);

  // Asynchronously record chunk queue entry in DB
  const recordQueueStatus = async (status, errorMsg = '') => {
    try {
      const { connected } = getDbStatus();
      if (connected) {
        await Meeting.findOneAndUpdate(
          { $or: [{ meetingId }, { meetingCode: meetingId }] },
          {
            $inc: {
              'transcriptionDiagnostics.totalChunksReceived': 1,
              ...(status === 'completed' ? { 'transcriptionDiagnostics.totalChunksProcessed': 1 } : {}),
              ...(status === 'failed' ? { 'transcriptionDiagnostics.failedChunksCount': 1 } : {}),
            },
            $push: {
              'transcriptionDiagnostics.chunkQueue': {
                chunkId: id,
                sequenceIndex,
                speaker: speakerName,
                speakerId,
                status,
                timestamp: time,
                error: errorMsg,
                processedAt: new Date(),
              },
            },
          }
        );
      }
    } catch (err) {
      logger.warn(`[STT Diagnostics] Notice recording chunk ${id} status: ${err.message}`);
    }
  };

  let result = null;
  const sarvamKey = (process.env.SARVAM_API_KEY || '').trim();

  // 1. Try Sarvam AI Saaras V4 if key is configured
  if (sarvamKey && sarvamKey.length > 5) {
    try {
      let langCode = 'unknown';
      if (languageHint === 'hi' || languageHint === 'hi-IN') langCode = 'hi-IN';
      else if (languageHint === 'mr' || languageHint === 'mr-IN') langCode = 'mr-IN';
      else if (languageHint === 'en' || languageHint === 'en-IN') langCode = 'en-IN';
      else if (languageHint === 'bho') langCode = 'hi-IN';

      result = await transcribeWithSarvamSaaras({
        audioBuffer,
        mimeType,
        languageCode: langCode,
        mode: 'verbatim',
      });
      logger.info(`[STT Service] Chunk ${id} transcribed with Sarvam Saaras V4: "${result.text}"`);
    } catch (sarvamErr) {
      logger.warn(`[STT Service] Sarvam Saaras error (${sarvamErr.message}), falling back to Gemini Audio...`);
    }
  }

  // 2. Fallback to Gemini Multimodal Audio STT
  if (!result || !result.text) {
    try {
      result = await transcribeWithGeminiMultimodal({
        audioBuffer,
        mimeType,
        speakerName,
        languageHint,
      });
      if (result.text) {
        logger.info(`[STT Service] Chunk ${id} transcribed with Gemini Audio (${result.engine}): "${result.text}"`);
      }
    } catch (geminiErr) {
      store.inFlightChunks.delete(id);
      logger.error(`[STT Service] Gemini Audio transcription failed for chunk ${id}: ${geminiErr.message}`);

      // Save into retry pool for post-meeting recovery if recoverable
      store.retryPool.set(id, {
        meetingId,
        audioBuffer,
        mimeType,
        speakerName,
        speakerId,
        sequenceIndex,
        timestamp: time,
        languageHint,
        retryCount: 0,
        lastError: geminiErr.message,
      });

      store.failedChunks.push({
        chunkId: id,
        speaker: speakerName,
        speakerId,
        sequenceIndex,
        timestamp: time,
        error: geminiErr.message,
      });

      await recordQueueStatus('failed', geminiErr.message);
      throw geminiErr;
    }
  }

  // Chunk finished processing
  store.inFlightChunks.delete(id);

  // If rate limited, PRESERVE in retryPool so background worker transcribes when cooldown expires!
  if (result?.rateLimited) {
    store.retryPool.set(id, {
      meetingId,
      audioBuffer,
      mimeType,
      speakerName,
      speakerId,
      sequenceIndex,
      timestamp: time,
      languageHint,
      retryCount: 0,
      lastError: 'rate_limited_cooldown',
    });
    await recordQueueStatus('throttled_retry_queued', 'Gemini 5 RPM free quota cooling down');
    logger.info(`[STT Service] Chunk ${id} safely queued in retry pool for background transcription.`);
    return {
      id,
      speaker: speakerName,
      speakerId: speakerId || speakerName,
      text: '',
      timestamp: time,
      language: 'auto',
      engine: result.engine || 'gemini:rate-limit-backoff',
      isSilence: false,
      rateLimited: true,
      queued: true,
    };
  }

  // Successfully processed non-rate-limited chunk
  store.processedChunkIds.add(id);
  store.totalChunksProcessed += 1;
  store.retryPool.delete(id);

  const validText = result?.text ? result.text.trim() : '';

  if (validText) {
    // Record participant segment count
    const curCount = store.participantSegmentsCount.get(speakerName) || 0;
    store.participantSegmentsCount.set(speakerName, curCount + 1);
    await recordQueueStatus('completed');

    return {
      id,
      speaker: speakerName,
      speakerId: speakerId || speakerName,
      text: validText,
      timestamp: time,
      language: result.detectedLanguage || 'auto',
      engine: result.engine || 'multimodal',
      isVerbatim: true,
      sequenceIndex,
    };
  }

  // Audio was silence or noise without human speech
  await recordQueueStatus('completed', 'silence');
  return {
    id,
    isSilence: true,
    speaker: speakerName,
    timestamp: time,
  };
};

/**
 * Wait until all in-flight audio chunks have completed and retry eligible failed chunks
 * Ensures the meeting summary is generated strictly from the complete meeting transcript.
 */
export const finalizeMeetingTranscription = async ({ meetingId, maxWaitMs = 12000 }) => {
  const store = getMeetingTranscriptionStore(meetingId);
  const startTime = Date.now();

  logger.info(`[STT Finalize] Finalizing transcription for meeting "${meetingId}". In-flight: ${store.inFlightChunks.size}, Failed in retry pool: ${store.retryPool.size}`);

  // Step 0: Drain any remaining spooled WAL chunks on disk for this meeting
  try {
    const { processPendingSpoolForMeeting } = await import('./audioSpoolService.js');
    await processPendingSpoolForMeeting(meetingId);
  } catch (spoolDrainErr) {
    logger.warn(`[STT Finalize] Notice draining spool for "${meetingId}": ${spoolDrainErr.message}`);
  }

  // Step 1: Wait for in-flight chunks to finish processing
  while (store.inFlightChunks.size > 0 && Date.now() - startTime < maxWaitMs) {
    logger.info(`[STT Finalize] Waiting for ${store.inFlightChunks.size} in-flight chunks to finish...`);
    await new Promise((resolve) => setTimeout(resolve, 500));
  }

  // Step 2: Recover and retry eligible failed chunks from the retry pool
  const recoveredSegments = [];
  if (store.retryPool.size > 0) {
    logger.info(`[STT Finalize] Attempting recovery for ${store.retryPool.size} eligible failed chunks...`);

    for (const [chunkId, item] of store.retryPool.entries()) {
      if (item.retryCount >= 2) continue;
      item.retryCount += 1;

      try {
        let res = null;
        // Try Gemini recovery with working preview model
        res = await transcribeWithGeminiMultimodal({
          audioBuffer: item.audioBuffer,
          mimeType: item.mimeType,
          speakerName: item.speakerName,
          languageHint: item.languageHint,
        });

        if (res && res.text) {
          const recovered = {
            id: chunkId,
            speaker: item.speakerName,
            speakerId: item.speakerId,
            text: res.text.trim(),
            timestamp: item.timestamp,
            language: res.detectedLanguage || 'auto',
            engine: res.engine || 'recovery:gemini',
            isVerbatim: true,
            sequenceIndex: item.sequenceIndex,
          };

          recoveredSegments.push(recovered);
          store.processedChunkIds.add(chunkId);
          store.totalChunksProcessed += 1;
          store.retryPool.delete(chunkId);

          // Remove from failedChunks list
          store.failedChunks = store.failedChunks.filter((fc) => fc.chunkId !== chunkId);

          // Push recovered transcript to database
          const { connected } = getDbStatus();
          if (connected) {
            await Meeting.findOneAndUpdate(
              { $or: [{ meetingId }, { meetingCode: meetingId }] },
              {
                $push: { transcripts: recovered },
                $inc: { 'transcriptionDiagnostics.totalChunksProcessed': 1 },
              }
            );
          }
          logger.info(`[STT Finalize] Successfully recovered chunk ${chunkId}: "${res.text.trim()}"`);
        }
      } catch (retryErr) {
        logger.warn(`[STT Finalize] Recovery attempt failed for chunk ${chunkId}: ${retryErr.message}`);
      }
    }
  }

  // Clear in-memory raw audio buffers to conserve RAM
  store.retryPool.clear();

  // Step 3: Fetch latest transcripts from database
  let allTranscripts = [];
  const { connected } = getDbStatus();
  if (connected) {
    const meetingDoc = await Meeting.findOne({
      $or: [{ meetingId }, { meetingCode: meetingId }],
    }).select('transcripts transcriptionDiagnostics').lean();
    allTranscripts = meetingDoc?.transcripts || [];
  } else {
    const memMeeting = inMemoryMeetings.find(
      (m) => m.meetingId === meetingId || m.meetingCode === meetingId
    );
    allTranscripts = memMeeting?.transcripts || [];
  }

  // Sort transcripts chronologically
  allTranscripts.sort((a, b) => new Date(a.timestamp || 0) - new Date(b.timestamp || 0));

  const totalReceived = store.totalChunksReceived;
  const totalProcessed = store.totalChunksProcessed;
  const failedCount = store.failedChunks.length;
  const completenessScore = totalReceived > 0
    ? Math.max(0, Math.round(((totalProcessed - failedCount) / totalReceived) * 100))
    : allTranscripts.length > 0 ? 100 : 0;

  // Persist updated completeness diagnostics
  if (connected) {
    await Meeting.findOneAndUpdate(
      { $or: [{ meetingId }, { meetingCode: meetingId }] },
      {
        $set: {
          'transcriptionDiagnostics.totalChunksReceived': totalReceived,
          'transcriptionDiagnostics.totalChunksProcessed': totalProcessed,
          'transcriptionDiagnostics.failedChunksCount': failedCount,
          'transcriptionDiagnostics.completenessScore': completenessScore,
          'transcriptionDiagnostics.lastValidatedAt': new Date(),
        },
      }
    );
  }

  return {
    transcripts: allTranscripts,
    recoveredCount: recoveredSegments.length,
    completenessScore,
    totalChunksReceived: totalReceived,
    totalChunksProcessed: totalProcessed,
    failedChunksCount: failedCount,
    failedChunks: store.failedChunks,
    isComplete: failedCount === 0 && store.inFlightChunks.size === 0,
  };
};

/**
 * Validate transcription completeness before generating AI summary
 * Checks:
 * - Total audio chunks vs processed chunks
 * - Failed or missing segments
 * - Participant participation representation
 * - Language distribution
 */
export const validateTranscriptionCompleteness = ({ meetingId, transcripts = [], participants = [] }) => {
  const store = getMeetingTranscriptionStore(meetingId);
  const totalReceived = store.totalChunksReceived;
  const totalProcessed = store.totalChunksProcessed;
  const failedCount = store.failedChunks.length;

  const speakerSet = new Set(transcripts.map((t) => (t.speaker || '').trim()).filter(Boolean));
  const missingParticipants = participants.filter(
    (p) => typeof p === 'string' && p.trim() && !speakerSet.has(p.trim())
  );

  const languageStats = {};
  transcripts.forEach((t) => {
    const lang = t.language || 'auto';
    languageStats[lang] = (languageStats[lang] || 0) + 1;
  });

  const completenessScore = totalReceived > 0
    ? Math.max(0, Math.round(((totalProcessed - failedCount) / totalReceived) * 100))
    : transcripts.length > 0 ? 100 : 0;

  return {
    isValid: transcripts.length > 0 && failedCount === 0,
    completenessScore,
    totalChunksReceived: totalReceived,
    totalChunksProcessed: totalProcessed,
    failedChunksCount: failedCount,
    failedChunks: store.failedChunks,
    uniqueSpeakersCount: speakerSet.size,
    speakers: Array.from(speakerSet),
    missingSpeakers: missingParticipants,
    languageDistribution: languageStats,
    hasUnprocessedChunks: totalReceived > totalProcessed,
  };
};

/**
 * Background retry worker:
 * Every 5 seconds, scans all active meeting stores.
 * If any retryPool items exist and Gemini is ready (now > cooldown):
 * Processes one chunk at a time, transcribes, pushes to MongoDB, broadcasts to Socket room, and deletes WAL!
 */
let retryWorkerTimer = null;

export const startBackgroundRetryWorker = (io) => {
  if (io) socketIoInstance = io;
  if (retryWorkerTimer) return;

  retryWorkerTimer = setInterval(async () => {
    const now = Date.now();
    for (const [meetingId, store] of meetingTranscriptionStore.entries()) {
      if (!store.retryPool || store.retryPool.size === 0) continue;

      // Check if candidate models are free
      const allCooling = CANDIDATE_GEMINI_MODELS.every((m) => (modelCooldowns.get(m) || 0) > now);
      if (allCooling) continue;

      // Process one chunk at a time to stay within 5-15 RPM
      const entries = Array.from(store.retryPool.entries());
      if (entries.length === 0) continue;
      const [chunkId, item] = entries[0];

      // Respect exponential backoff timestamp
      if (item.nextRetryAt && item.nextRetryAt > now) {
        continue;
      }

      if (item.retryCount >= 4) {
        store.retryPool.delete(chunkId);
        continue;
      }

      item.retryCount = (item.retryCount || 0) + 1;
      // Exponential backoff: 5s, 10s, 20s, 40s
      item.nextRetryAt = Date.now() + Math.min(60000, 5000 * Math.pow(2, item.retryCount - 1));
      try {
        const res = await transcribeWithGeminiMultimodal({
          audioBuffer: item.audioBuffer,
          mimeType: item.mimeType,
          speakerName: item.speakerName,
          languageHint: item.languageHint,
        });

        if (res && res.text) {
          const recovered = {
            id: chunkId,
            speaker: item.speakerName,
            speakerId: item.speakerId || item.speakerName,
            text: res.text.trim(),
            timestamp: item.timestamp,
            language: res.detectedLanguage || 'auto',
            engine: res.engine || 'retry:gemini',
            isVerbatim: true,
            sequenceIndex: item.sequenceIndex,
          };

          store.processedChunkIds.add(chunkId);
          store.totalChunksProcessed += 1;
          store.retryPool.delete(chunkId);
          store.failedChunks = store.failedChunks.filter((fc) => fc.chunkId !== chunkId);

          const { connected } = getDbStatus();
          if (connected) {
            await Meeting.findOneAndUpdate(
              { $or: [{ meetingId }, { meetingCode: meetingId }] },
              {
                $push: { transcripts: recovered },
                $inc: { 'transcriptionDiagnostics.totalChunksProcessed': 1 },
              }
            );
          }

          // Delete disk WAL file
          try {
            const { cleanupChunkWal } = await import('./audioSpoolService.js');
            await cleanupChunkWal(meetingId, chunkId);
          } catch (_) {}

          // Broadcast to meeting room in real-time
          if (socketIoInstance) {
            socketIoInstance.to(meetingId).emit('transcript:new', recovered);
          }

          logger.info(`[STT Background Worker] Successfully transcribed and broadcast delayed chunk ${chunkId}: "${res.text.trim()}"`);
        }
      } catch (err) {
        logger.warn(`[STT Background Worker] Notice processing chunk ${chunkId}: ${err.message}`);
      }
      break; // Process one chunk per tick
    }
  }, 5000);
};

