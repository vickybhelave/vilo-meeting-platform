import dotenv from 'dotenv';
import { Resend } from 'resend';
import nodemailer from 'nodemailer';
import EmailLog, { inMemoryEmailLogs } from '../models/EmailLog.js';
import { getDbStatus } from '../config/db.js';
import { logger } from '../utils/logger.js';

export const getBaseUrl = () => {
  return (process.env.APP_BASE_URL || process.env.CLIENT_URL || 'http://localhost:5000').replace(/\/$/, '');
};

export const getDefaultSenderName = () => {
  return (process.env.EMAIL_FROM_NAME || 'Vilo Meetings').trim();
};

export const getDefaultSenderEmail = () => {
  return (process.env.EMAIL_FROM || process.env.SMTP_USER || process.env.RESEND_FROM_EMAIL || '').trim();
};

/**
 * Configure and cache Resend API client
 */
let cachedResend = null;
let lastApiKey = null;

export const getResendClient = () => {
  if (!process.env.RESEND_API_KEY) {
    try {
      dotenv.config();
    } catch (e) {
      // ignore
    }
  }

  const apiKey = (process.env.RESEND_API_KEY || '').trim();
  if (!apiKey) {
    return null;
  }
  if (!cachedResend || lastApiKey !== apiKey) {
    cachedResend = new Resend(apiKey);
    lastApiKey = apiKey;
    logger.info('[Email] Initialized official Resend SDK client');
  }
  return cachedResend;
};

/**
 * Configure and cache Nodemailer transporter (Fallback if RESEND_API_KEY is not set)
 */
let cachedTransporter = null;

export const getTransporter = async () => {
  if (cachedTransporter) return cachedTransporter;

  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_AUTH_USER, SMTP_PASS, SMTP_SECURE } = process.env;
  const authUser = (SMTP_AUTH_USER || SMTP_USER || '').trim();

  if (SMTP_HOST && authUser && SMTP_PASS) {
    const cleanPass = SMTP_PASS.replace(/\s+/g, '');
    logger.info(`[Email] Initializing SMTP Transport using ${authUser} on ${SMTP_HOST}:${SMTP_PORT || 587}`);
    cachedTransporter = nodemailer.createTransport({
      host: SMTP_HOST,
      port: Number(SMTP_PORT) || 587,
      secure: SMTP_SECURE === 'true' || Number(SMTP_PORT) === 465,
      auth: {
        user: authUser,
        pass: cleanPass,
      },
    });
    return cachedTransporter;
  }

  if (SMTP_HOST && (!authUser || !SMTP_PASS)) {
    logger.warn('[Email] SMTP_HOST is defined in .env, but SMTP_USER or SMTP_PASS is missing. SMTP transport will not be active.');
  }

  // Graceful development / sandbox test transport
  logger.info('[Email] Using test stream transport (Set RESEND_API_KEY or SMTP credentials in .env for real delivery)');
  cachedTransporter = nodemailer.createTransport({
    streamTransport: true,
    newline: 'windows',
    buffer: true,
  });

  return cachedTransporter;
};

/**
 * Get verified Sender Email formatted for Resend / SMTP
 */
export const getSenderEmail = (customSender) => {
  const fromName = getDefaultSenderName();

  if (customSender && customSender.trim()) {
    const raw = customSender.trim();
    if (raw.includes('<') && raw.includes('>')) return raw;
    return `"${fromName}" <${raw}>`;
  }

  const defaultEmail = getDefaultSenderEmail();
  const configuredFrom = (process.env.EMAIL_FROM || process.env.RESEND_FROM_EMAIL || defaultEmail).trim();
  if (!configuredFrom) {
    logger.warn('[Email] No sender email configured in .env. Please set EMAIL_FROM, SMTP_USER, or RESEND_FROM_EMAIL.');
    return `"${fromName}" <no-reply@vilo.app>`;
  }
  if (configuredFrom.includes('<') && configuredFrom.includes('>')) {
    return configuredFrom;
  }
  return `"${fromName}" <${configuredFrom}>`;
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
  hostName,
  hostEmail,
  status = 'CONFIRMED',
}) => {
  const resolvedHostName = hostName || getDefaultSenderName();
  const resolvedHostEmail = hostEmail || getDefaultSenderEmail() || 'no-reply@vilo.app';
  const formatDateToICS = (date) => {
    const d = new Date(date);
    return d.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
  };

  const nowICS = formatDateToICS(new Date());
  const startICS = formatDateToICS(startDateTime);
  const endICS = formatDateToICS(endDateTime);
  const uid = `${meetingId}-${Date.now()}@vilo.app`;

  const cleanDesc = (description || 'Online Video Meeting').replace(/\r?\n/g, '\\n');
  const cleanTitle = (title || 'Scheduled Meeting').replace(/\r?\n/g, ' ');

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Vilo//Meeting Scheduler//EN',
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
    `ORGANIZER;CN="${resolvedHostName}":mailto:${resolvedHostEmail}`,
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
 * Generate Vilo Branded Professional HTML Email Template
 */
export const buildInvitationHtml = ({
  name,
  hostName,
  hostEmail,
  meetingTitle,
  dateStr,
  startTimeStr,
  endTimeStr,
  timeZone,
  durationMinutes,
  meetingCode,
  passcode,
  agenda,
  directJoinUrl,
  recipientEmail,
}) => {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="X-UA-Compatible" content="IE=edge">
  <title>Meeting Invitation: ${meetingTitle}</title>
  <style>
    body, table, td, p, a, li, blockquote { -webkit-text-size-adjust: 100%; -ms-text-size-adjust: 100%; }
    table, td { mso-table-lspace: 0pt; mso-table-rspace: 0pt; }
    img { -ms-interpolation-mode: bicubic; border: 0; outline: none; text-decoration: none; }
    body { margin: 0; padding: 0; width: 100% !important; background-color: #f1f5f9; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #1e293b; }
    .wrapper { width: 100%; table-layout: fixed; background-color: #f1f5f9; padding: 32px 0 48px; }
    .main-card { max-width: 600px; margin: 0 auto; background-color: #ffffff; border-radius: 20px; overflow: hidden; border: 1px solid #e2e8f0; box-shadow: 0 10px 25px -5px rgba(15, 23, 42, 0.08); }
    @media only screen and (max-width: 620px) {
      .main-card { width: 92% !important; border-radius: 16px !important; }
      .header-pad { padding: 24px 20px !important; }
      .body-pad { padding: 24px 20px !important; }
      .btn-join { width: 100% !important; display: block !important; box-sizing: border-box !important; }
    }
  </style>
</head>
<body style="margin: 0; padding: 0; background-color: #f1f5f9;">
  <center class="wrapper">
    <table role="presentation" class="main-card" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width: 600px; margin: 0 auto; background-color: #ffffff; border-radius: 20px; overflow: hidden; border: 1px solid #e2e8f0;">
      
      <!-- HEADER / BRANDING -->
      <tr>
        <td class="header-pad" style="background: linear-gradient(135deg, #090d16 0%, #1e1b4b 100%); padding: 32px 36px; text-align: left;">
          <table width="100%" cellpadding="0" cellspacing="0" border="0">
            <tr>
              <td valign="middle">
                <div style="display: inline-block;">
                  <span style="font-size: 26px; font-weight: 900; letter-spacing: -0.5px; color: #ffffff; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">
                    <span style="color: #6366f1;">V</span>ILO
                  </span>
                  <span style="display: block; font-size: 10px; font-weight: 700; color: #94a3b8; letter-spacing: 2px; text-transform: uppercase; margin-top: 2px;">
                    REAL-TIME MEETINGS
                  </span>
                </div>
              </td>
              <td align="right" valign="middle">
                <span style="display: inline-block; padding: 6px 14px; background: rgba(99, 102, 241, 0.18); border: 1px solid rgba(99, 102, 241, 0.4); border-radius: 8px; color: #c7d2fe; font-size: 11px; font-weight: 700; letter-spacing: 0.5px; text-transform: uppercase;">
                  Meeting Invite
                </span>
              </td>
            </tr>
          </table>
        </td>
      </tr>

      <!-- BODY CONTENT -->
      <tr>
        <td class="body-pad" style="padding: 36px 36px 24px; text-align: left;">
          <p style="margin: 0 0 14px; font-size: 16px; line-height: 24px; color: #334155;">
            Hello <strong style="color: #0f172a;">${name}</strong>,
          </p>
          <p style="margin: 0 0 24px; font-size: 15px; line-height: 24px; color: #475569;">
            <strong style="color: #0f172a;">${hostName}</strong> has invited you to an online meeting on <strong>Vilo</strong>.
          </p>

          <!-- MEETING CARD -->
          <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 14px; margin-bottom: 24px; overflow: hidden;">
            <tr>
              <td style="padding: 22px 24px;">
                <h2 style="margin: 0 0 16px; font-size: 18px; font-weight: 800; color: #0f172a; line-height: 26px;">
                  ${meetingTitle}
                </h2>

                <table width="100%" cellpadding="0" cellspacing="0" border="0">
                  <tr>
                    <td width="26" valign="top" style="padding-bottom: 10px; font-size: 15px;">📅</td>
                    <td valign="top" style="padding-bottom: 10px; font-size: 14px; color: #334155;">
                      <strong style="color: #0f172a;">Date:</strong> ${dateStr}
                    </td>
                  </tr>
                  <tr>
                    <td width="26" valign="top" style="padding-bottom: 10px; font-size: 15px;">⏰</td>
                    <td valign="top" style="padding-bottom: 10px; font-size: 14px; color: #334155;">
                      <strong style="color: #0f172a;">Time:</strong> ${startTimeStr} – ${endTimeStr} (${timeZone})
                    </td>
                  </tr>
                  <tr>
                    <td width="26" valign="top" style="padding-bottom: 10px; font-size: 15px;">⏳</td>
                    <td valign="top" style="padding-bottom: 10px; font-size: 14px; color: #334155;">
                      <strong style="color: #0f172a;">Duration:</strong> ${durationMinutes} minutes
                    </td>
                  </tr>
                  <tr>
                    <td width="26" valign="top" style="padding-bottom: 10px; font-size: 15px;">👤</td>
                    <td valign="top" style="padding-bottom: 10px; font-size: 14px; color: #334155;">
                      <strong style="color: #0f172a;">Host:</strong> ${hostName} (${hostEmail})
                    </td>
                  </tr>
                  ${agenda ? `
                  <tr>
                    <td width="26" valign="top" style="padding-bottom: 10px; font-size: 15px;">📝</td>
                    <td valign="top" style="padding-bottom: 10px; font-size: 14px; color: #334155;">
                      <strong style="color: #0f172a;">Agenda:</strong> ${agenda}
                    </td>
                  </tr>` : ''}
                  ${passcode ? `
                  <tr>
                    <td width="26" valign="top" style="padding-bottom: 10px; font-size: 15px;">🔒</td>
                    <td valign="top" style="padding-bottom: 10px; font-size: 14px; color: #334155;">
                      <strong style="color: #0f172a;">Passcode:</strong> <code style="background: #e2e8f0; padding: 2px 6px; border-radius: 4px; font-weight: bold; font-family: monospace;">${passcode}</code>
                    </td>
                  </tr>` : ''}
                </table>

                ${meetingCode ? `
                <div style="margin-top: 14px; padding: 12px 16px; background: #eef2ff; border: 1px dashed #6366f1; border-radius: 10px; text-align: center;">
                  <span style="font-size: 10px; font-weight: 700; color: #4338ca; letter-spacing: 1.5px; text-transform: uppercase; display: block; margin-bottom: 4px;">
                    6-DIGIT ROOM CODE
                  </span>
                  <span style="font-family: 'Courier New', Courier, monospace; font-size: 26px; font-weight: 900; letter-spacing: 6px; color: #312e81;">
                    ${meetingCode}
                  </span>
                </div>` : ''}
              </td>
            </tr>
          </table>

          <!-- PROMINENT JOIN BUTTON -->
          <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin: 8px 0 24px;">
            <tr>
              <td align="center">
                <a href="${directJoinUrl}" class="btn-join" target="_blank" style="display: inline-block; background-color: #4f46e5; background: linear-gradient(135deg, #4f46e5 0%, #4338ca 100%); color: #ffffff !important; text-decoration: none; padding: 15px 40px; border-radius: 12px; font-size: 16px; font-weight: 800; letter-spacing: 0.5px; box-shadow: 0 4px 14px rgba(79, 70, 229, 0.35); text-align: center;">
                  Join Meeting Now &rarr;
                </a>
              </td>
            </tr>
          </table>

          <!-- FALLBACK DIRECT LINK -->
          <div style="background-color: #f8fafc; border-radius: 10px; padding: 14px 18px; margin-bottom: 20px; border: 1px solid #e2e8f0;">
            <p style="margin: 0 0 6px; font-size: 12px; font-weight: 600; color: #64748b;">
              Can't click the button? Copy and paste this meeting URL into your browser:
            </p>
            <a href="${directJoinUrl}" style="font-size: 13px; color: #4f46e5; word-break: break-all; text-decoration: underline;">
              ${directJoinUrl}
            </a>
          </div>

          <p style="margin: 0; font-size: 12px; color: #64748b; line-height: 18px;">
            📎 <em>A standard calendar file (<code>meeting.ics</code>) is attached to this invitation for 1-click addition to Google Calendar, Apple Calendar, or Microsoft Outlook.</em>
          </p>
        </td>
      </tr>

      <!-- FOOTER -->
      <tr>
        <td style="background-color: #f8fafc; border-top: 1px solid #e2e8f0; padding: 22px 36px; text-align: center;">
          <p style="margin: 0 0 4px; font-size: 12px; color: #64748b; font-weight: 600;">
            Vilo &middot; Real-Time Video Collaboration Platform
          </p>
          <p style="margin: 0; font-size: 11px; color: #94a3b8;">
            Sent to ${recipientEmail} for scheduled meeting "${meetingTitle}".
          </p>
        </td>
      </tr>
    </table>
  </center>
</body>
</html>`.trim();
};

/**
 * Send meeting invitation emails to participants using Resend API (with Nodemailer fallback)
 */
export const sendMeetingInvitationsEmail = async (meeting, recipients, host, options = {}) => {
  const results = {
    total: 0,
    sent: 0,
    failed: 0,
    provider: 'resend',
    details: [],
  };

  if (!recipients || !Array.isArray(recipients) || recipients.length === 0) {
    return results;
  }

  // 1. Deduplicate recipients and sanitize emails
  const seenEmails = new Set();
  const sanitizedRecipients = [];

  for (const item of recipients) {
    const rawEmail = (typeof item === 'string' ? item : item.email)?.trim().toLowerCase();
    if (!rawEmail) continue;
    if (seenEmails.has(rawEmail)) continue;

    seenEmails.add(rawEmail);
    const name = typeof item === 'object' && item.name ? item.name : rawEmail.split('@')[0];
    sanitizedRecipients.push({ email: rawEmail, name, ...(typeof item === 'object' ? item : {}) });
  }

  results.total = sanitizedRecipients.length;
  if (results.total === 0) return results;

  // 2. Base URL & Join Link
  const baseUrl = getBaseUrl();

  let directJoinUrl = meeting.externalMeetingUrl;
  if (!directJoinUrl || meeting.meetingProvider === 'builtin') {
    directJoinUrl = `${baseUrl}/meet/${meeting.meetingCode || meeting.meetingId}`;
  }

  const hostName = host?.name || getDefaultSenderName();
  const hostEmail = host?.email || getDefaultSenderEmail();
  const senderEmail = getSenderEmail();
  const timeZone = meeting.timeZone || 'UTC';

  const dateStr = formatDisplayDate(meeting.startTime || meeting.scheduledDate, timeZone);
  const startTimeStr = formatDisplayTime(meeting.startTime || meeting.scheduledDate, timeZone);
  const endTimeStr = formatDisplayTime(meeting.endTime || meeting.startTime, timeZone);

  // 3. Generate .ics calendar invite
  const icsString = generateIcsContent({
    meetingId: meeting.meetingId || meeting._id,
    title: meeting.title,
    description: meeting.description,
    startDateTime: meeting.startTime || meeting.scheduledDate,
    endDateTime: meeting.endTime || meeting.startTime,
    meetingUrl: directJoinUrl,
    hostName,
    hostEmail,
  });

  // 4. Check for Resend Client
  const resend = getResendClient();
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  for (const recipient of sanitizedRecipients) {
    const { email, name } = recipient;

    // Validate email format
    if (!emailRegex.test(email)) {
      results.failed += 1;
      results.details.push({ email, status: 'failed', error: 'Invalid email address format' });
      await recordEmailLog({
        meetingId: meeting.meetingId || meeting._id,
        recipientEmail: email,
        recipientName: name,
        emailType: 'invitation',
        deliveryStatus: 'failed',
        errorMessage: 'Invalid email address format',
      });
      continue;
    }

    const subject = `Invitation: ${meeting.title} — ${dateStr}`;

    const textBody = `
Hello ${name},

You have been invited to a meeting by ${hostName} on Vilo.

Meeting Details:
Title: ${meeting.title}
Date: ${dateStr}
Time: ${startTimeStr} – ${endTimeStr} (${timeZone})
Duration: ${meeting.durationMinutes || 45} minutes
Meeting Code: ${meeting.meetingCode || 'N/A'}
${meeting.passcode ? `Passcode: ${meeting.passcode}\n` : ''}
${meeting.description ? `Agenda: ${meeting.description}\n` : ''}
Join Meeting URL:
${directJoinUrl}

A calendar file (.ics) has been attached to this email.

Regards,
${hostName}
Vilo Meetings
`.trim();

    const htmlBody = buildInvitationHtml({
      name,
      hostName,
      hostEmail,
      meetingTitle: meeting.title,
      dateStr,
      startTimeStr,
      endTimeStr,
      timeZone,
      durationMinutes: meeting.durationMinutes || 45,
      meetingCode: meeting.meetingCode,
      passcode: meeting.passcode,
      agenda: meeting.description,
      directJoinUrl,
      recipientEmail: email,
    });

    if (resend) {
      // Primary Delivery via official Resend SDK
      try {
        const { data, error } = await resend.emails.send({
          from: senderEmail,
          to: [email],
          reply_to: hostEmail ? `${hostName} <${hostEmail}>` : undefined,
          subject,
          text: textBody,
          html: htmlBody,
          attachments: [
            {
              filename: 'meeting.ics',
              content: Buffer.from(icsString),
            },
          ],
        });

        if (error) {
          throw new Error(error.message || 'Resend API returned delivery error');
        }

        if (!data || !data.id) {
          throw new Error('Resend did not return a confirmation ID');
        }

        results.sent += 1;
        results.details.push({
          email,
          status: 'sent',
          messageId: data.id,
          provider: 'resend',
        });

        await recordEmailLog({
          meetingId: meeting.meetingId || meeting._id,
          recipientEmail: email,
          recipientName: name,
          emailType: 'invitation',
          deliveryStatus: 'sent',
          providerMessageId: data.id,
          subject,
        });

        logger.info(`[Resend] Invitation email accepted for ${email} (MessageId: ${data.id})`);
      } catch (resendError) {
        results.failed += 1;
        results.details.push({
          email,
          status: 'failed',
          error: resendError.message,
          provider: 'resend',
        });

        await recordEmailLog({
          meetingId: meeting.meetingId || meeting._id,
          recipientEmail: email,
          recipientName: name,
          emailType: 'invitation',
          deliveryStatus: 'failed',
          errorMessage: resendError.message,
          subject,
        });

        logger.error(`[Resend] Failed to send invitation to ${email}: ${resendError.message}`);
      }
    } else {
      // Fallback Delivery via Nodemailer (if RESEND_API_KEY is not configured yet)
      results.provider = 'nodemailer-fallback';
      try {
        const transporter = await getTransporter();
        const mailOptions = {
          from: senderEmail,
          to: email,
          replyTo: hostEmail,
          subject,
          text: textBody,
          html: htmlBody,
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
        results.details.push({
          email,
          status: 'sent',
          messageId,
          provider: 'nodemailer-fallback',
        });

        await recordEmailLog({
          meetingId: meeting.meetingId || meeting._id,
          recipientEmail: email,
          recipientName: name,
          emailType: 'invitation',
          deliveryStatus: 'sent',
          providerMessageId: messageId,
          subject,
        });

        logger.info(`[Email Fallback] Dispatched invitation to ${email} (MessageId: ${messageId})`);
      } catch (fallbackError) {
        results.failed += 1;
        results.details.push({
          email,
          status: 'failed',
          error: fallbackError.message,
          provider: 'nodemailer-fallback',
        });

        await recordEmailLog({
          meetingId: meeting.meetingId || meeting._id,
          recipientEmail: email,
          recipientName: name,
          emailType: 'invitation',
          deliveryStatus: 'failed',
          errorMessage: fallbackError.message,
          subject,
        });

        logger.error(`[Email Fallback] Failed delivery to ${email}: ${fallbackError.message}`);
      }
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

  const resend = getResendClient();
  const hostName = host?.name || getDefaultSenderName();
  const senderEmail = getSenderEmail();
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

Regards,
${hostName}
Vilo Meetings
`.trim();

    try {
      if (resend) {
        const { error } = await resend.emails.send({
          from: senderEmail,
          to: [email],
          subject,
          text: textBody,
        });
        if (error) throw new Error(error.message);
      } else {
        const transporter = await getTransporter();
        await transporter.sendMail({
          from: senderEmail,
          to: email,
          subject,
          text: textBody,
        });
      }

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

  const resend = getResendClient();
  const baseUrl = getBaseUrl();
  const directJoinUrl = meeting.externalMeetingUrl || `${baseUrl}/meet/${meeting.meetingCode || meeting.meetingId}`;
  const hostName = host?.name || getDefaultSenderName();
  const senderEmail = getSenderEmail();
  const timeZone = meeting.timeZone || 'UTC';

  const dateStr = formatDisplayDate(meeting.startTime || meeting.scheduledDate, timeZone);
  const startTimeStr = formatDisplayTime(meeting.startTime || meeting.scheduledDate, timeZone);
  const endTimeStr = formatDisplayTime(meeting.endTime || meeting.startTime, timeZone);

  let sent = 0;
  for (const recipient of recipients) {
    const email = recipient.email.toLowerCase().trim();
    const name = recipient.name || email.split('@')[0];
    const subject = `Updated: Meeting Schedule for "${meeting.title}"`;

    const textBody = `
Hello ${name},

The schedule for meeting "${meeting.title}" has been updated by ${hostName}.

Updated Schedule:
Date: ${dateStr}
Time: ${startTimeStr} – ${endTimeStr} (${timeZone})
Duration: ${meeting.durationMinutes || 45} mins
Meeting Code: ${meeting.meetingCode || 'N/A'}

Join Meeting URL:
${directJoinUrl}

Regards,
${hostName}
Vilo Meetings
`.trim();

    try {
      if (resend) {
        const { error } = await resend.emails.send({
          from: senderEmail,
          to: [email],
          subject,
          text: textBody,
        });
        if (error) throw new Error(error.message);
      } else {
        const transporter = await getTransporter();
        await transporter.sendMail({
          from: senderEmail,
          to: email,
          subject,
          text: textBody,
        });
      }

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

  const resend = getResendClient();
  const baseUrl = getBaseUrl();
  const directJoinUrl = meeting.externalMeetingUrl || `${baseUrl}/meet/${meeting.meetingCode || meeting.meetingId}`;
  const senderEmail = getSenderEmail();
  const timeZone = meeting.timeZone || 'UTC';
  const startTimeStr = formatDisplayTime(meeting.startTime || meeting.scheduledDate, timeZone);

  let sent = 0;
  for (const recipient of recipients) {
    const email = recipient.email.toLowerCase().trim();
    const name = recipient.name || email.split('@')[0];
    const subject = `Reminder: "${meeting.title}" starts in 15 minutes at ${startTimeStr}`;

    const textBody = `
Hello ${name},

This is a reminder that your meeting "${meeting.title}" starts in 15 minutes.

Start Time: ${startTimeStr} (${timeZone})
Meeting Code: ${meeting.meetingCode || 'N/A'}
${meeting.passcode ? `Passcode: ${meeting.passcode}\n` : ''}

Join Link:
${directJoinUrl}

Regards,
Vilo Meetings
`.trim();

    try {
      if (resend) {
        const { error } = await resend.emails.send({
          from: senderEmail,
          to: [email],
          subject,
          text: textBody,
        });
        if (error) throw new Error(error.message);
      } else {
        const transporter = await getTransporter();
        await transporter.sendMail({
          from: senderEmail,
          to: email,
          subject,
          text: textBody,
        });
      }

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
 * Diagnostic / Testing utility: Send a test invitation email to verify Resend configuration
 */
export const sendTestEmail = async (targetEmail, host = {}) => {
  const dummyMeeting = {
    _id: 'test_meeting_' + Date.now(),
    meetingId: 'meet-test-' + Math.floor(100000 + Math.random() * 900000),
    meetingCode: String(Math.floor(100000 + Math.random() * 900000)),
    title: 'Vilo Resend Integration Test Call',
    description: 'This is a test invitation verifying that automatic meeting invitation emails with Resend are functioning correctly.',
    startTime: new Date(Date.now() + 3600000),
    endTime: new Date(Date.now() + 7200000),
    scheduledDate: new Date(Date.now() + 3600000),
    durationMinutes: 60,
    timeZone: 'UTC',
    passcode: '123456',
  };

  return await sendMeetingInvitationsEmail(
    dummyMeeting,
    [{ email: targetEmail, name: targetEmail.split('@')[0] }],
    host || { name: 'Vilo Host', email: targetEmail }
  );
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
