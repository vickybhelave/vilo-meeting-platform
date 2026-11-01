import {
  translateText,
  isTranslationAvailable,
  SUPPORTED_TRANSLATION_LANGUAGES,
} from '../services/translationService.js';
import { successResponse, errorResponse } from '../utils/apiResponse.js';

/**
 * @desc    Translate live speech text
 * @route   POST /api/translation/translate
 * @access  Public / Optional Auth (Meeting attendees)
 */
export const translateSpeech = async (req, res) => {
  try {
    const { text, sourceLang = 'auto', targetLang = 'hi', speakerName } = req.body;

    if (!text || typeof text !== 'string' || !text.trim()) {
      return errorResponse(res, 'Text string is required for translation.', 400);
    }

    if (text.length > 2000) {
      return errorResponse(res, 'Text exceeds maximum allowable length of 2000 characters.', 400);
    }

    const result = await translateText({
      text,
      sourceLang,
      targetLang,
    });

    return successResponse(res, {
      originalText: text.trim(),
      translatedText: result.translatedText,
      sourceLang: result.sourceLang,
      targetLang: result.targetLang,
      speakerName: speakerName || 'Speaker',
      isCached: result.isCached,
      provider: result.provider,
      timestamp: Date.now(),
    });
  } catch (err) {
    console.error('[Translation Controller] Error:', err.message);
    const statusCode = err.message.includes('not configured') ? 503 : 500;
    return errorResponse(
      res,
      err.message || 'Translation service failed to translate the requested text.',
      statusCode
    );
  }
};

/**
 * @desc    Get live translation service status and configuration
 * @route   GET /api/translation/status
 * @access  Public
 */
export const getTranslationStatus = async (req, res) => {
  try {
    const available = isTranslationAvailable();
    return successResponse(res, {
      isAvailable: available,
      provider: 'Google Gemini AI (gemini-3.1-flash-lite)',
      defaultSource: 'auto',
      defaultTarget: 'hi',
      supportedLanguages: SUPPORTED_TRANSLATION_LANGUAGES,
      costInfo: {
        type: 'Free Tier / Low Latency Token-based',
        quotas: 'Included with configured Gemini API Key',
      },
    });
  } catch (err) {
    return errorResponse(res, 'Failed to fetch translation status', 500);
  }
};

/**
 * @desc    Get supported languages list
 * @route   GET /api/translation/languages
 * @access  Public
 */
export const getSupportedLanguages = async (req, res) => {
  return successResponse(res, {
    languages: SUPPORTED_TRANSLATION_LANGUAGES,
  });
};
