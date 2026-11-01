import test, { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  scheduleMeetingRecord,
  bookMeetingSlot,
  getMeetingByIdOrCode,
} from '../backend/src/services/meetingService.js';
import {
  getSenderEmail,
  getDefaultSenderEmail,
  generateIcsContent,
} from '../backend/src/services/emailService.js';
import { inMemoryMeetings } from '../backend/src/models/Meeting.js';
import { inMemoryUsers } from '../backend/src/models/User.js';

describe('Vilo Meeting Platform — Scheduled & Calendar Booking Gmail Email Delivery', () => {
  const hostUser = {
    firebaseUid: 'host_vicky_uid_101',
    email: 'bhelavevicky66@gmail.com',
    name: 'Vicky Bhelave',
  };

  const targetUser = {
    firebaseUid: 'target_rahul_uid_202',
    email: 'rahul.sharma@example.com',
    name: 'Rahul Sharma',
  };

  beforeEach(() => {
    inMemoryMeetings.length = 0;
    inMemoryUsers.clear();
    inMemoryUsers.set(hostUser.firebaseUid, hostUser);
    inMemoryUsers.set(targetUser.firebaseUid, targetUser);
  });

  describe('1. Sender Email Address Identity Verification', () => {
    it('verifies default sender is strictly viloinvitations@gmail.com', () => {
      const defaultEmail = getDefaultSenderEmail();
      assert.strictEqual(defaultEmail, 'viloinvitations@gmail.com');

      const formattedSender = getSenderEmail();
      assert.match(formattedSender, /viloinvitations@gmail\.com/);
    });

    it('generates standard RFC 5545 .ics calendar invite with viloinvitations@gmail.com as ORGANIZER', () => {
      const ics = generateIcsContent({
        meetingId: 'meet_test_123',
        title: 'Project Roadmap',
        startDateTime: new Date('2026-11-05T10:00:00Z'),
        endDateTime: new Date('2026-11-05T11:00:00Z'),
        meetingUrl: 'https://vilo.app/meet/583921',
        hostName: hostUser.name,
        hostEmail: hostUser.email,
      });

      assert.match(ics, /ORGANIZER.*mailto:viloinvitations@gmail\.com/);
      assert.match(ics, /SUMMARY:Project Roadmap/);
      assert.match(ics, /LOCATION:https:\/\/vilo\.app\/meet\/583921/);
    });
  });

  describe('2. Schedule Meeting with Invitees triggers Email Delivery', () => {
    it('schedules a meeting and dispatches email to invited users', async () => {
      const scheduledDate = new Date(Date.now() + 24 * 3600 * 1000);
      const meetingResult = await scheduleMeetingRecord(hostUser, {
        title: 'Sprint Planning',
        description: 'Quarterly backlog review',
        scheduledDate: scheduledDate.toISOString(),
        startTime: scheduledDate.toISOString(),
        durationMinutes: 45,
        eventType: 'meeting',
        invitees: [
          { email: 'rahul.sharma@example.com', name: 'Rahul Sharma' },
        ],
      });

      assert.ok(meetingResult, 'Scheduled meeting should be created');
      assert.ok(meetingResult.meetingCode, 'Meeting should have a 6-digit code');
      assert.strictEqual(meetingResult.title, 'Sprint Planning');

      // Email delivery check
      assert.ok(meetingResult.emailDelivery, 'emailDelivery stats should be present');
      assert.strictEqual(meetingResult.emailDelivery.total, 1, 'Should target 1 invitee');
    });
  });

  describe('3. Calendar Booking (Book Meeting with User) triggers Email Delivery', () => {
    it('books a calendar slot with another user and dispatches invitation email', async () => {
      const bookingStart = new Date(Date.now() + 48 * 3600 * 1000);
      const bookedMeeting = await bookMeetingSlot(hostUser, targetUser.firebaseUid, {
        title: '1-on-1 Mentorship Session',
        description: 'Career discussion and Q&A',
        startTime: bookingStart.toISOString(),
        durationMinutes: 30,
        timeZone: 'Asia/Kolkata',
      });

      assert.ok(bookedMeeting, 'Booked meeting should be created');
      assert.ok(bookedMeeting.meetingCode, 'Booked meeting must have a 6-digit code');
      assert.strictEqual(bookedMeeting.title, '1-on-1 Mentorship Session');

      // Check participants & email delivery
      assert.ok(bookedMeeting.emailDelivery, 'emailDelivery stats should be attached');
      assert.ok(bookedMeeting.emailDelivery.total >= 1, 'Should dispatch invitation to target user');

      // Lookup meeting by code to ensure it exists and is joinable
      const retrieved = await getMeetingByIdOrCode(bookedMeeting.meetingCode);
      assert.ok(retrieved, 'Booked meeting must be findable by code in meeting system');
      assert.ok(
        retrieved.status === 'upcoming' || retrieved.status === 'scheduled',
        `Expected status to be upcoming or scheduled, got ${retrieved.status}`
      );
    });
  });
});
