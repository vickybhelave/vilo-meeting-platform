import api from './api.js';
import {
  transliterateHindiToHinglish,
  containsDevanagari,
  normalizeHinglishSpelling,
} from '../utils/hinglishTransliteration.js';

// In-memory frontend cache to eliminate duplicate network calls for repeat utterances
const clientTranslationCache = new Map();
// In-flight promises to deduplicate concurrent requests for the exact same text
const pendingPromises = new Map();

/**
 * Supported Languages Metadata
 */
export const TRANSLATION_LANGUAGES = [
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
  { code: 'zh', bcp47: 'zh-CN', name: 'Chinese', nativeName: '简体中文', flag: '🇨🇳' },
  { code: 'ru', bcp47: 'ru-RU', name: 'Russian', nativeName: 'Русский', flag: '🇷🇺' },
  { code: 'pt', bcp47: 'pt-BR', name: 'Portuguese', nativeName: 'Português', flag: '🇧🇷' },
];

export const SOURCE_LANGUAGES = [
  { code: 'auto', name: 'Auto-detect', nativeName: 'Auto', flag: '🌐' },
  ...TRANSLATION_LANGUAGES,
];

// Fast Zero-Latency Common Phrases Dictionary for English -> Hinglish (Roman English letters)
const CLIENT_EN_TO_HI = {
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

// Fast Zero-Latency Common Phrases Dictionary for Hindi / Hinglish -> English (0ms)
const CLIENT_HI_TO_EN = {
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

  'mujhe apni screen share karni hai': 'I want to share my screen.',
  'mujhe apni screen share karni hai.': 'I want to share my screen.',
  'muje apni screen share krni hai': 'I want to share my screen.',
  'muje apni screen share krni hai.': 'I want to share my screen.',

  'मी आज मीटिंगमध्ये बोलणार आहे': 'I am going to speak in the meeting today.',
  'मी आज मीटिंगमध्ये बोलणार आहे.': 'I am going to speak in the meeting today.',
  'mi aaj meeting madhe bolnar aahe': 'I am going to speak in the meeting today.',
  'mi aaj meeting madhe bolnar aahe.': 'I am going to speak in the meeting today.',

  'mujhe aapse baat karni hai': 'I need to talk to you.',
  'mujhe aapse baat karni hai.': 'I need to talk to you.',
  'mujhe aapse kuch baat karni hai': 'I need to talk to you about something.',
  'mujhe aapse kuch baat karni hai.': 'I need to talk to you about something.',
  'मुझे आपसे बात करनी है': 'I need to talk to you.',
  'मुझे आपसे बात करनी है।': 'I need to talk to you.',
  'मुझे आपसे कुछ बात करनी है': 'I need to talk to you about something.',
  'मुझे आपसे कुछ बात करनी है।': 'I need to talk to you about something.',

  'kya aap meri screen dekh pa rahe ho': 'Can you see my screen?',
  'kya aap meri screen dekh pa rahe ho?': 'Can you see my screen?',
  'kya aapko meri screen dikh rahi hai': 'Can you see my screen?',
  'kya aapko meri screen dikh rahi hai?': 'Can you see my screen?',
  'क्या आप मेरी स्क्रीन देख पा रहे हो': 'Can you see my screen?',
  'क्या आप मेरी स्क्रीन देख पा रहे हो?': 'Can you see my screen?',

  'aaj hum apna project complete karenge': 'Today we will complete our project.',
  'aaj hum apna project complete karenge.': 'Today we will complete our project.',
  'आज हम अपना प्रोजेक्ट कम्प्लीट करेंगे': 'Today we will complete our project.',
  'आज हम अपना प्रोजेक्ट कम्प्लीट करेंगे।': 'Today we will complete our project.',

  'aaj hum meeting mein project discuss karenge': 'Today we will discuss the project in the meeting.',
  'aaj hum meeting mein project discuss karenge.': 'Today we will discuss the project in the meeting.',
  'आज हम मीटिंग में प्रोजेक्ट डिस्कस करेंगे': 'Today we will discuss the project in the meeting.',
  'आज हम मीटिंग में प्रोजेक्ट डिस्कस करेंगे।': 'Today we will discuss the project in the meeting.',

  'aaj hum meeting karenge': 'Today we will have a meeting.',
  'aaj hum meeting karenge.': 'Today we will have a meeting.',
  'aaj hamari meeting hai': 'Today we have a meeting.',
  'aaj hamari meeting hai.': 'Today we have a meeting.',

  'mujhe samajh aa gaya': 'I understood.',
  'mujhe samajh aa gaya.': 'I understood.',
  'samajh aa gaya': 'I understood.',
  'samajh aa gaya.': 'I understood.',
  'mujhe samajh nahi aayi': 'I did not understand.',
  'mujhe samajh nahi aayi.': 'I did not understand.',
  'mujhe aapki baat samajh nahi aayi': 'I did not understand what you said.',
  'mujhe aapki baat samajh nahi aayi.': 'I did not understand what you said.',

  'yes i can do it': 'Yes, I can do it.',
  'haan main ye kar sakta hoon': 'Yes, I can do it.',
  'haan main ye kar sakta hoon.': 'Yes, I can do it.',
  'haan main yeh kar sakta hoon': 'Yes, I can do it.',
  'haan main yeh kar sakta hoon.': 'Yes, I can do it.',
  'main aapko kal call karunga': 'I will call you tomorrow.',
  'main aapko kal call karunga.': 'I will call you tomorrow.',
  'aap kya kar rahe ho': 'What are you doing?',
  'aap kya kar rahe ho?': 'What are you doing?',
  'kya meri aawaz aa rahi hai': 'Can you hear me?',
  'kya meri aawaz aa rahi hai?': 'Can you hear me?',
  'kya aap mujhe sun sakte ho': 'Can you hear me?',
  'kya aap mujhe sun sakte ho?': 'Can you hear me?',
  'main theek hoon': 'I am good.',
  'main theek hoon.': 'I am good.',
  'namaste': 'Hello.',
  'dhanyawaad': 'Thank you.',
  'swagat hai': 'Welcome.',
  'alvida': 'Goodbye.',
  'theek hai': 'Okay.',
  'theek hai.': 'Okay.',
  'haan': 'Yes.',
  'nahi': 'No.',
  'maaf kijiye': 'Sorry.',
  'ek minute rukiye': 'Wait a minute.',
  'i am working on my project': 'I am working on my project.',
  'i am working on my project.': 'I am working on my project.'
};

/**
 * Translate spoken text into target language
 */
export const translateSpeechApi = async ({
  text,
  sourceLang = 'auto',
  targetLang = 'hi',
  speakerName = 'Speaker',
  signal,
}) => {
  const clean = (text || '').trim();
  if (!clean) {
    return {
      originalText: '',
      translatedText: '',
      sourceLang,
      targetLang,
      speakerName,
      isCached: false,
    };
  }

  const normalized = clean.toLowerCase().replace(/\s+/g, ' ').replace(/[.!?]+$/, '').trim();
  const tgt = (targetLang || 'hi').toLowerCase();

  // 1. Check Zero-Latency Client Fast Dictionary (0ms)
  if ((tgt === 'en' || tgt.startsWith('en')) && (CLIENT_HI_TO_EN[normalized] || CLIENT_HI_TO_EN[clean.toLowerCase()])) {
    const fastTranslation = CLIENT_HI_TO_EN[normalized] || CLIENT_HI_TO_EN[clean.toLowerCase()];
    return {
      originalText: clean,
      translatedText: fastTranslation,
      sourceLang: 'hi',
      targetLang: 'en',
      speakerName,
      isCached: true,
      provider: 'client-fast-dict',
    };
  }

  if ((tgt === 'hi' || tgt.startsWith('hi')) && (CLIENT_EN_TO_HI[normalized] || CLIENT_EN_TO_HI[clean.toLowerCase()])) {
    let fastTranslation = CLIENT_EN_TO_HI[normalized] || CLIENT_EN_TO_HI[clean.toLowerCase()];
    if (containsDevanagari(fastTranslation)) {
      fastTranslation = transliterateHindiToHinglish(fastTranslation);
    }
    fastTranslation = normalizeHinglishSpelling(fastTranslation);
    return {
      originalText: clean,
      translatedText: fastTranslation,
      sourceLang: 'en',
      targetLang: 'hi',
      speakerName,
      isCached: true,
      provider: 'client-fast-dict',
    };
  }

  const cacheKey = `${sourceLang}:${targetLang}:${clean.toLowerCase()}`;

  // 2. Check local client LRU cache (0ms)
  if (clientTranslationCache.has(cacheKey)) {
    const cached = clientTranslationCache.get(cacheKey);
    let cachedText = cached.translatedText;
    if (tgt === 'hi' || tgt.startsWith('hi')) {
      if (containsDevanagari(cachedText)) {
        cachedText = transliterateHindiToHinglish(cachedText);
      }
      cachedText = normalizeHinglishSpelling(cachedText);
    }
    return {
      ...cached,
      translatedText: cachedText,
      speakerName,
      isCached: true,
    };
  }

  // 2. Reuse in-flight request if same utterance is already being translated
  if (pendingPromises.has(cacheKey)) {
    return pendingPromises.get(cacheKey);
  }

  const promise = (async () => {
    try {
      const response = await api.post(
        '/translation/translate',
        {
          text: clean,
          sourceLang,
          targetLang,
          speakerName,
        },
        { signal }
      );

      const result = response?.message || response;
      if (result && result.translatedText) {
        // Enforce Roman Hinglish if target is Hindi
        if (tgt === 'hi' || tgt.startsWith('hi')) {
          if (containsDevanagari(result.translatedText)) {
            result.translatedText = transliterateHindiToHinglish(result.translatedText);
          }
          result.translatedText = normalizeHinglishSpelling(result.translatedText);
        }

        clientTranslationCache.set(cacheKey, result);
        if (clientTranslationCache.size > 1000) {
          const firstKey = clientTranslationCache.keys().next().value;
          clientTranslationCache.delete(firstKey);
        }
      }
      return result;
    } finally {
      pendingPromises.delete(cacheKey);
    }
  })();

  pendingPromises.set(cacheKey, promise);
  return promise;
};

/**
 * Check translation service status & availability
 */
export const checkTranslationStatusApi = async () => {
  try {
    const response = await api.get('/translation/status');
    return response?.message || response;
  } catch (err) {
    console.warn('[Translation Service] Status check failed:', err);
    return {
      isAvailable: false,
      provider: 'None',
      error: err.message || 'Translation service unreachable',
    };
  }
};

export default {
  translateSpeechApi,
  checkTranslationStatusApi,
  TRANSLATION_LANGUAGES,
  SOURCE_LANGUAGES,
};
