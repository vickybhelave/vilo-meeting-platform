/**
 * Recurring meetings generation, conflict detection, and summarization utilities
 */

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

/**
 * Format human-readable summary of recurrence rules
 */
export const formatRecurrenceSummary = (rule, startDate = new Date()) => {
  if (!rule || rule.pattern === 'none' || !rule.pattern) {
    return 'Does not repeat';
  }

  const d = new Date(startDate);
  const dayName = DAY_NAMES[d.getDay()] || 'day';
  const dayOfMonth = d.getDate();
  const monthName = MONTH_NAMES[d.getMonth()] || '';
  const interval = Number(rule.interval) || 1;

  let base = '';
  switch (rule.pattern) {
    case 'daily':
      base = interval === 1 ? 'Daily' : `Every ${interval} days`;
      break;
    case 'weekday':
      base = 'Every weekday (Monday–Friday)';
      break;
    case 'weekly':
      if (Array.isArray(rule.daysOfWeek) && rule.daysOfWeek.length > 0) {
        const days = rule.daysOfWeek.map((idx) => DAY_NAMES[idx]).join(', ');
        base = interval === 1 ? `Weekly on ${days}` : `Every ${interval} weeks on ${days}`;
      } else {
        base = interval === 1 ? `Weekly on ${dayName}` : `Every ${interval} weeks on ${dayName}`;
      }
      break;
    case 'biweekly':
      base = `Every 2 weeks on ${dayName}`;
      break;
    case 'monthly':
      base = interval === 1 ? `Monthly on day ${dayOfMonth}` : `Every ${interval} months on day ${dayOfMonth}`;
      break;
    case 'yearly':
      base = `Yearly on ${monthName} ${dayOfMonth}`;
      break;
    case 'custom': {
      const unit = rule.unit || 'week';
      if (unit === 'day') {
        base = interval === 1 ? 'Daily' : `Every ${interval} days`;
      } else if (unit === 'week') {
        const days = (rule.daysOfWeek?.length ? rule.daysOfWeek : [d.getDay()])
          .map((idx) => DAY_NAMES[idx])
          .join(', ');
        base = interval === 1 ? `Weekly on ${days}` : `Every ${interval} weeks on ${days}`;
      } else if (unit === 'month') {
        base = interval === 1 ? `Monthly on day ${dayOfMonth}` : `Every ${interval} months on day ${dayOfMonth}`;
      } else if (unit === 'year') {
        base = interval === 1 ? `Yearly on ${monthName} ${dayOfMonth}` : `Every ${interval} years on ${monthName} ${dayOfMonth}`;
      }
      break;
    }
    default:
      base = 'Recurring meeting';
  }

  // Append end condition summary
  if (rule.endType === 'count' && rule.count) {
    return `${base}, ${rule.count} occurrences`;
  }
  if (rule.endType === 'date' && rule.endDate) {
    const endD = new Date(rule.endDate);
    if (!isNaN(endD.getTime())) {
      return `${base} until ${endD.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`;
    }
  }

  return base;
};

/**
 * Normalize and parse recurrence rule input
 */
export const normalizeRecurrenceRule = (input, startDate = new Date()) => {
  if (!input) {
    return { pattern: 'none', interval: 1, unit: 'week', daysOfWeek: [], endType: 'never', count: null, endDate: null, summary: 'Does not repeat' };
  }

  if (typeof input === 'string') {
    if (input === 'none') {
      return { pattern: 'none', interval: 1, unit: 'week', daysOfWeek: [], endType: 'never', count: null, endDate: null, summary: 'Does not repeat' };
    }
    input = { pattern: input };
  }

  const d = new Date(startDate);
  const pattern = input.pattern || 'none';
  const interval = Math.max(1, Number(input.interval) || 1);
  let unit = input.unit || 'week';

  if (pattern === 'daily') unit = 'day';
  else if (pattern === 'weekly' || pattern === 'biweekly' || pattern === 'weekday') unit = 'week';
  else if (pattern === 'monthly') unit = 'month';
  else if (pattern === 'yearly') unit = 'year';

  let daysOfWeek = Array.isArray(input.daysOfWeek) ? input.daysOfWeek.map(Number).filter((n) => !isNaN(n) && n >= 0 && n <= 6) : [];

  if (pattern === 'weekday') {
    daysOfWeek = [1, 2, 3, 4, 5]; // Mon - Fri
  } else if ((pattern === 'weekly' || pattern === 'biweekly') && daysOfWeek.length === 0) {
    daysOfWeek = [d.getDay()];
  }

  let endType = input.endType;
  if (endType === 'untilDate' || (!endType && input.endDate)) {
    endType = 'date';
  } else if (!['never', 'date', 'count'].includes(endType)) {
    endType = input.endDate ? 'date' : input.count ? 'count' : 'never';
  }

  let count = input.count ? Math.max(1, Math.min(100, Number(input.count))) : null;
  let endDate = input.endDate ? new Date(input.endDate) : null;
  if (endDate && isNaN(endDate.getTime())) endDate = null;
  if (endType === 'date' && !endDate) endType = 'never';

  const rule = {
    pattern,
    interval: pattern === 'biweekly' ? 2 : interval,
    unit,
    daysOfWeek,
    endType,
    count,
    endDate,
  };

  rule.summary = formatRecurrenceSummary(rule, d);
  return rule;
};

/**
 * Generate discrete occurrences for a recurrence rule
 * Preserves the exact local wall-clock time (e.g. 10:00 AM) across occurrences
 */
export const generateRecurrenceOccurrences = ({
  startDate,
  startTime,
  endTime,
  durationMinutes = 45,
  recurrence,
  maxLimit = 52,
}) => {
  const start = new Date(startTime || startDate || Date.now());
  const dur = Number(durationMinutes) || 45;
  const durMs = dur * 60000;

  const rule = normalizeRecurrenceRule(recurrence, start);

  // If non-recurring, return single occurrence
  if (rule.pattern === 'none') {
    return [
      {
        occurrenceIndex: 0,
        start,
        end: endTime ? new Date(endTime) : new Date(start.getTime() + durMs),
        durationMinutes: dur,
        isRecurring: false,
      },
    ];
  }

  const occurrences = [];
  const startHour = start.getHours();
  const startMin = start.getMinutes();
  const startSec = start.getSeconds();

  // Safety platform limits to avoid infinite loops or runaway storage
  const maxOccurrences = Math.min(
    rule.endType === 'count' && rule.count ? rule.count : maxLimit,
    100
  );

  // Max 1 year into the future
  const maxFutureTimestamp = start.getTime() + 366 * 24 * 60 * 60 * 1000;
  const endDateTimestamp = rule.endType === 'date' && rule.endDate
    ? new Date(rule.endDate).setHours(23, 59, 59, 999)
    : maxFutureTimestamp;

  const effectiveEndTimestamp = Math.min(maxFutureTimestamp, endDateTimestamp);

  // Always include occurrence 0 (the first occurrence)
  occurrences.push({
    occurrenceIndex: 0,
    start: new Date(start.getTime()),
    end: new Date(start.getTime() + durMs),
    durationMinutes: dur,
    isRecurring: true,
  });

  if (maxOccurrences <= 1) {
    return occurrences;
  }

  if (rule.pattern === 'daily' || (rule.pattern === 'custom' && rule.unit === 'day')) {
    const stepDays = rule.interval || 1;
    let curr = new Date(start.getTime());

    while (occurrences.length < maxOccurrences) {
      curr.setDate(curr.getDate() + stepDays);
      const occStart = new Date(curr.getFullYear(), curr.getMonth(), curr.getDate(), startHour, startMin, startSec);
      if (occStart.getTime() > effectiveEndTimestamp) break;

      occurrences.push({
        occurrenceIndex: occurrences.length,
        start: occStart,
        end: new Date(occStart.getTime() + durMs),
        durationMinutes: dur,
        isRecurring: true,
      });
    }
  } else if (rule.pattern === 'weekday') {
    let curr = new Date(start.getTime());

    while (occurrences.length < maxOccurrences) {
      curr.setDate(curr.getDate() + 1);
      const dayOfWeek = curr.getDay();
      if (dayOfWeek === 0 || dayOfWeek === 6) continue; // Skip Saturday & Sunday

      const occStart = new Date(curr.getFullYear(), curr.getMonth(), curr.getDate(), startHour, startMin, startSec);
      if (occStart.getTime() > effectiveEndTimestamp) break;

      occurrences.push({
        occurrenceIndex: occurrences.length,
        start: occStart,
        end: new Date(occStart.getTime() + durMs),
        durationMinutes: dur,
        isRecurring: true,
      });
    }
  } else if (
    rule.pattern === 'weekly' ||
    rule.pattern === 'biweekly' ||
    (rule.pattern === 'custom' && rule.unit === 'week')
  ) {
    const stepWeeks = rule.interval || 1;
    const selectedDays = rule.daysOfWeek?.length ? [...rule.daysOfWeek].sort((a, b) => a - b) : [start.getDay()];

    // Generate by advancing week by week
    let weekStart = new Date(start.getFullYear(), start.getMonth(), start.getDate());
    // Find the Sunday of the current week
    weekStart.setDate(weekStart.getDate() - weekStart.getDay());

    let weekIdx = 0;
    while (occurrences.length < maxOccurrences && weekIdx < 54) {
      const currentWeekSunday = new Date(weekStart.getTime());
      currentWeekSunday.setDate(currentWeekSunday.getDate() + weekIdx * 7);

      for (const dayNum of selectedDays) {
        const candidateDate = new Date(currentWeekSunday.getTime());
        candidateDate.setDate(candidateDate.getDate() + dayNum);
        const occStart = new Date(
          candidateDate.getFullYear(),
          candidateDate.getMonth(),
          candidateDate.getDate(),
          startHour,
          startMin,
          startSec
        );

        // Skip occurrences that are before the first occurrence start
        if (occStart.getTime() <= start.getTime()) continue;
        if (occStart.getTime() > effectiveEndTimestamp) break;

        occurrences.push({
          occurrenceIndex: occurrences.length,
          start: occStart,
          end: new Date(occStart.getTime() + durMs),
          durationMinutes: dur,
          isRecurring: true,
        });

        if (occurrences.length >= maxOccurrences) break;
      }

      weekIdx += stepWeeks;
    }
  } else if (rule.pattern === 'monthly' || (rule.pattern === 'custom' && rule.unit === 'month')) {
    const stepMonths = rule.interval || 1;
    const targetDayOfMonth = start.getDate();
    let monthOffset = stepMonths;

    while (occurrences.length < maxOccurrences) {
      const targetYear = start.getFullYear() + Math.floor((start.getMonth() + monthOffset) / 12);
      const targetMonth = (start.getMonth() + monthOffset) % 12;

      // Handle month lengths (e.g. 31st on a 30-day month clamps to last day)
      const daysInTargetMonth = new Date(targetYear, targetMonth + 1, 0).getDate();
      const actualDay = Math.min(targetDayOfMonth, daysInTargetMonth);

      const occStart = new Date(targetYear, targetMonth, actualDay, startHour, startMin, startSec);
      if (occStart.getTime() > effectiveEndTimestamp) break;

      occurrences.push({
        occurrenceIndex: occurrences.length,
        start: occStart,
        end: new Date(occStart.getTime() + durMs),
        durationMinutes: dur,
        isRecurring: true,
      });

      monthOffset += stepMonths;
    }
  } else if (rule.pattern === 'yearly' || (rule.pattern === 'custom' && rule.unit === 'year')) {
    const stepYears = rule.interval || 1;
    let yearOffset = stepYears;

    while (occurrences.length < maxOccurrences) {
      const targetYear = start.getFullYear() + yearOffset;
      const targetMonth = start.getMonth();
      const targetDay = start.getDate();

      const daysInMonth = new Date(targetYear, targetMonth + 1, 0).getDate();
      const actualDay = Math.min(targetDay, daysInMonth);

      const occStart = new Date(targetYear, targetMonth, actualDay, startHour, startMin, startSec);
      if (occStart.getTime() > effectiveEndTimestamp) break;

      occurrences.push({
        occurrenceIndex: occurrences.length,
        start: occStart,
        end: new Date(occStart.getTime() + durMs),
        durationMinutes: dur,
        isRecurring: true,
      });

      yearOffset += stepYears;
    }
  }

  return occurrences;
};

/**
 * Check a list of occurrences for scheduling conflicts against existing meetings
 */
export const checkOccurrencesConflicts = (occurrences, existingMeetings = [], excludeSeriesId = null) => {
  const conflicts = [];

  for (const occ of occurrences) {
    const occStartMs = new Date(occ.start).getTime();
    const occEndMs = new Date(occ.end).getTime();

    const colliding = existingMeetings.find((m) => {
      if (m.status === 'cancelled') return false;
      if (m.availabilityStatus === 'available') return false;
      if (excludeSeriesId && m.seriesId === excludeSeriesId) return false;

      const mStart = new Date(m.startTime || m.startDateTime || m.scheduledDate).getTime();
      const mEnd = new Date(
        m.endTime || m.endDateTime || mStart + (Number(m.durationMinutes) || 45) * 60000
      ).getTime();

      return occStartMs < mEnd && occEndMs > mStart;
    });

    if (colliding) {
      conflicts.push({
        occurrenceIndex: occ.occurrenceIndex,
        date: new Date(occ.start).toISOString().split('T')[0],
        time: `${new Date(occ.start).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} - ${new Date(occ.end).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
        conflictingMeetingTitle: colliding.title || 'Existing Meeting',
        conflictingMeetingId: colliding.meetingId || colliding._id,
      });
    }
  }

  return {
    hasConflicts: conflicts.length > 0,
    conflicts,
    conflictsCount: conflicts.length,
  };
};
