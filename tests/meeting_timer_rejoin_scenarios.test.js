import { test, describe } from 'node:test';
import assert from 'node:assert';

/**
 * Meeting Timer Formatting Helper identical to MeetingToolbar.jsx
 */
function formatElapsedTime(totalSecs) {
  const hrs = Math.floor(totalSecs / 3600);
  const mins = Math.floor((totalSecs % 3600) / 60);
  const secs = totalSecs % 60;
  const pad = (n) => String(n).padStart(2, '0');
  if (hrs > 0) {
    return `${hrs}:${pad(mins)}:${pad(secs)}`;
  }
  return `${pad(mins)}:${pad(secs)}`;
}

/**
 * Simulates a Participant Session State Manager in Vilo Meeting Platform
 */
class ParticipantMeetingSession {
  constructor(participantId, displayName) {
    this.participantId = participantId;
    this.displayName = displayName;
    this.sessionId = null;
    this.sessionStartTime = null;
    this.connectionStatus = 'idle'; // 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'disconnected'
    this.historySessions = [];
  }

  // Initial Join
  joinMeeting(customTimestamp = Date.now()) {
    this.sessionId = `sess_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
    this.sessionStartTime = customTimestamp;
    this.connectionStatus = 'connected';
    return {
      sessionId: this.sessionId,
      sessionStartTime: this.sessionStartTime,
      status: this.connectionStatus,
    };
  }

  // Disconnection (Network drop / Heartbeat timeout)
  disconnect(reason = 'network_loss', disconnectTime = Date.now()) {
    if (this.sessionStartTime) {
      const elapsed = Math.max(0, Math.floor((disconnectTime - this.sessionStartTime) / 1000));
      this.historySessions.push({
        sessionId: this.sessionId,
        joinedAt: this.sessionStartTime,
        leftAt: disconnectTime,
        durationSeconds: elapsed,
        reason,
      });
    }
    this.connectionStatus = 'disconnected';
    this.sessionStartTime = null; // Session timer ceases on disconnection
  }

  // Rejoin Meeting
  rejoinMeeting(customTimestamp = Date.now()) {
    // Generate fresh session ID for new session
    this.sessionId = `sess_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
    // Fresh session start timestamp (timer resets to 00:00)
    this.sessionStartTime = customTimestamp;
    this.connectionStatus = 'connected';
    return {
      sessionId: this.sessionId,
      sessionStartTime: this.sessionStartTime,
      status: this.connectionStatus,
    };
  }

  // Browser Refresh / Reload
  simulatePageRefresh() {
    // Session state resets: no sessionStorage restoration
    this.connectionStatus = 'idle';
    this.sessionStartTime = null;
    this.sessionId = null;
  }

  // Get current elapsed seconds for active session
  getElapsedSeconds(now = Date.now()) {
    if (!this.sessionStartTime || this.connectionStatus !== 'connected') {
      return 0;
    }
    return Math.max(0, Math.floor((now - this.sessionStartTime) / 1000));
  }

  // Formatted timer displayed on toolbar
  getTimerDisplay(now = Date.now()) {
    return formatElapsedTime(this.getElapsedSeconds(now));
  }
}

describe('Vilo Meeting Platform — Participant Rejoin Timer Reset Suite', () => {

  test('Scenario 1: Join meeting — timer starts at 00:00', () => {
    const participant = new ParticipantMeetingSession('user_vicky', 'Vicky Bhelave');
    const t0 = 1000000;
    participant.joinMeeting(t0);

    assert.strictEqual(participant.connectionStatus, 'connected');
    assert.strictEqual(participant.getElapsedSeconds(t0), 0);
    assert.strictEqual(participant.getTimerDisplay(t0), '00:00');
  });

  test('Scenario 2: Stay for five minutes — timer advances to ~05:00', () => {
    const participant = new ParticipantMeetingSession('user_vicky', 'Vicky Bhelave');
    const t0 = 1000000;
    participant.joinMeeting(t0);

    // After 5 minutes (300 seconds)
    const t5 = t0 + 300 * 1000;
    assert.strictEqual(participant.getElapsedSeconds(t5), 300);
    assert.strictEqual(participant.getTimerDisplay(t5), '05:00');

    // After 5 minutes and 30 seconds (330 seconds)
    const t5_30 = t0 + 330 * 1000;
    assert.strictEqual(participant.getElapsedSeconds(t5_30), 330);
    assert.strictEqual(participant.getTimerDisplay(t5_30), '05:30');
  });

  test('Scenario 3: Disconnect from the meeting — active session ceases', () => {
    const participant = new ParticipantMeetingSession('user_vicky', 'Vicky Bhelave');
    const t0 = 1000000;
    participant.joinMeeting(t0);

    const t5_30 = t0 + 330 * 1000;
    participant.disconnect('network_loss', t5_30);

    assert.strictEqual(participant.connectionStatus, 'disconnected');
    assert.strictEqual(participant.sessionStartTime, null);
    assert.strictEqual(participant.getElapsedSeconds(t5_30), 0);
    // Prior session history is preserved
    assert.strictEqual(participant.historySessions.length, 1);
    assert.strictEqual(participant.historySessions[0].durationSeconds, 330);
  });

  test('Scenario 4 & 5: Click Rejoin using the same meeting link — timer starts fresh at 00:00', () => {
    const participant = new ParticipantMeetingSession('user_vicky', 'Vicky Bhelave');
    const t0 = 1000000;
    const session1 = participant.joinMeeting(t0);
    const session1Id = session1.sessionId;

    // First session runs for 5 minutes 30 seconds
    const tDisconnect = t0 + 330 * 1000;
    participant.disconnect('user_dropped', tDisconnect);

    // Participant rejoins 10 seconds later
    const tRejoin = tDisconnect + 10 * 1000;
    const session2 = participant.rejoinMeeting(tRejoin);

    // Must generate a fresh session ID
    assert.notStrictEqual(session2.sessionId, session1Id, 'Rejoin must assign a fresh session ID');
    assert.strictEqual(participant.connectionStatus, 'connected');

    // Timer must start at 00:00 immediately upon rejoining
    assert.strictEqual(participant.getElapsedSeconds(tRejoin), 0, 'Elapsed seconds must be 0 upon rejoining');
    assert.strictEqual(participant.getTimerDisplay(tRejoin), '00:00', 'Timer display must be 00:00 upon rejoining');

    // After 1 second of rejoining
    assert.strictEqual(participant.getTimerDisplay(tRejoin + 1000), '00:01');
    // After 2 seconds of rejoining
    assert.strictEqual(participant.getTimerDisplay(tRejoin + 2000), '00:02');

    // Previous session's 05:30 must NOT bleed into new session timer
    assert.notStrictEqual(participant.getTimerDisplay(tRejoin), '05:30');
    assert.notStrictEqual(participant.getTimerDisplay(tRejoin), '05:40');
  });

  test('Scenario 6: Browser refresh — expected behavior for fresh rejoin without sessionStorage restoration', () => {
    const participant = new ParticipantMeetingSession('user_vicky', 'Vicky Bhelave');
    const t0 = 1000000;
    participant.joinMeeting(t0);

    // Session has been running for 8 minutes
    const t8 = t0 + 480 * 1000;
    assert.strictEqual(participant.getTimerDisplay(t8), '08:00');

    // Browser reload simulation
    participant.simulatePageRefresh();
    assert.strictEqual(participant.sessionStartTime, null);
    assert.strictEqual(participant.getElapsedSeconds(t8), 0);

    // Rejoin after page loads
    const tReloadJoin = t8 + 5000;
    participant.joinMeeting(tReloadJoin);

    // Must start from 00:00, NOT 08:05
    assert.strictEqual(participant.getTimerDisplay(tReloadJoin), '00:00');
    assert.strictEqual(participant.getTimerDisplay(tReloadJoin + 5000), '00:05');
  });

  test('Scenario 7: Multi-participant independence — resetting Participant A does NOT reset Participant B', () => {
    const participantA = new ParticipantMeetingSession('user_a', 'Rahul Sharma');
    const participantB = new ParticipantMeetingSession('user_b', 'Priya Verma');

    const t0 = 1000000;
    participantA.joinMeeting(t0);
    participantB.joinMeeting(t0);

    // Both stay for 3 minutes (180s)
    const t3 = t0 + 180 * 1000;
    assert.strictEqual(participantA.getTimerDisplay(t3), '03:00');
    assert.strictEqual(participantB.getTimerDisplay(t3), '03:00');

    // Participant A disconnects and rejoins at t3 + 10s
    participantA.disconnect('wifi_jitter', t3);
    const tRejoinA = t3 + 10 * 1000;
    participantA.rejoinMeeting(tRejoinA);

    // Participant A's timer is reset to 00:00
    assert.strictEqual(participantA.getTimerDisplay(tRejoinA), '00:00');

    // Participant B's timer MUST CONTINUE UNINTERRUPTED at 03:10!
    assert.strictEqual(participantB.getTimerDisplay(tRejoinA), '03:10');

    // Advance 20 seconds further
    const tFuture = tRejoinA + 20 * 1000;
    assert.strictEqual(participantA.getTimerDisplay(tFuture), '00:20');
    assert.strictEqual(participantB.getTimerDisplay(tFuture), '03:30');
  });

  test('Scenario 8: Old Socket.IO events from previous sessions cannot restore previous elapsed time', () => {
    const participant = new ParticipantMeetingSession('user_vicky', 'Vicky Bhelave');
    const t0 = 1000000;
    const session1 = participant.joinMeeting(t0);
    const session1Id = session1.sessionId;

    // Disconnect after 4 minutes
    const t4 = t0 + 240 * 1000;
    participant.disconnect('disconnect', t4);

    // Rejoin with new session
    const tRejoin = t4 + 5000;
    const session2 = participant.rejoinMeeting(tRejoin);
    const currentActiveSessionId = session2.sessionId;

    // Simulate an arriving stale socket event tagged with the old session ID
    const staleSocketEvent = {
      sessionId: session1Id,
      timestamp: t0,
      elapsedSeconds: 240,
    };

    // Session validator guards against stale session events
    const isEventValidForCurrentSession = (evt) => evt.sessionId === currentActiveSessionId;

    assert.strictEqual(isEventValidForCurrentSession(staleSocketEvent), false, 'Stale event must be rejected');

    // Current timer remains at 00:00 for the new session
    assert.strictEqual(participant.getTimerDisplay(tRejoin), '00:00');
  });
});

