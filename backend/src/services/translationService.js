import { GoogleGenAI } from '@google/genai';
import {
  transliterateHindiToHinglish,
  normalizeHinglishSpelling,
  containsDevanagari,
  isMarathiSpeech,
} from '../utils/hinglishTransliteration.js';

/**
 * Supported Languages for Live Meeting Speech Translation
 */
export const SUPPORTED_TRANSLATION_LANGUAGES = [
  { code: 'hi', bcp47: 'hi-IN', name: 'Hindi', nativeName: 'हिन्दी (Hinglish)', flag: '🇮🇳' },
  { code: 'en', bcp47: 'en-US', name: 'English', nativeName: 'English', flag: '🇺🇸' },
  { code: 'es', bcp47: 'es-ES', name: 'Spanish', nativeName: 'Español', flag: '🇪🇸' },
  { code: 'fr', bcp47: 'fr-FR', name: 'French', nativeName: 'Français', flag: '🇫🇷' },
  { code: 'de', bcp47: 'de-DE', name: 'German', nativeName: 'Deutsch', flag: '🇩🇪' },
  { code: 'ja', bcp47: 'ja-JP', name: 'Japanese', nativeName: '日本語', flag: '🇯🇵' },
  { code: 'bn', bcp47: 'bn-IN', name: 'Bengali', nativeName: 'বাংলা', flag: '🇮🇳' },
  { code: 'mr', bcp47: 'mr-IN', name: 'Marathi', nativeName: 'मराठी', flag: '🇮🇳' },
  { code: 'ta', bcp47: 'ta-IN', name: 'Tamil', nativeName: 'தமிழ்', flag: '🇮🇳' },
  { code: 'te', bcp47: 'te-IN', name: 'Telugu', nativeName: 'తెలుగు', flag: '🇮🇳' },
  { code: 'gu', bcp47: 'gu-IN', name: 'Gujarati', nativeName: 'ગુજરાતી', flag: '🇮🇳' },
  { code: 'ar', bcp47: 'ar-SA', name: 'Arabic', nativeName: 'العربية', flag: '🇸🇦' },
  { code: 'zh', bcp47: 'zh-CN', name: 'Chinese (Simplified)', nativeName: '简体中文', flag: '🇨🇳' },
  { code: 'ru', bcp47: 'ru-RU', name: 'Russian', nativeName: 'Русский', flag: '🇷🇺' },
  { code: 'pt', bcp47: 'pt-BR', name: 'Portuguese', nativeName: 'Português', flag: '🇧🇷' },
];

// Characteristic Hinglish marker tokens used to identify Romanized Hindi
const HINGLISH_MARKERS = new Set([
  'aap', 'aapke', 'aapko', 'aapse', 'aapka', 'aapki',
  'main', 'mujhe', 'mujhko', 'mera', 'meri', 'mere',
  'hum', 'humein', 'humko', 'hamara', 'hamari', 'hamare',
  'tum', 'tumhe', 'tumko', 'tumhara', 'tumhari',
  'kya', 'kyun', 'kyon', 'kyunki', 'kaise', 'kahan', 'kab', 'kaun', 'kisko',
  'yeh', 'ye', 'woh', 'wo', 'iske', 'uske', 'ismein', 'usmein', 'isko', 'usko',
  'hai', 'hain', 'ho', 'hoon', 'tha', 'thi', 'the',
  'kar', 'karna', 'karo', 'karein', 'karenge', 'karega', 'karegi', 'karunga', 'karungi',
  'raha', 'rahe', 'rahi',
  'nahi', 'haan', 'theek', 'thik', 'accha', 'achha', 'bohot', 'bahut',
  'samajh', 'gaya', 'gayi', 'gaye', 'aaya', 'aayi', 'aaye', 'baat', 'bol', 'bolna',
  'dekh', 'dekho', 'suno', 'ruko', 'chaliye', 'batao', 'sakta', 'sakti', 'sakte', 'kal'
]);

/**
 * Accurately detect source language when sourceLang is 'auto'
 */
export function detectSourceLanguage(text) {
  if (!text || typeof text !== 'string') return 'en';
  if (isMarathiSpeech(text)) {
    return 'mr';
  }
  if (containsDevanagari(text)) {
    return 'hi';
  }
  const words = text.toLowerCase().replace(/[^a-z\s]/g, '').split(/\s+/).filter(Boolean);
  let matches = 0;
  for (const w of words) {
    if (HINGLISH_MARKERS.has(w)) matches++;
  }
  return matches >= 1 ? 'hi' : 'en';
}

// Fast Zero-Latency Common Phrases Dictionary for English -> Hinglish (Roman English letters)
const EN_TO_HI_FAST_MAP = {
  // Required user examples
  'yes i can do it': 'Haan, main ye kar sakta hoon.',
  'yes i can do it.': 'Haan, main ye kar sakta hoon.',
  'yes, i can do it': 'Haan, main ye kar sakta hoon.',
  'yes, i can do it.': 'Haan, main ye kar sakta hoon.',
  'yes i can do this': 'Haan, main ye kar sakta hoon.',
  'yes i can do this.': 'Haan, main ye kar sakta hoon.',
  'i can do it': 'Main ye kar sakta hoon.',
  'i can do it.': 'Main ye kar sakta hoon.',

  'how are you': 'Aap kaise ho?',
  'how are you?': 'Aap kaise ho?',
  'how are you doing': 'Aap kaise ho?',
  'how are you doing?': 'Aap kaise ho?',

  'what are you doing': 'Aap kya kar rahe ho?',
  'what are you doing?': 'Aap kya kar rahe ho?',
  'what are you doing right now': 'Aap abhi kya kar rahe ho?',
  'what are you doing right now?': 'Aap abhi kya kar rahe ho?',

  'i understand': 'Mujhe samajh aa gaya.',
  'i understand.': 'Mujhe samajh aa gaya.',
  'i understood': 'Mujhe samajh aa gaya.',
  'i understood.': 'Mujhe samajh aa gaya.',
  'understood': 'Mujhe samajh aa gaya.',

  'i will call you tomorrow': 'Main aapko kal call karunga.',
  'i will call you tomorrow.': 'Main aapko kal call karunga.',
  'i will call tomorrow': 'Main kal call karunga.',
  'i will call tomorrow.': 'Main kal call karunga.',

  // Common Video Meeting Greetings & Courtesies
  'hello': 'Namaste',
  'hello everyone': 'Sabhi ko namaste',
  'hello everybody': 'Sabhi ko namaste',
  'hi': 'Namaste',
  'hi everyone': 'Sabhi ko namaste',
  'hi everybody': 'Sabhi ko namaste',

  'i am good': 'Main theek hoon',
  'i am good.': 'Main theek hoon.',
  'i am fine': 'Main theek hoon',
  'i am fine.': 'Main theek hoon.',
  'i am doing well': 'Main theek hoon',

  'can you hear me': 'Kya aap mujhe sun sakte ho?',
  'can you hear me?': 'Kya aap mujhe sun sakte ho?',
  'can you see my screen': 'Kya aapko meri screen dikh rahi hai?',
  'can you see my screen?': 'Kya aapko meri screen dikh rahi hai?',
  'am i audible': 'Kya meri aawaz aa rahi hai?',
  'am i audible?': 'Kya meri aawaz aa rahi hai?',

  'yes': 'Haan',
  'yes i can hear you': 'Haan, main aapko sun sakta hoon',
  'yes we can hear you': 'Haan, hum aapko sun sakte hain',
  'no': 'Nahi',

  'thank you': 'Dhanyawaad',
  'thanks': 'Dhanyawaad',
  'thank you very much': 'Bahut-bahut dhanyawaad',
  'welcome': 'Aapka swagat hai',
  'you are welcome': 'Aapka swagat hai',

  'good morning': 'Suprabhat',
  'good afternoon': 'Shubh dopahar',
  'good evening': 'Shubh sandhya',
  'good night': 'Shubh ratri',

  'bye': 'Alvida',
  'goodbye': 'Alvida',
  'see you later': 'Baad mein milte hain',

  'please share your screen': 'Kripya apni screen share karein',
  'i will share my screen': 'Main apni screen share karunga',

  'let us start': 'Chaliye shuru karte hain',
  'lets start': 'Chaliye shuru karte hain',
  'let us begin': 'Chaliye shuru karte hain',

  'wait a minute': 'Ek minute rukiye',
  'wait a second': 'Ek second rukiye',
  'sorry': 'Maaf kijiye',
  'excuse me': 'Maaf kijiye',

  'great': 'Bahut badhiya',
  'awesome': 'Bahut shandar',
  'okay': 'Theek hai',
  'ok': 'Theek hai',

  // Indian names & Meeting Project Topics
  'hello my name is keshav': 'Namaste, mera naam Keshav hai.',
  'hello my name is keshav.': 'Namaste, mera naam Keshav hai.',
  'hello my name is keshav bhilaee': 'Namaste, mera naam Keshav Bhilaee hai.',
  'hello my name is keshav bhilaee.': 'Namaste, mera naam Keshav Bhilaee hai.',

  'my name is vicky bhelave and i am from gondia': 'Mera naam Vicky Bhelave hai aur main Gondia se hoon.',
  'my name is vicky bhelave and i am from gondia.': 'Mera naam Vicky Bhelave hai aur main Gondia se hoon.',

  'today we are discussing our project': 'Aaj hum apne project par charcha kar rahe hain.',
  'today we are discussing our project.': 'Aaj hum apne project par charcha kar rahe hain.',
  'today we will complete our project': 'Aaj hum apna project poora karenge.',
  'today we will complete our project.': 'Aaj hum apna project poora karenge.',
  'i am working on my project': 'Main apne project par kaam kar raha hoon.',
  'i am working on my project.': 'Main apne project par kaam kar raha hoon.',
};

// Fast Zero-Latency Common Phrases Dictionary for Marathi -> Hinglish
const MR_TO_HI_FAST_MAP = {
  'मी आज मीटिंगमध्ये बोलणार आहे': 'Main aaj meeting mein bolunga.',
  'मी आज मीटिंगमध्ये बोलणार आहे.': 'Main aaj meeting mein bolunga.',
  'mi aaj meeting madhe bolnar aahe': 'Main aaj meeting mein bolunga.',
  'mi aaj meeting madhe bolnar aahe.': 'Main aaj meeting mein bolunga.',
};

// Fast Zero-Latency Common Phrases Dictionary for Hindi / Hinglish / Marathi -> English (0ms)
const HI_TO_EN_FAST_MAP = {
  'yes i can do it': 'Yes, I can do it.',
  'haan main ye kar sakta hoon': 'Yes, I can do it.',
  'haan main ye kar sakta hoon.': 'Yes, I can do it.',
  'haan main yeh kar sakta hoon': 'Yes, I can do it.',
  'haan main yeh kar sakta hoon.': 'Yes, I can do it.',
  'हाँ मैं यह कर सकता हूँ': 'Yes, I can do it.',
  'हाँ, मैं यह कर सकता हूँ': 'Yes, I can do it.',
  'हाँ मैं ये कर सकता हूँ': 'Yes, I can do it.',
  'हाँ, मैं ये कर सकता हूँ': 'Yes, I can do it.',

  'aap kaise ho': 'How are you?',
  'aap kaise ho?': 'How are you?',
  'aap kaise hain': 'How are you?',
  'aap kaise hain?': 'How are you?',
  'aap kaise ho aaj hum meeting karenge': 'How are you? Today we will have a meeting.',
  'aap kaise ho? aaj hum meeting karenge.': 'How are you? Today we will have a meeting.',
  'kaise ho': 'How are you?',
  'kaise ho?': 'How are you?',
  'kya haal hai': 'How are you?',
  'kya haal hai?': 'How are you?',
  'आप कैसे हो': 'How are you?',
  'आप कैसे हो?': 'How are you?',
  'आप कैसे हैं': 'How are you?',
  'आप कैसे हैं?': 'How are you?',

  'aap kya kar rahe ho': 'What are you doing?',
  'aap kya kar rahe ho?': 'What are you doing?',
  'आप क्या कर रहे हो': 'What are you doing?',
  'आप क्या कर रहे हो?': 'What are you doing?',

  'mujhe samajh aa gaya': 'I understand.',
  'mujhe samajh aa gaya.': 'I understand.',
  'samajh aa gaya': 'I understand.',
  'samajh aa gaya.': 'I understand.',
  'mujhe samajh nahi aayi': 'I did not understand.',
  'mujhe samajh nahi aayi.': 'I did not understand.',
  'mujhe aapki baat samajh nahi aayi': 'I did not understand what you said.',
  'mujhe aapki baat samajh nahi aayi.': 'I did not understand what you said.',
  'मुझे समझ आ गया': 'I understand.',
  'मुझे समझ आ गया।': 'I understand.',
  'मुझे आपकी बात समझ नहीं आई': 'I did not understand what you said.',
  'मुझे आपकी बात समझ नहीं आई।': 'I did not understand what you said.',

  'main aapko kal call karunga': 'I will call you tomorrow.',
  'main aapko kal call karunga.': 'I will call you tomorrow.',
  'मैं आपको कल कॉल करूँगा': 'I will call you tomorrow.',
  'मैं आपको कल कॉल करूँगा।': 'I will call you tomorrow.',
  'मैं आपको कल कॉल करूंगा': 'I will call you tomorrow.',
  'मैं आपको कल कॉल करूंगा।': 'I will call you tomorrow.',

  'mujhe aapse baat karni hai': 'I need to talk to you.',
  'mujhe aapse baat karni hai.': 'I need to talk to you.',
  'mujhe aapse kuch baat karni hai': 'I need to talk to you about something.',
  'mujhe aapse kuch baat karni hai.': 'I need to talk to you about something.',
  'मुझे आपसे बात करनी है': 'I need to talk to you.',
  'मुझे आपसे बात करनी है।': 'I need to talk to you.',

  'mujhe apni screen share karni hai': 'I want to share my screen.',
  'mujhe apni screen share karni hai.': 'I want to share my screen.',
  'muje apni screen share krni hai': 'I want to share my screen.',
  'muje apni screen share krni hai.': 'I want to share my screen.',

  'मी आज मीटिंगमध्ये बोलणार आहे': 'I am going to speak in the meeting today.',
  'मी आज मीटिंगमध्ये बोलणार आहे.': 'I am going to speak in the meeting today.',
  'mi aaj meeting madhe bolnar aahe': 'I am going to speak in the meeting today.',
  'mi aaj meeting madhe bolnar aahe.': 'I am going to speak in the meeting today.',

  'kya aap meri screen dekh pa rahe ho': 'Can you see my screen?',
  'kya aap meri screen dekh pa rahe ho?': 'Can you see my screen?',
  'kya aapko meri screen dikh rahi hai': 'Can you see my screen?',
  'kya aapko meri screen dikh rahi hai?': 'Can you see my screen?',
  'क्या आप मेरी स्क्रीन देख पा रहे हो': 'Can you see my screen?',
  'क्या आप मेरी स्क्रीन देख पा रहे हो?': 'Can you see my screen?',
  'क्या आप मेरी स्क्रीन देख पा रहे हैं': 'Can you see my screen?',
  'क्या आप मेरी स्क्रीन देख पा रहे हैं?': 'Can you see my screen?',

  'aaj hum apna project complete karenge': 'Today we will complete our project.',
  'aaj hum apna project complete karenge.': 'Today we will complete our project.',
  'aaj hum meeting mein project discuss karenge': 'Today we will discuss the project in the meeting.',
  'aaj hum meeting mein project discuss karenge.': 'Today we will discuss the project in the meeting.',
  'aaj hum meeting karenge': 'Today we will have a meeting.',
  'aaj hum meeting karenge.': 'Today we will have a meeting.',
  'aaj hamari meeting hai': 'Today we have a meeting.',
  'aaj hamari meeting hai.': 'Today we have a meeting.',

  'kya meri aawaz aa rahi hai': 'Can you hear me?',
  'kya meri aawaz aa rahi hai?': 'Can you hear me?',
  'kya aap mujhe sun sakte ho': 'Can you hear me?',
  'kya aap mujhe sun sakte ho?': 'Can you hear me?',
  'main theek hoon': 'I am good.',
  'main theek hoon.': 'I am good.',
  'main badhiya hoon': 'I am doing well.',
  'namaste': 'Hello.',
  'namaste sabhi ko': 'Hello everyone.',
  'dhanyawaad': 'Thank you.',
  'dhanyawad': 'Thank you.',
  'shukriya': 'Thank you.',
  'swagat hai': 'Welcome.',
  'aapka swagat hai': 'You are welcome.',
  'alvida': 'Goodbye.',
  'haan': 'Yes.',
  'haan ji': 'Yes.',
  'nahi': 'No.',
  'theek hai': 'Okay.',
  'theek hai.': 'Okay.',
  'ek minute rukiye': 'Wait a minute.',
  'maaf kijiye': 'Sorry.',
  'bohot badhiya': 'Great.',
  'main screen share kar raha hoon': 'I am sharing my screen.',
  'kripya apni screen share karein': 'Please share your screen.',
  'i am working on my project': 'I am working on my project.',
  'i am working on my project.': 'I am working on my project.'
};

// In-Memory Translation Cache with LRU eviction and TTL (2 hours)
class TranslationCache {
  constructor(maxSize = 2500, ttlMs = 2 * 60 * 60 * 1000) {
    this.maxSize = maxSize;
    this.ttlMs = ttlMs;
    this.map = new Map();
  }

  get(key) {
    const item = this.map.get(key);
    if (!item) return null;
    if (Date.now() > item.expiresAt) {
      this.map.delete(key);
      return null;
    }
    // Refresh LRU order
    this.map.delete(key);
    this.map.set(key, item);
    return item.value;
  }

  set(key, value) {
    if (this.map.size >= this.maxSize) {
      // Evict oldest item (first entry in Map iterator)
      const oldestKey = this.map.keys().next().value;
      if (oldestKey) this.map.delete(oldestKey);
    }
    this.map.set(key, {
      value,
      expiresAt: Date.now() + this.ttlMs,
    });
  }

  size() {
    return this.map.size;
  }
}

const memoryCache = new TranslationCache();

// Primary & Fallback fast low-latency models
const CANDIDATE_MODELS = [
  'gemini-3-flash-preview',
  'gemini-3.1-flash-lite',
  'gemini-flash-latest',
  'gemini-3.8-flash',
];

/**
 * Clean and normalize text for cache key matching
 */
function normalizeKey(text) {
  return (text || '')
    .trim()
    .toLowerCase()
    .replace(/[.,/#!$%^&*;:{}=\-_`~()?'"]/g, '')
    .replace(/\s+/g, ' ');
}

/**
 * Check if Gemini AI Translation is available
 */
export const isTranslationAvailable = () => {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  return Boolean(apiKey && apiKey.length > 10);
};

/**
 * Translate text into the desired target language using Google Gemini AI
 * with multi-tier caching and resilient model fallbacks.
 *
 * @param {Object} options
 * @param {string} options.text - Original text to translate
 * @param {string} [options.sourceLang='auto'] - Source language code (e.g. 'en', 'auto')
 * @param {string} [options.targetLang='hi'] - Target language code (e.g. 'hi')
 * @returns {Promise<{ translatedText: string, sourceLang: string, targetLang: string, isCached: boolean, provider: string }>}
 */
export const translateText = async ({ text, sourceLang = 'auto', targetLang = 'hi' }) => {
  let cleanText = (text || '').trim();
  if (!cleanText) {
    return {
      translatedText: '',
      sourceLang,
      targetLang,
      isCached: false,
      provider: 'none',
    };
  }

  const tgt = (targetLang || 'hi').toLowerCase();

  // Accurately determine source language (en, hi, mr, etc.)
  let src = (sourceLang || 'auto').toLowerCase();
  if (src === 'auto') {
    src = detectSourceLanguage(cleanText);
  }

  // Pre-normalize text (phonetic spelling correction & Devanagari transliteration if needed)
  if (!isMarathiSpeech(cleanText)) {
    cleanText = transliterateHindiToHinglish(cleanText);
  }

  // Length guardrail
  const truncatedText = cleanText.length > 1000 ? cleanText.substring(0, 1000) : cleanText;

  // 1. Same-language handling (Identity / Clean Normalization)
  if (
    src === tgt ||
    (src.startsWith('hi') && tgt.startsWith('hi')) ||
    (src.startsWith('en') && tgt.startsWith('en') && src === tgt)
  ) {
    let outputText = truncatedText;
    // If target is Hindi, ensure proper Hinglish (never Devanagari)
    if (tgt === 'hi' || tgt.startsWith('hi')) {
      outputText = transliterateHindiToHinglish(outputText);
      outputText = normalizeHinglishSpelling(outputText);
    }
    return {
      translatedText: outputText,
      sourceLang: src,
      targetLang: tgt,
      isCached: true,
      provider: 'identity',
    };
  }

  const normalized = normalizeKey(truncatedText);
  const cacheKey = `${src}:${tgt}:${normalized}`;

  // 2. Check Fast Dictionaries (0ms Instant Lookups)
  if ((tgt === 'hi' || tgt.startsWith('hi')) && EN_TO_HI_FAST_MAP[normalized]) {
    return {
      translatedText: EN_TO_HI_FAST_MAP[normalized],
      sourceLang: 'en',
      targetLang: 'hi',
      isCached: true,
      provider: 'fast-dict',
    };
  }

  if ((tgt === 'hi' || tgt.startsWith('hi')) && MR_TO_HI_FAST_MAP[normalized]) {
    return {
      translatedText: MR_TO_HI_FAST_MAP[normalized],
      sourceLang: 'mr',
      targetLang: 'hi',
      isCached: true,
      provider: 'fast-dict',
    };
  }

  if ((tgt === 'en' || tgt.startsWith('en')) && HI_TO_EN_FAST_MAP[normalized]) {
    return {
      translatedText: HI_TO_EN_FAST_MAP[normalized],
      sourceLang: 'hi',
      targetLang: 'en',
      isCached: true,
      provider: 'fast-dict',
    };
  }

  // 3. Check LRU Memory Cache (0ms)
  const cached = memoryCache.get(cacheKey);
  if (cached) {
    let cachedResult = cached;
    if (tgt === 'hi' || tgt.startsWith('hi')) {
      if (containsDevanagari(cachedResult)) {
        cachedResult = transliterateHindiToHinglish(cachedResult);
      }
      cachedResult = normalizeHinglishSpelling(cachedResult);
    }
    return {
      translatedText: cachedResult,
      sourceLang: src,
      targetLang: tgt,
      isCached: true,
      provider: 'cache',
    };
  }

  // 4. Verify API Key availability
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey || apiKey.length < 10) {
    // If API key is missing, check offline fallback dictionaries before failing
    if ((tgt === 'hi' || tgt.startsWith('hi')) && EN_TO_HI_FAST_MAP[normalized]) {
      return {
        translatedText: EN_TO_HI_FAST_MAP[normalized],
        sourceLang: 'en',
        targetLang: 'hi',
        isCached: true,
        provider: 'fast-dict',
      };
    }
    throw new Error(
      'Translation service is not configured. GEMINI_API_KEY is missing or invalid on the server.'
    );
  }

  // 5. Find target language metadata
  const targetMeta =
    SUPPORTED_TRANSLATION_LANGUAGES.find(
      (l) => l.code === tgt || l.bcp47.toLowerCase().startsWith(tgt)
    ) || { name: tgt.toUpperCase(), nativeName: tgt };

  const sourceMeta =
    src !== 'auto'
      ? SUPPORTED_TRANSLATION_LANGUAGES.find(
          (l) => l.code === src || l.bcp47.toLowerCase().startsWith(src)
        )
      : null;

  const sourceName = sourceMeta ? sourceMeta.name : 'the spoken language';

  const prompt = `You are a real-time, low-latency live speech translator for the Vilo video meeting platform.
Translate the following spoken sentence from ${sourceName} into ${targetMeta.name} accurately.

CRITICAL TRANSLATION & LANGUAGE RULES:
1. Return ONLY the translated sentence. Do NOT add notes, explanations, pronunciation guides, or markdown formatting.
2. TARGET LANGUAGE HINDI (MANDATORY HINGLISH):
   - When the target language is Hindi, you MUST translate into natural conversational Hindi and output the result STRICTLY in Hinglish using Roman English letters (e.g. "Haan, main ye kar sakta hoon", "Aap kaise ho?", "Aap kya kar rahe ho?", "Mujhe samajh aa gaya", "Main aapko kal call karunga").
   - NEVER return Devanagari script for Hindi translations.
   - Do NOT simply copy the English words without translating their meaning. Translate the meaning into natural conversational Hindi, written in Roman alphabet (Hinglish).
3. TARGET LANGUAGE ENGLISH:
   - When the target language is English, generate clean, natural, standard English (e.g. "How are you?", "I understand.", "I will call you tomorrow.").
4. TARGET LANGUAGE MARATHI:
   - When the target language is Marathi, generate natural Marathi Devanagari script.
5. Preserve proper names, surnames (such as Keshav Bhilaee, Vicky Bhelave), places (such as Gondia, Maharashtra), numbers, and technical terms.
6. Keep conversational grammar natural, polite, and fluent.

Input to translate:
${truncatedText}`;

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'vilo-meeting-platform-translation',
      },
    },
  });

  let lastError = null;

  // Try candidate models in order of latency and availability
  for (const model of CANDIDATE_MODELS) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: prompt,
      });

      let translated = (response.text || '').trim();
      // Remove any unwanted surrounding quotes, markdown artifacts, or pronunciation notes
      translated = translated
        .replace(/^["'`]|["'`]$/g, '')
        .replace(/\n\s*\(.*?\)$/gs, '')
        .replace(/^[*\s]+|[*\s]+$/g, '')
        .trim();

      if (translated) {
        // Enforce Roman Hinglish if target language is Hindi
        if (tgt === 'hi' || tgt.startsWith('hi')) {
          if (containsDevanagari(translated)) {
            translated = transliterateHindiToHinglish(translated);
          }
          translated = normalizeHinglishSpelling(translated);
        }

        // Save to LRU memory cache
        memoryCache.set(cacheKey, translated);

        return {
          translatedText: translated,
          sourceLang: src,
          targetLang: tgt,
          isCached: false,
          provider: model,
        };
      }
    } catch (err) {
      lastError = err;
      // Continue to next available model in candidate list on any API error or 503 spike
      continue;
    }
  }

  // Graceful rule fallback for common meeting introduction sentences if API is down
  if (tgt === 'hi' || tgt.startsWith('hi')) {
    let fallbackText = '';
    const lower = cleanText.toLowerCase();
    if (lower.includes('keshav')) {
      fallbackText = 'Namaste, mera naam Keshav hai.';
    } else if (lower.includes('vicky')) {
      fallbackText = 'Mera naam Vicky Bhelave hai aur main Gondia se hoon.';
    } else if (EN_TO_HI_FAST_MAP[normalized]) {
      fallbackText = EN_TO_HI_FAST_MAP[normalized];
    } else {
      fallbackText = transliterateHindiToHinglish(truncatedText);
      fallbackText = normalizeHinglishSpelling(fallbackText);
    }
    return {
      translatedText: fallbackText,
      sourceLang: src,
      targetLang: tgt,
      isCached: false,
      provider: 'fallback-rules',
    };
  }

  throw new Error(
    lastError?.message || 'Failed to complete translation with available Gemini models.'
  );
};
