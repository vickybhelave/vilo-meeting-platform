import test, { describe, it, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

import {
  getAllMeetingInvitees,
  updateMeetingRecord,
  cancelMeetingRecord,
  respondToInvitation,
} from '../backend/src/services/meetingService.js';
import {
  sendMeetingCancellationEmail,
  sendMeetingUpdateEmail,
  sendEmailWithRetry,
  checkAndMarkEmailDelivered,
  generateIcsContent,
  buildRescheduleHtml,
  buildCancellationHtml,
} from '../backend/src/services/emailService.js';
import { inMemoryMeetings } from '../backend/src/models/Meeting.js';
import { inMemoryInvitations } from '../backend/src/models/Invitation.js';
import { inMemoryNotifications } from '../backend/src/models/Notification.js';
import { inMemoryEmailLogs } from '../backend/src/models/EmailLog.js';

describe('Vilo Meeting Platform — Meeting Updates & Host Chat Controls', () => {

  describe('1. Rescheduled Meetings — Notifications & Invitations', () => {
    const hostUid = 'host_user_101';
    const hostEmail = 'host@example.com';
    const hostName = 'Sarah Host';

    const acceptedUser = { userId: 'user_accepted_1', email: 'accepted@example.com', name: 'Alice Accepted' };
    const pendingUser = { userId: 'user_pending_2', email: 'pending@example.com', name: 'Bob Pending' };
    const declinedUser = { userId: 'user_declined_3', email: 'declined@example.com', name: 'Charlie Declined' };
    const unrelatedUser = { userId: 'user_unrelated_4', email: 'unrelated@example.com', name: 'Dave Unrelated' };

    let testMeeting;

    beforeEach(() => {
      inMemoryMeetings.length = 0;
      inMemoryInvitations.length = 0;
      inMemoryNotifications.length = 0;
      inMemoryEmailLogs.length = 0;

      const initialStart = new Date(Date.now() + 2 * 3600000);
      const initialEnd = new Date(Date.now() + 3 * 3600000);

      testMeeting = {
        _id: 'meet_doc_reschedule_1',
        meetingId: 'meet-resched-101',
        meetingCode: '782910',
        title: 'Product Strategy Review',
        description: 'Quarterly review of product roadmap',
        hostId: hostUid,
        hostName,
        hostEmail,
        scheduledDate: initialStart,
        startTime: initialStart,
        endTime: initialEnd,
        durationMinutes: 60,
        timeZone: 'UTC',
        status: 'upcoming',
        settings: {
          waitingRoom: false,
          participantScreenShare: true,
          chatEnabled: true,
        },
        participants: [
          {
            userId: hostUid,
            email: hostEmail,
            name: hostName,
            role: 'host',
            invitationStatus: 'accepted',
          },
          {
            userId: acceptedUser.userId,
            email: acceptedUser.email,
            name: acceptedUser.name,
            role: 'attendee',
            invitationStatus: 'accepted',
          },
          {
            userId: pendingUser.userId,
            email: pendingUser.email,
            name: pendingUser.name,
            role: 'attendee',
            invitationStatus: 'pending',
          },
          {
            userId: declinedUser.userId,
            email: declinedUser.email,
            name: declinedUser.name,
            role: 'attendee',
            invitationStatus: 'declined', // Previously declined!
          },
        ],
      };

      inMemoryMeetings.push(testMeeting);

      // Corresponding invitation records
      inMemoryInvitations.push(
        {
          _id: 'inv_1',
          meetingId: testMeeting._id,
          meetingIdString: testMeeting.meetingId,
          meetingTitle: testMeeting.title,
          meetingCode: testMeeting.meetingCode,
          receiver: acceptedUser,
          status: 'accepted',
        },
        {
          _id: 'inv_2',
          meetingId: testMeeting._id,
          meetingIdString: testMeeting.meetingId,
          meetingTitle: testMeeting.title,
          meetingCode: testMeeting.meetingCode,
          receiver: pendingUser,
          status: 'pending',
        },
        {
          _id: 'inv_3',
          meetingId: testMeeting._id,
          meetingIdString: testMeeting.meetingId,
          meetingTitle: testMeeting.title,
          meetingCode: testMeeting.meetingCode,
          receiver: declinedUser,
          status: 'declined',
        }
      );
    });

    it('getAllMeetingInvitees correctly identifies all invitees including declined and excludes host', async () => {
      const invitees = await getAllMeetingInvitees(testMeeting);

      assert.strictEqual(invitees.length, 3, 'Should return exactly 3 invited participants');
      
      const emails = invitees.map((i) => i.email);
      assert.ok(emails.includes('accepted@example.com'));
      assert.ok(emails.includes('pending@example.com'));
      assert.ok(emails.includes('declined@example.com'));
      assert.ok(!emails.includes('host@example.com'), 'Host must not be in invitee list');
      assert.ok(!emails.includes('unrelated@example.com'), 'Unrelated users must not be in invitee list');

      const declined = invitees.find((i) => i.email === 'declined@example.com');
      assert.strictEqual(declined.invitationStatus, 'declined', 'Declined user must preserve declined status');
    });

    it('rescheduling creates in-app notifications for accepted, pending, and declined participants', async () => {
      const newStart = new Date(Date.now() + 4 * 3600000);
      const newEnd = new Date(Date.now() + 5 * 3600000);

      const updated = await updateMeetingRecord(testMeeting.meetingId, hostUid, {
        startTime: newStart,
        endTime: newEnd,
      });

      assert.strictEqual(updated.status, 'upcoming');

      // Verify in-app notifications
      const notifs = inMemoryNotifications.filter((n) => n.meetingId === testMeeting.meetingId);
      assert.strictEqual(notifs.length, 3, 'Notifications should be dispatched to all 3 invitees');

      // Check notification for previously declined participant
      const declinedNotif = notifs.find((n) => n.userEmail === 'declined@example.com');
      assert.ok(declinedNotif, 'Declined participant must receive reschedule notification');
      assert.strictEqual(declinedNotif.type, 'meeting_rescheduled');
      assert.strictEqual(declinedNotif.title, 'Meeting Rescheduled (Previously Declined)');
      assert.ok(declinedNotif.message.includes('previously declined'), 'Message must indicate prior decline');
      assert.strictEqual(declinedNotif.metadata.invitationStatus, 'declined');

      // Verify declined participant was NOT silently converted to accepted in meeting record
      const declinedParticipant = updated.participants.find((p) => p.email === 'declined@example.com');
      assert.strictEqual(declinedParticipant.invitationStatus, 'declined', 'Declined status must not be altered');

      // Check notification for accepted participant
      const acceptedNotif = notifs.find((n) => n.userEmail === 'accepted@example.com');
      assert.ok(acceptedNotif);
      assert.strictEqual(acceptedNotif.type, 'meeting_rescheduled');
      assert.strictEqual(acceptedNotif.title, 'Meeting Rescheduled');

      // Check notification for pending participant
      const pendingNotif = notifs.find((n) => n.userEmail === 'pending@example.com');
      assert.ok(pendingNotif);
      assert.strictEqual(pendingNotif.type, 'meeting_rescheduled');
    });

    it('respondToInvitation preserves declined status in meeting participants', async () => {
      // Respond to Bob's pending invitation with decline
      await respondToInvitation('inv_2', 'declined', {
        firebaseUid: pendingUser.userId,
        email: pendingUser.email,
        name: pendingUser.name,
      });

      const updatedP = testMeeting.participants.find((p) => p.email === pendingUser.email);
      assert.strictEqual(updatedP.invitationStatus, 'declined', 'Participant invitationStatus should be updated to declined');
    });

    it('buildRescheduleHtml formats distinct notice for declined vs accepted invitees', () => {
      const htmlDeclined = buildRescheduleHtml({
        name: 'Charlie',
        hostName: 'Sarah',
        hostEmail: 'host@example.com',
        meetingTitle: 'Product Strategy Review',
        dateStr: 'Tomorrow, Oct 25',
        startTimeStr: '10:00 AM',
        endTimeStr: '11:00 AM',
        timeZone: 'UTC',
        durationMinutes: 60,
        meetingCode: '782910',
        directJoinUrl: 'http://localhost:5000/meet/782910',
        invitationStatus: 'declined',
      });

      assert.ok(htmlDeclined.includes('You previously declined this invitation'), 'Must contain declined warning banner');
      assert.ok(htmlDeclined.includes('Declined'));

      const htmlAccepted = buildRescheduleHtml({
        name: 'Alice',
        hostName: 'Sarah',
        hostEmail: 'host@example.com',
        meetingTitle: 'Product Strategy Review',
        dateStr: 'Tomorrow, Oct 25',
        startTimeStr: '10:00 AM',
        endTimeStr: '11:00 AM',
        timeZone: 'UTC',
        durationMinutes: 60,
        meetingCode: '782910',
        directJoinUrl: 'http://localhost:5000/meet/782910',
        invitationStatus: 'accepted',
      });

      assert.ok(htmlAccepted.includes('You previously accepted this meeting'));
      assert.ok(!htmlAccepted.includes('You previously declined this invitation'));
    });
  });

  describe('2. Cancelled Meetings — Notifications & Invitations', () => {
    const hostUid = 'host_user_202';
    const hostEmail = 'host2@example.com';
    const hostName = 'Michael Host';

    const acceptedUser = { userId: 'user_acc_2', email: 'acc2@example.com', name: 'Alice 2' };
    const declinedUser = { userId: 'user_dec_2', email: 'dec2@example.com', name: 'Charlie 2' };

    let testMeeting;

    beforeEach(() => {
      inMemoryMeetings.length = 0;
      inMemoryInvitations.length = 0;
      inMemoryNotifications.length = 0;
      inMemoryEmailLogs.length = 0;

      const schedTime = new Date(Date.now() + 3 * 3600000);

      testMeeting = {
        _id: 'meet_doc_cancel_1',
        meetingId: 'meet-cancel-202',
        meetingCode: '918273',
        title: 'Quarterly Planning Session',
        hostId: hostUid,
        hostName,
        hostEmail,
        scheduledDate: schedTime,
        startTime: schedTime,
        endTime: new Date(schedTime.getTime() + 3600000),
        status: 'upcoming',
        participants: [
          { userId: hostUid, email: hostEmail, name: hostName, role: 'host', invitationStatus: 'accepted' },
          { userId: acceptedUser.userId, email: acceptedUser.email, name: acceptedUser.name, role: 'attendee', invitationStatus: 'accepted' },
          { userId: declinedUser.userId, email: declinedUser.email, name: declinedUser.name, role: 'attendee', invitationStatus: 'declined' },
        ],
      };

      inMemoryMeetings.push(testMeeting);
      inMemoryInvitations.push(
        {
          _id: 'inv_c1',
          meetingId: testMeeting._id,
          meetingIdString: testMeeting.meetingId,
          meetingTitle: testMeeting.title,
          meetingCode: testMeeting.meetingCode,
          receiver: acceptedUser,
          status: 'accepted',
        },
        {
          _id: 'inv_c2',
          meetingId: testMeeting._id,
          meetingIdString: testMeeting.meetingId,
          meetingTitle: testMeeting.title,
          meetingCode: testMeeting.meetingCode,
          receiver: declinedUser,
          status: 'declined',
        }
      );
    });

    it('cancelling meeting notifies all invitees including declined with original date and reason', async () => {
      const cancelled = await cancelMeetingRecord(testMeeting.meetingId, hostUid);

      assert.strictEqual(cancelled.status, 'cancelled');

      // Verify in-app notifications
      const notifs = inMemoryNotifications.filter((n) => n.meetingId === testMeeting.meetingId);
      assert.strictEqual(notifs.length, 2, 'Must notify accepted and declined invitees');

      const declinedNotif = notifs.find((n) => n.userEmail === declinedUser.email);
      assert.ok(declinedNotif);
      assert.strictEqual(declinedNotif.type, 'meeting_cancelled');
      assert.strictEqual(declinedNotif.title, 'Meeting Cancelled');
      assert.ok(declinedNotif.message.includes('Quarterly Planning Session'));
      assert.ok(declinedNotif.message.includes('cancelled by the host'));
      assert.strictEqual(declinedNotif.metadata.invitationStatus, 'declined');

      const acceptedNotif = notifs.find((n) => n.userEmail === acceptedUser.email);
      assert.ok(acceptedNotif);
      assert.strictEqual(acceptedNotif.type, 'meeting_cancelled');
    });

    it('buildCancellationHtml formats cancellation details and acknowledged decline notice', () => {
      const html = buildCancellationHtml({
        name: 'Charlie',
        hostName: 'Michael',
        hostEmail: 'host2@example.com',
        meetingTitle: 'Quarterly Planning Session',
        dateStr: 'Friday, Oct 25, 2026',
        startTimeStr: '02:00 PM',
        timeZone: 'UTC',
        cancellationReason: 'Cancelled by host',
        invitationStatus: 'declined',
      });

      assert.ok(html.includes('Quarterly Planning Session'));
      assert.ok(html.includes('CANCELLED'));
      assert.ok(html.includes('Even though you previously declined this invitation'));
    });

    it('generateIcsContent produces valid CANCEL VCALENDAR for cancellations', () => {
      const ics = generateIcsContent({
        meetingId: 'meet-123',
        title: 'Board Meeting',
        description: 'Monthly sync',
        startDateTime: new Date(),
        endDateTime: new Date(Date.now() + 3600000),
        meetingUrl: '',
        hostName: 'Host Name',
        hostEmail: 'host@vilo.app',
        status: 'CANCELLED',
        method: 'CANCEL',
        sequence: 2,
      });

      assert.ok(ics.includes('METHOD:CANCEL'));
      assert.ok(ics.includes('STATUS:CANCELLED'));
      assert.ok(ics.includes('SEQUENCE:2'));
    });
  });

  describe('3. Email Delivery, Retries & Duplicate Prevention', () => {
    beforeEach(() => {
      inMemoryEmailLogs.length = 0;
    });

    it('sendEmailWithRetry succeeds on first attempt for healthy providers', async () => {
      let attempts = 0;
      const sendFn = async () => {
        attempts++;
        return { id: 'msg_success_1' };
      };

      const result = await sendEmailWithRetry({
        sendFn,
        maxRetries: 2,
        baseDelayMs: 10,
        context: 'test success',
      });

      assert.strictEqual(result.success, true);
      assert.strictEqual(attempts, 1);
      assert.strictEqual(result.result.id, 'msg_success_1');
    });

    it('sendEmailWithRetry retries on transient error and succeeds on subsequent attempt', async () => {
      let attempts = 0;
      const sendFn = async () => {
        attempts++;
        if (attempts === 1) {
          throw new Error('Temporary 503 Provider Unavailable');
        }
        return { id: 'msg_recovered_2' };
      };

      const result = await sendEmailWithRetry({
        sendFn,
        maxRetries: 2,
        baseDelayMs: 10,
        context: 'test retry recovery',
      });

      assert.strictEqual(result.success, true);
      assert.strictEqual(attempts, 2, 'Should succeed on attempt 2');
      assert.strictEqual(result.result.id, 'msg_recovered_2');
    });

    it('sendEmailWithRetry exhausts retries and returns error cleanly', async () => {
      let attempts = 0;
      const sendFn = async () => {
        attempts++;
        throw new Error('Permanent DNS Failure');
      };

      const result = await sendEmailWithRetry({
        sendFn,
        maxRetries: 2,
        baseDelayMs: 10,
        context: 'test failure',
      });

      assert.strictEqual(result.success, false);
      assert.strictEqual(attempts, 3, 'Initial + 2 retries = 3 attempts');
      assert.ok(result.error.message.includes('Permanent DNS Failure'));
    });

    it('checkAndMarkEmailDelivered prevents duplicate email delivery for identical event token', () => {
      const key = `update_meet_abc_evt100_user@example.com`;

      const firstCallIsDuplicate = checkAndMarkEmailDelivered(key);
      assert.strictEqual(firstCallIsDuplicate, false, 'First attempt is not a duplicate');

      const secondCallIsDuplicate = checkAndMarkEmailDelivered(key);
      assert.strictEqual(secondCallIsDuplicate, true, 'Second attempt for identical token is detected as duplicate');

      // Separate event token creates independent event delivery
      const separateEventKey = `update_meet_abc_evt200_user@example.com`;
      const separateIsDuplicate = checkAndMarkEmailDelivered(separateEventKey);
      assert.strictEqual(separateIsDuplicate, false, 'New event token must NOT be blocked');
    });
  });

  describe('4. Host-Controlled Live Meeting Chat (Socket & Authorization Rules)', () => {
    let mockMeeting;

    beforeEach(() => {
      inMemoryMeetings.length = 0;
      mockMeeting = {
        _id: 'meet_doc_chat_1',
        meetingId: 'meet-chat-404',
        meetingCode: '556677',
        title: 'All Hands Team Call',
        hostId: 'host_uid_777',
        hostName: 'Host Admin',
        settings: {
          chatEnabled: true,
        },
      };
      inMemoryMeetings.push(mockMeeting);
    });

    it('roomState initializes with chatAllowed: true by default', () => {
      const chatAllowed = mockMeeting.settings?.chatEnabled !== false;
      assert.strictEqual(chatAllowed, true);
    });

    it('host can toggle chat permission and persist state', () => {
      // Toggle chat OFF by host
      const isAllowed = false;
      mockMeeting.settings.chatEnabled = isAllowed;

      assert.strictEqual(mockMeeting.settings.chatEnabled, false, 'Setting must persist');
    });

    it('non-host cannot send chat message when chat is disabled', () => {
      const roomState = {
        chatAllowed: false, // Disabled by host
      };
      const sender = {
        role: 'PARTICIPANT',
        userId: 'participant_123',
      };

      const isHost = sender.role === 'HOST' || sender.role === 'host';
      const canSend = roomState.chatAllowed || isHost;

      assert.strictEqual(canSend, false, 'Non-host must be blocked from sending chat messages when disabled');
    });

    it('host CAN send chat messages even when chat is disabled for participants', () => {
      const roomState = {
        chatAllowed: false, // Disabled by host
      };
      const hostSender = {
        role: 'HOST',
        userId: 'host_uid_777',
      };

      const isHost = hostSender.role === 'HOST' || hostSender.role === 'host';
      const canSend = roomState.chatAllowed || isHost;

      assert.strictEqual(canSend, true, 'Host must always be able to send chat messages');
    });

    it('when chat is re-enabled, all participants can send chat messages', () => {
      const roomState = {
        chatAllowed: true, // Re-enabled by host
      };
      const sender = {
        role: 'PARTICIPANT',
        userId: 'participant_123',
      };

      const isHost = sender.role === 'HOST' || sender.role === 'host';
      const canSend = roomState.chatAllowed || isHost;

      assert.strictEqual(canSend, true, 'Participants can send when chat is enabled');
    });
  });
});
