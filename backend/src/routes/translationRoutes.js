import express from 'express';
import {
  translateSpeech,
  getTranslationStatus,
  getSupportedLanguages,
} from '../controllers/translationController.js';

const router = express.Router();

/**
 * @route   POST /api/translation/translate
 * @desc    Translate live speech utterance
 * @access  Public (Allows meeting participants and authenticated users)
 */
router.post('/translate', translateSpeech);

/**
 * @route   GET /api/translation/status
 * @desc    Check translation service availability and provider status
 * @access  Public
 */
router.get('/status', getTranslationStatus);

/**
 * @route   GET /api/translation/languages
 * @desc    Get list of supported translation languages
 * @access  Public
 */
router.get('/languages', getSupportedLanguages);

export default router;
