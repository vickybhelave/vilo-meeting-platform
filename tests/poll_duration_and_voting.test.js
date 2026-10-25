import test, { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

import {
  createPoll,
  castVote,
  updatePollStatus,
  checkAndExpirePolls,
  getPollsForMeeting,
  formatPollForClient,
} from '../backend/src/services/pollService.js';
import { inMemoryPolls } from '../backend/src/models/Poll.js';

describe('Vilo Meeting Platform — Poll Auto-Closing Fix & Poll Duration Controls', () => {
  const meetingId = 'meet_test_polls_100';
  const creatorUser = {
    userId: 'user_host_1',
    name: 'Alice Host',
    email: 'alice@vilo.com',
    role: 'HOST',
  };
  const participantA = {
    userId: 'user_participant_a',
    name: 'Bob Participant',
    email: 'bob@example.com',
    role: 'PARTICIPANT',
  };
  const participantB = {
    userId: 'user_participant_b',
    name: 'Charlie Participant',
    email: 'charlie@example.com',
    role: 'PARTICIPANT',
  };
  const participantC = {
    userId: 'user_participant_c',
    name: 'Diana Participant',
    email: 'diana@example.com',
    role: 'PARTICIPANT',
  };
  const unauthorizedUser = {
    userId: 'user_unauthorized_attacker',
    name: 'Mallory Hacker',
    email: 'mallory@example.com',
    role: 'PARTICIPANT',
  };

  beforeEach(() => {
    inMemoryPolls.length = 0;
  });

  describe('Case 1 & Case 3: Participant A votes; poll remains open and broadcast does not close poll for others', () => {
    it('keeps poll active after Participant A votes, updates counts, and sanitizes broadcast so others are not marked as voted', async () => {
      // 1. Host creates a manual poll
      const poll = await createPoll({
        meetingId,
        question: 'Which frontend framework do you prefer?',
        options: ['React', 'Vue', 'Svelte'],
        type: 'single',
        closingMode: 'manual',
        status: 'active',
        createdBy: creatorUser,
      });

      assert.strictEqual(poll.status, 'active', 'Poll should be created as active');
      assert.strictEqual(poll.closingMode, 'manual', 'Closing mode should be manual');
      assert.strictEqual(poll.expiresAt, null, 'Manual poll should not have expiresAt');

      // 2. Participant A votes for option 0 (React)
      const option0Id = poll.options[0].id;
      const voteResult = await castVote({
        pollId: poll.pollId,
        voterId: participantA.userId,
        voterName: participantA.name,
        voterEmail: participantA.email,
        optionIds: [option0Id],
      });

      // Assert poll remains ACTIVE
      assert.strictEqual(voteResult.poll.status, 'active', 'Broadcast poll status MUST remain active');
      assert.strictEqual(voteResult.voterPoll.status, 'active', 'Voter poll status MUST remain active');

      // Assert broadcast poll has NO voter-specific leak (currentUserId = null)
      assert.strictEqual(voteResult.poll.hasVoted, false, 'Broadcast poll hasVoted MUST be false for room broadcast');
      assert.strictEqual(voteResult.poll.userVote, null, 'Broadcast poll userVote MUST be null for room broadcast');

      // Assert voter-specific poll confirms voter A's vote
      assert.strictEqual(voteResult.voterPoll.hasVoted, true, 'Voter poll hasVoted MUST be true for voter A');
      assert.deepStrictEqual(voteResult.voterPoll.userVote.optionIds, [option0Id], 'Voter A option IDs must match');

      // Assert vote counts updated in real time
      assert.strictEqual(voteResult.poll.totalVoters, 1, 'Total voters must be 1');
      assert.strictEqual(voteResult.poll.options[0].voteCount, 1, 'Option 0 count must be 1');
      assert.strictEqual(voteResult.poll.options[0].percentage, 100, 'Option 0 percentage must be 100');
    });
  });

  describe('Case 2 & Case 3: Participants B, C, and others can still vote; counts update in real time', () => {
    it('allows consecutive participants to submit votes while poll is open', async () => {
      const poll = await createPoll({
        meetingId,
        question: 'Preferred meeting cadence?',
        options: ['Daily', 'Weekly', 'Bi-weekly'],
        type: 'single',
        closingMode: 'manual',
        status: 'active',
        createdBy: creatorUser,
      });

      const opt0 = poll.options[0].id;
      const opt1 = poll.options[1].id;

      // Participant A votes Daily
      await castVote({
        pollId: poll.pollId,
        voterId: participantA.userId,
        voterName: participantA.name,
        optionIds: [opt0],
      });

      // Participant B votes Weekly
      const resB = await castVote({
        pollId: poll.pollId,
        voterId: participantB.userId,
        voterName: participantB.name,
        optionIds: [opt1],
      });

      assert.strictEqual(resB.poll.status, 'active', 'Poll remains active after B votes');
      assert.strictEqual(resB.poll.totalVoters, 2, 'Total voters is now 2');
      assert.strictEqual(resB.poll.options[0].voteCount, 1, 'Daily has 1 vote');
      assert.strictEqual(resB.poll.options[1].voteCount, 1, 'Weekly has 1 vote');

      // Participant C also votes Weekly
      const resC = await castVote({
        pollId: poll.pollId,
        voterId: participantC.userId,
        voterName: participantC.name,
        optionIds: [opt1],
      });

      assert.strictEqual(resC.poll.status, 'active', 'Poll remains active after C votes');
      assert.strictEqual(resC.poll.totalVoters, 3, 'Total voters is now 3');
      assert.strictEqual(resC.poll.options[0].voteCount, 1, 'Daily has 1 vote (33%)');
      assert.strictEqual(resC.poll.options[1].voteCount, 2, 'Weekly has 2 votes (67%)');
    });

    it('prevents double voting if allowChangeVote is false', async () => {
      const poll = await createPoll({
        meetingId,
        question: 'Single vote poll',
        options: ['Option 1', 'Option 2'],
        status: 'active',
        allowChangeVote: false,
        createdBy: creatorUser,
      });

      const opt0 = poll.options[0].id;
      await castVote({
        pollId: poll.pollId,
        voterId: participantA.userId,
        optionIds: [opt0],
      });

      // Second vote from Participant A should be rejected
      await assert.rejects(
        async () => {
          await castVote({
            pollId: poll.pollId,
            voterId: participantA.userId,
            optionIds: [poll.options[1].id],
          });
        },
        /You have already voted in this poll/,
        'Should reject duplicate vote'
      );
    });
  });

  describe('Case 4: The poll creator closes the poll manually; voting stops for everyone', () => {
    it('allows poll creator to close poll manually and rejects any subsequent votes', async () => {
      const poll = await createPoll({
        meetingId,
        question: 'Manual close test',
        options: ['Yes', 'No'],
        closingMode: 'manual',
        status: 'active',
        createdBy: creatorUser,
      });

      // Creator closes the poll
      const closedPoll = await updatePollStatus({
        meetingId,
        pollId: poll.pollId,
        status: 'closed',
        actorId: creatorUser.userId,
        actorData: creatorUser,
      });

      assert.strictEqual(closedPoll.status, 'closed', 'Poll status must be closed');
      assert.ok(closedPoll.closedAt, 'closedAt must be populated');
      assert.strictEqual(closedPoll.closedBy?.userId, creatorUser.userId, 'closedBy userId matches creator');

      // Participant A attempts to vote after poll is closed
      await assert.rejects(
        async () => {
          await castVote({
            pollId: poll.pollId,
            voterId: participantA.userId,
            optionIds: [poll.options[0].id],
          });
        },
        /no longer accepting votes/i,
        'Subsequent votes must be rejected once poll is closed'
      );
    });
  });

  describe('Case 5: A poll with a 5-minute duration remains open until its deadline', () => {
    it('configures expiresAt 5 minutes in the future and accepts votes while deadline has not expired', async () => {
      const startTime = Date.now();
      const poll = await createPoll({
        meetingId,
        question: '5-minute duration poll',
        options: ['Choice A', 'Choice B'],
        closingMode: 'duration',
        durationMinutes: 5,
        status: 'active',
        createdBy: creatorUser,
      });

      assert.strictEqual(poll.closingMode, 'duration');
      assert.strictEqual(poll.durationMinutes, 5);
      assert.ok(poll.expiresAt instanceof Date, 'expiresAt must be a Date');

      const expectedExpiryMin = startTime + 4.9 * 60 * 1000;
      const expectedExpiryMax = startTime + 5.1 * 60 * 1000;
      assert.ok(
        poll.expiresAt.getTime() >= expectedExpiryMin && poll.expiresAt.getTime() <= expectedExpiryMax,
        'expiresAt must be approximately 5 minutes from now'
      );

      // Remaining seconds should be between 290 and 300
      assert.ok(poll.remainingSeconds > 280 && poll.remainingSeconds <= 300);
      assert.strictEqual(poll.isExpired, false);
      assert.strictEqual(poll.status, 'active');

      // Voting succeeds within the 5-minute duration
      const res = await castVote({
        pollId: poll.pollId,
        voterId: participantA.userId,
        optionIds: [poll.options[0].id],
      });

      assert.strictEqual(res.poll.status, 'active');
      assert.strictEqual(res.poll.totalVoters, 1);
    });
  });

  describe('Case 6: When the deadline expires, the poll closes automatically', () => {
    it('auto-closes expired polls during checkAndExpirePolls and rejects votes', async () => {
      // Create a poll that was scheduled to expire 10 seconds ago
      const pastExpiry = new Date(Date.now() - 10000);
      const poll = await createPoll({
        meetingId,
        question: 'Expired poll test',
        options: ['Past 1', 'Past 2'],
        closingMode: 'duration',
        durationMinutes: 1,
        status: 'active',
        createdBy: creatorUser,
      });

      // Manually set expiresAt to the past to simulate expiration
      const stored = inMemoryPolls.find((p) => p.pollId === poll.pollId);
      stored.expiresAt = pastExpiry;

      // 1. checkAndExpirePolls should detect and close it
      const expiredList = await checkAndExpirePolls(meetingId);
      assert.strictEqual(expiredList.length, 1, 'Should find 1 expired poll');
      assert.strictEqual(expiredList[0].pollId, poll.pollId);
      assert.strictEqual(expiredList[0].status, 'closed');
      assert.strictEqual(expiredList[0].closedBy?.name, 'System (Timer Expired)');

      // 2. Voting on expired poll directly must fail with duration expired message
      await assert.rejects(
        async () => {
          await castVote({
            pollId: poll.pollId,
            voterId: participantB.userId,
            optionIds: [poll.options[0].id],
          });
        },
        /no longer accepting votes|duration has expired/i
      );
    });

    it('formatPollForClient computes remainingSeconds: 0 and isExpired: true when expired', async () => {
      const pollDoc = {
        pollId: 'poll_exp_calc',
        meetingId,
        question: 'Calc test',
        options: [{ id: 'opt_1', text: '1' }, { id: 'opt_2', text: '2' }],
        closingMode: 'duration',
        durationMinutes: 2,
        expiresAt: new Date(Date.now() - 5000), // 5 seconds ago
        status: 'active',
        votes: [],
      };

      const formatted = formatPollForClient(pollDoc, participantA.userId, false);
      assert.strictEqual(formatted.remainingSeconds, 0);
      assert.strictEqual(formatted.isExpired, true);
      assert.strictEqual(formatted.status, 'closed', 'Should format status as closed when expiresAt is passed');
    });
  });

  describe('Case 7: Unauthorized users cannot close or modify the poll', () => {
    it('blocks participant from closing a poll created by host', async () => {
      const poll = await createPoll({
        meetingId,
        question: 'Authorization test',
        options: ['A', 'B'],
        closingMode: 'manual',
        status: 'active',
        createdBy: creatorUser,
      });

      // Participant attempting to close poll
      await assert.rejects(
        async () => {
          await updatePollStatus({
            meetingId,
            pollId: poll.pollId,
            status: 'closed',
            actorId: unauthorizedUser.userId,
            actorData: unauthorizedUser,
          });
        },
        /Only the poll creator or an authorized meeting host can close or launch this poll/,
        'Should reject unauthorized attempt to close poll'
      );

      // Verify poll is still active in memory
      const freshPoll = inMemoryPolls.find((p) => p.pollId === poll.pollId);
      assert.strictEqual(freshPoll.status, 'active', 'Poll status must remain active');
    });
  });

  describe('Case 8: Refreshing or reconnecting does not reopen a closed poll or close an open poll unexpectedly', () => {
    it('returns exact persisted state on getPollsForMeeting for both voters and non-voters', async () => {
      // 1. Create one open manual poll, one open duration poll, and one closed poll
      const manualPoll = await createPoll({
        meetingId,
        question: 'Manual open poll',
        options: ['Alpha', 'Beta'],
        closingMode: 'manual',
        status: 'active',
        createdBy: creatorUser,
      });

      const durationPoll = await createPoll({
        meetingId,
        question: 'Duration open poll (10 min)',
        options: ['Gamma', 'Delta'],
        closingMode: 'duration',
        durationMinutes: 10,
        status: 'active',
        createdBy: creatorUser,
      });

      const closedPoll = await createPoll({
        meetingId,
        question: 'Already closed poll',
        options: ['Epsilon', 'Zeta'],
        closingMode: 'manual',
        status: 'active',
        createdBy: creatorUser,
      });

      await updatePollStatus({
        meetingId,
        pollId: closedPoll.pollId,
        status: 'closed',
        actorId: creatorUser.userId,
        actorData: creatorUser,
      });

      // Participant A votes in manualPoll
      await castVote({
        pollId: manualPoll.pollId,
        voterId: participantA.userId,
        optionIds: [manualPoll.options[0].id],
      });

      // 2. Participant A reconnects / refreshes and fetches polls
      const pollsForA = await getPollsForMeeting(meetingId, participantA.userId, false);
      const pollA_manual = pollsForA.find((p) => p.pollId === manualPoll.pollId);
      const pollA_duration = pollsForA.find((p) => p.pollId === durationPoll.pollId);
      const pollA_closed = pollsForA.find((p) => p.pollId === closedPoll.pollId);

      assert.strictEqual(pollA_manual.status, 'active');
      assert.strictEqual(pollA_manual.hasVoted, true, 'Participant A hasVoted is true');
      assert.deepStrictEqual(pollA_manual.userVote.optionIds, [manualPoll.options[0].id]);

      assert.strictEqual(pollA_duration.status, 'active');
      assert.strictEqual(pollA_duration.hasVoted, false, 'Participant A has not voted in duration poll');
      assert.ok(pollA_duration.remainingSeconds > 500);

      assert.strictEqual(pollA_closed.status, 'closed');

      // 3. Participant B (who hasn't voted yet) reconnects / refreshes
      const pollsForB = await getPollsForMeeting(meetingId, participantB.userId, false);
      const pollB_manual = pollsForB.find((p) => p.pollId === manualPoll.pollId);
      const pollB_duration = pollsForB.find((p) => p.pollId === durationPoll.pollId);
      const pollB_closed = pollsForB.find((p) => p.pollId === closedPoll.pollId);

      assert.strictEqual(pollB_manual.status, 'active', 'Poll remains open for Participant B');
      assert.strictEqual(pollB_manual.hasVoted, false, 'Participant B has NOT voted');
      assert.strictEqual(pollB_manual.userVote, null);
      assert.strictEqual(pollB_manual.options[0].voteCount, 1, 'Participant B sees live vote count (1 vote for Alpha)');

      assert.strictEqual(pollB_duration.status, 'active');
      assert.strictEqual(pollB_duration.hasVoted, false);

      assert.strictEqual(pollB_closed.status, 'closed', 'Closed poll stays closed across refresh');
    });
  });
});
