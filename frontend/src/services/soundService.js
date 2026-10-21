/**
 * Vilo Meeting Notification Sound System
 * Programmatically generated, high-fidelity Web Audio notification chimes.
 * 
 * Behavior & Design:
 * - Join: Soft, pleasant ascending two-tone chime (D5 -> A5)
 * - Leave: Gentle, subtle descending two-tone departure tone (G5 -> D5)
 * - Hand Raise: Light crisp glass bell ping (C6 + E6 harmonic ping)
 * 
 * Features:
 * - Zero external MP3/audio files needed (zero latency, zero 404/CORS errors)
 * - Robust deduplication with LRU/time-pruned event ID tracking
 * - Rapid burst throttle / cooldown prevention (max 1 sound per 250ms)
 * - Chrome/Safari autoplay policy unlock on first user gesture
 * - LocalStorage persistence with master toggle, category toggles & volume slider
 * - Independent of microphone or speaker mute settings
 */

const STORAGE_KEY = 'vilo_sound_preferences';

const DEFAULT_PREFERENCES = {
  enabled: true,          // Master ON/OFF toggle
  joinLeaveEnabled: true, // Join & Leave sounds
  handRaiseEnabled: true, // Hand-raise sounds
  volume: 0.7,            // 0.0 to 1.0 default volume
};

class SoundService {
  constructor() {
    this.audioCtx = null;
    this.preferences = this.loadPreferences();
    this.listeners = new Set();
    this.processedEventIds = new Map(); // eventId => timestamp
    this.lastSoundTime = 0;
    this.minIntervalMs = 280; // Minimum interval between sounds to prevent spam
    this.isUnlocked = false;

    // Set up global autoplay unlock listeners
    this.setupUnlockListeners();
  }

  /**
   * Load preferences from localStorage with fallback to defaults
   */
  loadPreferences() {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        return {
          enabled: parsed.enabled !== false,
          joinLeaveEnabled: parsed.joinLeaveEnabled !== false,
          handRaiseEnabled: parsed.handRaiseEnabled !== false,
          volume: typeof parsed.volume === 'number' ? Math.max(0, Math.min(1, parsed.volume)) : 0.7,
        };
      }
    } catch (e) {
      console.warn('[SoundService] Could not parse stored preferences:', e);
    }
    return { ...DEFAULT_PREFERENCES };
  }

  /**
   * Save preferences to localStorage and notify listeners
   */
  savePreferences(newPrefs) {
    this.preferences = {
      ...this.preferences,
      ...newPrefs,
    };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.preferences));
    } catch (e) {
      console.warn('[SoundService] Could not save preferences to localStorage:', e);
    }
    this.notifyListeners();
  }

  /**
   * Subscribe to preference changes
   */
  subscribe(callback) {
    this.listeners.add(callback);
    return () => this.listeners.delete(callback);
  }

  notifyListeners() {
    this.listeners.forEach((cb) => {
      try {
        cb(this.preferences);
      } catch (err) {
        console.error('[SoundService] Error in listener callback:', err);
      }
    });
  }

  /**
   * Lazy initialization of Web Audio AudioContext
   */
  getAudioContext() {
    if (!this.audioCtx && typeof window !== 'undefined') {
      const AudioCtxClass = window.AudioContext || window.webkitAudioContext;
      if (AudioCtxClass) {
        this.audioCtx = new AudioCtxClass();
      }
    }
    return this.audioCtx;
  }

  /**
   * Unlock AudioContext on permitted user interactions
   */
  setupUnlockListeners() {
    const unlock = (e) => {
      if (e && e.isTrusted === false) return;
      if (!this.audioCtx) {
        this.getAudioContext();
      }
      if (this.audioCtx && this.audioCtx.state === 'suspended') {
        this.audioCtx.resume().then(() => {
          this.isUnlocked = true;
        }).catch(() => {});
      } else if (this.audioCtx && this.audioCtx.state === 'running') {
        this.isUnlocked = true;
      }
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('pointerdown', unlock, { once: true, passive: true });
      window.addEventListener('keydown', unlock, { once: true, passive: true });
      window.addEventListener('touchstart', unlock, { once: true, passive: true });
    }
  }

  /**
   * Manual unlock trigger (called on join meeting or settings open)
   */
  async unlock() {
    const ctx = this.getAudioContext();
    if (ctx && ctx.state === 'suspended') {
      try {
        await ctx.resume();
        this.isUnlocked = true;
      } catch (e) {
        console.warn('[SoundService] AudioContext resume failed:', e);
      }
    }
  }

  /**
   * Check and record event deduplication
   * Returns true if event is a duplicate and should NOT be played
   */
  isDuplicateEvent(eventId) {
    if (!eventId) return false;

    const now = Date.now();
    // Prune entries older than 30 seconds
    for (const [id, time] of this.processedEventIds.entries()) {
      if (now - time > 30000) {
        this.processedEventIds.delete(id);
      }
    }

    if (this.processedEventIds.has(eventId)) {
      return true;
    }

    this.processedEventIds.set(eventId, now);
    return false;
  }

  /**
   * Check burst throttle
   */
  isThrottled() {
    const now = Date.now();
    if (now - this.lastSoundTime < this.minIntervalMs) {
      return true;
    }
    return false;
  }

  /**
   * Internal helper to create synthesized chime notes
   */
  createTone({ frequency, startTime, duration, attack = 0.015, decay = 0.2, type = 'sine', gainMultiplier = 1, masterGainNode }) {
    const ctx = this.audioCtx;
    if (!ctx) return;

    const osc = ctx.createOscillator();
    const noteGain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(frequency, startTime);

    // Smooth envelope shaping
    noteGain.gain.setValueAtTime(0.0001, startTime);
    noteGain.gain.exponentialRampToValueAtTime(
      Math.max(0.0001, gainMultiplier),
      startTime + attack
    );
    noteGain.gain.exponentialRampToValueAtTime(
      0.0001,
      startTime + attack + decay
    );

    osc.connect(noteGain);
    noteGain.connect(masterGainNode);

    osc.start(startTime);
    osc.stop(startTime + attack + decay + 0.05);
  }

  /**
   * 1. Participant Joined Sound
   * Soft, pleasant ascending two-tone chime (D5 -> A5)
   */
  playJoinSound(eventId = null, isForce = false) {
    if (!isForce) {
      if (!this.preferences.enabled || !this.preferences.joinLeaveEnabled) return;
      if (eventId && this.isDuplicateEvent(eventId)) return;
      if (this.isThrottled()) return;
    }

    const ctx = this.getAudioContext();
    if (!ctx) return;

    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    try {
      const now = ctx.currentTime;
      this.lastSoundTime = Date.now();

      const masterGain = ctx.createGain();
      const vol = (this.preferences.volume ?? 0.7) * 0.45; // Calibrated comfortable volume
      masterGain.gain.setValueAtTime(vol, now);
      masterGain.connect(ctx.destination);

      // Low-pass filter for a smooth, warm tone
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(3200, now);
      masterGain.connect(filter);
      filter.connect(ctx.destination);

      // Note 1: D5 (587.33 Hz)
      this.createTone({
        frequency: 587.33,
        startTime: now,
        attack: 0.015,
        decay: 0.12,
        gainMultiplier: 0.8,
        masterGainNode: masterGain,
      });

      // Subtle warm overtone for Note 1 (rhodes-style timbre)
      this.createTone({
        frequency: 587.33 * 2,
        startTime: now,
        attack: 0.01,
        decay: 0.08,
        gainMultiplier: 0.18,
        masterGainNode: masterGain,
      });

      // Note 2: A5 (880.00 Hz) - starts shortly after Note 1
      this.createTone({
        frequency: 880.00,
        startTime: now + 0.09,
        attack: 0.018,
        decay: 0.22,
        gainMultiplier: 1.0,
        masterGainNode: masterGain,
      });

      // Subtle warm overtone for Note 2
      this.createTone({
        frequency: 880.00 * 2,
        startTime: now + 0.09,
        attack: 0.012,
        decay: 0.14,
        gainMultiplier: 0.2,
        masterGainNode: masterGain,
      });
    } catch (err) {
      console.warn('[SoundService] Join sound playback notice:', err);
    }
  }

  /**
   * 2. Participant Left Sound
   * Soft, gentle descending two-tone departure chime (G5 -> D5)
   */
  playLeaveSound(eventId = null, isForce = false) {
    if (!isForce) {
      if (!this.preferences.enabled || !this.preferences.joinLeaveEnabled) return;
      if (eventId && this.isDuplicateEvent(eventId)) return;
      if (this.isThrottled()) return;
    }

    const ctx = this.getAudioContext();
    if (!ctx) return;

    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    try {
      const now = ctx.currentTime;
      this.lastSoundTime = Date.now();

      const masterGain = ctx.createGain();
      const vol = (this.preferences.volume ?? 0.7) * 0.38; // Slightly softer than join
      masterGain.gain.setValueAtTime(vol, now);

      // Warm low-pass filter for a non-intrusive departure tone
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2400, now);
      masterGain.connect(filter);
      filter.connect(ctx.destination);

      // Note 1: G5 (783.99 Hz)
      this.createTone({
        frequency: 783.99,
        startTime: now,
        attack: 0.02,
        decay: 0.11,
        gainMultiplier: 0.85,
        masterGainNode: masterGain,
      });

      // Note 2: D5 (587.33 Hz)
      this.createTone({
        frequency: 587.33,
        startTime: now + 0.08,
        attack: 0.025,
        decay: 0.24,
        gainMultiplier: 0.9,
        masterGainNode: masterGain,
      });
    } catch (err) {
      console.warn('[SoundService] Leave sound playback notice:', err);
    }
  }

  /**
   * 3. Hand Raise Sound
   * Distinct, crisp glass bell ping (Harmonic dual ping C6 + E6)
   */
  playHandRaiseSound(eventId = null, isForce = false) {
    if (!isForce) {
      if (!this.preferences.enabled || !this.preferences.handRaiseEnabled) return;
      if (eventId && this.isDuplicateEvent(eventId)) return;
      if (this.isThrottled()) return;
    }

    const ctx = this.getAudioContext();
    if (!ctx) return;

    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    try {
      const now = ctx.currentTime;
      this.lastSoundTime = Date.now();

      const masterGain = ctx.createGain();
      const vol = (this.preferences.volume ?? 0.7) * 0.42;
      masterGain.gain.setValueAtTime(vol, now);

      // Crisp bandpass / bright tone for attention chime
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1150, now);
      filter.Q.setValueAtTime(0.7, now);
      masterGain.connect(filter);
      filter.connect(ctx.destination);

      // Layer 1: C6 (1046.50 Hz)
      this.createTone({
        frequency: 1046.50,
        startTime: now,
        attack: 0.008,
        decay: 0.26,
        gainMultiplier: 0.85,
        masterGainNode: masterGain,
      });

      // Layer 2: Harmonic major third E6 (1318.51 Hz) creates crisp bell shimmer
      this.createTone({
        frequency: 1318.51,
        startTime: now + 0.015,
        attack: 0.008,
        decay: 0.24,
        gainMultiplier: 0.65,
        masterGainNode: masterGain,
      });

      // Layer 3: Warm fundamental G5 (783.99 Hz) for depth
      this.createTone({
        frequency: 783.99,
        startTime: now,
        attack: 0.012,
        decay: 0.18,
        gainMultiplier: 0.4,
        masterGainNode: masterGain,
      });
    } catch (err) {
      console.warn('[SoundService] Hand raise sound playback notice:', err);
    }
  }

  /**
   * Preview/Test sounds inside Settings dialog (forces playback regardless of toggles)
   */
  testSound(type) {
    this.unlock();
    if (type === 'join') {
      this.playJoinSound(null, true);
    } else if (type === 'leave') {
      this.playLeaveSound(null, true);
    } else if (type === 'handRaise') {
      this.playHandRaiseSound(null, true);
    }
  }
}

// Singleton sound service instance
export const soundService = new SoundService();
export default soundService;
