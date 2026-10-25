/**
 * Vilo Meeting Audio Notification System
 * High-performance, low-latency audio player using pooled HTML5 Audio elements
 * with robust deduplication, volume calibration, autoplay unlock handling,
 * and pending audio playback queue.
 * 
 * Exact Asset URLs:
 * - /sounds/notification.mp3
 * - /sounds/meeting-ended.mp3
 * - /sounds/task-reminder.mp3
 * - /sounds/invitation.mp3
 * - /sounds/meeting-reminder.mp3
 * - /sounds/message.mp3
 * - /sounds/participant-joined.mp3
 * - /sounds/hand-raise.mp3
 * - /sounds/meeting-start.mp3
 */

export const SOUND_ASSETS = {
  NOTIFICATION: '/sounds/notification.mp3',
  MEETING_ENDED: '/sounds/meeting-ended.mp3',
  TASK_REMINDER: '/sounds/task-reminder.mp3',
  INVITATION: '/sounds/invitation.mp3',
  MEETING_REMINDER: '/sounds/meeting-reminder.mp3',
  MESSAGE: '/sounds/message.mp3',
  PARTICIPANT_JOINED: '/sounds/participant-joined.mp3',
  HAND_RAISE: '/sounds/hand-raise.mp3',
  MEETING_START: '/sounds/meeting-start.mp3',
};

export const SOUND_METADATA = [
  {
    key: 'notification',
    name: 'General Notification',
    url: SOUND_ASSETS.NOTIFICATION,
    description: 'System announcements, updates, and general alerts',
    category: 'notificationsEnabled',
  },
  {
    key: 'invitation',
    name: 'Meeting Invitation',
    url: SOUND_ASSETS.INVITATION,
    description: 'Incoming meeting invitations from other users',
    category: 'invitationsEnabled',
  },
  {
    key: 'meeting-reminder',
    name: 'Meeting Reminder',
    url: SOUND_ASSETS.MEETING_REMINDER,
    description: 'Upcoming scheduled meeting starting soon alerts',
    category: 'remindersEnabled',
  },
  {
    key: 'task-reminder',
    name: 'Task & Goal Reminder',
    url: SOUND_ASSETS.TASK_REMINDER,
    description: 'Scheduled task and goal due time alerts',
    category: 'remindersEnabled',
  },
  {
    key: 'meeting-start',
    name: 'Meeting Started / Call Connected',
    url: SOUND_ASSETS.MEETING_START,
    description: 'Played when entering a live room or admitted by host',
    category: 'meetingLifecycleEnabled',
  },
  {
    key: 'participant-joined',
    name: 'Participant Joined Call',
    url: SOUND_ASSETS.PARTICIPANT_JOINED,
    description: 'Chime when another participant joins the meeting room',
    category: 'joinLeaveEnabled',
  },
  {
    key: 'hand-raise',
    name: 'Hand Raised',
    url: SOUND_ASSETS.HAND_RAISE,
    description: 'Alert when a participant raises their hand in meeting',
    category: 'handRaiseEnabled',
  },
  {
    key: 'message',
    name: 'In-Meeting Chat Message',
    url: SOUND_ASSETS.MESSAGE,
    description: 'Alert on new incoming chat message from others',
    category: 'chatMessagesEnabled',
  },
  {
    key: 'meeting-ended',
    name: 'Meeting Ended',
    url: SOUND_ASSETS.MEETING_ENDED,
    description: 'Played when meeting is ended for all by host or admin',
    category: 'meetingLifecycleEnabled',
  },
];

const STORAGE_KEY = 'vilo_sound_preferences';

const DEFAULT_PREFERENCES = {
  enabled: true,                 // Master ON/OFF toggle
  notificationsEnabled: true,    // General notifications
  invitationsEnabled: true,      // Invitations
  remindersEnabled: true,        // Calendar & task reminders
  joinLeaveEnabled: true,        // Participant join
  handRaiseEnabled: true,        // Hand raise
  chatMessagesEnabled: true,     // Chat messages
  meetingLifecycleEnabled: true, // Meeting start & end
  volume: 0.75,                  // 0.0 to 1.0 default volume
};

export class SoundService {
  constructor() {
    this.audioPool = new Map(); // url => [Audio, Audio] (2 instances per URL for rapid consecutive playback)
    this.audioCtx = null;
    this.preferences = this.loadPreferences();
    this.listeners = new Set();
    this.processedEventIds = new Map(); // eventId => timestamp
    this.lastSoundTime = 0;
    this.minIntervalMs = 120; // Throttle to prevent acoustic spam
    this.isUnlocked = false;
    this.pendingAudioQueue = []; // Sounds queued before user interaction

    // Initialize browser autoplay listeners & preload assets
    this.preloadAllSounds();
    this.setupUnlockListeners();
  }

  /**
   * Preload all 9 sound assets on startup so they are cached in browser memory
   */
  preloadAllSounds() {
    if (typeof window === 'undefined') return;
    Object.values(SOUND_ASSETS).forEach((url) => {
      this.getAudioFromPool(url);
    });
  }

  /**
   * Load preferences from localStorage with fallback to defaults
   */
  loadPreferences() {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const stored = window.localStorage.getItem(STORAGE_KEY);
        if (stored) {
          const parsed = JSON.parse(stored);
          return {
            enabled: parsed.enabled !== false,
            notificationsEnabled: parsed.notificationsEnabled !== false,
            invitationsEnabled: parsed.invitationsEnabled !== false,
            remindersEnabled: parsed.remindersEnabled !== false,
            joinLeaveEnabled: parsed.joinLeaveEnabled !== false,
            handRaiseEnabled: parsed.handRaiseEnabled !== false,
            chatMessagesEnabled: parsed.chatMessagesEnabled !== false,
            meetingLifecycleEnabled: parsed.meetingLifecycleEnabled !== false,
            volume: typeof parsed.volume === 'number' ? Math.max(0, Math.min(1, parsed.volume)) : 0.75,
          };
        }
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
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.preferences));
      }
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
   * Set up browser autoplay policy unlock on first user gesture
   */
  setupUnlockListeners() {
    if (typeof window === 'undefined') return;

    const unlockHandler = (e) => {
      if (e && e.isTrusted === false) return;
      this.unlock();
    };

    window.addEventListener('pointerdown', unlockHandler, { passive: true });
    window.addEventListener('keydown', unlockHandler, { passive: true });
    window.addEventListener('touchstart', unlockHandler, { passive: true });
    window.addEventListener('click', unlockHandler, { passive: true });
  }

  /**
   * Prime/unlock browser audio and flush pending queue
   */
  async unlock() {
    if (this.isUnlocked) {
      this.flushPendingQueue();
      return;
    }

    try {
      // 1. Resume Web Audio context if available
      const AudioCtxClass = window.AudioContext || window.webkitAudioContext;
      if (AudioCtxClass && !this.audioCtx) {
        this.audioCtx = new AudioCtxClass();
      }
      if (this.audioCtx && this.audioCtx.state === 'suspended') {
        await this.audioCtx.resume();
      }

      this.isUnlocked = true;
    } catch (e) {
      // Even if resume errored, check AudioContext state
      if (this.audioCtx && this.audioCtx.state === 'running') {
        this.isUnlocked = true;
      }
    }

    // Flush any sounds that were blocked before interaction
    this.flushPendingQueue();
  }

  /**
   * Retrieve an available HTMLAudioElement from the pool
   */
  getAudioFromPool(url) {
    if (typeof window === 'undefined') return null;

    if (!this.audioPool.has(url)) {
      try {
        const item1 = new Audio(url);
        item1.preload = 'auto';
        const item2 = new Audio(url);
        item2.preload = 'auto';
        this.audioPool.set(url, [item1, item2]);
      } catch (err) {
        console.warn(`[SoundService] Failed to initialize Audio pool for ${url}:`, err);
        return null;
      }
    }

    const pool = this.audioPool.get(url);
    if (!pool || pool.length === 0) return null;

    // Pick an element that is currently paused or has ended playback
    const available = pool.find((a) => a.paused || a.ended) || pool[0];
    return available;
  }

  /**
   * Prevent duplicate playback for the same event within TTL
   */
  isDuplicateEvent(eventId, ttlMs = 12000) {
    if (!eventId) return false;

    const now = Date.now();
    // Prune entries older than ttlMs
    for (const [id, time] of this.processedEventIds.entries()) {
      if (now - time > ttlMs) {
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
   * Queue a sound that was blocked by browser autoplay
   */
  queuePendingSound(url, options) {
    if (this.pendingAudioQueue.length >= 2) {
      this.pendingAudioQueue.shift();
    }
    this.pendingAudioQueue.push({ url, options, time: Date.now() });
  }

  /**
   * Flush pending queue once audio is unlocked
   */
  flushPendingQueue() {
    if (this.pendingAudioQueue.length === 0) return;
    const now = Date.now();
    const queue = [...this.pendingAudioQueue];
    this.pendingAudioQueue = [];

    // Only play items that arrived in the last 10 seconds
    const recent = queue.filter((item) => now - item.time < 10000);
    if (recent.length > 0) {
      const latest = recent[recent.length - 1];
      this.playAudioUrl(latest.url, latest.options);
    }
  }

  /**
   * Core playback engine using pooled HTMLAudioElement
   */
  async playAudioUrl(url, { eventId = null, isForce = false, category = null } = {}) {
    if (typeof window === 'undefined') return;

    if (!isForce) {
      // 1. Check Master sound toggle
      if (!this.preferences.enabled) return;

      // 2. Check Category toggle if provided
      if (category && this.preferences[category] === false) return;

      // 3. Deduplication check
      if (eventId && this.isDuplicateEvent(eventId)) return;

      // 4. Burst throttle
      if (this.isThrottled()) return;
    }

    this.lastSoundTime = Date.now();

    try {
      const audio = this.getAudioFromPool(url);
      if (!audio) {
        throw new Error('Audio element unavailable');
      }

      const targetVolume = Math.max(0, Math.min(1, this.preferences.volume ?? 0.75));
      audio.volume = targetVolume;
      audio.currentTime = 0;

      const playPromise = audio.play();
      if (playPromise !== undefined) {
        await playPromise;
      }
    } catch (err) {
      if (err.name === 'NotAllowedError') {
        // Autoplay policy prevented playback: queue sound for when user interacts
        this.isUnlocked = false;
        this.queuePendingSound(url, { eventId, isForce, category });
        if (isForce) {
          throw new Error('Audio playback blocked by browser autoplay policy. Please click to interact with the page first.');
        }
      } else if (err.name === 'AbortError') {
        // Playback interrupted by new playback request: normal behavior
      } else {
        console.warn(`[SoundService] Audio playback notice for ${url}:`, err.message);
        // Fallback tone if audio asset file fails to load
        this.playSyntheticFallback(url);
        if (isForce) {
          throw new Error(`Audio file "${url}" failed to load or play (${err.message || 'Asset missing or inaccessible'}).`);
        }
      }
    }
  }

  /**
   * Synthetic Web Audio fallback tone in case MP3 file fails to load
   */
  playSyntheticFallback(url) {
    try {
      if (typeof window === 'undefined') return;
      if (!this.preferences.enabled) return;

      const AudioCtxClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtxClass) return;

      if (!this.audioCtx) {
        this.audioCtx = new AudioCtxClass();
      }

      const ctx = this.audioCtx;
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      if (ctx.state !== 'running') return;

      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      const vol = (this.preferences.volume ?? 0.75) * 0.15;
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.25);

      osc.frequency.setValueAtTime(url.includes('ended') ? 440 : 659.25, now);
      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now);
      osc.stop(now + 0.25);
    } catch (e) {}
  }

  // ==========================================
  // EVENT-SPECIFIC AUDIO TRIGGER METHODS
  // ==========================================

  /**
   * 1. General Notification Sound (/sounds/notification.mp3)
   */
  playNotificationSound(eventId = null, isForce = false) {
    return this.playAudioUrl(SOUND_ASSETS.NOTIFICATION, {
      eventId,
      isForce,
      category: 'notificationsEnabled',
    });
  }

  /**
   * 2. Meeting Invitation Sound (/sounds/invitation.mp3)
   */
  playInvitationSound(eventId = null, isForce = false) {
    return this.playAudioUrl(SOUND_ASSETS.INVITATION, {
      eventId,
      isForce,
      category: 'invitationsEnabled',
    });
  }

  /**
   * 3. Meeting Reminder Sound (/sounds/meeting-reminder.mp3)
   */
  playMeetingReminderSound(eventId = null, isForce = false) {
    return this.playAudioUrl(SOUND_ASSETS.MEETING_REMINDER, {
      eventId,
      isForce,
      category: 'remindersEnabled',
    });
  }

  /**
   * 4. Task & Goal Reminder Sound (/sounds/task-reminder.mp3)
   */
  playTaskReminderSound(eventId = null, isForce = false) {
    return this.playAudioUrl(SOUND_ASSETS.TASK_REMINDER, {
      eventId,
      isForce,
      category: 'remindersEnabled',
    });
  }

  /**
   * 5. Meeting Started / Room Joined Sound (/sounds/meeting-start.mp3)
   */
  playMeetingStartSound(eventId = null, isForce = false) {
    return this.playAudioUrl(SOUND_ASSETS.MEETING_START, {
      eventId,
      isForce,
      category: 'meetingLifecycleEnabled',
    });
  }

  /**
   * 6. Participant Joined Call Sound (/sounds/participant-joined.mp3)
   */
  playParticipantJoinedSound(eventId = null, isForce = false) {
    return this.playAudioUrl(SOUND_ASSETS.PARTICIPANT_JOINED, {
      eventId,
      isForce,
      category: 'joinLeaveEnabled',
    });
  }

  // Backward-compatible alias
  playJoinSound(eventId = null, isForce = false) {
    return this.playParticipantJoinedSound(eventId, isForce);
  }

  /**
   * Participant Left Call Sound (intentionally silent per requirement)
   */
  playLeaveSound(eventId = null, isForce = false) {
    // Departure does NOT play participant-joined sound. Silent no-op.
    return Promise.resolve();
  }

  /**
   * 7. Hand Raise Sound (/sounds/hand-raise.mp3)
   */
  playHandRaiseSound(eventId = null, isForce = false) {
    return this.playAudioUrl(SOUND_ASSETS.HAND_RAISE, {
      eventId,
      isForce,
      category: 'handRaiseEnabled',
    });
  }

  /**
   * 8. In-Meeting Chat Message Sound (/sounds/message.mp3)
   */
  playMessageSound(eventId = null, isForce = false) {
    return this.playAudioUrl(SOUND_ASSETS.MESSAGE, {
      eventId,
      isForce,
      category: 'chatMessagesEnabled',
    });
  }

  /**
   * 9. Meeting Ended Sound (/sounds/meeting-ended.mp3)
   */
  playMeetingEndedSound(eventId = null, isForce = false) {
    return this.playAudioUrl(SOUND_ASSETS.MEETING_ENDED, {
      eventId,
      isForce,
      category: 'meetingLifecycleEnabled',
    });
  }

  /**
   * Direct Sound Test & Preview method for Super Admin & User Settings
   */
  async testSound(keyOrType) {
    await this.unlock();
    const soundItem = SOUND_METADATA.find(
      (s) => s.key === keyOrType || s.url.includes(keyOrType)
    );

    if (soundItem) {
      return await this.playAudioUrl(soundItem.url, { isForce: true });
    }

    switch (keyOrType) {
      case 'join':
      case 'participant-joined':
        return await this.playParticipantJoinedSound(null, true);
      case 'leave':
        return await this.playLeaveSound(null, true);
      case 'hand':
      case 'handRaise':
      case 'hand-raise':
        return await this.playHandRaiseSound(null, true);
      case 'message':
      case 'chat':
        return await this.playMessageSound(null, true);
      case 'meeting-start':
        return await this.playMeetingStartSound(null, true);
      case 'meeting-ended':
        return await this.playMeetingEndedSound(null, true);
      case 'invitation':
        return await this.playInvitationSound(null, true);
      case 'reminder':
      case 'meeting-reminder':
        return await this.playMeetingReminderSound(null, true);
      case 'task-reminder':
        return await this.playTaskReminderSound(null, true);
      case 'notification':
      default:
        return await this.playNotificationSound(null, true);
    }
  }

  /**
   * Stop all active audio elements in the pool
   */
  stopAll() {
    this.audioPool.forEach((pool) => {
      pool.forEach((audio) => {
        try {
          audio.pause();
          audio.currentTime = 0;
        } catch (e) {}
      });
    });
    this.pendingAudioQueue = [];
  }
}

export const soundService = new SoundService();
export default soundService;
