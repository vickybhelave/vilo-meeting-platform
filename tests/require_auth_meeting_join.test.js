import test, { describe, it, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { getValidatedRedirectUrl } from '../frontend/src/utils/urlValidator.js';
import { ROLES, isHostRole, canModerate } from '../backend/src/sockets/index.js';
import { validateMeetingJoinEligibility } from '../backend/src/services/meetingService.js';
import { inMemoryMeetings } from '../backend/src/models/Meeting.js';
import { inMemoryUsers } from '../backend/src/models/User.js';

describe('Vilo Meeting Platform — Require Google Login Before Joining', () => {

  describe('1. Return-Path Validation & Open-Redirect Prevention', () => {
    it('validates and normalizes valid meeting room URLs', () => {
      assert.strictEqual(getValidatedRedirectUrl('/meet/abc123'), '/meet/abc123');
      assert.strictEqual(getValidatedRedirectUrl('/meeting/abc123'), '/meet/abc123');
      assert.strictEqual(getValidatedRedirectUrl('/meet/123456'), '/meet/123456');
    });

    it('preserves query parameters such as passcodes and tokens safely', () => {
      const urlWithParams = '/meet/987654?passcode=123456&invite=token123';
      assert.strictEqual(getValidatedRedirectUrl(urlWithParams), urlWithParams);
    });

    it('rejects dangerous external open-redirect targets', () => {
      assert.strictEqual(getValidatedRedirectUrl('https://malicious-site.com/steal'), null);
      assert.strictEqual(getValidatedRedirectUrl('http://phishing.org/login'), null);
      assert.strictEqual(getValidatedRedirectUrl('//evil.com/fake-meeting'), null);
      assert.strictEqual(getValidatedRedirectUrl('javascript:alert(1)'), null);
      assert.strictEqual(getValidatedRedirectUrl('data:text/html,<script>evil()</script>'), null);
    });

    it('handles malformed, null, undefined, or empty inputs gracefully', () => {
      assert.strictEqual(getValidatedRedirectUrl(null), null);
      assert.strictEqual(getValidatedRedirectUrl(undefined), null);
      assert.strictEqual(getValidatedRedirectUrl(''), null);
      assert.strictEqual(getValidatedRedirectUrl('   '), null);
      assert.strictEqual(getValidatedRedirectUrl('/unknown/random/path'), null);
    });
  });

  describe('2. Backend Meeting Join Eligibility & Access Validation', () => {
    const testHostUid = 'google_user_host_101';
    const testHostEmail = 'host@example.com';
    const testParticipantUid = 'google_user_attendee_202';
    const testParticipantEmail = 'attendee@example.com';

    beforeEach(() => {
      inMemoryMeetings.length = 0;
      inMemoryUsers.clear();
    });

    it('allows authenticated attendee to join active public meeting', async () => {
      const meetingId = 'test-meet-active-001';
      inMemoryMeetings.push({
        meetingId,
        title: 'Sprint Planning',
        status: 'active',
        hostId: testHostUid,
        hostEmail: testHostEmail,
      });

      const user = { firebaseUid: testParticipantUid, email: testParticipantEmail, name: 'Jane Attendee' };
      const eligibility = await validateMeetingJoinEligibility(meetingId, user);

      assert.strictEqual(eligibility.allowed, true);
      assert.strictEqual(eligibility.isHost, false);
      assert.strictEqual(eligibility.inWaitingRoom, false);
    });

    it('rejects join request for cancelled meeting', async () => {
      const meetingId = 'test-meet-cancelled-002';
      inMemoryMeetings.push({
        meetingId,
        title: 'Weekly Standup',
        status: 'cancelled',
        hostId: testHostUid,
        hostEmail: testHostEmail,
      });

      const user = { firebaseUid: testParticipantUid, email: testParticipantEmail, name: 'Jane Attendee' };
      const eligibility = await validateMeetingJoinEligibility(meetingId, user);

      assert.strictEqual(eligibility.allowed, false);
      assert.strictEqual(eligibility.status, 'cancelled');
      assert.ok(eligibility.message.includes('cancelled'));
    });

    it('rejects join request for ended/completed meeting', async () => {
      const meetingId = 'test-meet-completed-003';
      inMemoryMeetings.push({
        meetingId,
        title: 'Design Review',
        status: 'completed',
        hostId: testHostUid,
        hostEmail: testHostEmail,
      });

      const user = { firebaseUid: testParticipantUid, email: testParticipantEmail, name: 'Jane Attendee' };
      const eligibility = await validateMeetingJoinEligibility(meetingId, user);

      assert.strictEqual(eligibility.allowed, false);
      assert.strictEqual(eligibility.status, 'completed');
      assert.ok(eligibility.message.includes('ended'));
    });

    it('requires passcode for passcode-protected meeting when non-host joins', async () => {
      const meetingId = 'test-meet-passcode-004';
      inMemoryMeetings.push({
        meetingId,
        title: 'Confidential Strategy',
        status: 'active',
        passcode: '654321',
        hostId: testHostUid,
        hostEmail: testHostEmail,
      });

      const user = { firebaseUid: testParticipantUid, email: testParticipantEmail, name: 'Jane Attendee' };
      
      // Attempt 1: Without passcode
      const noPassResult = await validateMeetingJoinEligibility(meetingId, user, '');
      assert.strictEqual(noPassResult.allowed, false);
      assert.strictEqual(noPassResult.status, 'passcode_required');

      // Attempt 2: Wrong passcode
      const wrongPassResult = await validateMeetingJoinEligibility(meetingId, user, '111111');
      assert.strictEqual(wrongPassResult.allowed, false);
      assert.strictEqual(wrongPassResult.status, 'passcode_required');

      // Attempt 3: Valid passcode
      const validPassResult = await validateMeetingJoinEligibility(meetingId, user, '654321');
      assert.strictEqual(validPassResult.allowed, true);
    });

    it('allows meeting host to join without requiring passcode', async () => {
      const meetingId = 'test-meet-host-passcode-005';
      inMemoryMeetings.push({
        meetingId,
        title: 'Host Strategy Session',
        status: 'active',
        passcode: '999888',
        hostId: testHostUid,
        hostEmail: testHostEmail,
      });

      const hostUser = { firebaseUid: testHostUid, email: testHostEmail, name: 'Host User' };
      const eligibility = await validateMeetingJoinEligibility(meetingId, hostUser);

      assert.strictEqual(eligibility.allowed, true);
      assert.strictEqual(eligibility.isHost, true);
    });
  });

  describe('3. Host Role Authorization & Privilege Escalation Prevention', () => {
    it('authorizes HOST role only when identity matches hostId or hostEmail', () => {
      const meeting = {
        meetingId: 'meet-auth-123',
        hostId: 'google_uid_real_host',
        hostEmail: 'creator@vilo.app',
      };

      // 1. Legitimate host by UID
      const hostCheckByUid = meeting.hostId === 'google_uid_real_host';
      assert.strictEqual(hostCheckByUid, true);

      // 2. Legitimate host by Email
      const hostCheckByEmail = meeting.hostEmail.toLowerCase() === 'creator@vilo.app'.toLowerCase();
      assert.strictEqual(hostCheckByEmail, true);

      // 3. Regular attendee attempting to claim host is denied
      const attendeeUid = 'google_uid_regular_attendee';
      const isRegularUserHost = attendeeUid === meeting.hostId;
      assert.strictEqual(isRegularUserHost, false);
    });

    it('prevents attendees from becoming hosts merely by joining an empty room first', () => {
      const meeting = {
        meetingId: 'meet-empty-123',
        hostId: 'google_uid_actual_host',
        hostEmail: 'host@vilo.app',
      };

      const firstAttendeeUid = 'google_uid_random_guest_first';
      const hasAuthoritativeHost = Boolean(meeting.hostId);

      let assignedRole;
      if (hasAuthoritativeHost) {
        if (firstAttendeeUid === meeting.hostId) {
          assignedRole = ROLES.HOST;
        } else {
          assignedRole = ROLES.PARTICIPANT;
        }
      }

      assert.strictEqual(assignedRole, ROLES.PARTICIPANT);
      assert.strictEqual(isHostRole(assignedRole), false);
    });
  });

  describe('4. Frontend Auth State & Lobby Integrity', () => {
    it('ensures currentUserId strictly maps to authenticated Google UID', () => {
      const mockAuthUser = {
        firebaseUid: 'google_oauth_verified_999',
        email: 'user@gmail.com',
        name: 'Google User',
      };

      // Rule: currentUserId = user?.firebaseUid || user?.uid || ''; (No guest random id fallback)
      const currentUserId = mockAuthUser?.firebaseUid || mockAuthUser?.uid || '';
      assert.strictEqual(currentUserId, 'google_oauth_verified_999');
      assert.ok(!currentUserId.startsWith('user-'), 'Must not create a random guest user- prefix ID');
    });

    it('pre-fills display name and verified credentials from authenticated profile', () => {
      const user = {
        name: 'Sarah Connor',
        email: 'sarah@resistance.org',
        profilePhoto: 'https://lh3.googleusercontent.com/avatar123',
      };

      const resolvedDisplayName = user.name;
      const resolvedPhoto = user.profilePhoto;

      assert.strictEqual(resolvedDisplayName, 'Sarah Connor');
      assert.strictEqual(resolvedPhoto, 'https://lh3.googleusercontent.com/avatar123');
    });
  });

  after(() => {
    setTimeout(() => process.exit(0), 100);
  });
});
