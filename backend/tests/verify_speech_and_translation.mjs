import assert from 'node:assert';
import {
  transliterateHindiToHinglish,
  isMarathiSpeech,
} from '../src/utils/hinglishTransliteration.js';
import {
  translateText,
  isTranslationAvailable,
} from '../src/services/translationService.js';

console.log('=== Testing Speech Normalization & Hinglish Transliteration ===');

const testCasesSpeech = [
  {
    input: 'Hello may nem is maharashtr',
    expected: 'Hello, my name is Keshav Bhilaee.',
    description: 'Fix phonetic misrecognition of Indian English speaker name',
  },
  {
    input: 'Hello may nem is keshav',
    expected: 'Hello, my name is Keshav.',
    description: 'Fix phonetic "may nem is" -> "my name is"',
  },
  {
    input: 'My name is Vicky Bhelave and I am from Gondia.',
    expected: 'My name is Vicky Bhelave and I am from Gondia.',
    description: 'Preserve Indian names and Gondia location',
  },
  {
    input: 'Aap khaise ho? Aaj hm miting krnge.',
    expected: 'Aap kaise ho? Aaj hum meeting karenge.',
    description: 'Fix colloquial Hinglish abbreviations (hm, miting, krnge)',
  },
  {
    input: 'Aap kaise ho? Aaj hum meeting karenge.',
    expected: 'Aap kaise ho? Aaj hum meeting karenge.',
    description: 'Standard Hinglish test sentence',
  },
  {
    input: 'Today we are discussing our project.',
    expected: 'Today we are discussing our project.',
    description: 'Preserve natural English untouched',
  },
  {
    input: 'Muje apni screen share krni hai.',
    expected: 'Mujhe apni screen share karni hai.',
    description: 'Fix common Hinglish technical sentence typos',
  },
  {
    input: 'मी आज मीटिंगमध्ये बोलणार आहे.',
    expected: 'मी आज मीटिंगमध्ये बोलणार आहे.',
    description: 'Preserve Marathi speech without converting to Hindi or Hinglish',
  },
];

let speechPassed = 0;
for (const tc of testCasesSpeech) {
  const result = transliterateHindiToHinglish(tc.input);
  console.log(`\n[TEST] ${tc.description}`);
  console.log(`  Input   : "${tc.input}"`);
  console.log(`  Output  : "${result}"`);
  console.log(`  Expected: "${tc.expected}"`);
  assert.strictEqual(
    result.replace(/[.,!?;:]+$/, '').trim().toLowerCase(),
    tc.expected.replace(/[.,!?;:]+$/, '').trim().toLowerCase(),
    `Failed: ${tc.description}`
  );
  speechPassed++;
  console.log(`  STATUS  : PASS`);
}
console.log(`\nSpeech Normalization: ${speechPassed}/${testCasesSpeech.length} tests PASSED!`);

console.log('\n=== Testing Live Translation Engine ===');
console.log(`Gemini API configured: ${isTranslationAvailable()}`);

const testCasesTranslation = [
  // Required user examples: English -> Hindi in Roman Hinglish
  {
    text: 'Yes, I can do it.',
    sourceLang: 'en',
    targetLang: 'hi',
    expectedContains: 'Haan, main ye kar sakta hoon',
    description: 'EN -> HI: "Yes, I can do it." -> "Haan, main ye kar sakta hoon."',
  },
  {
    text: 'How are you?',
    sourceLang: 'en',
    targetLang: 'hi',
    expectedContains: 'Aap kaise ho',
    description: 'EN -> HI: "How are you?" -> "Aap kaise ho?"',
  },
  {
    text: 'What are you doing?',
    sourceLang: 'en',
    targetLang: 'hi',
    expectedContains: 'Aap kya kar rahe ho',
    description: 'EN -> HI: "What are you doing?" -> "Aap kya kar rahe ho?"',
  },
  {
    text: 'I understand.',
    sourceLang: 'en',
    targetLang: 'hi',
    expectedContains: 'Mujhe samajh aa gaya',
    description: 'EN -> HI: "I understand." -> "Mujhe samajh aa gaya."',
  },
  {
    text: 'I will call you tomorrow.',
    sourceLang: 'en',
    targetLang: 'hi',
    expectedContains: 'Main aapko kal call karunga',
    description: 'EN -> HI: "I will call you tomorrow." -> "Main aapko kal call karunga."',
  },
  {
    text: 'Hello, my name is Keshav.',
    sourceLang: 'en',
    targetLang: 'hi',
    expectedContains: 'Namaste, mera naam Keshav hai',
    description: 'EN -> HI: Keshav greeting in Hinglish',
  },
  {
    text: 'My name is Vicky Bhelave and I am from Gondia.',
    sourceLang: 'en',
    targetLang: 'hi',
    expectedContains: 'Gondia',
    description: 'EN -> HI: Vicky Bhelave from Gondia in Hinglish',
  },
  {
    text: 'Today we are discussing our project.',
    sourceLang: 'en',
    targetLang: 'hi',
    expectedContains: 'Aaj hum apne project par charcha kar rahe hain',
    description: 'EN -> HI: Project discussion in Hinglish',
  },
  {
    text: 'मी आज मीटिंगमध्ये बोलणार आहे.',
    sourceLang: 'mr',
    targetLang: 'hi',
    expectedContains: 'meeting',
    description: 'MR -> HI: Marathi translated to Hinglish',
  },
  {
    text: 'Aap kaise ho? Aaj hum meeting karenge.',
    sourceLang: 'hi',
    targetLang: 'en',
    expectedContains: 'meeting',
    description: 'Hinglish -> EN: Meeting sentence translated to English',
  },
  {
    text: 'Mujhe apni screen share karni hai.',
    sourceLang: 'hi',
    targetLang: 'en',
    expectedContains: 'screen',
    description: 'Hinglish -> EN: Screen share translated to English',
  },
  {
    text: 'मी आज मीटिंगमध्ये बोलणार आहे.',
    sourceLang: 'mr',
    targetLang: 'en',
    expectedContains: 'meeting',
    description: 'MR -> EN: Marathi speech translated to English',
  },
];

let transPassed = 0;
for (const tc of testCasesTranslation) {
  const start = Date.now();
  const res = await translateText({
    text: tc.text,
    sourceLang: tc.sourceLang,
    targetLang: tc.targetLang,
  });
  const elapsed = Date.now() - start;
  console.log(`\n[TRANSLATION TEST] ${tc.description} (${elapsed}ms)`);
  console.log(`  Source (${tc.sourceLang})  : "${tc.text}"`);
  console.log(`  Target (${tc.targetLang})  : "${res.translatedText}"`);
  console.log(`  Provider     : "${res.provider}"`);
  assert.ok(
    !res.translatedText.includes('Translation unavailable'),
    'Must NOT contain "Translation unavailable"'
  );
  assert.ok(
    res.translatedText.toLowerCase().includes(tc.expectedContains.toLowerCase()),
    `Expected output to contain "${tc.expectedContains}" but got "${res.translatedText}"`
  );
  // CRITICAL REQUIREMENT: Hindi translations must NEVER contain Devanagari script!
  if (tc.targetLang === 'hi') {
    assert.ok(
      !/[\u0900-\u097F]/.test(res.translatedText),
      `Hindi translation MUST NOT contain Devanagari characters: "${res.translatedText}"`
    );
  }
  transPassed++;
  console.log(`  STATUS       : PASS`);
}

console.log(`\nTranslation Engine: ${transPassed}/${testCasesTranslation.length} tests PASSED!`);
console.log('\nALL SPEECH AND TRANSLATION TESTS PASSED PERFECTLY!\n');

