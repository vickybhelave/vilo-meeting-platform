import axios from 'axios';
import { GoogleGenAI } from '@google/genai';
import { logger } from '../utils/logger.js';

/**
 * Sarvam AI Saaras V4 Configuration
 * Supports 23 languages (22 official Indian languages + English), with auto language detection.
 * Verbatim mode ensures exact word-to-word preservation of Hindi, Marathi, English, Hinglish, etc.
 * Note on Bhojpuri: Bhojpuri is not an official scheduled language with a distinct BCP-47 tag in Sarvam;
 * passing language_code: 'unknown' (or fallback 'hi-IN') with mode: 'verbatim' captures Bhojpuri verbatim.
 */
const SARVAM_STT_URL = 'https://api.sarvam.ai/speech-to-text';
const CANDIDATE_GEMINI_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
  'gemini-3.8-flash',
];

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

  for (const model of CANDIDATE_GEMINI_MODELS) {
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
      logger.warn(`[Gemini STT] Model ${model} notice: ${err.message}. Trying next candidate...`);
    }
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

  let result = null;
  const sarvamKey = (process.env.SARVAM_API_KEY || '').trim();

  // 1. Try Sarvam AI Saaras V4 if key is configured
  if (sarvamKey && sarvamKey.length > 5) {
    try {
      // Map language hint if applicable
      let langCode = 'unknown';
      if (languageHint === 'hi' || languageHint === 'hi-IN') langCode = 'hi-IN';
      else if (languageHint === 'mr' || languageHint === 'mr-IN') langCode = 'mr-IN';
      else if (languageHint === 'en' || languageHint === 'en-IN') langCode = 'en-IN';
      // For Bhojpuri, Sarvam handles via auto-detect or Hindi phonetic verbatim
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
      logger.error(`[STT Service] Gemini Audio transcription failed for chunk ${id}: ${geminiErr.message}`);
      store.failedChunks.push({
        chunkId: id,
        speaker: speakerName,
        speakerId,
        sequenceIndex,
        timestamp: time,
        error: geminiErr.message,
      });
      throw geminiErr;
    }
  }

  // Mark as processed
  store.processedChunkIds.add(id);
  store.totalChunksProcessed += 1;

  const validText = result?.text ? result.text.trim() : '';

  if (validText) {
    // Record participant segment count
    const curCount = store.participantSegmentsCount.get(speakerName) || 0;
    store.participantSegmentsCount.set(speakerName, curCount + 1);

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

  // Audio was silence or noise without speech
  return {
    id,
    isSilence: true,
    speaker: speakerName,
    timestamp: time,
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

