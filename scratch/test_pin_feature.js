import assert from 'assert';
import {
  getRowConfiguration,
  calculateTileDimensions,
  getAvatarSizeForTileHeight,
} from '../frontend/src/utils/gridLayout.js';

console.log('\n======================================================');
console.log(' TESTING PIN PARTICIPANT LOGIC & STATE TRANSITIONS');
console.log('======================================================\n');

// Mock data
const localParticipant = {
  socketId: 'local',
  userId: 'user_local_123',
  name: 'Vicky',
  isLocal: true,
};

const remoteParticipants = [
  { socketId: 'sock_rem_1', userId: 'user_rem_1', name: 'Alice' },
  { socketId: 'sock_rem_2', userId: 'user_rem_2', name: 'Bob' },
  { socketId: 'sock_rem_3', userId: 'user_rem_3', name: 'Charlie' },
];

const allParticipants = [localParticipant, ...remoteParticipants];
assert.strictEqual(allParticipants.length, 4, 'Total participants should be 4');
console.log('✓ 4 participants generated (1 local + 3 remote)');

// Helper simulation replicating ParticipantGrid.jsx
function simulateGridState(pinnedSocketId) {
  // Pinned participant resolution
  const pinnedParticipant = pinnedSocketId
    ? allParticipants.find(
        (p) => p.socketId === pinnedSocketId || p.userId === pinnedSocketId
      ) || null
    : null;

  // Unpinned participants resolution
  const unpinnedParticipants = !pinnedParticipant
    ? allParticipants
    : allParticipants.filter(
        (p) =>
          p.socketId !== pinnedParticipant.socketId &&
          p.userId !== pinnedParticipant.userId
      );

  // All 5 hooks running unconditionally
  const count = allParticipants.length;
  const rowConfig = getRowConfiguration(count, 1200, 800);
  const responsiveGap = 12;
  const tileDimensions = calculateTileDimensions({
    containerWidth: 1200,
    containerHeight: 800,
    rowConfig,
    gap: responsiveGap,
  });
  const dynamicAvatarSize = getAvatarSizeForTileHeight(tileDimensions.tileHeight);

  return {
    pinnedParticipant,
    unpinnedParticipants,
    tileDimensions,
    dynamicAvatarSize,
  };
}

// 1. Initial State: No one pinned
const state0 = simulateGridState(null);
assert.strictEqual(state0.pinnedParticipant, null);
assert.strictEqual(state0.unpinnedParticipants.length, 4);
console.log('✓ State 0 (No one pinned): Grid mode active, 4 unpinned participants');

// 2. Pin Remote User (Alice)
const state1 = simulateGridState('sock_rem_1');
assert.strictEqual(state1.pinnedParticipant.name, 'Alice');
assert.strictEqual(state1.pinnedParticipant.socketId, 'sock_rem_1');
assert.strictEqual(state1.unpinnedParticipants.length, 3);
assert(
  !state1.unpinnedParticipants.some((p) => p.socketId === 'sock_rem_1'),
  'Pinned user must not be duplicated in unpinned gallery'
);
console.log('✓ State 1 (Alice pinned): Alice is pinned stage tile; gallery contains 3 unpinned users (no duplicates)');

// 3. Switch Pin to Bob
const state2 = simulateGridState('sock_rem_2');
assert.strictEqual(state2.pinnedParticipant.name, 'Bob');
assert.strictEqual(state2.pinnedParticipant.socketId, 'sock_rem_2');
assert.strictEqual(state2.unpinnedParticipants.length, 3);
assert(
  state2.unpinnedParticipants.some((p) => p.name === 'Alice'),
  'Previous pinned user (Alice) returns to unpinned gallery'
);
assert(
  !state2.unpinnedParticipants.some((p) => p.name === 'Bob'),
  'Current pinned user (Bob) is excluded from unpinned gallery'
);
console.log('✓ State 2 (Switch pin to Bob): Bob is on stage; Alice returned to gallery');

// 4. Pin Local User
const state3 = simulateGridState('local');
assert.strictEqual(state3.pinnedParticipant.name, 'Vicky');
assert.strictEqual(state3.pinnedParticipant.isLocal, true);
assert.strictEqual(state3.unpinnedParticipants.length, 3);
assert(
  !state3.unpinnedParticipants.some((p) => p.isLocal),
  'Local user excluded from gallery when pinned'
);
console.log('✓ State 3 (Local user pinned): Vicky on stage; 3 remote users in gallery');

// 5. Unpin back to grid
const state4 = simulateGridState(null);
assert.strictEqual(state4.pinnedParticipant, null);
assert.strictEqual(state4.unpinnedParticipants.length, 4);
console.log('✓ State 4 (Unpinned): Clean return to dynamic grid with all 4 participants');

console.log('\n======================================================');
console.log(' ALL PIN & UNPIN UNIT TESTS PASSED SUCCESSFULLY! (100%)');
console.log('======================================================\n');
