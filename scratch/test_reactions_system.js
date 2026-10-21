import { io } from 'socket.io-client';
import assert from 'assert';

const SERVER_URL = process.env.SERVER_URL || 'http://localhost:5000';
const TEST_MEETING_ID = `react_test_${Date.now()}`;

console.log('\n================================================================');
console.log(' STARTING REAL-TIME FLOATING EMOJI REACTIONS VERIFICATION SUITE');
console.log(` Server: ${SERVER_URL} | Meeting: ${TEST_MEETING_ID}`);
console.log('================================================================\n');

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const createClient = (name, userId, isHost = false) => {
  return new Promise((resolve, reject) => {
    const socket = io(SERVER_URL, {
      transports: ['websocket'],
      forceNew: true,
      reconnection: false,
    });

    socket.on('connect', () => {
      socket.once('admitted-to-meeting', () => {
        resolve(socket);
      });

      socket.emit('join-room', {
        meetingId: TEST_MEETING_ID,
        isHost,
        user: {
          userId,
          name,
          role: isHost ? 'HOST' : 'PARTICIPANT',
        },
      });
    });

    socket.on('connect_error', reject);
  });
};

async function runTests() {
  let passed = 0;
  let failed = 0;

  const test = async (desc, fn) => {
    try {
      await fn();
      console.log(`  [PASS] ${desc}`);
      passed++;
    } catch (err) {
      console.error(`  [FAIL] ${desc}:`, err.message);
      failed++;
    }
  };

  console.log('--- 1. Connecting Multi-User Sockets to Meeting Room ---');
  // First client connects as HOST to create room and prevent waiting room
  const clientA = await createClient('Alice', 'user_alice_1', true);
  const clientB = await createClient('Bob', 'user_bob_2', false);
  const clientC = await createClient('Charlie', 'user_charlie_3', false);
  await wait(300);
  console.log('✓ Alice (Host), Bob, and Charlie joined live meeting');

  // 1. Single Emoji Reactions for all 8 popular emojis
  console.log('\n--- 2. Single Emoji Reactions (❤️ 😂 😍 👏 🔥 🎉 👍 😮) ---');
  const POPULAR_EMOJIS = ['❤️', '😂', '😍', '👏', '🔥', '🎉', '👍', '😮'];

  for (const emoji of POPULAR_EMOJIS) {
    await test(`Broadcast & receive single reaction: ${emoji}`, async () => {
      let receivedB = null;
      let receivedC = null;

      const pB = new Promise((resolve) => {
        clientB.once('receive-reaction', (payload) => {
          receivedB = payload;
          resolve();
        });
      });

      const pC = new Promise((resolve) => {
        clientC.once('receive-reaction', (payload) => {
          receivedC = payload;
          resolve();
        });
      });

      clientA.emit('send-reaction', {
        meetingId: TEST_MEETING_ID,
        emoji,
        reaction: emoji,
        isBurst: false,
      });

      await Promise.all([pB, pC]);

      assert.strictEqual(receivedB.emoji, emoji);
      assert.strictEqual(receivedB.reaction, emoji);
      assert.strictEqual(receivedB.meetingId, TEST_MEETING_ID);
      assert.strictEqual(receivedB.userName, 'Alice');
      assert.strictEqual(receivedB.isBurst, false);
      assert(receivedB.eventId, 'Should contain eventId');
      assert(receivedB.timestamp, 'Should contain timestamp');
      assert.strictEqual(receivedB.participantId, 'user_alice_1');

      assert.strictEqual(receivedC.emoji, emoji);
      assert.strictEqual(receivedC.eventId, receivedB.eventId, 'All participants must receive identical eventId');
      await wait(80);
    });
  }

  // 2. Double-Tap Emoji Burst Verification
  console.log('\n--- 3. Double-Tap Celebratory Emoji Burst Synchronization ---');

  await test('Double-tap burst emission (8-15 emojis, burstCount=12, isBurst=true)', async () => {
    let burstReceivedByA = null;
    let burstReceivedByC = null;

    const pA = new Promise((resolve) => {
      clientA.once('receive-reaction', (payload) => {
        burstReceivedByA = payload;
        resolve();
      });
    });

    const pC = new Promise((resolve) => {
      clientC.once('receive-reaction', (payload) => {
        burstReceivedByC = payload;
        resolve();
      });
    });

    // Bob sends a celebration burst
    clientB.emit('send-reaction', {
      meetingId: TEST_MEETING_ID,
      emoji: '🔥',
      reaction: '🔥',
      isBurst: true,
      burstCount: 12,
    });

    await Promise.all([pA, pC]);

    assert.strictEqual(burstReceivedByA.emoji, '🔥');
    assert.strictEqual(burstReceivedByA.isBurst, true);
    assert.strictEqual(burstReceivedByA.burstCount, 12);
    assert.strictEqual(burstReceivedByA.userName, 'Bob');
    assert.strictEqual(burstReceivedByA.participantId, 'user_bob_2');
    assert(burstReceivedByA.eventId, 'Burst must have eventId');
    assert(burstReceivedByA.timestamp, 'Burst must have timestamp');

    assert.strictEqual(burstReceivedByC.isBurst, true);
    assert.strictEqual(burstReceivedByC.burstCount, 12);
    assert.strictEqual(burstReceivedByC.eventId, burstReceivedByA.eventId);
  });

  // 3. Sender Validation (Non-member rejected)
  console.log('\n--- 4. Sender Meeting Membership Validation ---');

  await test('Reject reaction if sender socket does not belong to the meeting', async () => {
    // Connect an unjoined rogue socket
    const rogueSocket = io(SERVER_URL, {
      transports: ['websocket'],
      forceNew: true,
    });

    await new Promise((res) => rogueSocket.on('connect', res));

    let rejected = false;
    await new Promise((resolve) => {
      rogueSocket.emit(
        'send-reaction',
        {
          meetingId: TEST_MEETING_ID,
          emoji: '❤️',
        },
        (res) => {
          if (res?.error) {
            rejected = true;
          }
          resolve();
        }
      );
      setTimeout(resolve, 800);
    });

    rogueSocket.disconnect();
    assert(rejected, 'Rogue unjoined socket must be rejected');
  });

  // 4. Client-side Deduplication Simulation
  console.log('\n--- 5. Client Event Deduplication & Concurrency Limits ---');

  await test('Deduplicate events with identical eventId & enforce max 45 particle queue', async () => {
    const queue = [];
    const eventIds = new Set();

    const pushEvent = (evt) => {
      if (eventIds.has(evt.eventId)) {
        return; // Deduplicated
      }
      eventIds.add(evt.eventId);
      queue.push(evt);
      if (queue.length > 45) {
        queue.shift(); // Bound memory
      }
    };

    // Push 10 distinct events
    for (let i = 0; i < 10; i++) {
      pushEvent({ eventId: `evt_${i}`, emoji: '❤️' });
    }
    assert.strictEqual(queue.length, 10);

    // Push duplicate of evt_3
    pushEvent({ eventId: 'evt_3', emoji: '❤️' });
    assert.strictEqual(queue.length, 10, 'Duplicate evt_3 must be rejected');

    // Flood 50 more events to test boundedness
    for (let i = 10; i < 60; i++) {
      pushEvent({ eventId: `evt_${i}`, emoji: '🎉' });
    }
    assert.strictEqual(queue.length, 45, 'Queue must be capped at 45 items to prevent DOM/memory bloat');
  });

  // Disconnect clients
  clientA.disconnect();
  clientB.disconnect();
  clientC.disconnect();

  console.log('\n================================================================');
  console.log(` RESULTS: ${passed} / ${passed + failed} tests passed (${Math.round((passed / (passed + failed)) * 100)}%)`);
  console.log('================================================================\n');

  if (failed > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

runTests().catch((err) => {
  console.error('Test execution error:', err);
  process.exit(1);
});
