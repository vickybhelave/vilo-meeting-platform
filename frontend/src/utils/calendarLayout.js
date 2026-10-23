/**
 * Google Calendar layout and calculation utilities
 */

export const HOUR_HEIGHT = 60; // 60px per hour = 1px per minute!

/**
 * Format time like Google Calendar: "9am", "9:30am", "11:15pm"
 */
export const formatGoogleTime = (dateInput) => {
  if (!dateInput) return '';
  const d = new Date(dateInput);
  if (isNaN(d.getTime())) return '';
  const hours = d.getHours();
  const minutes = d.getMinutes();
  const ampm = hours >= 12 ? 'pm' : 'am';
  const h = hours % 12 || 12;
  if (minutes === 0) {
    return `${h}${ampm}`;
  }
  return `${h}:${String(minutes).padStart(2, '0')}${ampm}`;
};

/**
 * Format time range: "9 – 11am", "8:30 – 9:30am", "11:30am – 1pm"
 */
export const formatTimeRange = (startTime, endTime, durationMinutes = 45) => {
  const start = new Date(startTime);
  if (isNaN(start.getTime())) return '';
  const end = endTime
    ? new Date(endTime)
    : new Date(start.getTime() + (Number(durationMinutes) || 45) * 60000);

  const startStr = formatGoogleTime(start);
  const endStr = formatGoogleTime(end);

  // If both have same am/pm, can shorten e.g. "9 – 11am"
  const startAmPm = start.getHours() >= 12 ? 'pm' : 'am';
  const endAmPm = end.getHours() >= 12 ? 'pm' : 'am';

  if (startAmPm === endAmPm && start.getMinutes() === 0) {
    const startH = start.getHours() % 12 || 12;
    return `${startH} – ${endStr}`;
  }

  return `${startStr} – ${endStr}`;
};

/**
 * Get date string "YYYY-MM-DD"
 */
export const getDateKey = (dateInput) => {
  const d = new Date(dateInput);
  if (isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/**
 * Layout overlapping events side-by-side (Google Calendar layout algorithm)
 * Returns array of events with { top, height, leftPercent, widthPercent }
 */
export const computeDayEventPositions = (events, targetDate, hourHeight = HOUR_HEIGHT) => {
  if (!Array.isArray(events) || events.length === 0) return [];

  const targetYear = targetDate.getFullYear();
  const targetMonth = targetDate.getMonth();
  const targetDay = targetDate.getDate();

  const dayStartTimestamp = new Date(targetYear, targetMonth, targetDay, 0, 0, 0, 0).getTime();
  const dayEndTimestamp = new Date(targetYear, targetMonth, targetDay, 23, 59, 59, 999).getTime();

  // Strictly filter and normalize events that occur on targetDate
  const parsedEvents = events
    .map((event) => {
      if (event.status === 'cancelled') return null;

      const s = new Date(event.startTime || event.startDateTime || event.scheduledDate);
      if (isNaN(s.getTime())) return null;

      const dur = Number(event.durationMinutes) || 45;
      const e = event.endTime || event.endDateTime
        ? new Date(event.endTime || event.endDateTime)
        : new Date(s.getTime() + dur * 60000);

      const sTime = s.getTime();
      const eTime = isNaN(e.getTime()) ? sTime + dur * 60000 : e.getTime();

      // Check if event overlaps with target date at all
      if (eTime <= dayStartTimestamp || sTime >= dayEndTimestamp) {
        return null;
      }

      // Calculate start minute within this day (0 - 1440)
      let startMin = 0;
      if (sTime > dayStartTimestamp) {
        startMin = s.getHours() * 60 + s.getMinutes();
      }

      // Calculate end minute within this day
      let endMin = 1440;
      if (eTime < dayEndTimestamp) {
        endMin = e.getHours() * 60 + e.getMinutes();
      }

      if (endMin <= startMin) {
        endMin = Math.min(1440, startMin + Math.max(15, dur));
      }

      return {
        ...event,
        startMin,
        endMin,
        duration: Math.max(15, endMin - startMin),
      };
    })
    .filter(Boolean);

  // Sort by startMin asc, then duration desc
  parsedEvents.sort((a, b) => a.startMin - b.startMin || b.duration - a.duration);

  // Cluster overlapping events together
  const clusters = [];
  let currentCluster = [];
  let clusterEnd = -1;

  parsedEvents.forEach((ev) => {
    if (currentCluster.length === 0) {
      currentCluster.push(ev);
      clusterEnd = ev.endMin;
    } else if (ev.startMin < clusterEnd) {
      currentCluster.push(ev);
      clusterEnd = Math.max(clusterEnd, ev.endMin);
    } else {
      clusters.push(currentCluster);
      currentCluster = [ev];
      clusterEnd = ev.endMin;
    }
  });
  if (currentCluster.length > 0) {
    clusters.push(currentCluster);
  }

  // Within each cluster, assign columns
  const positioned = [];

  clusters.forEach((cluster) => {
    const columns = []; // array of end times for each column

    cluster.forEach((ev) => {
      let placed = false;
      for (let i = 0; i < columns.length; i++) {
        if (columns[i] <= ev.startMin) {
          columns[i] = ev.endMin;
          ev.colIndex = i;
          placed = true;
          break;
        }
      }
      if (!placed) {
        ev.colIndex = columns.length;
        columns.push(ev.endMin);
      }
    });

    const totalCols = columns.length;
    cluster.forEach((ev) => {
      const top = (ev.startMin / 60) * hourHeight;
      const height = Math.max(22, (ev.duration / 60) * hourHeight - 2);
      const widthPercent = 100 / totalCols;
      const leftPercent = ev.colIndex * widthPercent;

      positioned.push({
        ...ev,
        top,
        height,
        leftPercent,
        widthPercent: widthPercent - (totalCols > 1 ? 1 : 0),
        totalCols,
      });
    });
  });

  return positioned;
};

/**
 * Returns the 7 days of the week containing the reference date
 */
export const getWeekDays = (refDate, firstDayOfWeek = 0) => {
  const d = new Date(refDate);
  const currentDay = d.getDay();
  const diff = (currentDay < firstDayOfWeek ? 7 : 0) + currentDay - firstDayOfWeek;

  const startOfWeek = new Date(d);
  startOfWeek.setDate(d.getDate() - diff);
  startOfWeek.setHours(0, 0, 0, 0);

  const days = [];
  for (let i = 0; i < 7; i++) {
    const day = new Date(startOfWeek);
    day.setDate(startOfWeek.getDate() + i);
    days.push(day);
  }
  return days;
};

/**
 * Returns month grid matrix of dates
 */
export const getMonthGrid = (year, month, firstDayOfWeek = 0) => {
  const firstDay = new Date(year, month, 1);
  const lastDay = new Date(year, month + 1, 0);
  const daysInMonth = lastDay.getDate();

  let startOffset = firstDay.getDay() - firstDayOfWeek;
  if (startOffset < 0) startOffset += 7;

  const days = [];

  // Previous month filler days
  const prevMonthLastDay = new Date(year, month, 0).getDate();
  for (let i = startOffset - 1; i >= 0; i--) {
    days.push({
      date: new Date(year, month - 1, prevMonthLastDay - i),
      isCurrentMonth: false,
    });
  }

  // Current month days
  for (let d = 1; d <= daysInMonth; d++) {
    days.push({
      date: new Date(year, month, d),
      isCurrentMonth: true,
    });
  }

  // Next month filler days (fill up to multiple of 7)
  const remaining = (7 - (days.length % 7)) % 7;
  for (let i = 1; i <= remaining; i++) {
    days.push({
      date: new Date(year, month + 1, i),
      isCurrentMonth: false,
    });
  }

  return days;
};
