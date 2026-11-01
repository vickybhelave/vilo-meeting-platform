import test from 'node:test';
import assert from 'node:assert';
import { translateText, SUPPORTED_TRANSLATION_LANGUAGES } from '../backend/src/services/translationService.js';
import { containsDevanagari, transliterateHindiToHinglish } from '../backend/src/utils/hinglishTransliteration.js';

test('Vilo Live Translator — English to Hinglish Translation Suite', async (t) => {
  await t.test('Rule 1: English -> Hindi translates into natural Hindi in Roman Hinglish (NO Devanagari)', async (st) => {
    const userExamples = [
      { english: 'Yes, I can do it.', expected: 'Haan, main ye kar sakta hoon.' },
      { english: 'How are you?', expected: 'Aap kaise ho?' },
      { english: 'What are you doing?', expected: 'Aap kya kar rahe ho?' },
      { english: 'I understand.', expected: 'Mujhe samajh aa gaya.' },
      { english: 'I will call you tomorrow.', expected: 'Main aapko kal call karunga.' },
    ];

    for (const item of userExamples) {
      await st.test(`English: "${item.english}" -> Hinglish: "${item.expected}"`, async () => {
        const res = await translateText({
          text: item.english,
          sourceLang: 'en',
          targetLang: 'hi',
        });

        // 1. Translated text matches expected Hinglish meaning
        assert.strictEqual(
          res.translatedText.toLowerCase().replace(/[.,!?;:]+$/, '').trim(),
          item.expected.toLowerCase().replace(/[.,!?;:]+$/, '').trim()
        );

        // 2. Absolutely NO Devanagari characters allowed in Hindi translation
        assert.strictEqual(
          containsDevanagari(res.translatedText),
          false,
          `Translation must NOT contain Devanagari script: ${res.translatedText}`
        );

        // 3. Translation must NOT simply be the original English text
        assert.notStrictEqual(
          res.translatedText.toLowerCase().trim(),
          item.english.toLowerCase().trim(),
          'Translation must not simply copy original English text'
        );
      });
    }
  });

  await t.test('Rule 2: Hindi -> English translates into proper English', async (st) => {
    const hindiToEnglishTests = [
      { input: 'Aap kaise ho?', expected: 'How are you?' },
      { input: 'Aap kya kar rahe ho?', expected: 'What are you doing?' },
      { input: 'Mujhe samajh aa gaya.', expected: 'I understand.' },
      { input: 'Haan, main ye kar sakta hoon.', expected: 'Yes, I can do it.' },
      { input: 'Main aapko kal call karunga.', expected: 'I will call you tomorrow.' },
    ];

    for (const item of hindiToEnglishTests) {
      await st.test(`Hindi: "${item.input}" -> English: "${item.expected}"`, async () => {
        const res = await translateText({
          text: item.input,
          sourceLang: 'hi',
          targetLang: 'en',
        });

        assert.strictEqual(
          res.translatedText.toLowerCase().replace(/[.,!?;:]+$/, '').trim(),
          item.expected.toLowerCase().replace(/[.,!?;:]+$/, '').trim()
        );
      });
    }
  });

  await t.test('Rule 3: Hindi -> Hindi displays properly spelled Hinglish (never Devanagari)', async (st) => {
    const hindiToHindiTests = [
      { input: 'आप कैसे हो?', expected: 'Aap kaise ho?' },
      { input: 'मुझे समझ आ गया।', expected: 'Mujhe samajh aa gaya.' },
      { input: 'Aap khaise ho? Aaj hm miting krnge.', expected: 'Aap kaise ho? Aaj hum meeting karenge.' },
      { input: 'Muje samj aa gya.', expected: 'Mujhe samajh aa gaya.' },
    ];

    for (const item of hindiToHindiTests) {
      await st.test(`Input: "${item.input}" -> Hinglish: "${item.expected}"`, async () => {
        const res = await translateText({
          text: item.input,
          sourceLang: 'hi',
          targetLang: 'hi',
        });

        assert.strictEqual(
          res.translatedText.toLowerCase().replace(/[.,!?;:]+$/, '').trim(),
          item.expected.toLowerCase().replace(/[.,!?;:]+$/, '').trim()
        );
        assert.strictEqual(
          containsDevanagari(res.translatedText),
          false,
          `Output must NOT contain Devanagari: ${res.translatedText}`
        );
      });
    }
  });

  await t.test('Rule 4: English -> English displays proper English untouched', async () => {
    const englishSentences = [
      'How are you?',
      'Yes, I can do it.',
      'Today we are discussing our project.',
    ];

    for (const s of englishSentences) {
      const res = await translateText({
        text: s,
        sourceLang: 'en',
        targetLang: 'en',
      });
      assert.strictEqual(res.translatedText.trim(), s.trim());
    }
  });

  await t.test('Rule 5: Marathi -> Hindi translates to Hindi in Roman Hinglish', async () => {
    const res = await translateText({
      text: 'मी आज मीटिंगमध्ये बोलणार आहे.',
      sourceLang: 'mr',
      targetLang: 'hi',
    });

    assert.strictEqual(
      res.translatedText,
      'Main aaj meeting mein bolunga.'
    );
    assert.strictEqual(containsDevanagari(res.translatedText), false);
  });

  await t.test('Rule 6: Marathi -> English translates to proper English', async () => {
    const res = await translateText({
      text: 'मी आज मीटिंगमध्ये बोलणार आहे.',
      sourceLang: 'mr',
      targetLang: 'en',
    });

    assert.strictEqual(
      res.translatedText,
      'I am going to speak in the meeting today.'
    );
  });

  await t.test('Rule 7: Auto-detect correctly detects English vs Hinglish vs Marathi', async () => {
    // Spoken English with target Hindi
    const enRes = await translateText({
      text: 'Yes, I can do it.',
      sourceLang: 'auto',
      targetLang: 'hi',
    });
    assert.strictEqual(enRes.translatedText, 'Haan, main ye kar sakta hoon.');
    assert.strictEqual(containsDevanagari(enRes.translatedText), false);

    // Spoken Hinglish with target English
    const hiRes = await translateText({
      text: 'Aap kaise ho?',
      sourceLang: 'auto',
      targetLang: 'en',
    });
    assert.strictEqual(hiRes.translatedText, 'How are you?');

    // Spoken Marathi with target Hindi
    const mrRes = await translateText({
      text: 'मी आज मीटिंगमध्ये बोलणार आहे.',
      sourceLang: 'auto',
      targetLang: 'hi',
    });
    assert.strictEqual(mrRes.translatedText, 'Main aaj meeting mein bolunga.');
  });
});

