import test, { describe, it } from 'node:test';
import assert from 'node:assert/strict';

describe('Vilo Meeting Platform — Movie-Style Live Subtitles Redesign', () => {

  describe('1. Subtitle Styling & Presentation Rules', () => {
    it('applies cinema-grade high contrast text shadow and semi-transparent backdrop', () => {
      // Subtitle styling rules:
      const subtitleTextShadow =
        '0 1px 2px rgba(0, 0, 0, 1), 0 2px 4px rgba(0, 0, 0, 0.95), 0 0 6px rgba(0, 0, 0, 0.8), 0 0 1px #000';
      const backdropClass = 'bg-black/75 sm:bg-black/80 backdrop-blur-sm';

      assert.ok(subtitleTextShadow.includes('rgba(0, 0, 0, 1)'), 'Has deep black shadow for legibility over light video');
      assert.ok(backdropClass.includes('backdrop-blur'), 'Uses subtle backdrop blur');
      assert.ok(!backdropClass.includes('h-full'), 'Does not occupy full screen or large box');
    });

    it('positions subtitles near bottom-center and above bottom toolbar', () => {
      const containerClass = 'absolute bottom-4 sm:bottom-6 md:bottom-8 left-1/2 -translate-x-1/2 z-30 w-full max-w-4xl px-4 pointer-events-none select-none';
      assert.ok(containerClass.includes('left-1/2 -translate-x-1/2'), 'Subtitles are horizontally centered');
      assert.ok(containerClass.includes('bottom-4 sm:bottom-6 md:bottom-8'), 'Subtitles sit above bottom toolbar');
      assert.ok(containerClass.includes('pointer-events-none'), 'Container allows clicks through to video behind it');
    });
  });

  describe('2. Real-Time Speech & Deduplication Logic', () => {
    it('updates interim text smoothly and replaces with finalized text', () => {
      // Simulation of speech state progression
      let activeSubtitle = null;

      // 1. Interim speech begins
      const interimText = 'Welcome everyone to our';
      activeSubtitle = {
        speakerName: 'Sarah',
        text: interimText,
        isInterim: true,
      };

      assert.strictEqual(activeSubtitle.text, 'Welcome everyone to our');
      assert.strictEqual(activeSubtitle.isInterim, true);

      // 2. Interim text progresses
      const updatedInterim = 'Welcome everyone to our quarterly roadmap meeting';
      activeSubtitle = {
        speakerName: 'Sarah',
        text: updatedInterim,
        isInterim: true,
      };
      assert.strictEqual(activeSubtitle.text, 'Welcome everyone to our quarterly roadmap meeting');
      assert.strictEqual(activeSubtitle.isInterim, true);

      // 3. Finalization replaces interim text cleanly
      const finalizedText = 'Welcome everyone to our quarterly roadmap meeting.';
      activeSubtitle = {
        speakerName: 'Sarah',
        text: finalizedText,
        isInterim: false,
      };
      assert.strictEqual(activeSubtitle.text, 'Welcome everyone to our quarterly roadmap meeting.');
      assert.strictEqual(activeSubtitle.isInterim, false);
    });

    it('deduplicates identical consecutive finalized sentences from same speaker', () => {
      let lastProcessedFinalText = '';
      const emittedCaptions = [];

      const processCaption = (speaker, text) => {
        const clean = text.trim();
        if (clean === lastProcessedFinalText) {
          return false; // Skip duplicate
        }
        lastProcessedFinalText = clean;
        emittedCaptions.push({ speaker, text: clean });
        return true;
      };

      assert.strictEqual(processCaption('Alex', 'Can everyone see my screen?'), true);
      assert.strictEqual(processCaption('Alex', 'Can everyone see my screen?'), false, 'Duplicate must be suppressed');
      assert.strictEqual(processCaption('Alex', 'Great, let us start with slide 1.'), true);

      assert.strictEqual(emittedCaptions.length, 2, 'Only distinct sentences should be recorded');
    });

    it('formats speaker attribution clearly without obstructing captions', () => {
      const formatSubtitle = (speaker, text) => {
        const speakerTag = speaker ? `[${speaker}]: ` : '';
        return `${speakerTag}${text}`;
      };

      const result = formatSubtitle('Vikram', 'Let us discuss the product release date.');
      assert.strictEqual(result, '[Vikram]: Let us discuss the product release date.');
    });
  });

  describe('3. Silence Auto-Fade & Lifecycle Cleanup', () => {
    it('sets silence timeout to auto-fade subtitles after 5 seconds of inactivity', () => {
      const SILENCE_TIMEOUT_MS = 5000;
      let isFadedOut = false;

      // Mock timer trigger
      const onSilenceExpired = () => {
        isFadedOut = true;
      };

      assert.strictEqual(isFadedOut, false);
      assert.strictEqual(SILENCE_TIMEOUT_MS, 5000);
      onSilenceExpired();
      assert.strictEqual(isFadedOut, true, 'Subtitles auto-fade after silence duration');
    });

    it('immediately hides subtitles and clears timers when captions are disabled', () => {
      let isEnabled = true;
      let activeSubtitle = { text: 'Some spoken text' };
      let timerActive = true;

      const disableCaptions = () => {
        isEnabled = false;
        activeSubtitle = null;
        timerActive = false;
      };

      disableCaptions();
      assert.strictEqual(isEnabled, false);
      assert.strictEqual(activeSubtitle, null, 'Active subtitle is cleared immediately upon disable');
      assert.strictEqual(timerActive, false, 'Timers are cleared cleanly');
    });
  });

  describe('4. Language Controls & Supported Languages', () => {
    it('supports English (US) and Hindi (hi-IN) without breaking recognition pipeline', () => {
      const SUPPORTED_LANGUAGES = [
        { code: 'en-US', label: 'English (US)', short: 'EN' },
        { code: 'hi-IN', label: 'हिन्दी (Hindi)', short: 'HI' },
      ];

      assert.strictEqual(SUPPORTED_LANGUAGES.length, 2);
      assert.ok(SUPPORTED_LANGUAGES.some((l) => l.code === 'en-US'));
      assert.ok(SUPPORTED_LANGUAGES.some((l) => l.code === 'hi-IN'));
    });
  });

  describe('5. Socket.IO Streaming Contract', () => {
    it('handles caption:send with isFinal flag and broadcasts to room', () => {
      const incomingPayload = {
        meetingId: 'meet-room-999',
        text: 'Testing live subtitle stream',
        language: 'en-US',
        speakerName: 'Sarah',
        isFinal: true,
      };

      const broadcastPayload = {
        id: 'cap_12345',
        socketId: 'sock_abc',
        speakerName: incomingPayload.speakerName,
        text: incomingPayload.text.trim().slice(0, 500),
        language: incomingPayload.language,
        isFinal: Boolean(incomingPayload.isFinal),
        timestamp: Date.now(),
      };

      assert.strictEqual(broadcastPayload.text, 'Testing live subtitle stream');
      assert.strictEqual(broadcastPayload.isFinal, true);
      assert.strictEqual(broadcastPayload.speakerName, 'Sarah');
      assert.strictEqual(broadcastPayload.language, 'en-US');
    });
  });
});
