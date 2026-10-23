import mongoose from 'mongoose';
import Meeting, { inMemoryMeetings } from '../models/Meeting.js';
import Poll, { inMemoryPolls } from '../models/Poll.js';
import Invitation, { inMemoryInvitations } from '../models/Invitation.js';
import { getDbStatus } from '../config/db.js';
import { logger } from '../utils/logger.js';

/**
 * Format minutes into readable "X hrs Y mins", "X hrs", or "Y mins"
 */
export const formatDuration = (totalMinutes) => {
  const mins = Math.max(0, Math.round(totalMinutes || 0));
  const hours = Math.floor(mins / 60);
  const remainingMins = mins % 60;
  if (hours > 0 && remainingMins > 0) {
    return `${hours} hr${hours > 1 ? 's' : ''} ${remainingMins} min${remainingMins !== 1 ? 's' : ''}`;
  }
  if (hours > 0) {
    return `${hours} hr${hours > 1 ? 's' : ''}`;
  }
  return `${remainingMins} min${remainingMins !== 1 ? 's' : ''}`;
};

/**
 * Calculate meeting duration in minutes safely
 * Excludes cancelled meetings and non-started upcoming meetings
 */
export const calculateMeetingDurationMinutes = (meeting, rangeEnd = new Date()) => {
  if (!meeting || meeting.status === 'cancelled') return 0;

  const now = new Date();

  // Completed meeting: calculate actual difference between end and start
  if (meeting.status === 'completed') {
    if (meeting.startTime && meeting.endTime) {
      const diff = Math.round((new Date(meeting.endTime) - new Date(meeting.startTime)) / 60000);
      if (diff > 0 && diff < 24 * 60) return diff;
    }
    if (meeting.startDateTime && meeting.endDateTime) {
      const diff = Math.round((new Date(meeting.endDateTime) - new Date(meeting.startDateTime)) / 60000);
      if (diff > 0 && diff < 24 * 60) return diff;
    }
    if (meeting.durationMinutes && Number(meeting.durationMinutes) > 0) {
      return Number(meeting.durationMinutes);
    }
  }

  // Ongoing meeting: calculate actual elapsed time from start until now / rangeEnd
  if (meeting.status === 'ongoing') {
    const start = new Date(meeting.startTime || meeting.startDateTime || meeting.createdAt || now);
    const end = rangeEnd < now ? rangeEnd : now;
    const diff = Math.round((end - start) / 60000);
    return diff > 0 && diff < 24 * 60 ? diff : 0;
  }

  // Scheduled / Upcoming meetings that have not started have 0 actual minutes held
  return 0;
};

/**
 * Extract actual attended participants from a meeting (deduplicating reconnects)
 */
export const getMeetingAttendees = (meeting) => {
  if (!meeting || !Array.isArray(meeting.participants)) return [];

  const attendeesMap = new Map();

  meeting.participants.forEach((p) => {
    // Only count participant if they actually connected or joined
    const hasAttended =
      p.joinedAt ||
      p.status === 'connected' ||
      p.status === 'left' ||
      p.status === 'disconnected' ||
      p.sessionId ||
      p.role === 'host' ||
      p.role === 'HOST';

    if (hasAttended) {
      const key = p.userId || p.email || p.sessionId || p.name;
      if (key && !attendeesMap.has(key)) {
        let attendeeDuration = 0;
        if (p.joinedAt && p.leftAt) {
          attendeeDuration = Math.max(1, Math.round((new Date(p.leftAt) - new Date(p.joinedAt)) / 60000));
        } else if (meeting.status === 'completed') {
          attendeeDuration = calculateMeetingDurationMinutes(meeting);
        }

        attendeesMap.set(key, {
          userId: p.userId || '',
          email: p.email || '',
          name: p.name || 'Participant',
          role: p.role || 'attendee',
          joinedAt: p.joinedAt || null,
          leftAt: p.leftAt || null,
          status: p.status || 'connected',
          durationMinutes: attendeeDuration,
        });
      }
    }
  });

  return Array.from(attendeesMap.values());
};

/**
 * Parse date filter parameters into Date objects and determine equivalent previous period
 */
export const parseAnalyticsDateRange = (startDateStr, endDateStr, timeframe = '30d') => {
  const now = new Date();
  let endDate = new Date(now);
  let startDate = new Date(now);

  if (startDateStr && endDateStr) {
    startDate = new Date(startDateStr);
    endDate = new Date(endDateStr);
    endDate.setHours(23, 59, 59, 999);
  } else {
    switch (timeframe) {
      case '7d':
        startDate.setDate(now.getDate() - 7);
        break;
      case '30d':
        startDate.setDate(now.getDate() - 30);
        break;
      case '3m':
      case '90d':
        startDate.setDate(now.getDate() - 90);
        break;
      case '6m':
      case '180d':
        startDate.setDate(now.getDate() - 180);
        break;
      case '12m':
      case '365d':
        startDate.setFullYear(now.getFullYear() - 1);
        break;
      default:
        startDate.setDate(now.getDate() - 30);
    }
    startDate.setHours(0, 0, 0, 0);
  }

  // Calculate previous equivalent period with identical duration
  const durationMs = endDate.getTime() - startDate.getTime();
  const prevEndDate = new Date(startDate.getTime());
  const prevStartDate = new Date(startDate.getTime() - durationMs);

  return {
    startDate,
    endDate,
    prevStartDate,
    prevEndDate,
    durationDays: Math.max(1, Math.round(durationMs / (24 * 3600 * 1000))),
  };
};

/**
 * Filter meetings for a user within a date range with deduplication and user isolation
 */
const filterMeetingsByQuery = async (userId, userEmail, start, end, roleFilter = 'all') => {
  const { connected } = getDbStatus();
  const normEmail = (userEmail || '').trim().toLowerCase();

  let userCondition = {};
  if (roleFilter === 'host') {
    userCondition = {
      $or: [
        { hostId: userId },
        { 'host.userId': userId },
        ...(normEmail ? [{ hostEmail: normEmail }, { 'host.email': normEmail }] : []),
      ],
    };
  } else if (roleFilter === 'participant') {
    userCondition = {
      $and: [
        { hostId: { $ne: userId } },
        { 'host.userId': { $ne: userId } },
        {
          $or: [
            { 'participants.userId': userId },
            ...(normEmail ? [{ 'participants.email': normEmail }] : []),
          ],
        },
      ],
    };
  } else {
    // All meetings user is associated with (host, cohost, participant)
    userCondition = {
      $or: [
        { hostId: userId },
        { 'host.userId': userId },
        { coHosts: userId },
        { 'participants.userId': userId },
        ...(normEmail
          ? [
              { hostEmail: normEmail },
              { 'host.email': normEmail },
              { 'participants.email': normEmail },
            ]
          : []),
      ],
    };
  }

  const dateCondition = {
    $or: [
      { scheduledDate: { $gte: start, $lte: end } },
      { startTime: { $gte: start, $lte: end } },
      { startDateTime: { $gte: start, $lte: end } },
      { createdAt: { $gte: start, $lte: end } },
    ],
  };

  let rawMeetings = [];

  if (connected) {
    try {
      rawMeetings = await Meeting.find({
        $and: [userCondition, dateCondition],
      })
        .sort({ scheduledDate: -1, startTime: -1 })
        .lean();
    } catch (err) {
      logger.error('Failed to query meetings from MongoDB for analytics:', err.message);
    }
  } else {
    rawMeetings = inMemoryMeetings.filter((m) => {
      const isHost =
        m.hostId === userId ||
        m.host?.userId === userId ||
        (normEmail && (m.hostEmail?.toLowerCase() === normEmail || m.host?.email?.toLowerCase() === normEmail));
      const isCoHost = Array.isArray(m.coHosts) && m.coHosts.includes(userId);
      const isParticipant =
        Array.isArray(m.participants) &&
        m.participants.some(
          (p) => p.userId === userId || (normEmail && p.email?.toLowerCase() === normEmail)
        );

      if (roleFilter === 'host' && !isHost) return false;
      if (roleFilter === 'participant' && (!isParticipant || isHost)) return false;
      if (roleFilter === 'all' && !isHost && !isCoHost && !isParticipant) return false;

      const mDate = new Date(m.scheduledDate || m.startTime || m.startDateTime || m.createdAt);
      return mDate >= start && mDate <= end;
    });
  }

  // Deduplicate meeting records to prevent inflated statistics
  const seenIds = new Set();
  const uniqueMeetings = [];
  for (const m of rawMeetings) {
    const key = m.meetingId || m.meetingCode || String(m._id);
    if (key && !seenIds.has(key)) {
      seenIds.add(key);
      uniqueMeetings.push(m);
    }
  }

  return uniqueMeetings;
};

/**
 * Fetch polls associated with meeting IDs
 */
const getPollsForMeetings = async (meetingIds, start, end) => {
  if (!meetingIds || meetingIds.length === 0) return [];
  const { connected } = getDbStatus();

  // Normalize IDs to include both raw and 'meet-' prefixes
  const searchIds = new Set();
  meetingIds.forEach((id) => {
    if (!id) return;
    const s = String(id).trim();
    searchIds.add(s);
    if (s.startsWith('meet-')) {
      searchIds.add(s.slice(5));
    } else {
      searchIds.add(`meet-${s}`);
    }
  });

  const idsArray = Array.from(searchIds);

  if (connected) {
    try {
      const polls = await Poll.find({
        meetingId: { $in: idsArray },
      }).lean();
      return polls;
    } catch (err) {
      logger.error('Failed to fetch polls from MongoDB for analytics:', err.message);
    }
  }

  return inMemoryPolls.filter((p) => idsArray.includes(p.meetingId));
};

/**
 * 1. Analytics Overview Cards Statistics & Attendance Highs
 */
export const getAnalyticsOverview = async ({
  userId,
  userEmail = '',
  startDate: startStr,
  endDate: endStr,
  timeframe = '30d',
  role = 'all',
}) => {
  const { startDate, endDate, prevStartDate, prevEndDate } = parseAnalyticsDateRange(
    startStr,
    endStr,
    timeframe
  );

  // Fetch current period meetings
  const currentMeetings = await filterMeetingsByQuery(userId, userEmail, startDate, endDate, role);
  // Fetch previous period meetings for comparison
  const prevMeetings = await filterMeetingsByQuery(userId, userEmail, prevStartDate, prevEndDate, role);

  // Helper to calculate statistics for a meeting list
  const calculatePeriodStats = async (meetings, periodStart, periodEnd) => {
    const nonCancelled = meetings.filter((m) => m.status !== 'cancelled');
    const totalMeetings = nonCancelled.length;

    let totalMinutes = 0;
    let completedCount = 0;
    let completedMinutes = 0;
    const allUniqueParticipantKeys = new Set();
    let totalAttendanceInstances = 0;
    let totalInvitedParticipants = 0;

    const meetingsWithAttendeeCount = [];

    nonCancelled.forEach((m) => {
      const duration = calculateMeetingDurationMinutes(m, periodEnd);
      totalMinutes += duration;

      if (m.status === 'completed' && duration > 0) {
        completedCount++;
        completedMinutes += duration;
      }

      const attendees = getMeetingAttendees(m);
      totalAttendanceInstances += attendees.length;

      attendees.forEach((a) => {
        const key = a.userId || a.email || a.name;
        if (key) allUniqueParticipantKeys.add(key);
      });

      const invitedCount = Array.isArray(m.participants) ? m.participants.length : 0;
      totalInvitedParticipants += Math.max(invitedCount, attendees.length);

      const mDate = new Date(m.scheduledDate || m.startTime || m.startDateTime || m.createdAt);
      meetingsWithAttendeeCount.push({
        meetingId: m.meetingId,
        meetingCode: m.meetingCode,
        title: m.title || 'Untitled Meeting',
        date: mDate.toISOString(),
        durationMinutes: duration,
        durationFormatted: formatDuration(duration),
        attendeesCount: attendees.length,
        invitedCount,
        attendanceRate: invitedCount > 0 ? Math.min(100, Math.round((attendees.length / invitedCount) * 100)) : 100,
        hostName: m.hostName || m.host?.name || 'Host',
        status: m.status,
      });
    });

    const averageMeetingDurationMinutes =
      completedCount > 0 ? Math.round(completedMinutes / completedCount) : totalMeetings > 0 ? Math.round(totalMinutes / totalMeetings) : 0;

    const averageAttendance =
      totalMeetings > 0 ? Number((totalAttendanceInstances / totalMeetings).toFixed(1)) : 0;

    const averageAttendanceRate =
      totalInvitedParticipants > 0
        ? Math.min(100, Math.round((totalAttendanceInstances / totalInvitedParticipants) * 100))
        : totalMeetings > 0 ? 100 : 0;

    // Polls for these meetings
    const meetingIds = meetings.map((m) => m.meetingId || m.meetingCode || String(m._id)).filter(Boolean);
    const polls = await getPollsForMeetings(meetingIds, periodStart, periodEnd);

    const totalPollsCreated = polls.length;
    let totalVotesSubmitted = 0;
    const uniqueVoters = new Set();

    polls.forEach((p) => {
      const votes = Array.isArray(p.votes) ? p.votes : [];
      const voterCount = p.totalVoters !== undefined ? p.totalVoters : votes.length;
      totalVotesSubmitted += voterCount;

      votes.forEach((v) => {
        if (v.voterId) uniqueVoters.add(v.voterId);
      });
    });

    // Poll participation rate
    const pollEligibleAttendees = totalAttendanceInstances > 0 ? totalAttendanceInstances : allUniqueParticipantKeys.size;
    const pollParticipationRate =
      totalPollsCreated > 0 && pollEligibleAttendees > 0
        ? Math.min(100, Math.round((totalVotesSubmitted / (totalPollsCreated * Math.max(1, averageAttendance))) * 100))
        : 0;

    // Top attended meetings leaderboard
    const topAttendedMeetings = [...meetingsWithAttendeeCount]
      .sort((a, b) => b.attendeesCount - a.attendeesCount)
      .slice(0, 5);

    // Recent meetings attendance
    const recentMeetingsAttendance = [...meetingsWithAttendeeCount]
      .sort((a, b) => new Date(b.date) - new Date(a.date))
      .slice(0, 5);

    return {
      totalMeetings,
      totalMeetingHours: Number((totalMinutes / 60).toFixed(1)),
      totalMeetingMinutes: totalMinutes,
      totalMeetingHoursFormatted: formatDuration(totalMinutes),
      averageMeetingDurationMinutes,
      averageMeetingDurationFormatted: formatDuration(averageMeetingDurationMinutes),
      completedMeetingsCount: completedCount,
      totalAttendanceInstances,
      uniqueParticipantsCount: allUniqueParticipantKeys.size,
      averageAttendance,
      averageAttendanceRate,
      totalPollsCreated,
      totalVotesSubmitted,
      pollParticipationRate,
      topAttendedMeetings,
      recentMeetingsAttendance,
    };
  };

  const currentStats = await calculatePeriodStats(currentMeetings, startDate, endDate);
  const prevStats = await calculatePeriodStats(prevMeetings, prevStartDate, prevEndDate);

  // Helper to compute percentage trend difference
  const calcTrend = (curr, prev) => {
    if (prev === 0) {
      return curr > 0 ? 100 : 0;
    }
    return Math.round(((curr - prev) / prev) * 100);
  };

  const trends = {
    totalMeetings: calcTrend(currentStats.totalMeetings, prevStats.totalMeetings),
    totalMeetingHours: calcTrend(currentStats.totalMeetingHours, prevStats.totalMeetingHours),
    averageMeetingDuration: calcTrend(currentStats.averageMeetingDurationMinutes, prevStats.averageMeetingDurationMinutes),
    totalParticipants: calcTrend(currentStats.uniqueParticipantsCount, prevStats.uniqueParticipantsCount),
    averageAttendance: calcTrend(currentStats.averageAttendance, prevStats.averageAttendance),
    totalPollsCreated: calcTrend(currentStats.totalPollsCreated, prevStats.totalPollsCreated),
    totalVotesSubmitted: calcTrend(currentStats.totalVotesSubmitted, prevStats.totalVotesSubmitted),
    pollParticipationRate: currentStats.pollParticipationRate - prevStats.pollParticipationRate,
  };

  return {
    timeframe,
    startDate: startDate.toISOString(),
    endDate: endDate.toISOString(),
    previousPeriod: {
      startDate: prevStartDate.toISOString(),
      endDate: prevEndDate.toISOString(),
    },
    metrics: {
      ...currentStats,
      previousPeriodStats: prevStats,
      trends,
    },
  };
};

/**
 * 2. Time-Series Trends (Weekly and Monthly Charts)
 */
export const getTimeSeriesAnalytics = async ({
  userId,
  userEmail = '',
  startDate: startStr,
  endDate: endStr,
  timeframe = '30d',
  role = 'all',
}) => {
  const { startDate, endDate } = parseAnalyticsDateRange(startStr, endStr, timeframe);
  const meetings = await filterMeetingsByQuery(userId, userEmail, startDate, endDate, role);
  const nonCancelled = meetings.filter((m) => m.status !== 'cancelled');

  const meetingIds = nonCancelled.map((m) => m.meetingId || m.meetingCode || String(m._id)).filter(Boolean);
  const polls = await getPollsForMeetings(meetingIds, startDate, endDate);

  // Map polls to meetings for easy lookup
  const pollsByMeetingId = new Map();
  polls.forEach((p) => {
    const mid = p.meetingId;
    if (!pollsByMeetingId.has(mid)) pollsByMeetingId.set(mid, []);
    pollsByMeetingId.get(mid).push(p);
  });

  // Decide bucket granularity based on duration
  const diffDays = Math.max(1, Math.round((endDate - startDate) / (24 * 3600 * 1000)));
  const isDaily = diffDays <= 60;

  // Initialize time-series buckets
  const buckets = new Map();

  if (isDaily) {
    const cur = new Date(startDate);
    cur.setHours(0, 0, 0, 0);
    while (cur <= endDate) {
      const key = cur.toISOString().split('T')[0];
      const label = cur.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      buckets.set(key, {
        date: key,
        label,
        meetingsCount: 0,
        meetingHours: 0,
        meetingMinutes: 0,
        attendeesCount: 0,
        pollsCount: 0,
        votesCount: 0,
      });
      cur.setDate(cur.getDate() + 1);
    }
  } else {
    // Monthly buckets
    const cur = new Date(startDate);
    cur.setDate(1);
    while (cur <= endDate) {
      const key = `${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, '0')}`;
      const label = cur.toLocaleDateString('en-US', { month: 'short', year: '2-digit' });
      buckets.set(key, {
        date: key,
        label,
        meetingsCount: 0,
        meetingHours: 0,
        meetingMinutes: 0,
        attendeesCount: 0,
        pollsCount: 0,
        votesCount: 0,
      });
      cur.setMonth(cur.getMonth() + 1);
    }
  }

  // Populate meeting & attendee metrics into buckets
  nonCancelled.forEach((m) => {
    const mDate = new Date(m.scheduledDate || m.startTime || m.startDateTime || m.createdAt);
    const key = isDaily
      ? mDate.toISOString().split('T')[0]
      : `${mDate.getFullYear()}-${String(mDate.getMonth() + 1).padStart(2, '0')}`;

    if (buckets.has(key)) {
      const bucket = buckets.get(key);
      bucket.meetingsCount += 1;

      const duration = calculateMeetingDurationMinutes(m, endDate);
      bucket.meetingMinutes += duration;
      bucket.meetingHours = Number((bucket.meetingMinutes / 60).toFixed(1));

      const attendees = getMeetingAttendees(m);
      bucket.attendeesCount += attendees.length;

      const mid = m.meetingId || m.meetingCode || String(m._id);
      const mPolls = pollsByMeetingId.get(mid) || [];
      bucket.pollsCount += mPolls.length;
      mPolls.forEach((p) => {
        bucket.votesCount += p.totalVoters !== undefined ? p.totalVoters : (p.votes?.length || 0);
      });
    }
  });

  const series = Array.from(buckets.values());

  // Weekday distribution summary (Monday, Tuesday, ...)
  const weekdayCounts = { Mon: 0, Tue: 0, Wed: 0, Thu: 0, Fri: 0, Sat: 0, Sun: 0 };
  const weekdayHours = { Mon: 0, Tue: 0, Wed: 0, Thu: 0, Fri: 0, Sat: 0, Sun: 0 };
  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  nonCancelled.forEach((m) => {
    const mDate = new Date(m.scheduledDate || m.startTime || m.startDateTime || m.createdAt);
    const dayName = dayNames[mDate.getDay()];
    if (weekdayCounts[dayName] !== undefined) {
      weekdayCounts[dayName] += 1;
      weekdayHours[dayName] += Number((calculateMeetingDurationMinutes(m, endDate) / 60).toFixed(1));
    }
  });

  // Requirement 2: Current Week Daily Breakdown (Mon-Sun of this week)
  const now = new Date();
  const currentDayOfWeek = now.getDay(); // 0 is Sunday
  const distanceToMonday = (currentDayOfWeek + 6) % 7;
  const currentWeekStart = new Date(now);
  currentWeekStart.setDate(now.getDate() - distanceToMonday);
  currentWeekStart.setHours(0, 0, 0, 0);

  const currentWeekDaily = [];
  for (let i = 0; i < 7; i++) {
    const dayDate = new Date(currentWeekStart);
    dayDate.setDate(currentWeekStart.getDate() + i);
    const dateStr = dayDate.toISOString().split('T')[0];
    const dayLabel = dayNames[dayDate.getDay()];

    // Filter meetings on this exact date
    const dayMeetings = nonCancelled.filter((m) => {
      const d = new Date(m.scheduledDate || m.startTime || m.startDateTime || m.createdAt);
      return d.toISOString().split('T')[0] === dateStr;
    });

    let dayHours = 0;
    let dayAttendees = 0;
    dayMeetings.forEach((m) => {
      dayHours += calculateMeetingDurationMinutes(m, endDate) / 60;
      dayAttendees += getMeetingAttendees(m).length;
    });

    currentWeekDaily.push({
      day: dayLabel,
      date: dateStr,
      label: dayDate.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }),
      meetingsCount: dayMeetings.length,
      meetingHours: Number(dayHours.toFixed(1)),
      attendeesCount: dayAttendees,
    });
  }

  // Requirement 2: Monthly breakdown (past 12 months)
  const monthlyBreakdown = [];
  for (let i = 11; i >= 0; i--) {
    const mDate = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${mDate.getFullYear()}-${String(mDate.getMonth() + 1).padStart(2, '0')}`;
    const label = mDate.toLocaleDateString('en-US', { month: 'short', year: '2-digit' });

    const monthMeetings = nonCancelled.filter((m) => {
      const d = new Date(m.scheduledDate || m.startTime || m.startDateTime || m.createdAt);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` === key;
    });

    let mHours = 0;
    let mAttendees = 0;
    monthMeetings.forEach((m) => {
      mHours += calculateMeetingDurationMinutes(m, endDate) / 60;
      mAttendees += getMeetingAttendees(m).length;
    });

    monthlyBreakdown.push({
      key,
      label,
      meetingsCount: monthMeetings.length,
      meetingHours: Number(mHours.toFixed(1)),
      attendeesCount: mAttendees,
    });
  }

  return {
    timeframe,
    startDate: startDate.toISOString(),
    endDate: endDate.toISOString(),
    granularity: isDaily ? 'daily' : 'monthly',
    series,
    currentWeekDaily,
    monthlyBreakdown,
    weekdayDistribution: Object.entries(weekdayCounts).map(([day, count]) => ({
      day,
      count,
      hours: Number(weekdayHours[day].toFixed(1)),
    })),
  };
};

/**
 * 3. Poll Participation Analytics
 */
export const getPollAnalyticsData = async ({
  userId,
  userEmail = '',
  startDate: startStr,
  endDate: endStr,
  timeframe = '30d',
  role = 'all',
}) => {
  const { startDate, endDate } = parseAnalyticsDateRange(startStr, endStr, timeframe);
  const meetings = await filterMeetingsByQuery(userId, userEmail, startDate, endDate, role);

  const meetingMap = new Map();
  meetings.forEach((m) => {
    const id1 = m.meetingId;
    const id2 = m.meetingCode;
    const id3 = String(m._id);
    if (id1) meetingMap.set(id1, m);
    if (id2) meetingMap.set(id2, m);
    if (id3) meetingMap.set(id3, m);
  });

  const meetingIds = meetings.map((m) => m.meetingId || m.meetingCode || String(m._id)).filter(Boolean);
  const rawPolls = await getPollsForMeetings(meetingIds, startDate, endDate);

  let totalVotes = 0;
  const uniqueVoterSet = new Set();

  const formattedPolls = rawPolls.map((poll) => {
    const votes = Array.isArray(poll.votes) ? poll.votes : [];
    const voterCount = poll.totalVoters !== undefined ? poll.totalVoters : votes.length;
    totalVotes += voterCount;

    votes.forEach((v) => {
      if (v.voterId) uniqueVoterSet.add(v.voterId);
    });

    const m = meetingMap.get(poll.meetingId);
    const meetingAttendees = getMeetingAttendees(m);
    const eligibleAttendees = Math.max(1, meetingAttendees.length);
    const participationRate = Math.min(100, Math.round((voterCount / eligibleAttendees) * 100));

    // Calculate option counts and percentages
    const optionCounts = {};
    (poll.options || []).forEach((opt) => {
      optionCounts[opt.id] = 0;
    });

    votes.forEach((v) => {
      if (Array.isArray(v.optionIds)) {
        v.optionIds.forEach((id) => {
          if (optionCounts[id] !== undefined) optionCounts[id]++;
        });
      }
    });

    const options = (poll.options || []).map((opt) => {
      const count = optionCounts[opt.id] || opt.voteCount || 0;
      const pct = voterCount > 0 ? Math.round((count / voterCount) * 100) : 0;
      return {
        id: opt.id,
        text: opt.text,
        voteCount: count,
        percentage: pct,
      };
    });

    return {
      pollId: poll.pollId,
      meetingId: poll.meetingId,
      meetingTitle: m?.title || 'Meeting',
      meetingDate: m?.scheduledDate || m?.startTime || poll.createdAt,
      question: poll.question,
      options,
      type: poll.type || 'single',
      isAnonymous: Boolean(poll.isAnonymous),
      status: poll.status,
      totalVoters: voterCount,
      eligibleAttendees,
      participationRate,
      createdAt: poll.createdAt,
    };
  });

  // Top participated polls leaderboard
  const mostParticipatedPolls = [...formattedPolls]
    .sort((a, b) => b.totalVoters - a.totalVoters)
    .slice(0, 5);

  const totalPolls = formattedPolls.length;
  const averageVotesPerPoll = totalPolls > 0 ? Number((totalVotes / totalPolls).toFixed(1)) : 0;

  // Poll activity over time (grouped by day)
  const pollActivityByDate = new Map();
  formattedPolls.forEach((p) => {
    const dStr = new Date(p.createdAt || p.meetingDate).toISOString().split('T')[0];
    if (!pollActivityByDate.has(dStr)) {
      pollActivityByDate.set(dStr, { date: dStr, pollsCount: 0, votesCount: 0 });
    }
    const rec = pollActivityByDate.get(dStr);
    rec.pollsCount += 1;
    rec.votesCount += p.totalVoters;
  });

  const pollActivityOverTime = Array.from(pollActivityByDate.values()).sort(
    (a, b) => new Date(a.date) - new Date(b.date)
  );

  return {
    totalPolls,
    totalVotes,
    averageVotesPerPoll,
    uniqueVotersCount: uniqueVoterSet.size,
    mostParticipatedPolls,
    pollActivityOverTime,
    polls: formattedPolls,
  };
};

/**
 * 4. Paginated Detailed Meeting Analytics Table
 */
export const getMeetingAnalyticsTable = async ({
  userId,
  userEmail = '',
  startDate: startStr,
  endDate: endStr,
  timeframe = '30d',
  role = 'all',
  search = '',
  status = 'all',
  sortBy = 'date',
  sortOrder = 'desc',
  page = 1,
  limit = 10,
}) => {
  const { startDate, endDate } = parseAnalyticsDateRange(startStr, endStr, timeframe);
  let meetings = await filterMeetingsByQuery(userId, userEmail, startDate, endDate, role);

  // Status filtering
  if (status && status !== 'all') {
    meetings = meetings.filter((m) => m.status === status);
  }

  // Search filtering
  if (search && search.trim()) {
    const q = search.trim().toLowerCase();
    meetings = meetings.filter((m) => {
      const titleMatch = m.title && m.title.toLowerCase().includes(q);
      const codeMatch = m.meetingCode && m.meetingCode.toLowerCase().includes(q);
      const idMatch = m.meetingId && m.meetingId.toLowerCase().includes(q);
      const hostMatch = m.hostName && m.hostName.toLowerCase().includes(q);
      return titleMatch || codeMatch || idMatch || hostMatch;
    });
  }

  const meetingIds = meetings.map((m) => m.meetingId || m.meetingCode || String(m._id)).filter(Boolean);
  const polls = await getPollsForMeetings(meetingIds, startDate, endDate);

  const pollsByMeetingId = new Map();
  polls.forEach((p) => {
    const mid = p.meetingId;
    if (!pollsByMeetingId.has(mid)) pollsByMeetingId.set(mid, []);
    pollsByMeetingId.get(mid).push(p);
  });

  // Enrich each meeting record with computed analytics
  const enrichedMeetings = meetings.map((m) => {
    const mid = m.meetingId || m.meetingCode || String(m._id);
    const durationMinutes = calculateMeetingDurationMinutes(m, endDate);
    const attendees = getMeetingAttendees(m);
    const mPolls = pollsByMeetingId.get(mid) || [];

    let totalPollVotes = 0;
    mPolls.forEach((p) => {
      totalPollVotes += p.totalVoters !== undefined ? p.totalVoters : (p.votes?.length || 0);
    });

    const invitedCount = Array.isArray(m.participants) ? m.participants.length : 0;
    const actualAttendeesCount = attendees.length;
    const attendanceRate =
      invitedCount > 0 ? Math.min(100, Math.round((actualAttendeesCount / invitedCount) * 100)) : 100;

    const mDate = new Date(m.scheduledDate || m.startTime || m.startDateTime || m.createdAt);

    return {
      _id: m._id,
      meetingId: m.meetingId,
      meetingCode: m.meetingCode,
      title: m.title || 'Untitled Meeting',
      status: m.status || 'completed',
      date: mDate.toISOString(),
      startTime: m.startTime || m.startDateTime || mDate,
      endTime: m.endTime || m.endDateTime || null,
      durationMinutes,
      durationFormatted: formatDuration(durationMinutes),
      host: {
        userId: m.hostId || m.host?.userId,
        name: m.hostName || m.host?.name || 'Host',
        email: m.hostEmail || m.host?.email || '',
      },
      invitedCount,
      attendeesCount: actualAttendeesCount,
      attendanceRate,
      pollsCount: mPolls.length,
      pollVotesCount: totalPollVotes,
    };
  });

  // Sorting
  enrichedMeetings.sort((a, b) => {
    let comp = 0;
    if (sortBy === 'duration') {
      comp = a.durationMinutes - b.durationMinutes;
    } else if (sortBy === 'attendees') {
      comp = a.attendeesCount - b.attendeesCount;
    } else if (sortBy === 'polls') {
      comp = a.pollsCount - b.pollsCount;
    } else if (sortBy === 'title') {
      comp = a.title.localeCompare(b.title);
    } else {
      // Default: date
      comp = new Date(a.date).getTime() - new Date(b.date).getTime();
    }
    return sortOrder === 'desc' ? -comp : comp;
  });

  // Pagination
  const pageNum = Math.max(1, Number(page) || 1);
  const pageSize = Math.max(1, Math.min(100, Number(limit) || 10));
  const total = enrichedMeetings.length;
  const totalPages = Math.ceil(total / pageSize) || 1;
  const paginated = enrichedMeetings.slice((pageNum - 1) * pageSize, pageNum * pageSize);

  return {
    page: pageNum,
    limit: pageSize,
    total,
    totalPages,
    meetings: paginated,
  };
};

/**
 * 5. Single Meeting Deep-Dive Analytics with Strict Security & Anonymity
 */
export const getMeetingDetailedAnalytics = async (meetingIdOrCode, userId, userEmail = '') => {
  const { connected } = getDbStatus();
  const normEmail = (userEmail || '').trim().toLowerCase();
  let meeting = null;

  if (connected) {
    meeting = await Meeting.findOne({
      $or: [{ meetingId: meetingIdOrCode }, { meetingCode: meetingIdOrCode }],
    }).lean();
  }

  if (!meeting) {
    meeting = inMemoryMeetings.find(
      (m) => m.meetingId === meetingIdOrCode || m.meetingCode === meetingIdOrCode
    );
  }

  if (!meeting) {
    const error = new Error('Meeting not found');
    error.statusCode = 404;
    throw error;
  }

  // Authorization check: user must be host, cohost, or attendee
  const isHost =
    meeting.hostId === userId ||
    meeting.host?.userId === userId ||
    (normEmail && (meeting.hostEmail?.toLowerCase() === normEmail || meeting.host?.email?.toLowerCase() === normEmail));
  const isCoHost = Array.isArray(meeting.coHosts) && meeting.coHosts.includes(userId);
  const isAttendee =
    Array.isArray(meeting.participants) &&
    meeting.participants.some(
      (p) => p.userId === userId || (normEmail && p.email?.toLowerCase() === normEmail)
    );

  if (!isHost && !isCoHost && !isAttendee) {
    const error = new Error('Unauthorized to view analytics for this meeting');
    error.statusCode = 403;
    throw error;
  }

  const durationMinutes = calculateMeetingDurationMinutes(meeting, new Date());
  const attendees = getMeetingAttendees(meeting);
  const mId = meeting.meetingId || meeting.meetingCode;
  const polls = await getPollsForMeetings([mId], new Date(0), new Date());

  const formattedPolls = polls.map((p) => {
    const votes = Array.isArray(p.votes) ? p.votes : [];
    const voterCount = p.totalVoters !== undefined ? p.totalVoters : votes.length;

    const counts = {};
    (p.options || []).forEach((opt) => {
      counts[opt.id] = 0;
    });

    votes.forEach((v) => {
      if (Array.isArray(v.optionIds)) {
        v.optionIds.forEach((id) => {
          if (counts[id] !== undefined) counts[id]++;
        });
      }
    });

    const options = (p.options || []).map((opt) => {
      const count = counts[opt.id] || opt.voteCount || 0;
      const pct = voterCount > 0 ? Math.round((count / voterCount) * 100) : 0;
      return {
        id: opt.id,
        text: opt.text,
        voteCount: count,
        percentage: pct,
      };
    });

    return {
      pollId: p.pollId,
      question: p.question,
      options,
      type: p.type || 'single',
      isAnonymous: Boolean(p.isAnonymous),
      status: p.status,
      totalVoters: voterCount,
      createdAt: p.createdAt,
    };
  });

  return {
    meeting: {
      meetingId: meeting.meetingId,
      meetingCode: meeting.meetingCode,
      title: meeting.title,
      description: meeting.description || '',
      status: meeting.status,
      scheduledDate: meeting.scheduledDate,
      startTime: meeting.startTime,
      endTime: meeting.endTime,
      durationMinutes,
      durationFormatted: formatDuration(durationMinutes),
      host: {
        userId: meeting.hostId,
        name: meeting.hostName,
        email: meeting.hostEmail,
      },
      invitedCount: meeting.participants?.length || 0,
      attendeesCount: attendees.length,
      attendees,
      polls: formattedPolls,
      recordingsCount: meeting.recordings?.length || 0,
      transcriptsCount: meeting.transcripts?.length || 0,
    },
  };
};
