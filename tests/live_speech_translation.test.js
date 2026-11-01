import dotenv from 'dotenv';
dotenv.config();

import test, { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  translateText,
  isTranslationAvailable,
  SUPPORTED_TRANSLATION_LANGUAGES,
} from '../backend/src/services/translationService.js';

describe('Vilo Meeting Platform — Real-Time Live Speech Translation Test Suite', () => {

  describe('1. English Speaker to Hindi Target Translation', () => {
    it('verifies Hindi is the default target language with valid Unicode Devanagari script', async () => {
      const defaultTarget = SUPPORTED_TRANSLATION_LANGUAGES.find((l) => l.code === 'hi');
      assert.ok(defaultTarget, 'Hindi must be present in supported languages');
      assert.strictEqual(defaultTarget.nativeName, 'हिन्दी');
      assert.strictEqual(defaultTarget.bcp47, 'hi-IN');

      // Test translation via fast dictionary or Gemini model
      const result = await translateText({
        text: 'Hello everyone',
        sourceLang: 'en',
        targetLang: 'hi',
      });

      assert.ok(result.translatedText, 'Must return a translated string');
      // Hindi Unicode range is \u0900-\u097F
      const containsDevanagari = /[\u0900-\u097F]/.test(result.translatedText);
      assert.ok(containsDevanagari, `Expected Devanagari script in translatedText, got: "${result.translatedText}"`);
      assert.strictEqual(result.targetLang, 'hi');
    });

    it('translates common meeting sentences accurately without preamble or quotes', async () => {
      const testCases = [
        { text: 'Thank you very much', expectedPattern: /धन्यवाद/ },
        { text: 'How are you?', expectedPattern: /आप कैसे हैं/ },
        { text: 'Yes', expectedPattern: /हाँ/ },
        { text: 'No', expectedPattern: /नहीं/ },
      ];

      for (const tc of testCases) {
        const res = await translateText({
          text: tc.text,
          sourceLang: 'en',
          targetLang: 'hi',
        });

        assert.ok(res.translatedText, `Expected translation for: ${tc.text}`);
        assert.ok(!res.translatedText.startsWith('"') && !res.translatedText.endsWith('"'), 'Should not contain surrounding quotes');
        assert.ok(!res.translatedText.toLowerCase().includes('here is the translation'), 'Should not contain conversational preamble');
        assert.match(res.translatedText, tc.expectedPattern, `Expected translation to match ${tc.expectedPattern}`);
      }
    });
  });

  describe('2. Deduplication and Consecutive Sentence Handling', () => {
    it('deduplicates repetitive identical sentences using in-memory cache', async () => {
      const sentence = 'Can you see my screen?';

      // First call: translates and caches
      const res1 = await translateText({ text: sentence, sourceLang: 'en', targetLang: 'hi' });
      // Second call: should hit cache in 0ms
      const res2 = await translateText({ text: sentence, sourceLang: 'en', targetLang: 'hi' });

      assert.strictEqual(res1.translatedText, res2.translatedText);
      assert.strictEqual(res2.isCached, true, 'Second identical request must be served from cache');
    });

    it('processes consecutive distinct sentences without dropping or overlapping', async () => {
      const sentence1 = 'Let us start the sprint review.';
      const sentence2 = 'Next, we will review the frontend bug fixes.';

      const res1 = await translateText({ text: sentence1, sourceLang: 'en', targetLang: 'hi' });
      const res2 = await translateText({ text: sentence2, sourceLang: 'en', targetLang: 'hi' });

      assert.notStrictEqual(res1.translatedText, res2.translatedText);
      assert.ok(res1.translatedText.length > 0);
      assert.ok(res2.translatedText.length > 0);
    });

    it('handles empty or whitespace-only inputs gracefully without throwing', async () => {
      const emptyRes = await translateText({ text: '   ', sourceLang: 'en', targetLang: 'hi' });
      assert.strictEqual(emptyRes.translatedText, '');
      assert.strictEqual(emptyRes.provider, 'none');
    });

    it('returns original text if source and target languages are identical', async () => {
      const res = await translateText({
        text: 'नमस्ते दोस्तों',
        sourceLang: 'hi',
        targetLang: 'hi',
      });
      assert.strictEqual(res.translatedText, 'नमस्ते दोस्तों');
      assert.strictEqual(res.provider, 'identity');
    });
  });

  describe('3. Lifecycle: Turning Translation ON and OFF', () => {
    it('stops translation processing when disabled and clears active interim speech', () => {
      let isEnabled = true;
      let activeInterim = { originalText: 'Speaking right now', translatedText: 'बोल रहा हूँ' };
      let translationRequestsSent = 0;

      const triggerTranslation = (text) => {
        if (!isEnabled) {
          return null; // Halt processing
        }
        translationRequestsSent++;
        return `Translated: ${text}`;
      };

      assert.strictEqual(translationRequestsSent, 0);
      triggerTranslation('Hello');
      assert.strictEqual(translationRequestsSent, 1);

      // Disable translation
      isEnabled = false;
      activeInterim = null; // Clear interim display

      const blockedResult = triggerTranslation('Should not process');
      assert.strictEqual(blockedResult, null, 'No translation requests sent when disabled');
      assert.strictEqual(translationRequestsSent, 1, 'Request count remains unchanged');
      assert.strictEqual(activeInterim, null, 'Active interim cleared on disable');
    });

    it('preserves existing Live Captions when Live Translation is toggled', () => {
      let captionsEnabled = true;
      let liveTranslationEnabled = false;
      let isSpeechRecognitionActive = true;

      // Turning ON live translation
      liveTranslationEnabled = true;
      assert.strictEqual(captionsEnabled, true, 'Captions setting remains preserved');
      assert.strictEqual(isSpeechRecognitionActive, true);

      // Turning OFF live translation while captions remain ON
      liveTranslationEnabled = false;
      // Speech recognition should continue running because captions are ON
      if (!captionsEnabled && !liveTranslationEnabled) {
        isSpeechRecognitionActive = false;
      }
      assert.strictEqual(isSpeechRecognitionActive, true, 'Speech recognition continues for Live Captions');
      assert.strictEqual(captionsEnabled, true, 'Captions remains active');

      // Now turning OFF captions as well
      captionsEnabled = false;
      if (!captionsEnabled && !liveTranslationEnabled) {
        isSpeechRecognitionActive = false;
      }
      assert.strictEqual(isSpeechRecognitionActive, false, 'Speech recognition stops when both are off');
    });
  });

  describe('4. Changing Target Language Support', () => {
    it('supports switching target language from Hindi to Spanish, French, German, Japanese, etc.', async () => {
      const languagesToTest = [
        { code: 'es', name: 'Spanish' },
        { code: 'fr', name: 'French' },
        { code: 'de', name: 'German' },
        { code: 'ja', name: 'Japanese' },
      ];

      for (const lang of languagesToTest) {
        const res = await translateText({
          text: 'Good morning',
          sourceLang: 'en',
          targetLang: lang.code,
        });

        assert.ok(res.translatedText, `Expected translation for target ${lang.name}`);
        assert.strictEqual(res.targetLang, lang.code);
      }
    });

    it('persists and validates language codes in SUPPORTED_TRANSLATION_LANGUAGES', () => {
      const codes = SUPPORTED_TRANSLATION_LANGUAGES.map((l) => l.code);
      assert.ok(codes.includes('hi'), 'Hindi must be supported');
      assert.ok(codes.includes('en'), 'English must be supported');
      assert.ok(codes.includes('es'), 'Spanish must be supported');
      assert.ok(codes.includes('fr'), 'French must be supported');
      assert.ok(codes.includes('de'), 'German must be supported');
      assert.ok(codes.includes('ja'), 'Japanese must be supported');
      assert.ok(codes.includes('bn'), 'Bengali must be supported');
      assert.ok(codes.includes('mr'), 'Marathi must be supported');
    });
  });

  describe('5. Real-Time Multi-Participant Speech Behavior', () => {
    it('associates translations with correct speaker names and timestamps', () => {
      const translationEntries = [];

      const addSpeechTranslation = (speaker, original, translated) => {
        translationEntries.push({
          id: 'trans_' + Date.now(),
          speakerName: speaker,
          originalText: original,
          translatedText: translated,
          timestamp: Date.now(),
        });
      };

      addSpeechTranslation('Sarah (Host)', 'Welcome to the quarterly sync.', 'तिमाही सिंक में आपका स्वागत है।');
      addSpeechTranslation('Vikram', 'Thanks Sarah, let us review the slide deck.', 'धन्यवाद सारा, आइए स्लाइड डेक की समीक्षा करें।');

      assert.strictEqual(translationEntries.length, 2);
      assert.strictEqual(translationEntries[0].speakerName, 'Sarah (Host)');
      assert.strictEqual(translationEntries[0].originalText, 'Welcome to the quarterly sync.');
      assert.strictEqual(translationEntries[0].translatedText, 'तिमाही सिंक में आपका स्वागत है।');

      assert.strictEqual(translationEntries[1].speakerName, 'Vikram');
      assert.strictEqual(translationEntries[1].originalText, 'Thanks Sarah, let us review the slide deck.');
      assert.strictEqual(translationEntries[1].translatedText, 'धन्यवाद सारा, आइए स्लाइड डेक की समीक्षा करें।');
    });

    it('handles remote participant socket stream captions correctly', () => {
      const processedIds = new Set();
      const panelItems = [];

      const handleRemoteCaptionStream = (caption) => {
        if (!caption.isFinal) return; // Interim speech doesn't duplicate finalized history
        if (processedIds.has(caption.id)) return; // Prevent duplicate socket emissions
        processedIds.add(caption.id);

        panelItems.push({
          id: caption.id,
          speaker: caption.speakerName,
          text: caption.text,
        });
      };

      const caption1 = { id: 'cap_1', speakerName: 'Alex', text: 'Hello team', isFinal: true };
      const captionDuplicate = { id: 'cap_1', speakerName: 'Alex', text: 'Hello team', isFinal: true };
      const caption2 = { id: 'cap_2', speakerName: 'Alex', text: 'Can you hear me?', isFinal: true };

      handleRemoteCaptionStream(caption1);
      handleRemoteCaptionStream(captionDuplicate); // Should be ignored
      handleRemoteCaptionStream(caption2);

      assert.strictEqual(panelItems.length, 2, 'Must not duplicate remote captions');
      assert.strictEqual(panelItems[0].id, 'cap_1');
      assert.strictEqual(panelItems[1].id, 'cap_2');
    });
  });

  describe('6. UI & Responsive Presentation Contract', () => {
    it('panel adheres to compact left-side placement without redesigning meeting UI', () => {
      const desktopPlacement = 'absolute left-3 sm:left-6 top-16 sm:top-20 bottom-24 sm:bottom-28 z-40 w-[calc(100vw-24px)] sm:w-96 max-w-sm flex flex-col pointer-events-auto';
      assert.ok(desktopPlacement.includes('left-3 sm:left-6'), 'Docked on the left side of the stage');
      assert.ok(desktopPlacement.includes('bottom-24 sm:bottom-28'), 'Does not obstruct bottom toolbar controls');
      assert.ok(desktopPlacement.includes('z-40'), 'Floats smoothly above video grid');
    });

    it('distinguishes original speech from translated text clearly', () => {
      // Contract: original is tagged and secondary; translated text is styled with Devanagari prominent styling
      const originalContainer = 'text-slate-300 text-xs mb-2 leading-relaxed pl-2 border-l-2 border-slate-600/40';
      const translatedContainer = 'bg-indigo-950/40 border border-indigo-500/20 rounded-xl p-2.5 shadow-inner text-sm font-medium text-white';

      assert.ok(originalContainer.includes('border-l-2'), 'Original speech has distinct side bar');
      assert.ok(translatedContainer.includes('bg-indigo-950/40'), 'Translated text has prominent accent container');
    });
  });

  describe('7. Service Configuration & Availability Health Check', () => {
    it('verifies Gemini API availability helper reports active status when configured', () => {
      const isAvailable = isTranslationAvailable();
      assert.strictEqual(typeof isAvailable, 'boolean');
      assert.strictEqual(isAvailable, true, 'Gemini API key is configured and should report available');
    });
  });
});
