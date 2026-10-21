/**
 * Vilo Video Meeting Platform - Comprehensive Upgrade Integration Test Suite
 * Tests Phases 1 through 8:
 * - Phase 1: Chat validation, rate limiting, length limit, sanitization, reaction rate limiting
 * - Phase 2: Waiting room toggle, host transfer, remove participant & rejoin prevention
 * - Phase 3: Network quality stats broadcast
 * - Phase 5: Server-wide recording start/stop indicator
 * - Phase 6: Live captions stream (English & Hindi)
 * - Phase 8: Breakout rooms full lifecycle (create, assign, open, join, broadcast, leave, close)
 */

import { io } from 'socket.io-client';

const SERVER_URL = process.env.SERVER_URL || 'http://localhost:5000';
const TEST_MEETING_ID = `test_mtg_${Date.now()}`;

let passedCount = 0;
let failedCount = 0;

function assert(condition, testName) {
  if (condition) {
    console.log(`  [PASS] ${testName}`);
    passedCount++;
  } else {
    console.error(`  [FAIL] ${testName}`);
    failedCount++;
  }
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function createClient(name, userId = null) {
  return io(SERVER_URL, {
    transports: ['websocket'],
    forceNew: true,
    reconnection: false,
    auth: {
      user: {
        name,
        userId: userId || `user_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        email: `${name.toLowerCase().replace(/\s/g, '')}@example.com`,
      },
    },
  });
}

async function runTests() {
  console.log(`\n======================================================`);
  console.log(` STARTING VILO MULTI-PHASE INTEGRATION TEST SUITE`);
  console.log(` Server: ${SERVER_URL} | Meeting: ${TEST_MEETING_ID}`);
  console.log(`======================================================\n`);

  const hostSocket = createClient('Host User', 'host_uid_123');
  const attendeeSocket = createClient('Attendee One', 'attendee_uid_456');
  const attendee2Socket = createClient('Attendee Two', 'attendee_uid_789');

  await Promise.all([
    new Promise((resolve) => hostSocket.on('connect', resolve)),
    new Promise((resolve) => attendeeSocket.on('connect', resolve)),
    new Promise((resolve) => attendee2Socket.on('connect', resolve)),
  ]);

  console.log('✓ Connected 3 test sockets: Host, Attendee One, Attendee Two\n');

  function joinRoomPromise(socket, meetingId, user, isHost = false) {
    return new Promise((resolve) => {
      let resolved = false;
      const done = (data) => {
        if (!resolved) {
          resolved = true;
          resolve(data);
        }
      };
      socket.once('admitted-to-meeting', (data) => done(data));
      socket.emit('join-room', { meetingId, user, isHost }, (data) => done(data));
      setTimeout(() => done({ error: 'timeout' }), 3000);
    });
  }

  // Join Room
  console.log('--- TEST GROUP 0: Room Join & Role Setup ---');
  const hostJoinedData = await joinRoomPromise(hostSocket, TEST_MEETING_ID, {
    name: 'Host User',
    userId: 'host_uid_123',
    role: 'HOST',
  }, true);

  assert(hostJoinedData && hostJoinedData.role === 'HOST', 'Host successfully joins meeting as HOST');

  const attendeeJoinedData = await joinRoomPromise(attendeeSocket, TEST_MEETING_ID, {
    name: 'Attendee One',
    userId: 'attendee_uid_456',
    role: 'PARTICIPANT',
  }, false);

  assert(attendeeJoinedData && attendeeJoinedData.role === 'PARTICIPANT', 'Attendee One joins meeting as PARTICIPANT');

  await joinRoomPromise(attendee2Socket, TEST_MEETING_ID, {
    name: 'Attendee Two',
    userId: 'attendee_uid_789',
    role: 'PARTICIPANT',
  }, false);

  // PHASE 1: Chat & Reactions
  console.log('\n--- TEST GROUP 1: Phase 1 Real-Time Chat & Reactions ---');
  
  // 1.1 Chat delivery & sanitization
  let receivedMessage = null;
  attendeeSocket.on('chat:message', (msg) => {
    receivedMessage = msg;
  });

  hostSocket.emit('chat:send', {
    meetingId: TEST_MEETING_ID,
    text: 'Hello <b>Team</b> <script>alert("xss")</script>',
  });

  await wait(300);
  assert(receivedMessage !== null, 'Chat message delivered in real time to attendee');
  assert(
    receivedMessage && !receivedMessage.text.includes('<script>'),
    'Chat message script tags are sanitized against XSS'
  );

  // 1.2 Chat length limit (max 2000 chars)
  let lengthErrorReceived = null;
  hostSocket.emit('chat:send', {
    meetingId: TEST_MEETING_ID,
    text: 'A'.repeat(2500),
  }, (resp) => {
    lengthErrorReceived = resp;
  });

  await wait(300);
  assert(
    lengthErrorReceived && lengthErrorReceived.error && lengthErrorReceived.error.includes('2,000'),
    'Chat rejects messages exceeding 2,000 characters'
  );

  // 1.3 Chat rate limiting (max 10 msgs per 5s)
  let rateLimitHit = false;
  for (let i = 0; i < 12; i++) {
    hostSocket.emit('chat:send', {
      meetingId: TEST_MEETING_ID,
      text: `Flood message ${i}`,
    }, (res) => {
      if (res && res.error && res.error.includes('Rate limit')) {
        rateLimitHit = true;
      }
    });
  }

  await wait(400);
  assert(rateLimitHit, 'Chat rate-limiting triggers when messages exceed 10 in 5s');

  // 1.4 Emoji reaction broadcast & rate limiting
  let receivedReaction = null;
  attendeeSocket.on('reaction:received', (r) => {
    receivedReaction = r;
  });

  attendeeSocket.emit('reaction:send', {
    meetingId: TEST_MEETING_ID,
    reaction: '🎉',
  });

  await wait(300);
  assert(receivedReaction && receivedReaction.reaction === '🎉', 'Emoji reaction broadcasted in real time');

  // Flood reactions
  let reactionRateHit = false;
  for (let i = 0; i < 8; i++) {
    attendeeSocket.emit('reaction:send', {
      meetingId: TEST_MEETING_ID,
      reaction: '👍',
    }, (res) => {
      if (res && res.error && res.error.includes('Rate limit')) {
        reactionRateHit = true;
      }
    });
  }
  await wait(300);
  assert(reactionRateHit, 'Reaction rate-limiting triggers when reactions exceed 6 in 3s');

  // PHASE 2: Waiting Room & Host Moderation
  console.log('\n--- TEST GROUP 2: Phase 2 Waiting Room & Host Moderation ---');

  // 2.1 Toggle waiting room
  let waitingRoomStatusUpdate = null;
  attendeeSocket.on('waiting-room-changed', (payload) => {
    waitingRoomStatusUpdate = payload;
  });

  hostSocket.emit('toggle-waiting-room', {
    meetingId: TEST_MEETING_ID,
    enabled: true,
  });

  await wait(300);
  assert(
    waitingRoomStatusUpdate && waitingRoomStatusUpdate.enabled === true,
    'Host can toggle waiting room at runtime and participants receive update'
  );

  // 2.2 Host transfer
  let newHostNotification = null;
  attendeeSocket.on('role-changed', (payload) => {
    if (payload.socketId === attendeeSocket.id) {
      newHostNotification = payload;
    }
  });

  hostSocket.emit('transfer-host', {
    meetingId: TEST_MEETING_ID,
    targetSocketId: attendeeSocket.id,
    targetUserId: 'attendee_uid_456',
  });

  await wait(300);
  assert(
    newHostNotification && (newHostNotification.role === 'HOST' || newHostNotification.newRole === 'HOST'),
    'Host privileges successfully transferred to Attendee One'
  );

  // 2.3 Remove participant & prevent rejoining
  let removedNotice = null;
  attendee2Socket.on('removed-from-meeting', (payload) => {
    removedNotice = payload;
  });

  // Attendee One is now host!
  attendeeSocket.emit('remove-participant', {
    meetingId: TEST_MEETING_ID,
    targetSocketId: attendee2Socket.id,
  });

  await wait(400);
  assert(removedNotice !== null, 'Host can remove participant and removed participant is notified');

  // Attendee Two attempts to rejoin immediately
  let rejoinResult = null;
  attendee2Socket.emit('join-room', {
    meetingId: TEST_MEETING_ID,
    user: { name: 'Attendee Two', userId: 'attendee_uid_789' },
  }, (res) => {
    rejoinResult = res;
  });

  await wait(400);
  assert(
    rejoinResult && rejoinResult.error && rejoinResult.error.includes('removed'),
    'Removed participant is securely blocked from re-entering meeting'
  );

  // PHASE 3: Network Quality Indicators
  console.log('\n--- TEST GROUP 3: Phase 3 Network Quality Stats ---');
  let networkStatsReceived = null;
  hostSocket.on('participant-network-quality', (stats) => {
    networkStatsReceived = stats;
  });

  attendeeSocket.emit('network-quality-update', {
    meetingId: TEST_MEETING_ID,
    quality: {
      status: 'good',
      rtt: 35,
      packetLoss: 0.1,
      jitter: 2,
    },
  });

  await wait(300);
  assert(
    networkStatsReceived && networkStatsReceived.quality?.rtt === 35,
    'WebRTC network quality metrics broadcasted in real time'
  );

  // PHASE 5: Recording Broadcast
  console.log('\n--- TEST GROUP 5: Phase 5 Meeting Recording Indicator ---');
  let recordingStartedPayload = null;
  let recordingStoppedPayload = null;

  hostSocket.on('recording:started', (p) => {
    recordingStartedPayload = p;
  });
  hostSocket.on('recording:stopped', (p) => {
    recordingStoppedPayload = p;
  });

  attendeeSocket.emit('recording:start', { meetingId: TEST_MEETING_ID });
  await wait(300);
  assert(recordingStartedPayload !== null, 'Recording start event broadcasts REC indicator to room');

  attendeeSocket.emit('recording:stop', { meetingId: TEST_MEETING_ID });
  await wait(300);
  assert(recordingStoppedPayload !== null, 'Recording stop event clears REC indicator across room');

  // PHASE 6: Live Captions (English & Hindi)
  console.log('\n--- TEST GROUP 6: Phase 6 Live Captions Stream ---');
  const capturedCaptions = [];
  hostSocket.on('caption:stream', (cap) => {
    capturedCaptions.push(cap);
  });

  attendeeSocket.emit('caption:send', {
    meetingId: TEST_MEETING_ID,
    text: 'Welcome everyone to the Vilo product demo.',
    language: 'en-US',
    speakerName: 'Attendee One',
  });

  await wait(100);

  attendeeSocket.emit('caption:send', {
    meetingId: TEST_MEETING_ID,
    text: 'नमस्ते दोस्तों, विलो मीटिंग में आपका स्वागत है।',
    language: 'hi-IN',
    speakerName: 'Attendee One',
  });

  await wait(500);
  assert(capturedCaptions.length >= 2, 'Live captions received in real time for both English and Hindi');
  assert(
    capturedCaptions.some((c) => c.language === 'hi-IN' && c.text.includes('नमस्ते')),
    'Hindi live caption accurately streamed with Unicode preservation'
  );

  // PHASE 8: Breakout Rooms
  console.log('\n--- TEST GROUP 8: Phase 8 Breakout Rooms Full Lifecycle ---');
  
  // 8.1 Create rooms
  let breakoutStatus = null;
  hostSocket.on('breakout:rooms-opened', (p) => {
    breakoutStatus = p;
  });

  attendeeSocket.emit('breakout:create-rooms', {
    meetingId: TEST_MEETING_ID,
    rooms: [
      { id: 'b_room_1', name: 'Frontend Engineering' },
      { id: 'b_room_2', name: 'Backend Engineering' },
    ],
  });

  attendeeSocket.emit('breakout:assign-participants', {
    meetingId: TEST_MEETING_ID,
    assignments: {
      [hostSocket.id]: 'b_room_1',
    },
  });

  attendeeSocket.emit('breakout:open-all', {
    meetingId: TEST_MEETING_ID,
    durationMinutes: 10,
  });

  await wait(400);
  assert(breakoutStatus && breakoutStatus.rooms?.length === 2, 'Host can create and open breakout rooms');

  // 8.2 Join breakout room
  let hostJoinedBreakout = null;
  hostSocket.emit('breakout:join-room', {
    meetingId: TEST_MEETING_ID,
    breakoutId: 'b_room_1',
  }, (res) => {
    hostJoinedBreakout = res;
  });

  await wait(300);
  assert(hostJoinedBreakout && hostJoinedBreakout.success, 'Participant can join assigned breakout room');

  // 8.3 Host Broadcast Announcement to all breakout rooms
  let announcementReceived = null;
  hostSocket.on('breakout:announcement', (a) => {
    announcementReceived = a;
  });

  attendeeSocket.emit('breakout:broadcast-message', {
    meetingId: TEST_MEETING_ID,
    message: 'Breakout sessions wrap up in 2 minutes!',
  });

  await wait(300);
  assert(
    announcementReceived && announcementReceived.message.includes('2 minutes'),
    'Host broadcast announcement reaches participants inside breakout rooms'
  );

  // 8.4 Leave breakout room back to main room
  let leftBreakoutRes = null;
  hostSocket.emit('breakout:leave-room', {
    meetingId: TEST_MEETING_ID,
    breakoutId: 'b_room_1',
  }, (res) => {
    leftBreakoutRes = res;
  });

  await wait(300);
  assert(leftBreakoutRes && leftBreakoutRes.success, 'Participant can return to main meeting');

  // 8.5 Close all breakout rooms
  let roomsClosedNotice = null;
  hostSocket.on('breakout:rooms-closed', (p) => {
    roomsClosedNotice = p;
  });

  attendeeSocket.emit('breakout:close-all', { meetingId: TEST_MEETING_ID });

  await wait(300);
  assert(roomsClosedNotice !== null, 'Host can close all breakout rooms and recall all participants');

  // Cleanup
  hostSocket.disconnect();
  attendeeSocket.disconnect();
  attendee2Socket.disconnect();

  console.log(`\n======================================================`);
  console.log(` TEST RESULTS SUMMARY:`);
  console.log(` Total Passed: ${passedCount}`);
  console.log(` Total Failed: ${failedCount}`);
  console.log(`======================================================\n`);

  if (failedCount > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

runTests().catch((err) => {
  console.error('Fatal test execution error:', err);
  process.exit(1);
});
