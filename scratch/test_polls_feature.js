import { io } from 'socket.io-client';
import axios from 'axios';

const SERVER_URL = 'http://localhost:5000';
const MEETING_ID = `test_meet_${Date.now()}`;

async function runTests() {
  console.log('=== Starting Live Polls End-to-End Automated Test Suite ===');
  console.log(`Meeting ID: ${MEETING_ID}\n`);

  let passed = 0;
  let failed = 0;

  function assert(condition, testName) {
    if (condition) {
      console.log(`✅ [PASS] ${testName}`);
      passed++;
    } else {
      console.error(`❌ [FAIL] ${testName}`);
      failed++;
    }
  }

  // 1. Connect two socket clients: Host and Participant
  console.log('--- Step 1: Connecting Host and Participant Sockets ---');
  const hostSocket = io(SERVER_URL, { transports: ['websocket'] });
  const participantSocket = io(SERVER_URL, { transports: ['websocket'] });

  await Promise.all([
    new Promise((resolve) => hostSocket.on('connect', resolve)),
    new Promise((resolve) => participantSocket.on('connect', resolve)),
  ]);

  assert(hostSocket.connected && participantSocket.connected, 'Host and Participant connected to Socket.IO server');

  // Join meeting room
  await new Promise((resolve) => {
    hostSocket.emit(
      'join-room',
      {
        meetingId: MEETING_ID,
        user: { userId: 'host_user_1', name: 'Meeting Host', email: 'host@vilo.io' },
        isHost: true,
      },
      resolve
    );
  });

  await new Promise((resolve) => {
    participantSocket.emit(
      'join-room',
      {
        meetingId: MEETING_ID,
        user: { userId: 'participant_user_2', name: 'John Attendee', email: 'john@vilo.io' },
        isHost: false,
      },
      resolve
    );
  });

  // 2. Test Poll Creation via REST
  console.log('\n--- Step 2: REST Poll Creation ---');
  const createRes = await axios.post(`${SERVER_URL}/api/polls/${MEETING_ID}`, {
    question: 'What is your preferred deployment strategy?',
    options: ['Continuous Deployment', 'Canary Releases', 'Blue-Green Deployment', 'Manual Releases'],
    type: 'single',
    isAnonymous: false,
    showResultsLive: true,
    allowChangeVote: false,
    userId: 'host_user_1',
    userName: 'Meeting Host',
  });

  const poll1 = createRes.data?.data?.poll;
  assert(createRes.data.success === true, 'REST Poll creation successful');
  assert(poll1?.options?.length === 4, 'Poll options created correctly (4 options)');
  assert(poll1?.status === 'active', 'Poll status defaults to active');
  assert(poll1?.type === 'single', 'Poll type is single-choice');

  // 3. Test Participant Voting via Socket
  console.log('\n--- Step 3: Real-Time Voting via Socket ---');
  const optToVote = poll1.options[0].id; // Vote for "Continuous Deployment"

  const votePromise = new Promise((resolve) => {
    hostSocket.once('poll:updated', (data) => {
      resolve(data);
    });
  });

  const voteResult = await new Promise((resolve) => {
    participantSocket.emit(
      'poll:vote',
      {
        meetingId: MEETING_ID,
        pollId: poll1.pollId,
        optionIds: [optToVote],
      },
      resolve
    );
  });

  const broadcastedUpdate = await votePromise;

  assert(voteResult?.success === true, 'Participant vote submitted successfully');
  assert(broadcastedUpdate?.pollId === poll1.pollId, 'poll:updated broadcasted to Host socket in real time');
  assert(broadcastedUpdate?.totalVoters === 1, 'Total voters correctly incremented to 1');

  const votedOption = broadcastedUpdate.options.find((o) => o.id === optToVote);
  assert(votedOption?.voteCount === 1, 'Option vote count incremented to 1');
  assert(votedOption?.percentage === 100, 'Option percentage calculated to 100%');

  // 4. Test Duplicate Vote Prevention
  console.log('\n--- Step 4: Duplicate Vote Prevention ---');
  const duplicateVoteResult = await new Promise((resolve) => {
    participantSocket.emit(
      'poll:vote',
      {
        meetingId: MEETING_ID,
        pollId: poll1.pollId,
        optionIds: [poll1.options[1].id],
      },
      resolve
    );
  });

  assert(
    duplicateVoteResult?.error && duplicateVoteResult.error.includes('already voted'),
    'Server successfully blocked duplicate vote when allowChangeVote is false'
  );

  // 5. Test Multiple Choice Poll & Vote Changing
  console.log('\n--- Step 5: Multiple Choice Poll with Vote Changes Allowed ---');
  const multiPollCreate = await new Promise((resolve) => {
    hostSocket.emit(
      'poll:create',
      {
        meetingId: MEETING_ID,
        question: 'Which frontend libraries do you recommend?',
        options: ['React', 'Vue', 'Svelte', 'TailwindCSS'],
        type: 'multiple',
        isAnonymous: true,
        showResultsLive: true,
        allowChangeVote: true,
      },
      resolve
    );
  });

  const poll2 = multiPollCreate?.poll;
  assert(poll2?.type === 'multiple', 'Multiple choice poll created via socket');
  assert(poll2?.allowChangeVote === true, 'allowChangeVote set to true');
  assert(poll2?.isAnonymous === true, 'isAnonymous set to true');

  // Participant votes for 2 options: React & TailwindCSS
  const initialVote = await new Promise((resolve) => {
    participantSocket.emit(
      'poll:vote',
      {
        meetingId: MEETING_ID,
        pollId: poll2.pollId,
        optionIds: [poll2.options[0].id, poll2.options[3].id],
      },
      resolve
    );
  });
  assert(initialVote?.success === true, 'Multiple choice vote submitted with 2 options');

  // Participant changes vote to Vue
  const changeVote = await new Promise((resolve) => {
    participantSocket.emit(
      'poll:vote',
      {
        meetingId: MEETING_ID,
        pollId: poll2.pollId,
        optionIds: [poll2.options[1].id],
      },
      resolve
    );
  });
  assert(changeVote?.success === true, 'Vote change accepted successfully because allowChangeVote is true');

  // 6. Test Poll Closing
  console.log('\n--- Step 6: Host Closing a Poll & Disabling Voting ---');
  const closeResult = await new Promise((resolve) => {
    hostSocket.emit(
      'poll:close',
      {
        meetingId: MEETING_ID,
        pollId: poll1.pollId,
      },
      resolve
    );
  });

  assert(closeResult?.poll?.status === 'closed', 'Host successfully closed poll1');

  // Attempt to vote on closed poll
  const voteOnClosed = await new Promise((resolve) => {
    participantSocket.emit(
      'poll:vote',
      {
        meetingId: MEETING_ID,
        pollId: poll1.pollId,
        optionIds: [poll1.options[0].id],
      },
      resolve
    );
  });
  assert(
    voteOnClosed?.error && voteOnClosed.error.includes('closed'),
    'Voting correctly rejected after poll is closed'
  );

  // 7. Test Late Joiner Poll Synchronization
  console.log('\n--- Step 7: Late Joiner Synchronization ---');
  const lateSocket = io(SERVER_URL, { transports: ['websocket'] });
  await new Promise((resolve) => lateSocket.on('connect', resolve));

  const lateSyncPromise = new Promise((resolve) => {
    lateSocket.once('poll:list', (data) => {
      resolve(data);
    });
  });

  await new Promise((resolve) => {
    lateSocket.emit(
      'join-room',
      {
        meetingId: MEETING_ID,
        user: { userId: 'late_user_3', name: 'Late Joiner', email: 'late@vilo.io' },
        isHost: false,
      },
      resolve
    );
  });

  const syncedPollsData = await lateSyncPromise;
  assert(
    Array.isArray(syncedPollsData?.polls) && syncedPollsData.polls.length >= 2,
    `Late joiner received ${syncedPollsData?.polls?.length} current polls upon admission`
  );

  // Cleanup sockets
  hostSocket.disconnect();
  participantSocket.disconnect();
  lateSocket.disconnect();

  console.log('\n=======================================================');
  console.log(`Results: ${passed} Passed, ${failed} Failed`);
  console.log('=======================================================');

  if (failed > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

runTests().catch((err) => {
  console.error('Test execution failed:', err);
  process.exit(1);
});
