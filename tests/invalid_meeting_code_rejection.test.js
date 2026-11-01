import test, { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  getMeetingByIdOrCode,
  validateMeetingJoinEligibility,
  createInstantMeeting,
} from '../backend/src/services/meetingService.js';
import { inMemoryMeetings } from '../backend/src/models/Meeting.js';
import { inMemoryUsers } from '../backend/src/models/User.js';

describe('Vilo Meeting Platform — Invalid Code Rejection & Strict Join Verification', () => {
  const testHost = {
    firebaseUid: 'test_host_uid_999',
    email: 'host@vilo.test',
    name: 'Host User',
  };

  const testUser = {
    firebaseUid: 'test_attendee_uid_888',
    email: 'attendee@vilo.test',
    name: 'Attendee User',
  };

  beforeEach(() => {
    inMemoryMeetings.length = 0;
    inMemoryUsers.clear();
  });

  describe('1. Random / Non-Existent 6-Digit Codes Must Be Strictly Rejected', () => {
    it('returns null from getMeetingByIdOrCode for random 6-digit codes', async () => {
      const nonExistentCodes = ['583921', '999999', '123456', '000000', '749201'];
      for (const code of nonExistentCodes) {
        const result = await getMeetingByIdOrCode(code);
        assert.strictEqual(result, null, `Expected code ${code} to return null, got an ad-hoc room`);
      }
    });

    it('returns null for arbitrary strings and slugs that do not match any meeting', async () => {
      const invalidSlugs = ['random-room-123', 'fakeMeetingSlug', 'abc-def-ghi', 'xyz999'];
      for (const slug of invalidSlugs) {
        const result = await getMeetingByIdOrCode(slug);
        assert.strictEqual(result, null, `Expected slug ${slug} to return null`);
      }
    });

    it('validateMeetingJoinEligibility returns allowed=false and status=not_found for non-existent codes', async () => {
      const eligibility = await validateMeetingJoinEligibility('583921', testUser);
      assert.strictEqual(eligibility.allowed, false);
      assert.strictEqual(eligibility.status, 'not_found');
      assert.match(eligibility.message, /not found/i);
    });

    it('validateMeetingJoinEligibility returns allowed=false for random arbitrary code', async () => {
      const eligibility = await validateMeetingJoinEligibility('999999', testUser);
      assert.strictEqual(eligibility.allowed, false);
      assert.strictEqual(eligibility.status, 'not_found');
    });
  });

  describe('2. Valid Meetings Can Be Joined With Their Correct Code', () => {
    it('allows joining when a valid instant meeting exists', async () => {
      const meeting = await createInstantMeeting(testHost, {
        title: 'Team Standup',
        meetingType: 'instant',
      });

      assert.ok(meeting, 'Meeting should be created');
      const meetingCode = meeting.meetingCode;
      assert.ok(meetingCode, 'Meeting should have a code');

      // Check lookup with exact code
      const found = await getMeetingByIdOrCode(meetingCode);
      assert.ok(found, 'Should find existing meeting by its 6-digit code');
      assert.strictEqual(found.title, 'Team Standup');

      // Check eligibility
      const eligibility = await validateMeetingJoinEligibility(meetingCode, testUser);
      assert.strictEqual(eligibility.allowed, true);
    });

    it('rejects joining if meeting is cancelled or completed', async () => {
      const meeting = await createInstantMeeting(testHost, {
        title: 'Ended Standup',
        meetingType: 'instant',
      });

      meeting.status = 'cancelled';
      const cancelledEligibility = await validateMeetingJoinEligibility(meeting.meetingCode, testUser);
      assert.strictEqual(cancelledEligibility.allowed, false);
      assert.strictEqual(cancelledEligibility.status, 'cancelled');

      meeting.status = 'completed';
      const completedEligibility = await validateMeetingJoinEligibility(meeting.meetingCode, testUser);
      assert.strictEqual(completedEligibility.allowed, false);
      assert.strictEqual(completedEligibility.status, 'completed');
    });
  });
});
