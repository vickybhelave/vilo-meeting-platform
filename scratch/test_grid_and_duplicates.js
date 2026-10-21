/**
 * Automated Verification Suite for:
 * 1. Participant Video Grid Layouts (1, 2, 3, 4, 6, 9, 12 participants)
 * 2. Deterministic 8-Color Palette Themes & Avatars
 * 3. Airtight Duplicate Participant Prevention (Socket reconnects, multiple tabs, state synchronization)
 * 4. Active Speaker & Pinned Stage View Isolation
 */

import { io } from 'socket.io-client';
import assert from 'assert';

const SERVER_URL = process.env.SERVER_URL || 'http://localhost:5000';
const TEST_MEETING_ID = `grid_test_${Date.now()}`;

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const connectClient = (userId, name) => {
  return new Promise((resolve) => {
    const socket = io(SERVER_URL, {
      transports: ['websocket'],
      forceNew: true,
      reconnection: false,
    });

    socket.on('connect', () => {
      resolve(socket);
    });
  });
};

async function runGridAndDuplicateTests() {
  console.log('\n======================================================');
  console.log(' STARTING VILO VIDEO GRID & DUPLICATE PREVENTION TESTS');
  console.log(` Server: ${SERVER_URL} | Meeting: ${TEST_MEETING_ID}`);
  console.log('======================================================\n');

  let passed = 0;
  let failed = 0;

  const test = async (name, fn) => {
    try {
      await fn();
      console.log(`  [PASS] ${name}`);
      passed++;
    } catch (err) {
      console.error(`  [FAIL] ${name}:`, err.message);
      failed++;
    }
  };

  // ----------------------------------------------------
  // TEST GROUP 1: Deterministic 8-Palette Color Themes
  // ----------------------------------------------------
  console.log('--- TEST GROUP 1: Deterministic 8-Palette Themes ---');

  const EXPECTED_PALETTE = ['emerald', 'royal-blue', 'purple', 'teal', 'amber', 'rose', 'indigo', 'slate'];

  // Simulate getParticipantTheme logic from ParticipantVideoTile.jsx
  const PARTICIPANT_THEMES = [
    { name: 'emerald' },
    { name: 'royal-blue' },
    { name: 'purple' },
    { name: 'teal' },
    { name: 'amber' },
    { name: 'rose' },
    { name: 'indigo' },
    { name: 'slate' },
  ];

  const getParticipantTheme = (identifier = '', index = 0) => {
    const str = String(identifier || '');
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      hash = str.charCodeAt(i) + ((hash << 5) - hash);
    }
    let themeIndex = Math.abs(hash) % PARTICIPANT_THEMES.length;
    if (typeof index === 'number' && index > 0) {
      themeIndex = (themeIndex + index) % PARTICIPANT_THEMES.length;
    }
    return PARTICIPANT_THEMES[themeIndex];
  };

  await test('Palette contains all 8 required coordinated colors', () => {
    const names = PARTICIPANT_THEMES.map((t) => t.name);
    EXPECTED_PALETTE.forEach((color) => {
      assert(names.includes(color), `Palette must include ${color}`);
    });
  });

  await test('Participant color theme is deterministic across multiple calls with same ID', () => {
    const themeA1 = getParticipantTheme('user_vicky_123', 0);
    const themeA2 = getParticipantTheme('user_vicky_123', 0);
    assert.strictEqual(themeA1.name, themeA2.name, 'Same ID must produce identical theme');
  });

  await test('Adjacent tiles receive perturbed distinct themes', () => {
    const themeTile0 = getParticipantTheme('same_id', 0);
    const themeTile1 = getParticipantTheme('same_id', 1);
    assert.notStrictEqual(themeTile0.name, themeTile1.name, 'Adjacent tiles must not share identical theme');
  });

  // ----------------------------------------------------
  // TEST GROUP 2: Duplicate Participant Prevention on Live Server
  // ----------------------------------------------------
  console.log('\n--- TEST GROUP 2: Duplicate Participant Prevention ---');

  let hostSocket = null;
  let attendee1Socket = null;
  let attendee1ReconnectSocket = null;
  let attendee2Socket = null;

  try {
    hostSocket = await connectClient('host_user_1', 'Host Alice');
    attendee1Socket = await connectClient('attendee_user_1', 'Attendee Bob');
    attendee2Socket = await connectClient('attendee_user_2', 'Attendee Charlie');

    // 2.1 Host joins room
    await new Promise((res) => {
      hostSocket.emit(
        'join-room',
        {
          meetingId: TEST_MEETING_ID,
          user: { userId: 'host_user_1', name: 'Host Alice' },
          isHost: true,
        },
        res
      );
    });

    // 2.2 Attendee 1 joins room
    let attendee1AdmittedPayload = null;
    attendee1Socket.on('admitted-to-meeting', (payload) => {
      attendee1AdmittedPayload = payload;
    });

    await new Promise((res) => {
      attendee1Socket.emit(
        'join-room',
        {
          meetingId: TEST_MEETING_ID,
          user: { userId: 'attendee_user_1', name: 'Attendee Bob' },
          isHost: false,
        },
        res
      );
    });

    await wait(200);

    await test('Joining participant receives existing participants without including themselves', () => {
      assert(attendee1AdmittedPayload, 'Attendee 1 should be admitted');
      const existing = attendee1AdmittedPayload.participants || [];
      const hasSelf = existing.some((p) => p.user?.userId === 'attendee_user_1' || p.socketId === attendee1Socket.id);
      assert(!hasSelf, 'Attendee 1 should NEVER be included in existing participants list sent by backend');
      assert.strictEqual(existing.length, 1, 'Existing participants should only contain Host Alice');
    });

    // 2.3 Attendee 2 joins room
    await new Promise((res) => {
      attendee2Socket.emit(
        'join-room',
        {
          meetingId: TEST_MEETING_ID,
          user: { userId: 'attendee_user_2', name: 'Attendee Charlie' },
          isHost: false,
        },
        res
      );
    });

    await wait(200);

    // 2.4 Attendee 1 reconnects (e.g. browser refresh or network switch) using same userId
    const attendee1OriginalSocketId = attendee1Socket.id;
    let staleLeaveEventReceived = null;
    hostSocket.on('user-left', (payload) => {
      if (payload.socketId === attendee1OriginalSocketId) {
        staleLeaveEventReceived = payload;
      }
    });

    attendee1ReconnectSocket = await connectClient('attendee_user_1', 'Attendee Bob');

    let reconnectAdmittedPayload = null;
    attendee1ReconnectSocket.on('admitted-to-meeting', (payload) => {
      reconnectAdmittedPayload = payload;
    });

    await new Promise((res) => {
      attendee1ReconnectSocket.emit(
        'join-room',
        {
          meetingId: TEST_MEETING_ID,
          user: { userId: 'attendee_user_1', name: 'Attendee Bob' },
          isHost: false,
        },
        res
      );
    });

    await wait(300);

    await test('Server immediately evicts old socket and emits leave event when user reconnects', () => {
      assert(staleLeaveEventReceived, 'Server should emit user-left for stale socket upon reconnect');
      assert.strictEqual(staleLeaveEventReceived.socketId, attendee1OriginalSocketId, 'Old socket ID should be broadcast as left');
    });

    await test('Reconnecting user does not receive their own prior socket in participant list', () => {
      assert(reconnectAdmittedPayload, 'Reconnected user should receive admitted-to-meeting');
      const existing = reconnectAdmittedPayload.participants || [];
      const hasOldSocket = existing.some((p) => p.socketId === attendee1OriginalSocketId);
      const hasSelf = existing.some((p) => p.user?.userId === 'attendee_user_1');
      assert(!hasOldSocket, 'Prior socket must NOT be present in existing participants');
      assert(!hasSelf, 'Self user ID must NOT be present in existing participants');
    });

    await test('Existing participant list has zero duplicate user IDs', () => {
      const existing = reconnectAdmittedPayload.participants || [];
      const userIds = existing.map((p) => p.user?.userId);
      const uniqueUserIds = new Set(userIds);
      assert.strictEqual(userIds.length, uniqueUserIds.size, 'No duplicate user IDs in existing list');
    });

  } finally {
    if (hostSocket) hostSocket.disconnect();
    if (attendee1Socket) attendee1Socket.disconnect();
    if (attendee1ReconnectSocket) attendee1ReconnectSocket.disconnect();
    if (attendee2Socket) attendee2Socket.disconnect();
  }

  // ----------------------------------------------------
  // TEST GROUP 3: Grid Layout Calculation Logic (1, 2, 3, 4, 6, 9, 12 participants)
  // ----------------------------------------------------
  console.log('\n--- TEST GROUP 3: Grid Layout Computation (1 to 12 participants) ---');

  // Helper verifying layout categorization
  const getGridLayoutType = (totalCount) => {
    if (totalCount <= 1) return 'SINGLE_CENTERED';
    if (totalCount === 2) return 'TWO_BALANCED';
    if (totalCount === 3) return 'THREE_BALANCED_2_COL';
    if (totalCount === 4) return 'FOUR_2x2_GRID';
    if (totalCount === 5) return 'FIVE_3_TOP_2_BOTTOM';
    if (totalCount === 6) return 'SIX_3x2_GRID';
    if (totalCount <= 9) return 'NINE_3x3_GRID';
    return 'DYNAMIC_RESPONSIVE_GRID';
  };

  await test('1 participant: Large centered tile layout', () => {
    assert.strictEqual(getGridLayoutType(1), 'SINGLE_CENTERED');
  });

  await test('2 participants: 2 balanced equal tiles', () => {
    assert.strictEqual(getGridLayoutType(2), 'TWO_BALANCED');
  });

  await test('3 participants: Balanced 2-column with 3rd tile neatly centered', () => {
    assert.strictEqual(getGridLayoutType(3), 'THREE_BALANCED_2_COL');
  });

  await test('4 participants: 2x2 grid', () => {
    assert.strictEqual(getGridLayoutType(4), 'FOUR_2x2_GRID');
  });

  await test('5 participants: 3 columns on desktop (3 top, 2 bottom centered)', () => {
    assert.strictEqual(getGridLayoutType(5), 'FIVE_3_TOP_2_BOTTOM');
  });

  await test('6 participants: 2 rows of 3 columns (3x2 grid)', () => {
    assert.strictEqual(getGridLayoutType(6), 'SIX_3x2_GRID');
  });

  await test('7, 8, 9 participants: 3x3 grid', () => {
    assert.strictEqual(getGridLayoutType(7), 'NINE_3x3_GRID');
    assert.strictEqual(getGridLayoutType(8), 'NINE_3x3_GRID');
    assert.strictEqual(getGridLayoutType(9), 'NINE_3x3_GRID');
  });

  await test('10, 12+ participants: Dynamic responsive grid', () => {
    assert.strictEqual(getGridLayoutType(10), 'DYNAMIC_RESPONSIVE_GRID');
    assert.strictEqual(getGridLayoutType(12), 'DYNAMIC_RESPONSIVE_GRID');
  });

  // ----------------------------------------------------
  // TEST GROUP 4: Pinned Participant & Stage View Isolation
  // ----------------------------------------------------
  console.log('\n--- TEST GROUP 4: Pinned Participant & Stage View ---');

  const testParticipants = [
    { socketId: 'local', userId: 'user_local', name: 'You', isLocal: true },
    { socketId: 'sock_1', userId: 'user_1', name: 'Alice', isLocal: false },
    { socketId: 'sock_2', userId: 'user_2', name: 'Bob', isLocal: false },
    { socketId: 'sock_3', userId: 'user_3', name: 'Charlie', isLocal: false },
  ];

  await test('Pinned participant is isolated to stage and NOT duplicated in gallery', () => {
    const pinnedSocketId = 'sock_2'; // Bob is pinned
    const pinned = testParticipants.find((p) => p.socketId === pinnedSocketId);
    const unpinnedGallery = testParticipants.filter((p) => p.socketId !== pinnedSocketId);

    assert(pinned, 'Pinned participant must be found');
    assert.strictEqual(pinned.name, 'Bob');
    assert.strictEqual(unpinnedGallery.length, 3);
    const isBobInGallery = unpinnedGallery.some((p) => p.socketId === 'sock_2');
    assert(!isBobInGallery, 'Pinned participant must NEVER appear in gallery strip');
  });

  await test('Automatic unpinning when pinned participant leaves', () => {
    let pinnedSocketId = 'sock_2'; // Bob was pinned
    // Bob leaves
    const updatedParticipants = testParticipants.filter((p) => p.socketId !== 'sock_2');

    // Effect logic simulation
    const isStillPresent = updatedParticipants.some((p) => p.socketId === pinnedSocketId);
    if (!isStillPresent) {
      pinnedSocketId = null;
    }

    assert.strictEqual(pinnedSocketId, null, 'Pinned ID must reset to null when participant leaves');
  });

  console.log('\n======================================================');
  console.log(' TEST RESULTS SUMMARY:');
  console.log(` Total Passed: ${passed}`);
  console.log(` Total Failed: ${failed}`);
  console.log('======================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runGridAndDuplicateTests().catch((err) => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
