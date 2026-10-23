import assert from 'assert';
import {
  formatDuration,
  calculateMeetingDurationMinutes,
  getMeetingAttendees,
  parseAnalyticsDateRange,
  getAnalyticsOverview,
  getTimeSeriesAnalytics,
  getPollAnalyticsData,
  getMeetingAnalyticsTable,
  getMeetingDetailedAnalytics,
} from '../backend/src/services/analyticsService.js';
import { inMemoryMeetings } from '../backend/src/models/Meeting.js';
import { inMemoryPolls } from '../backend/src/models/Poll.js';

console.log('🧪 Starting Meeting Analytics Test Suite...\n');

let testsPassed = 0;
let testsFailed = 0;

function runTest(name, fn) {
  try {
    fn();
    console.log(`✅ PASS: ${name}`);
    testsPassed++;
  } catch (err) {
    console.error(`❌ FAIL: ${name}`);
    console.error(`   Error: ${err.message}`);
    testsFailed++;
  }
}

async function runAsyncTest(name, fn) {
  try {
    await fn();
    console.log(`✅ PASS: ${name}`);
    testsPassed++;
  } catch (err) {
    console.error(`❌ FAIL: ${name}`);
    console.error(`   Error: ${err.message}`);
    testsFailed++;
  }
}

// ==========================================
// TEST 1: Duration Formatting & Calculations
// ==========================================
runTest('formatDuration: should format 0, minutes, hours, and compound hours+minutes', () => {
  assert.strictEqual(formatDuration(0), '0 mins');
  assert.strictEqual(formatDuration(45), '45 mins');
  assert.strictEqual(formatDuration(60), '1 hr');
  assert.strictEqual(formatDuration(120), '2 hrs');
  assert.strictEqual(formatDuration(135), '2 hrs 15 mins');
  assert.strictEqual(formatDuration(61), '1 hr 1 min');
});

runTest('calculateMeetingDurationMinutes: should exclude cancelled meetings', () => {
  const cancelledMeeting = {
    status: 'cancelled',
    startTime: new Date('2026-10-01T10:00:00Z'),
    endTime: new Date('2026-10-01T11:00:00Z'),
    durationMinutes: 60,
  };
  const duration = calculateMeetingDurationMinutes(cancelledMeeting);
  assert.strictEqual(duration, 0, 'Cancelled meeting duration must be 0');
});

runTest('calculateMeetingDurationMinutes: completed meetings with timestamps', () => {
  const completedMeeting = {
    status: 'completed',
    startTime: new Date('2026-10-01T10:00:00Z'),
    endTime: new Date('2026-10-01T10:45:00Z'),
  };
  const duration = calculateMeetingDurationMinutes(completedMeeting);
  assert.strictEqual(duration, 45, 'Completed meeting duration should be 45 minutes');
});

runTest('calculateMeetingDurationMinutes: ongoing meetings without double-counting', () => {
  const now = new Date();
  const thirtyMinsAgo = new Date(now.getTime() - 30 * 60000);
  const ongoingMeeting = {
    status: 'ongoing',
    startTime: thirtyMinsAgo,
  };
  const duration = calculateMeetingDurationMinutes(ongoingMeeting, now);
  assert.ok(duration >= 29 && duration <= 31, `Ongoing duration should be approx 30 mins, got ${duration}`);
});

runTest('calculateMeetingDurationMinutes: upcoming meetings must have 0 held duration', () => {
  const upcomingMeeting = {
    status: 'upcoming',
    scheduledDate: new Date('2026-10-25T10:00:00Z'),
    durationMinutes: 60,
  };
  const duration = calculateMeetingDurationMinutes(upcomingMeeting);
  assert.strictEqual(duration, 0, 'Upcoming meetings must have 0 actual minutes held');
});

// ==========================================
// TEST 2: Reconnecting Participant Deduplication
// ==========================================
runTest('getMeetingAttendees: deduplicate multiple reconnects for same user', () => {
  const meetingWithReconnects = {
    status: 'completed',
    startTime: new Date('2026-10-01T10:00:00Z'),
    endTime: new Date('2026-10-01T11:00:00Z'),
    participants: [
      { userId: 'user-1', name: 'Alice', email: 'alice@vilo.test', status: 'connected', sessionId: 'sess-1', joinedAt: new Date('2026-10-01T10:00:00Z') },
      { userId: 'user-1', name: 'Alice', email: 'alice@vilo.test', status: 'disconnected', sessionId: 'sess-2', joinedAt: new Date('2026-10-01T10:15:00Z') },
      { userId: 'user-1', name: 'Alice', email: 'alice@vilo.test', status: 'connected', sessionId: 'sess-3', joinedAt: new Date('2026-10-01T10:20:00Z') },
      { userId: 'user-2', name: 'Bob', email: 'bob@vilo.test', status: 'connected', sessionId: 'sess-4', joinedAt: new Date('2026-10-01T10:05:00Z') },
      { userId: 'user-3', name: 'Charlie', email: 'charlie@vilo.test', status: 'pending' }, // not attended
    ],
  };

  const attendees = getMeetingAttendees(meetingWithReconnects);
  assert.strictEqual(attendees.length, 2, 'Should only count Alice and Bob as distinct attendees');
  const userIds = attendees.map((a) => a.userId);
  assert.ok(userIds.includes('user-1'));
  assert.ok(userIds.includes('user-2'));
  assert.ok(!userIds.includes('user-3'));
});

// ==========================================
// TEST 3: Date Range Parsing & Previous Period
// ==========================================
runTest('parseAnalyticsDateRange: presets and previous equivalent period', () => {
  const range7d = parseAnalyticsDateRange(null, null, '7d');
  assert.strictEqual(range7d.durationDays, 7);
  assert.ok(range7d.startDate < range7d.endDate);
  assert.strictEqual(range7d.prevEndDate.getTime(), range7d.startDate.getTime());

  const range30d = parseAnalyticsDateRange(null, null, '30d');
  assert.strictEqual(range30d.durationDays, 30);

  const customRange = parseAnalyticsDateRange('2026-09-01', '2026-09-15', 'custom');
  assert.strictEqual(customRange.durationDays, 15);
});

// ==========================================
// TEST 4: Full Overview Calculation & Sample Dataset
// ==========================================
await runAsyncTest('getAnalyticsOverview: complete calculations with known sample records', async () => {
  // Clear inMemory store for controlled testing
  inMemoryMeetings.length = 0;
  inMemoryPolls.length = 0;

  const testUserId = 'test-host-1';
  const now = new Date();

  // Meeting 1: Completed, 60 mins, 3 attendees
  const meeting1 = {
    meetingId: 'meet-001',
    meetingCode: 'code-001',
    title: 'Product Sprint Planning',
    hostId: testUserId,
    hostName: 'Vicky Host',
    hostEmail: 'vicky@vilo.test',
    status: 'completed',
    scheduledDate: new Date(now.getTime() - 2 * 24 * 3600 * 1000), // 2 days ago
    startTime: new Date(now.getTime() - 2 * 24 * 3600 * 1000),
    endTime: new Date(now.getTime() - 2 * 24 * 3600 * 1000 + 60 * 60000), // +60 mins
    durationMinutes: 60,
    participants: [
      { userId: testUserId, name: 'Vicky Host', email: 'vicky@vilo.test', role: 'host', status: 'connected' },
      { userId: 'user-2', name: 'Bob', email: 'bob@vilo.test', status: 'connected' },
      { userId: 'user-3', name: 'Charlie', email: 'charlie@vilo.test', status: 'connected' },
    ],
  };

  // Meeting 2: Completed, 30 mins, 2 attendees
  const meeting2 = {
    meetingId: 'meet-002',
    meetingCode: 'code-002',
    title: 'Daily Standup Sync',
    hostId: testUserId,
    hostName: 'Vicky Host',
    hostEmail: 'vicky@vilo.test',
    status: 'completed',
    scheduledDate: new Date(now.getTime() - 1 * 24 * 3600 * 1000), // 1 day ago
    startTime: new Date(now.getTime() - 1 * 24 * 3600 * 1000),
    endTime: new Date(now.getTime() - 1 * 24 * 3600 * 1000 + 30 * 60000), // +30 mins
    durationMinutes: 30,
    participants: [
      { userId: testUserId, name: 'Vicky Host', email: 'vicky@vilo.test', role: 'host', status: 'connected' },
      { userId: 'user-2', name: 'Bob', email: 'bob@vilo.test', status: 'connected' },
    ],
  };

  // Meeting 3: Cancelled, should be excluded from hours
  const meeting3 = {
    meetingId: 'meet-003',
    meetingCode: 'code-003',
    title: 'Cancelled 1:1',
    hostId: testUserId,
    hostName: 'Vicky Host',
    hostEmail: 'vicky@vilo.test',
    status: 'cancelled',
    scheduledDate: new Date(now.getTime() - 3 * 24 * 3600 * 1000),
    durationMinutes: 30,
    participants: [{ userId: testUserId, name: 'Vicky Host', status: 'connected' }],
  };

  inMemoryMeetings.push(meeting1, meeting2, meeting3);

  // Poll for Meeting 1
  const poll1 = {
    pollId: 'poll-001',
    meetingId: 'meet-001',
    question: 'Select Release Candidate Date',
    options: [
      { id: 'opt-1', text: 'Friday', voteCount: 2 },
      { id: 'opt-2', text: 'Monday', voteCount: 1 },
    ],
    type: 'single',
    isAnonymous: true,
    status: 'active',
    createdBy: { userId: testUserId, name: 'Vicky Host' },
    votes: [
      { voterId: 'user-2', optionIds: ['opt-1'] },
      { voterId: 'user-3', optionIds: ['opt-1'] },
      { voterId: testUserId, optionIds: ['opt-2'] },
    ],
    totalVoters: 3,
  };

  inMemoryPolls.push(poll1);

  const overview = await getAnalyticsOverview({
    userId: testUserId,
    timeframe: '7d',
    role: 'all',
  });

  const m = overview.metrics;
  assert.strictEqual(m.totalMeetings, 2, 'Total non-cancelled meetings should be 2');
  assert.strictEqual(m.completedMeetingsCount, 2, 'Completed count should be 2');
  assert.strictEqual(m.totalMeetingMinutes, 90, 'Total meeting minutes should be 60 + 30 = 90');
  assert.strictEqual(m.totalMeetingHours, 1.5, 'Total meeting hours should be 1.5');
  assert.strictEqual(m.averageMeetingDurationMinutes, 45, 'Average duration should be (60 + 30) / 2 = 45');
  assert.strictEqual(m.uniqueParticipantsCount, 3, 'Unique participants should be Vicky, Bob, Charlie');
  assert.strictEqual(m.totalPollsCreated, 1, 'Total polls created should be 1');
  assert.strictEqual(m.totalVotesSubmitted, 3, 'Total votes submitted should be 3');
  assert.ok(m.topAttendedMeetings.length > 0, 'Top attended meetings should be returned');
  assert.strictEqual(m.topAttendedMeetings[0].meetingId, 'meet-001', 'Highest attendance should be meet-001 with 3 attendees');
});

// ==========================================
// TEST 5: Poll Analytics & Anonymity Verification
// ==========================================
await runAsyncTest('getPollAnalyticsData: verify options breakdown & strict anonymity', async () => {
  const testUserId = 'test-host-1';
  const pollData = await getPollAnalyticsData({
    userId: testUserId,
    timeframe: '7d',
  });

  assert.strictEqual(pollData.totalPolls, 1);
  assert.strictEqual(pollData.totalVotes, 3);
  assert.strictEqual(pollData.mostParticipatedPolls.length, 1);

  const pollItem = pollData.polls[0];
  assert.strictEqual(pollItem.isAnonymous, true);
  // Options percentages check: 2/3 = 67%, 1/3 = 33%
  assert.strictEqual(pollItem.options[0].voteCount, 2);
  assert.strictEqual(pollItem.options[0].percentage, 67);
  assert.strictEqual(pollItem.options[1].voteCount, 1);
  assert.strictEqual(pollItem.options[1].percentage, 33);
  assert.ok(!pollItem.votes, 'Voter identities must not be exposed for anonymous polls');
});

// ==========================================
// TEST 6: Time-series & Granularity
// ==========================================
await runAsyncTest('getTimeSeriesAnalytics: check current week, monthly and weekday series', async () => {
  const testUserId = 'test-host-1';
  const trends = await getTimeSeriesAnalytics({
    userId: testUserId,
    timeframe: '7d',
  });

  assert.strictEqual(trends.granularity, 'daily');
  assert.ok(Array.isArray(trends.series) && trends.series.length >= 7);
  assert.ok(Array.isArray(trends.currentWeekDaily) && trends.currentWeekDaily.length === 7);
  assert.ok(Array.isArray(trends.monthlyBreakdown) && trends.monthlyBreakdown.length === 12);
  assert.ok(Array.isArray(trends.weekdayDistribution) && trends.weekdayDistribution.length === 7);
});

// ==========================================
// TEST 7: Cross-User Isolation & Security
// ==========================================
await runAsyncTest('cross-user isolation: User B cannot access User A meetings', async () => {
  const userBOverview = await getAnalyticsOverview({
    userId: 'unrelated-user-999',
    userEmail: 'stranger@example.com',
    timeframe: '30d',
  });

  assert.strictEqual(userBOverview.metrics.totalMeetings, 0, 'Unrelated user must see 0 meetings');
  assert.strictEqual(userBOverview.metrics.totalMeetingHours, 0);

  // Test deep-dive security
  let unauthorizedErrorCaught = false;
  try {
    await getMeetingDetailedAnalytics('meet-001', 'unrelated-user-999', 'stranger@example.com');
  } catch (err) {
    if (err.statusCode === 403) {
      unauthorizedErrorCaught = true;
    }
  }
  assert.strictEqual(unauthorizedErrorCaught, true, 'Unauthorized access must throw 403');
});

// ==========================================
// TEST 8: Empty Datasets & Corrupt Timestamps
// ==========================================
await runAsyncTest('safe handling: empty datasets and missing timestamps do not crash', async () => {
  const emptyOverview = await getAnalyticsOverview({
    userId: 'empty-user',
    timeframe: '30d',
  });
  assert.strictEqual(emptyOverview.metrics.totalMeetings, 0);
  assert.strictEqual(emptyOverview.metrics.averageMeetingDurationMinutes, 0);
  assert.strictEqual(emptyOverview.metrics.averageMeetingDurationFormatted, '0 mins');

  const corruptMeeting = {
    status: 'completed',
    startTime: null,
    endTime: null,
    durationMinutes: null,
  };
  const duration = calculateMeetingDurationMinutes(corruptMeeting);
  assert.strictEqual(duration, 0, 'Missing timestamps should safely return 0');
});

console.log(`\n🏁 Test Suite Finished: ${testsPassed} Passed, ${testsFailed} Failed.`);
if (testsFailed > 0) {
  process.exit(1);
} else {
  process.exit(0);
}
