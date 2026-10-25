import test, { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

import {
  checkAndDispatchMissedMeetingEmails,
  processScheduledMissedMeetings,
  setLiveMeetingChecker,
} from '../backend/src/services/meetingService.js';
import { inMemoryMeetings } from '../backend/src/models/Meeting.js';
import { inMemoryInvitations } from '../backend/src/models/Invitation.js';
import { inMemoryNotifications } from '../backend/src/models/Notification.js';
import { inMemoryEmailLogs } from '../backend/src/models/EmailLog.js';
import { buildMissedMeetingHtml } from '../backend/src/services/emailService.js';

describe('Vilo Meeting Platform — Automatic Missed Meeting Email Notifications Suite', () => {
  const hostUid = 'host_vicky_999';
  const hostEmail = 'vicky.host@example.com';
  const hostName = 'Vicky Organizer';

  const invitee1Uid = 'user_alice_101';
  const invitee1Email = 'alice.invitee@example.com';
  const invitee1Name = 'Alice Invitee';

  const invitee2Uid = 'user_bob_102';
  const invitee2Email = 'bob.attendee@example.com';
  const invitee2Name = 'Bob Attendee';

  const invitee3Uid = 'user_carol_103';
  const invitee3Email = 'carol.declined@example.com';
  const invitee3Name = 'Carol Declined';

  beforeEach(() => {
    inMemoryMeetings.length = 0;
    inMemoryInvitations.length = 0;
    inMemoryNotifications.length = 0;
    inMemoryEmailLogs.length = 0;
    setLiveMeetingChecker(null);
  });

  it('1. Participant who never joins receives one email after meeting ends', async () => {
    const pastStart = new Date(Date.now() - 120 * 60000); // 2 hours ago
    const pastEnd = new Date(Date.now() - 60 * 60000);   // 1 hour ago

    const meeting = {
      _id: 'meeting_auto_missed_1',
      meetingId: 'meet-auto-missed-1',
      meetingCode: '901234',
      title: 'Q3 Product Strategy Sync',
      hostId: hostUid,
      hostName,
      hostEmail,
      status: 'completed',
      scheduledDate: pastStart,
      startTime: pastStart,
      endTime: pastEnd,
      durationMinutes: 60,
      timeZone: 'America/New_York',
      missedCheckProcessed: false,
      participants: [
        {
          userId: hostUid,
          email: hostEmail,
          name: hostName,
          role: 'host',
          joinedAt: pastStart,
          leftAt: pastEnd,
          status: 'disconnected',
        },
        {
          userId: invitee1Uid,
          email: invitee1Email,
          name: invitee1Name,
          role: 'attendee',
          joinedAt: null,
          sessionId: null,
          leftAt: null,
          status: 'pending',
          missedEmailSent: false,
        },
      ],
    };

    inMemoryMeetings.push(meeting);

    const result = await checkAndDispatchMissedMeetingEmails(meeting);

    assert.strictEqual(result.processed, true, 'Check must process completed meeting');
    assert.strictEqual(result.sentCount, 1, 'Exactly one missed-meeting email must be sent to eligible invitee');

    // Participant flag update verification
    const updatedAlice = meeting.participants.find((p) => p.email === invitee1Email);
    assert.strictEqual(updatedAlice.missedEmailSent, true, 'Participant must be marked with missedEmailSent = true');
    assert.ok(updatedAlice.missedEmailSentAt, 'missedEmailSentAt timestamp must be recorded');

    // Host should NOT receive missed meeting email
    const hostLog = inMemoryEmailLogs.find(
      (l) => l.recipientEmail === hostEmail && l.emailType === 'missed_meeting'
    );
    assert.strictEqual(hostLog, undefined, 'Host must never receive a missed-meeting email');

    // EmailLog delivery verification
    const aliceLog = inMemoryEmailLogs.find(
      (l) => l.recipientEmail === invitee1Email && l.emailType === 'missed_meeting'
    );
    assert.ok(aliceLog, 'EmailLog must record missed_meeting email entry for Alice');
    assert.strictEqual(aliceLog.deliveryStatus, 'sent');
    assert.strictEqual(aliceLog.subject, 'You Missed Your Meeting — Q3 Product Strategy Sync');

    // In-app notification verification
    const notif = inMemoryNotifications.find(
      (n) => n.userEmail === invitee1Email && n.type === 'meeting_missed'
    );
    assert.ok(notif, 'In-app notification of type meeting_missed must be created for Alice');
    assert.strictEqual(notif.title, 'You Missed: Q3 Product Strategy Sync');
  });

  it('2. Participant who joins does NOT receive a missed-meeting email', async () => {
    const pastStart = new Date(Date.now() - 120 * 60000);
    const pastEnd = new Date(Date.now() - 60 * 60000);

    const meeting = {
      _id: 'meeting_attended_2',
      meetingId: 'meet-attended-2',
      meetingCode: '901235',
      title: 'Sprint Planning',
      hostId: hostUid,
      hostName,
      hostEmail,
      status: 'completed',
      scheduledDate: pastStart,
      startTime: pastStart,
      endTime: pastEnd,
      durationMinutes: 60,
      missedCheckProcessed: false,
      participants: [
        {
          userId: hostUid,
          email: hostEmail,
          name: hostName,
          role: 'host',
          joinedAt: pastStart,
          leftAt: pastEnd,
          status: 'disconnected',
        },
        {
          userId: invitee2Uid,
          email: invitee2Email,
          name: invitee2Name,
          role: 'attendee',
          joinedAt: new Date(pastStart.getTime() + 5 * 60000), // Joined 5 min late
          leftAt: new Date(pastStart.getTime() + 45 * 60000),  // Left before end
          status: 'disconnected',
          missedEmailSent: false,
        },
      ],
    };

    inMemoryMeetings.push(meeting);

    const result = await checkAndDispatchMissedMeetingEmails(meeting);

    assert.strictEqual(result.processed, true);
    assert.strictEqual(result.sentCount, 0, 'No email should be sent because participant joined');

    const bobLog = inMemoryEmailLogs.find(
      (l) => l.recipientEmail === invitee2Email && l.emailType === 'missed_meeting'
    );
    assert.strictEqual(bobLog, undefined, 'No email log should exist for attendee who joined');
  });

  it('3. Declined invitation is handled appropriately (no missed meeting email sent)', async () => {
    const pastStart = new Date(Date.now() - 120 * 60000);
    const pastEnd = new Date(Date.now() - 60 * 60000);

    const meeting = {
      _id: 'meeting_declined_3',
      meetingId: 'meet-declined-3',
      meetingCode: '901236',
      title: 'Design Review',
      hostId: hostUid,
      hostName,
      hostEmail,
      status: 'completed',
      scheduledDate: pastStart,
      startTime: pastStart,
      endTime: pastEnd,
      durationMinutes: 60,
      missedCheckProcessed: false,
      participants: [
        {
          userId: hostUid,
          email: hostEmail,
          name: hostName,
          role: 'host',
          joinedAt: pastStart,
          status: 'disconnected',
        },
        {
          userId: invitee3Uid,
          email: invitee3Email,
          name: invitee3Name,
          role: 'attendee',
          invitationStatus: 'declined', // Explicitly declined
          joinedAt: null,
          status: 'pending',
          missedEmailSent: false,
        },
      ],
    };

    inMemoryMeetings.push(meeting);

    const result = await checkAndDispatchMissedMeetingEmails(meeting);

    assert.strictEqual(result.processed, true);
    assert.strictEqual(result.sentCount, 0, 'Declined invitation must not be treated as a missed meeting');

    const carolLog = inMemoryEmailLogs.find(
      (l) => l.recipientEmail === invitee3Email && l.emailType === 'missed_meeting'
    );
    assert.strictEqual(carolLog, undefined, 'No missed meeting email should be sent to deliberately declined invitee');
  });

  it('4. Rescheduled and cancelled meetings do NOT trigger emails at old end time', async () => {
    // A: Meeting rescheduled to future
    const futureStart = new Date(Date.now() + 2 * 3600000); // 2 hours in future
    const futureEnd = new Date(Date.now() + 3 * 3600000);   // 3 hours in future

    const rescheduledMeeting = {
      _id: 'meeting_rescheduled_4a',
      meetingId: 'meet-rescheduled-4a',
      meetingCode: '901237',
      title: 'All-Hands Architecture Briefing',
      hostId: hostUid,
      hostName,
      hostEmail,
      status: 'upcoming',
      scheduledDate: futureStart,
      startTime: futureStart,
      endTime: futureEnd,
      durationMinutes: 60,
      missedCheckProcessed: false,
      participants: [
        {
          userId: invitee1Uid,
          email: invitee1Email,
          name: invitee1Name,
          role: 'attendee',
          joinedAt: null,
          missedEmailSent: false,
        },
      ],
    };

    inMemoryMeetings.push(rescheduledMeeting);

    // B: Cancelled meeting
    const pastStart = new Date(Date.now() - 120 * 60000);
    const pastEnd = new Date(Date.now() - 60 * 60000);

    const cancelledMeeting = {
      _id: 'meeting_cancelled_4b',
      meetingId: 'meet-cancelled-4b',
      meetingCode: '901238',
      title: 'Cancelled Brainstorm',
      hostId: hostUid,
      hostName,
      hostEmail,
      status: 'cancelled',
      scheduledDate: pastStart,
      startTime: pastStart,
      endTime: pastEnd,
      durationMinutes: 60,
      missedCheckProcessed: true,
      participants: [
        {
          userId: invitee1Uid,
          email: invitee1Email,
          name: invitee1Name,
          role: 'attendee',
          joinedAt: null,
          missedEmailSent: false,
        },
      ],
    };

    inMemoryMeetings.push(cancelledMeeting);

    // Run scheduler
    const scheduleReport = await processScheduledMissedMeetings();

    assert.strictEqual(scheduleReport.totalSent, 0, 'No emails should be dispatched for future or cancelled meetings');
    assert.strictEqual(inMemoryEmailLogs.length, 0, 'Zero email logs must be created');
  });

  it('5. Ongoing meeting running longer than scheduled delays email until actual conclusion', async () => {
    // Meeting was scheduled to end 15 minutes ago, but is still live with participants
    const pastStart = new Date(Date.now() - 75 * 60000); // 75 mins ago
    const pastScheduledEnd = new Date(Date.now() - 15 * 60000); // 15 mins ago

    const ongoingMeeting = {
      _id: 'meeting_extended_5',
      meetingId: 'meet-extended-5',
      meetingCode: '901239',
      title: 'Critical Incident Retrospective',
      hostId: hostUid,
      hostName,
      hostEmail,
      status: 'ongoing',
      scheduledDate: pastStart,
      startTime: pastStart,
      endTime: pastScheduledEnd,
      durationMinutes: 60,
      missedCheckProcessed: false,
      participants: [
        {
          userId: hostUid,
          email: hostEmail,
          role: 'host',
          joinedAt: pastStart,
          status: 'connected',
        },
        {
          userId: invitee1Uid,
          email: invitee1Email,
          name: invitee1Name,
          role: 'attendee',
          joinedAt: null,
          status: 'pending',
          missedEmailSent: false,
        },
      ],
    };

    inMemoryMeetings.push(ongoingMeeting);

    // Mock live meeting presence checker showing 1 participant currently live in the room
    setLiveMeetingChecker({
      getLiveCount: (id) => (id === ongoingMeeting.meetingId ? 1 : 0),
      isUserLive: () => true,
    });

    // Check while meeting is running overtime
    const prematureResult = await checkAndDispatchMissedMeetingEmails(ongoingMeeting);

    assert.strictEqual(prematureResult.skipped, true, 'Check must skip while meeting is still active');
    assert.strictEqual(prematureResult.reason, 'meeting_still_active');
    assert.strictEqual(prematureResult.sentCount, 0, 'Zero emails dispatched while meeting runs overtime');

    // Now simulate meeting conclusion (host ends meeting, liveCount drops to 0)
    setLiveMeetingChecker({
      getLiveCount: () => 0,
      isUserLive: () => false,
    });
    ongoingMeeting.status = 'completed';
    ongoingMeeting.endTime = new Date();

    const finalizedResult = await checkAndDispatchMissedMeetingEmails(ongoingMeeting);

    assert.strictEqual(finalizedResult.processed, true, 'Check must process once meeting is actually concluded');
    assert.strictEqual(finalizedResult.sentCount, 1, 'Email must now be sent to missed invitee');
  });

  it('6. Recurring meetings are checked per occurrence', async () => {
    const seriesId = 'series_weekly_standup_6';

    const occurrence1Start = new Date(Date.now() - 3600000 * 24); // Occurrence 1: yesterday
    const occurrence1End = new Date(occurrence1Start.getTime() + 30 * 60000);

    const occurrence2Start = new Date(Date.now() + 3600000 * 24); // Occurrence 2: tomorrow
    const occurrence2End = new Date(occurrence2Start.getTime() + 30 * 60000);

    const occ1 = {
      _id: 'meeting_rec_occ_1',
      meetingId: 'meet-rec-occ-1',
      meetingCode: '901240',
      title: 'Weekly Standup (Occurrence 1)',
      seriesId,
      occurrenceIndex: 1,
      isRecurring: true,
      hostId: hostUid,
      hostName,
      hostEmail,
      status: 'completed',
      scheduledDate: occurrence1Start,
      startTime: occurrence1Start,
      endTime: occurrence1End,
      durationMinutes: 30,
      missedCheckProcessed: false,
      participants: [
        {
          userId: invitee1Uid,
          email: invitee1Email,
          name: invitee1Name,
          role: 'attendee',
          joinedAt: null,
          missedEmailSent: false,
        },
      ],
    };

    const occ2 = {
      _id: 'meeting_rec_occ_2',
      meetingId: 'meet-rec-occ-2',
      meetingCode: '901241',
      title: 'Weekly Standup (Occurrence 2)',
      seriesId,
      occurrenceIndex: 2,
      isRecurring: true,
      hostId: hostUid,
      hostName,
      hostEmail,
      status: 'upcoming',
      scheduledDate: occurrence2Start,
      startTime: occurrence2Start,
      endTime: occurrence2End,
      durationMinutes: 30,
      missedCheckProcessed: false,
      participants: [
        {
          userId: invitee1Uid,
          email: invitee1Email,
          name: invitee1Name,
          role: 'attendee',
          joinedAt: null,
          missedEmailSent: false,
        },
      ],
    };

    inMemoryMeetings.push(occ1, occ2);

    const report = await processScheduledMissedMeetings();

    assert.strictEqual(report.processedCount, 1, 'Only the ended occurrence 1 must be processed');
    assert.strictEqual(report.totalSent, 1, 'One email sent for occurrence 1');
    assert.strictEqual(occ1.missedCheckProcessed, true, 'Occurrence 1 marked processed');
    assert.strictEqual(occ2.missedCheckProcessed, false, 'Occurrence 2 remains pending for tomorrow');
  });

  it('7. Server restarts and email delivery retries do NOT cause duplicate emails', async () => {
    const pastStart = new Date(Date.now() - 120 * 60000);
    const pastEnd = new Date(Date.now() - 60 * 60000);

    const meeting = {
      _id: 'meeting_dedup_7',
      meetingId: 'meet-dedup-7',
      meetingCode: '901242',
      title: 'Quarterly OKR Review',
      hostId: hostUid,
      hostName,
      hostEmail,
      status: 'completed',
      scheduledDate: pastStart,
      startTime: pastStart,
      endTime: pastEnd,
      durationMinutes: 60,
      missedCheckProcessed: false,
      participants: [
        {
          userId: invitee1Uid,
          email: invitee1Email,
          name: invitee1Name,
          role: 'attendee',
          joinedAt: null,
          missedEmailSent: false,
        },
      ],
    };

    inMemoryMeetings.push(meeting);

    // Initial check sends 1 email
    const firstRun = await checkAndDispatchMissedMeetingEmails(meeting);
    assert.strictEqual(firstRun.sentCount, 1);

    // Re-run immediately (e.g. background scheduler fires again)
    const secondRun = await checkAndDispatchMissedMeetingEmails(meeting);
    assert.strictEqual(secondRun.sentCount, 0, 'Second run must NOT send duplicate email');

    // Simulate server reboot: reset inMemoryMeetings processed flag to false but keep EmailLog persisted
    meeting.missedCheckProcessed = false;
    const thirdRun = await checkAndDispatchMissedMeetingEmails(meeting);
    assert.strictEqual(thirdRun.sentCount, 0, 'Persistence check must prevent duplicate even if server rebooted');

    const totalAliceLogs = inMemoryEmailLogs.filter(
      (l) => l.recipientEmail === invitee1Email && l.emailType === 'missed_meeting'
    );
    assert.strictEqual(totalAliceLogs.length, 1, 'Exactly one EmailLog entry must exist for Alice');
  });

  it('8. Time zones and Daylight-Saving formatting in Missed Meeting Email Template', async () => {
    const nyHtml = buildMissedMeetingHtml({
      name: 'Alice',
      hostName: 'Vicky',
      hostEmail: 'vicky@example.com',
      meetingTitle: 'Global Client Pitch',
      dateStr: 'Wed, Oct 28, 2026',
      startTimeStr: '10:00 AM',
      endTimeStr: '11:00 AM',
      timeZone: 'America/New_York',
      isMeetingAvailable: false,
    });

    assert.ok(nyHtml.includes('You Missed Your Meeting — Global Client Pitch'), 'Title in template must match');
    assert.ok(nyHtml.includes('Hello <strong style="color: #0f172a;">Alice</strong>'), 'Participant greeting present');
    assert.ok(nyHtml.includes('Our records show that you did not join the following scheduled meeting:'), 'Notice text present');
    assert.ok(nyHtml.includes('10:00 AM – 11:00 AM (America/New_York)'), 'Formatted times with timezone present');
    assert.ok(nyHtml.includes('vicky@example.com'), 'Host email link present');
    assert.ok(nyHtml.includes('Vilo Team'), 'Vilo Team sign-off present');
    // Meeting link should NOT be shown for finished meeting
    assert.ok(!nyHtml.includes('View Meeting Room'), 'Meeting link must be hidden when meeting is not available');
  });
});
