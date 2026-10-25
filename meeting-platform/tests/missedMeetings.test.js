import test, { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

import { getUserMeetings } from '../backend/src/services/meetingService.js';
import { inMemoryMeetings } from '../backend/src/models/Meeting.js';
import { inMemoryInvitations } from '../backend/src/models/Invitation.js';
import { inMemoryNotifications } from '../backend/src/models/Notification.js';

describe('Vilo Meeting Platform — Missed Meetings Evaluation Suite', () => {
  const hostUid = 'host_vicky_101';
  const hostEmail = 'host.vicky@example.com';
  const hostName = 'Vicky Host';

  const inviteeUid = 'invitee_rahul_202';
  const inviteeEmail = 'rahul.invitee@example.com';
  const inviteeName = 'Rahul Invitee';

  beforeEach(() => {
    inMemoryMeetings.length = 0;
    inMemoryInvitations.length = 0;
    inMemoryNotifications.length = 0;
  });

  it('1. Scheduled meeting in the past not joined by host is tagged as isMissed for host', async () => {
    const pastStart = new Date(Date.now() - 2 * 3600000); // 2 hours ago
    const pastEnd = new Date(Date.now() - 1 * 3600000); // 1 hour ago

    inMemoryMeetings.push({
      _id: 'meeting_missed_host_1',
      meetingId: 'meet-host-missed-1',
      meetingCode: '112233',
      title: 'Host Standup Call',
      hostId: hostUid,
      hostName,
      hostEmail,
      status: 'upcoming',
      scheduledDate: pastStart,
      startTime: pastStart,
      endTime: pastEnd,
      durationMinutes: 60,
      participants: [
        {
          userId: hostUid,
          email: hostEmail,
          name: hostName,
          role: 'host',
          joinedAt: null,
          status: 'pending',
        },
      ],
    });

    const res = await getUserMeetings(hostUid, hostEmail);

    assert.ok(Array.isArray(res.missed), 'res.missed must be an array');
    assert.strictEqual(res.missed.length, 1, 'Past unjoined meeting must be included in missed array for host');
    assert.strictEqual(res.missed[0].meetingId, 'meet-host-missed-1');
    assert.strictEqual(res.missed[0].isMissed, true, 'isMissed property must be true');
  });

  it('2. Scheduled meeting joined by host is NOT missed for host', async () => {
    const pastStart = new Date(Date.now() - 2 * 3600000);
    const pastEnd = new Date(Date.now() - 1 * 3600000);

    inMemoryMeetings.push({
      _id: 'meeting_attended_host_2',
      meetingId: 'meet-host-attended-2',
      meetingCode: '223344',
      title: 'Conducted Sync',
      hostId: hostUid,
      hostName,
      hostEmail,
      status: 'completed',
      scheduledDate: pastStart,
      startTime: pastStart,
      endTime: pastEnd,
      durationMinutes: 60,
      participants: [
        {
          userId: hostUid,
          email: hostEmail,
          name: hostName,
          role: 'host',
          joinedAt: pastStart,
          status: 'disconnected',
        },
      ],
    });

    const res = await getUserMeetings(hostUid, hostEmail);
    assert.strictEqual(res.missed.length, 0, 'Attended meeting must NOT be missed');
  });

  it('3. Scheduled meeting in the past not joined by invitee is tagged as isMissed for invitee', async () => {
    const pastStart = new Date(Date.now() - 3 * 3600000);
    const pastEnd = new Date(Date.now() - 2 * 3600000);

    inMemoryMeetings.push({
      _id: 'meeting_invitee_missed_3',
      meetingId: 'meet-invitee-missed-3',
      meetingCode: '334455',
      title: 'Planning Session',
      hostId: hostUid,
      hostName,
      hostEmail,
      status: 'upcoming',
      scheduledDate: pastStart,
      startTime: pastStart,
      endTime: pastEnd,
      durationMinutes: 60,
      participants: [
        {
          userId: hostUid,
          email: hostEmail,
          name: hostName,
          role: 'host',
          joinedAt: pastStart,
        },
        {
          userId: inviteeUid,
          email: inviteeEmail,
          name: inviteeName,
          role: 'attendee',
          invitationStatus: 'sent',
          joinedAt: null,
          status: 'pending',
        },
      ],
    });

    const res = await getUserMeetings(inviteeUid, inviteeEmail);
    assert.strictEqual(res.missed.length, 1, 'Unattended meeting must be in missed array for invitee');
    assert.strictEqual(res.missed[0].meetingId, 'meet-invitee-missed-3');
    assert.strictEqual(res.missed[0].isMissed, true);
  });

  it('4. Explicitly declined meeting is NOT missed for invitee', async () => {
    const pastStart = new Date(Date.now() - 3 * 3600000);
    const pastEnd = new Date(Date.now() - 2 * 3600000);

    inMemoryMeetings.push({
      _id: 'meeting_invitee_declined_4',
      meetingId: 'meet-invitee-declined-4',
      meetingCode: '445566',
      title: 'Optional Brainstorm',
      hostId: hostUid,
      hostName,
      hostEmail,
      status: 'completed',
      scheduledDate: pastStart,
      startTime: pastStart,
      endTime: pastEnd,
      durationMinutes: 60,
      participants: [
        {
          userId: inviteeUid,
          email: inviteeEmail,
          name: inviteeName,
          role: 'attendee',
          invitationStatus: 'declined',
          joinedAt: null,
        },
      ],
    });

    const res = await getUserMeetings(inviteeUid, inviteeEmail);
    assert.strictEqual(res.missed.length, 0, 'Declined meeting must not be marked as missed');
  });

  it('5. Future scheduled meeting is NOT missed', async () => {
    const futureStart = new Date(Date.now() + 24 * 3600000); // Tomorrow
    const futureEnd = new Date(Date.now() + 25 * 3600000);

    inMemoryMeetings.push({
      _id: 'meeting_future_5',
      meetingId: 'meet-future-5',
      meetingCode: '556677',
      title: 'Tomorrow Team All Hands',
      hostId: hostUid,
      hostName,
      hostEmail,
      status: 'upcoming',
      scheduledDate: futureStart,
      startTime: futureStart,
      endTime: futureEnd,
      durationMinutes: 60,
      participants: [
        {
          userId: hostUid,
          email: hostEmail,
          name: hostName,
          role: 'host',
          joinedAt: null,
        },
      ],
    });

    const res = await getUserMeetings(hostUid, hostEmail);
    assert.strictEqual(res.missed.length, 0, 'Future meeting must not be missed');
    assert.strictEqual(res.upcoming.length, 1, 'Future meeting must be in upcoming list');
  });

  it('6. Cancelled meeting is NOT marked as missed', async () => {
    const pastStart = new Date(Date.now() - 3 * 3600000);
    const pastEnd = new Date(Date.now() - 2 * 3600000);

    inMemoryMeetings.push({
      _id: 'meeting_cancelled_6',
      meetingId: 'meet-cancelled-6',
      meetingCode: '667788',
      title: 'Cancelled Team Sync',
      hostId: hostUid,
      hostName,
      hostEmail,
      status: 'cancelled',
      scheduledDate: pastStart,
      startTime: pastStart,
      endTime: pastEnd,
      durationMinutes: 60,
      participants: [
        {
          userId: hostUid,
          email: hostEmail,
          name: hostName,
          role: 'host',
          joinedAt: null,
        },
      ],
    });

    const res = await getUserMeetings(hostUid, hostEmail);
    assert.strictEqual(res.missed.length, 0, 'Cancelled meeting must not be missed');
  });
});
