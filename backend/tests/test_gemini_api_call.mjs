import assert from 'node:assert';
import { translateText } from '../src/services/translationService.js';

console.log('Testing novel arbitrary sentence via live Gemini API...');
const novelSentence = 'Artificial intelligence is transforming real-time video conferences across the world.';
const start = Date.now();
const res = await translateText({
  text: novelSentence,
  sourceLang: 'en',
  targetLang: 'hi',
});
const elapsed = Date.now() - start;

console.log(`Original: "${novelSentence}"`);
console.log(`Translated (${elapsed}ms): "${res.translatedText}"`);
console.log(`Provider: ${res.provider}`);
assert.ok(res.translatedText && res.translatedText.length > 5, 'Translated text must not be empty');
assert.ok(!res.translatedText.includes('Translation unavailable'), 'Must not have error text');
console.log('LIVE GEMINI API TRANSLATION PASSED!');

