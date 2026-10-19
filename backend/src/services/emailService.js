import nodemailer from 'nodemailer';
import EmailLog, { inMemoryEmailLogs } from '../models/EmailLog.js';
import { getDbStatus } from '../config/db.js';
import { logger } from '../utils/logger.js';

const DEFAULT_SENDER_EMAIL = 'bhelavevicky66@gmail.com';
const DEFAULT_SENDER_NAME = 'Vicky Bhelave';
const DEFAULT_SENDER = `"${DEFAULT_SENDER_NAME}" <${DEFAULT_SENDER_EMAIL}>`;

/**
 * Configure and cache Nodemailer transporter
 */
let cachedTransporter = null;

export const getTransporter = async () => {
  if (cachedTransporter) return cachedTransporter;

  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_SECURE } = process.env;

  if (SMTP_HOST && SMTP_USER && SMTP_PASS) {
    logger.info(`[Email] Initializing SMTP Transport using host: ${SMTP_HOST}:${SMTP_PORT || 587}`);
    cachedTransporter = nodemailer.createTransport({
      host: SMTP_HOST,
      port: Number(SMTP_PORT) || 587,
      secure: SMTP_SECURE === 'true' || Number(SMTP_PORT) === 465,
      auth: {
        user: SMTP_USER,
        pass: SMTP_PASS,
      },
    });
    return cachedTransporter;
  }

  // If GMAIL_APP_PASS is set with Gmail user
  if (SMTP_USER && SMTP_USER.includes('@gmail.com') && SMTP_PASS) {
    logger.info(`[Email] Initializing Gmail Service with user ${SMTP_USER}`);
    cachedTransporter = nodemailer.createTransport({
      service: 'gmail',
      auth: {
        user: SMTP_USER,
        pass: SMTP_PASS,
      },
    });
    return cachedTransporter;
  }

  // Graceful development / sandbox test transport
  logger.info('[Email] Creating test/sandbox email transport. Real delivery occurs when SMTP credentials are provided in .env');
  cachedTransporter = nodemailer.createTransport({
    streamTransport: true,
    newline: 'windows',
    buffer: true,
  });

  return cachedTransporter;
};

/**
 * Generate RFC 5545 standard .ics calendar invite string
 */
export const generateIcsContent = ({
  meetingId,
  title,
  description,
  startDateTime,
  endDateTime,
  meetingUrl,
  hostName = DEFAULT_SENDER_NAME,
  hostEmail = DEFAULT_SENDER_EMAIL,
  status = 'CONFIRMED',
}) => {
  const formatDateToICS = (date) => {
    const d = new Date(date);
    return d.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
  };

  const nowICS = formatDateToICS(new Date());
  const startICS = formatDateToICS(startDateTime);
  const endICS = formatDateToICS(endDateTime);
  const uid = `${meetingId}-${Date.now()}@meetflow.app`;

  const cleanDesc = (description || 'Online Video Meeting').replace(/\r?\n/g, '\\n');
  const cleanTitle = (title || 'Scheduled Meeting').replace(/\r?\n/g, ' ');

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//MeetFlow//Meeting Scheduler//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:REQUEST',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${nowICS}`,
    `DTSTART:${startICS}`,
    `DTEND:${endICS}`,
    `SUMMARY:${cleanTitle}`,
    `DESCRIPTION:${cleanDesc}\\n\\nJoin URL: ${meetingUrl}`,
    `LOCATION:${meetingUrl}`,
    `ORGANIZER;CN="${hostName}":mailto:${hostEmail}`,
    `STATUS:${status}`,
    'BEGIN:VALARM',
    'TRIGGER:-PT15M',
    'ACTION:DISPLAY',
    'DESCRIPTION:Meeting Reminder in 15 minutes',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
};

/**
 * Log email delivery attempt into database
 */
export const recordEmailLog = async ({
  meetingId,
  recipientEmail,
  recipientName = '',
  emailType,
  deliveryStatus,
  providerMessageId = '',
  errorMessage = '',
  subject = '',
}) => {
  const logData = {
    meetingId: String(meetingId),
    recipientEmail: recipientEmail.toLowerCase().trim(),
    recipientName,
    emailType,
    deliveryStatus,
    providerMessageId,
    errorMessage,
    subject,
    sentAt: new Date(),
  };

  try {
    const { connected } = getDbStatus();
    if (connected) {
      await EmailLog.create(logData);
    } else {
      inMemoryEmailLogs.push({
        _id: 'elog_' + Date.now() + Math.random().toString(36).substring(2, 6),
        ...logData,
      });
    }
  } catch (err) {
    logger.error(`[Email Log] Failed to save log: ${err.message}`);
  }
};

/**
 * Format Date & Time for email body
 */
const formatDisplayDate = (date, timeZone) => {
  try {
    return new Date(date).toLocaleDateString('en-US', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      timeZone: timeZone && timeZone !== 'UTC' ? timeZone : undefined,
    });
  } catch {
    return new Date(date).toDateString();
  }
};

const formatDisplayTime = (date, timeZone) => {
  try {
    return new Date(date).toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
      timeZone: timeZone && timeZone !== 'UTC' ? timeZone : undefined,
    });
  } catch {
    return new Date(date).toTimeString().substring(0, 5);
  }
};

/**
 * Send meeting invitation emails to a list of participants
 */
export const sendMeetingInvitationsEmail = async (meeting, recipients, host, options = {}) => {
  const results = {
    total: recipients.length,
    sent: 0,
    failed: 0,
    details: [],
  };

  if (!recipients || recipients.length === 0) {
    return results;
  }

  const transporter = await getTransporter();
  const baseUrl = (process.env.APP_BASE_URL || process.env.CLIENT_URL || 'http://localhost:3000').replace(/\/$/, '');
  
  // Determine meeting join URL (external vs built-in)
  let directJoinUrl = meeting.externalMeetingUrl;
  if (!directJoinUrl || meeting.meetingProvider === 'builtin') {
    directJoinUrl = `${baseUrl}/meet/${meeting.meetingCode || meeting.meetingId}`;
  }

  const detailsPageUrl = `${baseUrl}/dashboard`;
  const hostName = host?.name || DEFAULT_SENDER_NAME;
  const senderEmail = process.env.EMAIL_FROM || DEFAULT_SENDER;
  const timeZone = meeting.timeZone || 'UTC';

  const dateStr = formatDisplayDate(meeting.startTime || meeting.scheduledDate, timeZone);
  const startTimeStr = formatDisplayTime(meeting.startTime || meeting.scheduledDate, timeZone);
  const endTimeStr = formatDisplayTime(meeting.endTime || meeting.startTime, timeZone);

  // Generate .ics attachment
  const icsString = generateIcsContent({
    meetingId: meeting.meetingId || meeting._id,
    title: meeting.title,
    description: meeting.description,
    startDateTime: meeting.startTime || meeting.scheduledDate,
    endDateTime: meeting.endTime || meeting.startTime,
    meetingUrl: directJoinUrl,
    hostName,
    hostEmail: DEFAULT_SENDER_EMAIL,
  });

  for (const recipient of recipients) {
    const email = (typeof recipient === 'string' ? recipient : recipient.email)?.trim().toLowerCase();
    const name = typeof recipient === 'object' && recipient.name ? recipient.name : email.split('@')[0];

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!email || !emailRegex.test(email)) {
      results.failed += 1;
      results.details.push({ email, status: 'failed', error: 'Invalid email address' });
      await recordEmailLog({
        meetingId: meeting.meetingId || meeting._id,
        recipientEmail: email || 'unknown',
        recipientName: name,
        emailType: 'invitation',
        deliveryStatus: 'failed',
        errorMessage: 'Invalid email address',
      });
      continue;
    }

    const subject = `Invitation: ${meeting.title} — ${dateStr}`;

    const textBody = `
Hello ${name},

You have been invited to a meeting by ${hostName}.

Meeting Details:
Title: ${meeting.title}
Date: ${dateStr}
Time: ${startTimeStr} – ${endTimeStr}
Time Zone: ${timeZone}
Duration: ${meeting.durationMinutes || 45} minutes
Meeting Code: ${meeting.meetingCode || 'N/A'}
${meeting.passcode ? `Passcode: ${meeting.passcode}\n` : ''}
Agenda: ${meeting.description || 'General Discussion & Synchronization'}

Click the link below to join the meeting:
${directJoinUrl}

View meeting details: ${detailsPageUrl}

We look forward to seeing you.

Regards,
${DEFAULT_SENDER_NAME}
Meeting Organizer
${DEFAULT_SENDER_EMAIL}
`.trim();

    const htmlBody = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>Meeting Invitation</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; color: #1e293b; margin: 0; padding: 24px; line-height: 1.6; }
    .card { max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 16px; border: 1px solid #e2e8f0; overflow: hidden; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05); }
    .header { background: #4f46e5; color: #ffffff; padding: 28px; text-align: left; }
    .header h1 { margin: 0; font-size: 20px; font-weight: 700; }
    .header p { margin: 6px 0 0; font-size: 13px; color: #e0e7ff; }
    .content { padding: 32px 28px; }
    .details-box { background: #f8fafc; border-left: 4px solid #4f46e5; border-radius: 8px; padding: 18px; margin: 20px 0; }
    .detail-row { display: flex; margin-bottom: 8px; font-size: 14px; }
    .detail-label { width: 110px; font-weight: 600; color: #64748b; shrink: 0; }
    .detail-value { color: #0f172a; font-weight: 500; }
    .code-box { background: #eef2ff; border: 1px dashed #6366f1; border-radius: 8px; padding: 12px; text-align: center; margin: 18px 0; font-family: monospace; font-size: 22px; font-weight: 800; color: #4338ca; letter-spacing: 2px; }
    .btn-container { text-align: center; margin: 28px 0 16px; }
    .join-btn { background-color: #4f46e5; color: #ffffff !important; text-decoration: none; padding: 14px 32px; border-radius: 12px; font-weight: 700; font-size: 15px; display: inline-block; box-shadow: 0 4px 10px rgba(79, 70, 229, 0.3); }
    .footer { padding: 20px 28px; background: #f8fafc; border-top: 1px solid #e2e8f0; font-size: 12px; color: #64748b; }
  </style>
</head>
<body>
  <div class="card">
    <div class="header">
      <h1>Meeting Invitation</h1>
      <p>Hosted by ${hostName}</p>
    </div>
    <div class="content">
      <p style="font-size: 15px;">Hello <strong>${name}</strong>,</p>
      <p>You have been invited to a meeting by <strong>${hostName}</strong>.</p>

      <div class="details-box">
        <div class="detail-row">
          <span class="detail-label">Title:</span>
          <span class="detail-value"><strong>${meeting.title}</strong></span>
        </div>
        <div class="detail-row">
          <span class="detail-label">Date:</span>
          <span class="detail-value">${dateStr}</span>
        </div>
        <div class="detail-row">
          <span class="detail-label">Time:</span>
          <span class="detail-value">${startTimeStr} – ${endTimeStr}</span>
        </div>
        <div class="detail-row">
          <span class="detail-label">Time Zone:</span>
          <span class="detail-value">${timeZone}</span>
        </div>
        <div class="detail-row">
          <span class="detail-label">Duration:</span>
          <span class="detail-value">${meeting.durationMinutes || 45} mins</span>
        </div>
        <div class="detail-row">
          <span class="detail-label">Recipient:</span>
          <span class="detail-value">${email}</span>
        </div>
        ${meeting.passcode ? `
        <div class="detail-row">
          <span class="detail-label">Passcode:</span>
          <span class="detail-value"><code>${meeting.passcode}</code></span>
        </div>` : ''}
        <div class="detail-row" style="margin-top: 8px;">
          <span class="detail-label">Agenda:</span>
          <span class="detail-value">${meeting.description || 'General Meeting & Collaboration'}</span>
        </div>
      </div>

      ${meeting.meetingCode ? `
      <div style="text-align: center; margin-top: 16px;">
        <span style="font-size: 11px; font-weight: 700; color: #64748b; text-transform: uppercase;">6-Digit Meeting Code</span>
        <div class="code-box">${meeting.meetingCode}</div>
      </div>` : ''}

      <div class="btn-container">
        <a href="${directJoinUrl}" class="join-btn" target="_blank">JOIN MEETING</a>
      </div>

      <p style="font-size: 12px; color: #64748b; text-align: center;">
        Can't click the button? Copy and paste this link in your browser:<br/>
        <a href="${directJoinUrl}" style="color: #4f46e5; word-break: break-all;">${directJoinUrl}</a>
      </p>

      <p style="margin-top: 24px; font-size: 14px;">We look forward to seeing you.</p>
      <p style="margin: 0; font-size: 14px;">
        Regards,<br/>
        <strong>${DEFAULT_SENDER_NAME}</strong><br/>
        <span style="color: #64748b; font-size: 13px;">Meeting Organizer &middot; ${DEFAULT_SENDER_EMAIL}</span>
      </p>
    </div>
    <div class="footer">
      This is an automated invitation sent to ${email} for "${meeting.title}". Calendar invite (.ics) attached.
    </div>
  </div>
</body>
</html>
`.trim();

    try {
      const mailOptions = {
        from: senderEmail,
        to: email,
        replyTo: DEFAULT_SENDER_EMAIL,
        subject,
        text: textBody,
        html: htmlBody,
        icalEvent: {
          filename: 'invitation.ics',
          method: 'REQUEST',
          content: icsString,
        },
        attachments: [
          {
            filename: 'meeting.ics',
            content: icsString,
            contentType: 'text/calendar; charset=utf-8; method=REQUEST',
          },
        ],
      };

      const info = await transporter.sendMail(mailOptions);
      const messageId = info?.messageId || `msg_${Date.now()}`;

      results.sent += 1;
      results.details.push({ email, status: 'sent', messageId });

      await recordEmailLog({
        meetingId: meeting.meetingId || meeting._id,
        recipientEmail: email,
        recipientName: name,
        emailType: 'invitation',
        deliveryStatus: 'sent',
        providerMessageId: messageId,
        subject,
      });

      logger.info(`[Email] Invitation successfully sent to ${email} (MessageId: ${messageId})`);
    } catch (sendErr) {
      results.failed += 1;
      results.details.push({ email, status: 'failed', error: sendErr.message });

      await recordEmailLog({
        meetingId: meeting.meetingId || meeting._id,
        recipientEmail: email,
        recipientName: name,
        emailType: 'invitation',
        deliveryStatus: 'failed',
        errorMessage: sendErr.message,
        subject,
      });

      logger.error(`[Email] Failed to send invitation to ${email}: ${sendErr.message}`);
    }
  }

  return results;
};

/**
 * Send cancellation email to all participants
 */
export const sendMeetingCancellationEmail = async (meeting, host) => {
  if (!meeting.participants || meeting.participants.length === 0) return { sent: 0 };

  const recipients = meeting.participants.filter(
    (p) => p.email && p.email.toLowerCase() !== host.email.toLowerCase()
  );
  if (recipients.length === 0) return { sent: 0 };

  const transporter = await getTransporter();
  const hostName = host?.name || DEFAULT_SENDER_NAME;
  const senderEmail = process.env.EMAIL_FROM || DEFAULT_SENDER;
  const timeZone = meeting.timeZone || 'UTC';
  const dateStr = formatDisplayDate(meeting.startTime || meeting.scheduledDate, timeZone);

  let sent = 0;
  for (const recipient of recipients) {
    const email = recipient.email.toLowerCase().trim();
    const name = recipient.name || email.split('@')[0];
    const subject = `Cancelled: Meeting "${meeting.title}" — ${dateStr}`;

    const textBody = `
Hello ${name},

Please note that the following meeting has been CANCELLED by ${hostName}:

Meeting: ${meeting.title}
Originally Scheduled: ${dateStr}
Time Zone: ${timeZone}

If you have any questions, please reach out to ${hostName}.

Regards,
${DEFAULT_SENDER_NAME}
Meeting Organizer
${DEFAULT_SENDER_EMAIL}
`.trim();

    try {
      await transporter.sendMail({
        from: senderEmail,
        to: email,
        subject,
        text: textBody,
      });
      sent += 1;
      await recordEmailLog({
        meetingId: meeting.meetingId || meeting._id,
        recipientEmail: email,
        recipientName: name,
        emailType: 'cancellation',
        deliveryStatus: 'sent',
        subject,
      });
    } catch (err) {
      await recordEmailLog({
        meetingId: meeting.meetingId || meeting._id,
        recipientEmail: email,
        recipientName: name,
        emailType: 'cancellation',
        deliveryStatus: 'failed',
        errorMessage: err.message,
        subject,
      });
    }
  }

  return { sent };
};

/**
 * Send meeting update/rescheduled email to participants
 */
export const sendMeetingUpdateEmail = async (meeting, host) => {
  if (!meeting.participants || meeting.participants.length === 0) return { sent: 0 };

  const recipients = meeting.participants.filter(
    (p) => p.email && p.email.toLowerCase() !== host.email.toLowerCase()
  );
  if (recipients.length === 0) return { sent: 0 };

  const transporter = await getTransporter();
  const baseUrl = (process.env.APP_BASE_URL || process.env.CLIENT_URL || 'http://localhost:3000').replace(/\/$/, '');
  const directJoinUrl = meeting.externalMeetingUrl || `${baseUrl}/meet/${meeting.meetingCode || meeting.meetingId}`;
  const hostName = host?.name || DEFAULT_SENDER_NAME;
  const senderEmail = process.env.EMAIL_FROM || DEFAULT_SENDER;
  const timeZone = meeting.timeZone || 'UTC';

  const dateStr = formatDisplayDate(meeting.startTime || meeting.scheduledDate, timeZone);
  const startTimeStr = formatDisplayTime(meeting.startTime || meeting.scheduledDate, timeZone);
  const endTimeStr = formatDisplayTime(meeting.endTime || meeting.startTime, timeZone);

  let sent = 0;
  for (const recipient of recipients) {
    const email = recipient.email.toLowerCase().trim();
    const name = recipient.name || email.split('@')[0];
    const subject = `Updated: Meeting Details Changed for "${meeting.title}"`;

    const textBody = `
Hello ${name},

The details for the meeting "${meeting.title}" have been updated by ${hostName}.

Updated Schedule:
Date: ${dateStr}
Time: ${startTimeStr} – ${endTimeStr} (${timeZone})
Duration: ${meeting.durationMinutes || 45} mins
Meeting Code: ${meeting.meetingCode || 'N/A'}

Join Meeting Link:
${directJoinUrl}

Regards,
${DEFAULT_SENDER_NAME}
Meeting Organizer
${DEFAULT_SENDER_EMAIL}
`.trim();

    try {
      await transporter.sendMail({
        from: senderEmail,
        to: email,
        subject,
        text: textBody,
      });
      sent += 1;
      await recordEmailLog({
        meetingId: meeting.meetingId || meeting._id,
        recipientEmail: email,
        recipientName: name,
        emailType: 'update',
        deliveryStatus: 'sent',
        subject,
      });
    } catch (err) {
      await recordEmailLog({
        meetingId: meeting.meetingId || meeting._id,
        recipientEmail: email,
        recipientName: name,
        emailType: 'update',
        deliveryStatus: 'failed',
        errorMessage: err.message,
        subject,
      });
    }
  }

  return { sent };
};

/**
 * Send automatic 15-minute meeting reminder email to participants
 */
export const sendMeetingReminderEmail = async (meeting) => {
  if (!meeting.participants || meeting.participants.length === 0) return { sent: 0 };
  if (meeting.status === 'cancelled') return { sent: 0 };

  const recipients = meeting.participants.filter((p) => p.email);
  if (recipients.length === 0) return { sent: 0 };

  const transporter = await getTransporter();
  const baseUrl = (process.env.APP_BASE_URL || process.env.CLIENT_URL || 'http://localhost:3000').replace(/\/$/, '');
  const directJoinUrl = meeting.externalMeetingUrl || `${baseUrl}/meet/${meeting.meetingCode || meeting.meetingId}`;
  const senderEmail = process.env.EMAIL_FROM || DEFAULT_SENDER;
  const timeZone = meeting.timeZone || 'UTC';
  const startTimeStr = formatDisplayTime(meeting.startTime || meeting.scheduledDate, timeZone);

  let sent = 0;
  for (const recipient of recipients) {
    const email = recipient.email.toLowerCase().trim();
    const name = recipient.name || email.split('@')[0];
    const subject = `Reminder: "${meeting.title}" starts in 15 minutes at ${startTimeStr}`;

    const textBody = `
Hello ${name},

This is a friendly reminder that your meeting "${meeting.title}" is starting in approximately 15 minutes.

Start Time: ${startTimeStr} (${timeZone})
Meeting Code: ${meeting.meetingCode || 'N/A'}
${meeting.passcode ? `Passcode: ${meeting.passcode}\n` : ''}

Click below to join:
${directJoinUrl}

Regards,
${DEFAULT_SENDER_NAME}
Meeting Organizer
`.trim();

    try {
      await transporter.sendMail({
        from: senderEmail,
        to: email,
        subject,
        text: textBody,
      });
      sent += 1;
      await recordEmailLog({
        meetingId: meeting.meetingId || meeting._id,
        recipientEmail: email,
        recipientName: name,
        emailType: 'reminder',
        deliveryStatus: 'sent',
        subject,
      });
    } catch (err) {
      await recordEmailLog({
        meetingId: meeting.meetingId || meeting._id,
        recipientEmail: email,
        recipientName: name,
        emailType: 'reminder',
        deliveryStatus: 'failed',
        errorMessage: err.message,
        subject,
      });
    }
  }

  return { sent };
};

/**
 * Retrieve delivery logs for a meeting
 */
export const getMeetingEmailLogs = async (meetingId) => {
  const { connected } = getDbStatus();
  if (connected) {
    return await EmailLog.find({ meetingId: String(meetingId) }).sort({ sentAt: -1 }).lean();
  }
  return inMemoryEmailLogs.filter((l) => l.meetingId === String(meetingId));
};
