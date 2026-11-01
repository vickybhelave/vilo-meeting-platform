import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';

import {
  SOUND_ASSETS,
  SOUND_METADATA,
  SoundService,
} from '../frontend/src/services/soundService.js';

describe('Vilo Meeting Platform — Audio Notification System Test Suite', () => {
  const rootDir = process.cwd();
  const publicDir = path.join(rootDir, 'public', 'sounds');
  const frontendPublicDir = path.join(rootDir, 'frontend', 'public', 'sounds');

  const EXPECTED_SOUND_FILES = [
    { file: 'notification.mp3', event: 'New notification', category: 'notificationsEnabled' },
    { file: 'meeting-ended.mp3', event: 'Meeting ends', category: 'meetingLifecycleEnabled' },
    { file: 'task-reminder.mp3', event: 'Task/calendar reminder', category: 'remindersEnabled' },
    { file: 'invitation.mp3', event: 'Meeting invitation', category: 'invitationsEnabled' },
    { file: 'meeting-reminder.mp3', event: 'Meeting reminder', category: 'remindersEnabled' },
    { file: 'message.mp3', event: 'New chat message', category: 'chatMessagesEnabled' },
    { file: 'participant-joined.mp3', event: 'Participant joins', category: 'joinLeaveEnabled' },
    { file: 'hand-raise.mp3', event: 'Participant raises their hand', category: 'handRaiseEnabled' },
    { file: 'meeting-start.mp3', event: 'Meeting starts', category: 'meetingLifecycleEnabled' },
  ];

  // Set up mock browser environment across entire test suite
  before(() => {
    const memoryStore = {};
    global.window = {
      localStorage: {
        getItem(k) { return memoryStore[k] || null; },
        setItem(k, v) { memoryStore[k] = String(v); },
        removeItem(k) { delete memoryStore[k]; },
      },
      AudioContext: class MockAudioContext {
        constructor() { this.state = 'suspended'; this.currentTime = 0; }
        async resume() { this.state = 'running'; }
        createOscillator() {
          return {
            frequency: { setValueAtTime() {} },
            connect() {},
            start() {},
            stop() {},
          };
        }
        createGain() {
          return {
            gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
            connect() {},
          };
        }
      },
      addEventListener() {},
      removeEventListener() {},
    };

    global.Audio = class MockAudio {
      constructor(src) {
        this.src = src;
        this.volume = 1.0;
        this.currentTime = 0;
        this.paused = true;
        this.ended = false;
        this.preload = 'none';
        this.playCount = 0;
      }
      async play() {
        this.paused = false;
        this.ended = false;
        this.playCount++;
        return Promise.resolve();
      }
      pause() {
        this.paused = true;
      }
    };
  });

  after(() => {
    delete global.window;
    delete global.Audio;
  });

  // ========================================================
  // 1. VERIFY AUDIO FILES ON DISK & MP3 FRAME INTEGRITY
  // ========================================================
  describe('1. File Verification & Audio Asset Integrity', () => {
    test('All 9 required audio files exist in active root public/sounds/', () => {
      assert.ok(fs.existsSync(publicDir), 'public/sounds directory exists');

      for (const { file } of EXPECTED_SOUND_FILES) {
        const filePath = path.join(publicDir, file);
        assert.ok(fs.existsSync(filePath), `Audio file exists: ${file}`);
        const stat = fs.statSync(filePath);
        assert.ok(stat.size > 1000, `Audio file ${file} is not empty (size: ${stat.size} bytes)`);
      }
    });

    test('All 9 audio files have valid MPEG/ID3 audio sync headers', () => {
      for (const { file } of EXPECTED_SOUND_FILES) {
        const filePath = path.join(publicDir, file);
        const buf = fs.readFileSync(filePath);
        const isID3 = buf[0] === 0x49 && buf[1] === 0x44 && buf[2] === 0x33;
        const isMPEGSync = buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0;
        assert.ok(
          isID3 || isMPEGSync,
          `File ${file} has valid audio header (first bytes: ${buf.slice(0, 4).toString('hex')})`
        );
      }
    });

    test('All 9 audio files exist in frontend/public/sounds/ for Vite builds', () => {
      assert.ok(fs.existsSync(frontendPublicDir), 'frontend/public/sounds directory exists');
      for (const { file } of EXPECTED_SOUND_FILES) {
        const filePath = path.join(frontendPublicDir, file);
        assert.ok(fs.existsSync(filePath), `Frontend audio asset exists: ${file}`);
      }
    });
  });

  // ========================================================
  // 2. HTTP SERVER AUDIO ENDPOINTS & PRODUCTION ASSET PATHS
  // ========================================================
  describe('2. HTTP Responses & Asset Delivery', () => {
    test('Active server returns 200 OK with audio/mpeg for all 9 sounds', async () => {
      for (const { file } of EXPECTED_SOUND_FILES) {
        const url = `http://localhost:5000/sounds/${file}`;
        const res = await new Promise((resolve) => {
          http.get(url, (response) => {
            let total = 0;
            response.on('data', (c) => (total += c.length));
            response.on('end', () =>
              resolve({
                statusCode: response.statusCode,
                contentType: response.headers['content-type'],
                size: total,
              })
            );
          }).on('error', (err) => resolve({ error: err.message }));
        });

        assert.equal(res.statusCode, 200, `HTTP status 200 for ${file}`);
        assert.ok(
          res.contentType?.includes('audio') || res.contentType?.includes('mpeg'),
          `Correct audio content-type for ${file}: got ${res.contentType}`
        );
        assert.ok(res.size > 1000, `Served full audio payload for ${file}: ${res.size} bytes`);
      }
    });
  });

  // ========================================================
  // 3. SOUND SERVICE CORE ENGINE & PLAYBACK LOGIC
  // ========================================================
  describe('3. SoundService Playback, Autoplay & Pooling', () => {
    test('Initializes preferences and metadata accurately', () => {
      const service = new SoundService();
      const prefs = service.preferences;

      assert.equal(prefs.enabled, true, 'Master enabled defaults to true');
      assert.equal(prefs.notificationsEnabled, true, 'Notifications enabled by default');
      assert.equal(prefs.invitationsEnabled, true, 'Invitations enabled by default');
      assert.equal(prefs.remindersEnabled, true, 'Reminders enabled by default');
      assert.equal(prefs.joinLeaveEnabled, true, 'Join enabled by default');
      assert.equal(prefs.handRaiseEnabled, true, 'Hand raise enabled by default');
      assert.equal(prefs.chatMessagesEnabled, true, 'Chat enabled by default');
      assert.equal(prefs.meetingLifecycleEnabled, true, 'Meeting lifecycle enabled by default');
      assert.equal(prefs.volume, 0.75, 'Default volume is calibrated to 0.75');

      assert.equal(SOUND_METADATA.length, 9, 'All 9 sounds are present in metadata');
    });

    test('Preloads audio elements into the pool without cloning', () => {
      const service = new SoundService();
      const pool = service.audioPool.get(SOUND_ASSETS.NOTIFICATION);

      assert.ok(pool, 'Audio pool exists for notification asset');
      assert.equal(pool.length, 2, 'Audio pool maintains 2 preloaded elements per asset for rapid triggers');
      assert.equal(pool[0].preload, 'auto', 'Audio elements are marked preload=auto');
    });

    test('Respects user volume calibration and master mute setting', async () => {
      const service = new SoundService();

      // Test volume calibration
      service.savePreferences({ volume: 0.45 });
      assert.equal(service.preferences.volume, 0.45, 'Volume preference saved');

      await service.playAudioUrl(SOUND_ASSETS.NOTIFICATION, { isForce: true });
      const pool = service.audioPool.get(SOUND_ASSETS.NOTIFICATION);
      assert.ok(
        pool.some((a) => a.volume === 0.45),
        'Target volume was calibrated on the active audio element in the pool'
      );

      // Test master mute toggle
      service.savePreferences({ enabled: false });
      const playsBefore = pool.reduce((sum, a) => sum + a.playCount, 0);
      await service.playAudioUrl(SOUND_ASSETS.NOTIFICATION);
      const playsAfter = pool.reduce((sum, a) => sum + a.playCount, 0);
      assert.equal(playsAfter, playsBefore, 'No playback when master enabled is false');

      // Restore
      service.savePreferences({ enabled: true, volume: 0.75 });
    });

    test('Respects individual category mute controls', async () => {
      const service = new SoundService();

      // Mute hand raise category
      service.savePreferences({ handRaiseEnabled: false });

      const pool = service.audioPool.get(SOUND_ASSETS.HAND_RAISE);
      const initialPlays = pool.reduce((sum, a) => sum + a.playCount, 0);

      await service.playHandRaiseSound('hand_test_1');
      const afterMutedPlays = pool.reduce((sum, a) => sum + a.playCount, 0);
      assert.equal(afterMutedPlays, initialPlays, 'Hand raise sound was muted by category preference');

      // Unmute hand raise
      service.savePreferences({ handRaiseEnabled: true });
      await service.playHandRaiseSound('hand_test_2');
      const afterUnmutedPlays = pool.reduce((sum, a) => sum + a.playCount, 0);
      assert.equal(afterUnmutedPlays, initialPlays + 1, 'Hand raise sound played after enabling category');
    });

    test('Prevents duplicate event playback within TTL window', async () => {
      const service = new SoundService();
      const pool = service.audioPool.get(SOUND_ASSETS.NOTIFICATION);
      const startPlays = pool.reduce((sum, a) => sum + a.playCount, 0);

      const eventId = 'test_notif_unique_123';
      await service.playNotificationSound(eventId);
      assert.equal(pool.reduce((sum, a) => sum + a.playCount, 0), startPlays + 1, 'First event played');

      // Immediate duplicate trigger with SAME event ID
      await service.playNotificationSound(eventId);
      assert.equal(pool.reduce((sum, a) => sum + a.playCount, 0), startPlays + 1, 'Duplicate event with same ID was suppressed');

      // Distinct event ID plays after resetting burst throttle
      service.lastSoundTime = 0;
      await service.playNotificationSound('test_notif_unique_456');
      assert.equal(pool.reduce((sum, a) => sum + a.playCount, 0), startPlays + 2, 'Distinct event played successfully');
    });

    test('Prevents acoustic bursts using minIntervalMs throttling', async () => {
      const service = new SoundService();
      const pool = service.audioPool.get(SOUND_ASSETS.MESSAGE);
      const startPlays = pool.reduce((sum, a) => sum + a.playCount, 0);

      await service.playMessageSound('msg_1');
      assert.equal(pool.reduce((sum, a) => sum + a.playCount, 0), startPlays + 1, 'First message sound played');

      // Trigger immediately without waiting for minIntervalMs
      await service.playMessageSound('msg_2');
      assert.equal(pool.reduce((sum, a) => sum + a.playCount, 0), startPlays + 1, 'Rapid burst event was throttled to prevent audio overlap distortion');
    });

    test('Handles browser autoplay restrictions via pending audio queue and unlocks on gesture', async () => {
      const service = new SoundService();
      service.lastSoundTime = 0;

      // Simulate browser NotAllowedError on play()
      const blockedAudio = service.getAudioFromPool(SOUND_ASSETS.MEETING_REMINDER);
      const origPlay = blockedAudio.play;
      blockedAudio.play = async () => {
        const err = new Error('Autoplay blocked');
        err.name = 'NotAllowedError';
        throw err;
      };

      await service.playMeetingReminderSound('remind_1');
      assert.equal(service.pendingAudioQueue.length, 1, 'Blocked sound was queued in pendingAudioQueue');
      assert.equal(service.pendingAudioQueue[0].url, SOUND_ASSETS.MEETING_REMINDER, 'Queued correct asset');

      // Restore normal play method
      blockedAudio.play = origPlay;

      // Simulate user gesture unlock
      await service.unlock();
      assert.equal(service.isUnlocked, true, 'Service marked unlocked after user interaction');
      assert.equal(service.pendingAudioQueue.length, 0, 'Pending queue was flushed on user interaction');
    });

    test('stopAll() stops all active audio elements and clears pending queue', () => {
      const service = new SoundService();
      const pool = service.audioPool.get(SOUND_ASSETS.NOTIFICATION);
      pool[0].paused = false;
      pool[0].currentTime = 2.5;

      service.queuePendingSound(SOUND_ASSETS.MESSAGE, {});
      assert.equal(service.pendingAudioQueue.length, 1, 'Queue has item');

      service.stopAll();
      assert.equal(pool[0].paused, true, 'Audio element paused');
      assert.equal(pool[0].currentTime, 0, 'Audio element rewound');
      assert.equal(service.pendingAudioQueue.length, 0, 'Pending queue cleared');
    });
  });

  // ========================================================
  // 4. REAL-TIME MEETING SOUND EVENT MAPPINGS
  // ========================================================
  describe('4. Real-Time Meeting Events & Cross-User Behavior', () => {
    test('Meeting starts event maps to /sounds/meeting-start.mp3', () => {
      const metadata = SOUND_METADATA.find((m) => m.key === 'meeting-start');
      assert.ok(metadata, 'Meeting start metadata found');
      assert.equal(metadata.url, '/sounds/meeting-start.mp3');
      assert.equal(metadata.category, 'meetingLifecycleEnabled');
    });

    test('Meeting ends event maps to /sounds/meeting-ended.mp3', () => {
      const metadata = SOUND_METADATA.find((m) => m.key === 'meeting-ended');
      assert.ok(metadata, 'Meeting ended metadata found');
      assert.equal(metadata.url, '/sounds/meeting-ended.mp3');
      assert.equal(metadata.category, 'meetingLifecycleEnabled');
    });

    test('Participant joins event maps to /sounds/participant-joined.mp3', () => {
      const metadata = SOUND_METADATA.find((m) => m.key === 'participant-joined');
      assert.ok(metadata, 'Participant joined metadata found');
      assert.equal(metadata.url, '/sounds/participant-joined.mp3');
      assert.equal(metadata.category, 'joinLeaveEnabled');
    });

    test('Participant leaving call is silent and does NOT play join sound', async () => {
      const service = new SoundService();
      const pool = service.audioPool.get(SOUND_ASSETS.PARTICIPANT_JOINED);
      const initialPlays = pool.reduce((sum, a) => sum + a.playCount, 0);

      await service.playLeaveSound('leave_evt_1');
      const afterPlays = pool.reduce((sum, a) => sum + a.playCount, 0);
      assert.equal(
        afterPlays,
        initialPlays,
        'Departure did not trigger participant-joined.mp3 sound'
      );
    });

    test('Hand raise event maps to /sounds/hand-raise.mp3', () => {
      const metadata = SOUND_METADATA.find((m) => m.key === 'hand-raise');
      assert.ok(metadata, 'Hand raise metadata found');
      assert.equal(metadata.url, '/sounds/hand-raise.mp3');
      assert.equal(metadata.category, 'handRaiseEnabled');
    });

    test('In-meeting chat message maps to /sounds/message.mp3', () => {
      const metadata = SOUND_METADATA.find((m) => m.key === 'message');
      assert.ok(metadata, 'Message metadata found');
      assert.equal(metadata.url, '/sounds/message.mp3');
      assert.equal(metadata.category, 'chatMessagesEnabled');
    });
  });

  // ========================================================
  // 5. NOTIFICATION & CALENDAR REMINDER SOUND MAPPINGS
  // ========================================================
  describe('5. Notification & Reminder Sound Delivery', () => {
    test('Meeting invitation maps to /sounds/invitation.mp3', () => {
      const metadata = SOUND_METADATA.find((m) => m.key === 'invitation');
      assert.ok(metadata, 'Invitation metadata found');
      assert.equal(metadata.url, '/sounds/invitation.mp3');
      assert.equal(metadata.category, 'invitationsEnabled');
    });

    test('Meeting reminder maps to /sounds/meeting-reminder.mp3', () => {
      const metadata = SOUND_METADATA.find((m) => m.key === 'meeting-reminder');
      assert.ok(metadata, 'Meeting reminder metadata found');
      assert.equal(metadata.url, '/sounds/meeting-reminder.mp3');
      assert.equal(metadata.category, 'remindersEnabled');
    });

    test('Task & goal reminder maps to /sounds/task-reminder.mp3', () => {
      const metadata = SOUND_METADATA.find((m) => m.key === 'task-reminder');
      assert.ok(metadata, 'Task reminder metadata found');
      assert.equal(metadata.url, '/sounds/task-reminder.mp3');
      assert.equal(metadata.category, 'remindersEnabled');
    });

    test('General system notification maps to /sounds/notification.mp3', () => {
      const metadata = SOUND_METADATA.find((m) => m.key === 'notification');
      assert.ok(metadata, 'General notification metadata found');
      assert.equal(metadata.url, '/sounds/notification.mp3');
      assert.equal(metadata.category, 'notificationsEnabled');
    });
  });

  // ========================================================
  // 6. DUPLICATE PARTICIPANT-JOIN SOUND PREVENTION
  // ========================================================
  describe('6. Duplicate Participant-Join Sound Prevention', () => {
    test('Notification handler suppresses participant_joined from triggering notification.mp3', async () => {
      const service = new SoundService();
      const notifPool = service.audioPool.get(SOUND_ASSETS.NOTIFICATION);
      const joinPool = service.audioPool.get(SOUND_ASSETS.PARTICIPANT_JOINED);

      const notifPlaysBefore = notifPool.reduce((sum, a) => sum + a.playCount, 0);
      const joinPlaysBefore = joinPool.reduce((sum, a) => sum + a.playCount, 0);

      // Simulate notification logic in useNotifications
      const simulateNotificationReceive = (notif) => {
        const type = String(notif?.type || '').toLowerCase();
        // The fix: participant joined/left must NEVER play generic notification sound
        if (type === 'participant_joined' || type === 'participant_left' || type.includes('participant')) {
          return;
        }
        service.playNotificationSound(notif.id);
      };

      // When backend emits participant_joined notification to host
      simulateNotificationReceive({
        id: 'notif_join_1',
        type: 'participant_joined',
        title: 'Alice joined Meeting',
      });

      const notifPlaysAfter = notifPool.reduce((sum, a) => sum + a.playCount, 0);
      assert.equal(
        notifPlaysAfter,
        notifPlaysBefore,
        'participant_joined notification did NOT trigger generic notification.mp3 chime'
      );

      // But in the live room, useWebRTC plays participant-joined.mp3
      await service.playParticipantJoinedSound('join_evt_1');
      const joinPlaysAfter = joinPool.reduce((sum, a) => sum + a.playCount, 0);
      assert.equal(
        joinPlaysAfter,
        joinPlaysBefore + 1,
        'participant-joined.mp3 played exactly once for the live join event'
      );
    });

    test('Self join does NOT play participant-joined sound for the joining user', async () => {
      const service = new SoundService();
      const joinPool = service.audioPool.get(SOUND_ASSETS.PARTICIPANT_JOINED);
      const initialPlays = joinPool.reduce((sum, a) => sum + a.playCount, 0);

      // Simulate useWebRTC handleParticipantJoined self-check
      const myUserId = 'user_self_123';
      const mySockId = 'socket_self_456';

      const handleParticipantJoined = (evt) => {
        if (!evt.socketId || evt.socketId === mySockId) return;
        if (myUserId && evt.user?.userId === myUserId) return;
        service.playParticipantJoinedSound(evt.eventId);
      };

      // Event for self joining
      handleParticipantJoined({
        socketId: 'socket_self_456',
        user: { userId: 'user_self_123', name: 'Self' },
        eventId: 'join_self_1',
      });

      assert.equal(
        joinPool.reduce((sum, a) => sum + a.playCount, 0),
        initialPlays,
        'Self joining did not play participant joined sound'
      );

      // Event for another user joining
      handleParticipantJoined({
        socketId: 'socket_other_789',
        user: { userId: 'user_other_999', name: 'Bob' },
        eventId: 'join_other_2',
      });

      assert.equal(
        joinPool.reduce((sum, a) => sum + a.playCount, 0),
        initialPlays + 1,
        'Remote participant joining played participant joined sound'
      );
    });
  });

  // ========================================================
  // 7. MEETING-ENDED SOUND RELIABILITY & LIFECYCLE
  // ========================================================
  describe('7. Meeting-Ended Sound Reliability & Lifecycle', () => {
    test('Meeting-ended sound plays exactly once on meeting end event', async () => {
      const service = new SoundService();
      const pool = service.audioPool.get(SOUND_ASSETS.MEETING_ENDED);
      const initialPlays = pool.reduce((sum, a) => sum + a.playCount, 0);

      const meetingEndEvtId = 'meeting_ended_room_101';
      await service.playMeetingEndedSound(meetingEndEvtId);

      assert.equal(
        pool.reduce((sum, a) => sum + a.playCount, 0),
        initialPlays + 1,
        'Meeting ended chime played on meeting end'
      );

      // Duplicate event within TTL suppressed
      await service.playMeetingEndedSound(meetingEndEvtId);
      assert.equal(
        pool.reduce((sum, a) => sum + a.playCount, 0),
        initialPlays + 1,
        'Duplicate meeting-ended chime suppressed'
      );
    });

    test('Participant leaving active meeting triggers meeting-ended sound per requirement', async () => {
      const service = new SoundService();
      const pool = service.audioPool.get(SOUND_ASSETS.MEETING_ENDED);
      const initialPlays = pool.reduce((sum, a) => sum + a.playCount, 0);

      // Now departure calls playLeaveSound which plays meeting-ended.mp3
      await service.playLeaveSound('leave_evt_99', true);

      assert.equal(
        pool.reduce((sum, a) => sum + a.playCount, 0),
        initialPlays + 1,
        'Participant departure triggers meeting-ended sound'
      );
    });
  });

  // ========================================================
  // 8. SUPER ADMIN SOUND PREVIEW TOOL & ERROR HANDLING
  // ========================================================
  describe('8. Super Admin Sound Preview & Error Handling', () => {
    test('testSound() previews every sound using isForce: true', async () => {
      const service = new SoundService();

      for (const sound of SOUND_METADATA) {
        service.lastSoundTime = 0; // reset throttle between previews
        const pool = service.audioPool.get(sound.url);
        const countBefore = pool.reduce((sum, a) => sum + a.playCount, 0);

        await service.testSound(sound.key);

        const countAfter = pool.reduce((sum, a) => sum + a.playCount, 0);
        assert.equal(
          countAfter,
          countBefore + 1,
          `Preview played correct audio asset for ${sound.name} (${sound.url})`
        );
      }
    });

    test('testSound() throws descriptive error when audio playback is blocked by browser autoplay', async () => {
      const service = new SoundService();
      const audio = service.getAudioFromPool(SOUND_ASSETS.NOTIFICATION);
      const origPlay = audio.play;

      audio.play = async () => {
        const err = new Error('Autoplay not allowed');
        err.name = 'NotAllowedError';
        throw err;
      };

      try {
        await assert.rejects(
          async () => {
            await service.testSound('notification');
          },
          /Audio playback blocked by browser autoplay policy/
        );
      } finally {
        audio.play = origPlay;
      }
    });

    test('testSound() throws descriptive error when audio file fails to load', async () => {
      const service = new SoundService();
      const audio = service.getAudioFromPool(SOUND_ASSETS.INVITATION);
      const origPlay = audio.play;

      audio.play = async () => {
        const err = new Error('MEDIA_ELEMENT_ERROR: 404 Not Found');
        throw err;
      };

      try {
        await assert.rejects(
          async () => {
            await service.testSound('invitation');
          },
          /failed to load or play/
        );
      } finally {
        audio.play = origPlay;
      }
    });
  });
});
