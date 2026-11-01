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
  method = 'REQUEST',
  sequence = 0,
}) => {
  // Always use the verified Vilo sender identity as the ORGANIZER
  // This guarantees SPF/DKIM validation and ensures Gmail renders Vilo's profile avatar
  const senderName = getDefaultSenderName();
  const senderEmail = getDefaultSenderEmail() || 'viloinvitations@gmail.com';

  const formatDateToICS = (date) => {
    const d = new Date(date);
    return d.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
  };

  const nowICS = formatDateToICS(new Date());
  const startICS = formatDateToICS(startDateTime);
  const endICS = formatDateToICS(endDateTime);
  const uid = `${meetingId || Date.now()}@vilo.app`;

  let cleanDesc = (description || 'Online Video Meeting').replace(/\r?\n/g, '\\n');
  if (hostName) {
    cleanDesc += `\\n\\nMeeting Host: ${hostName}${hostEmail ? ` (${hostEmail})` : ''}`;
  }
  if (meetingUrl) {
    cleanDesc += `\\nJoin URL: ${meetingUrl}`;
  }
  const cleanTitle = (title || 'Scheduled Meeting').replace(/\r?\n/g, ' ');

  const icsLines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Vilo//Meeting Scheduler//EN',
    'CALSCALE:GREGORIAN',
    `METHOD:${method}`,
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${nowICS}`,
    `DTSTART:${startICS}`,
    `DTEND:${endICS}`,
    `SEQUENCE:${sequence}`,
    `SUMMARY:${cleanTitle}`,
    `DESCRIPTION:${cleanDesc}`,
    `LOCATION:${meetingUrl || 'Vilo Video Room'}`,
    `ORGANIZER;CN="${senderName}":mailto:${senderEmail}`,
    `STATUS:${status}`,
  ];

  if (hostEmail && hostEmail.toLowerCase() !== senderEmail.toLowerCase()) {
    icsLines.push(`ATTENDEE;ROLE=CHAIR;PARTSTAT=ACCEPTED;CN="${hostName || 'Host'}":mailto:${hostEmail}`);
  }

  icsLines.push(
    'BEGIN:VALARM',
    'TRIGGER:-PT15M',
    'ACTION:DISPLAY',
    'DESCRIPTION:Meeting Reminder in 15 minutes',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR'
  );

  return icsLines.join('\r\n');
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
  const baseUrl = (options.baseUrl || getBaseUrl()).replace(/\/$/, '');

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
          reply_to: senderEmail,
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
          replyTo: senderEmail,
          subject,
          text: textBody,
          html: htmlBody,
          icalEvent: {
            filename: 'meeting.ics',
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
          headers: {
            'X-Mailer': 'Vilo Meeting Platform',
            'X-Priority': '3',
            'Auto-Submitted': 'auto-generated',
          },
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
/**
 * In-memory deduplication cache for event-specific email deliveries
 * Key: `${eventType}_${meetingId}_${eventToken}_${recipientEmail}`
 * TTL: 1 hour
 */
const emailDeliveryDeduplicationCache = new Map();

export const checkAndMarkEmailDelivered = (key) => {
  const now = Date.now();
  // Clean expired keys (older than 1 hour)
  for (const [k, ts] of emailDeliveryDeduplicationCache.entries()) {
    if (now - ts > 3600000) {
      emailDeliveryDeduplicationCache.delete(k);
    }
  }
  if (emailDeliveryDeduplicationCache.has(key)) {
    return true; // Already processed
  }
  emailDeliveryDeduplicationCache.set(key, now);
  return false;
};

/**
 * Reliable background email sender with exponential backoff retries
 */
export const sendEmailWithRetry = async ({ sendFn, maxRetries = 2, baseDelayMs = 500, context = 'email' }) => {
  let attempt = 0;
  let lastError = null;

  while (attempt <= maxRetries) {
    try {
      const result = await sendFn();
      if (attempt > 0) {
        logger.info(`[EmailService] ${context} succeeded on retry attempt ${attempt}`);
      }
      return { success: true, result, attempts: attempt + 1 };
    } catch (err) {
      lastError = err;
      attempt += 1;
      if (attempt <= maxRetries) {
        const delay = baseDelayMs * Math.pow(2, attempt - 1);
        logger.warn(`[EmailService] ${context} attempt ${attempt} failed: ${err.message}. Retrying in ${delay}ms...`);
        await new Promise((res) => setTimeout(res, delay));
      }
    }
  }

  logger.error(`[EmailService] ${context} failed after ${maxRetries + 1} attempts: ${lastError.message}`);
  return { success: false, error: lastError, attempts: attempt };
};

/**
 * Branded HTML Template for Rescheduled / Updated Meeting
 */
export const buildRescheduleHtml = ({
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
  directJoinUrl,
  invitationStatus = 'pending',
}) => {
  const isDeclined = invitationStatus === 'declined';
  const isAccepted = invitationStatus === 'accepted';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Meeting Rescheduled: ${meetingTitle}</title>
  <style>
    body { margin: 0; padding: 0; width: 100% !important; background-color: #f1f5f9; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #1e293b; }
    .wrapper { width: 100%; table-layout: fixed; background-color: #f1f5f9; padding: 32px 0 48px; }
    .main-card { max-width: 600px; margin: 0 auto; background-color: #ffffff; border-radius: 20px; overflow: hidden; border: 1px solid #e2e8f0; }
  </style>
</head>
<body style="margin: 0; padding: 0; background-color: #f1f5f9;">
  <center class="wrapper">
    <table role="presentation" class="main-card" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width: 600px; margin: 0 auto; background-color: #ffffff; border-radius: 20px; overflow: hidden; border: 1px solid #e2e8f0;">
      <!-- HEADER -->
      <tr>
        <td style="background: linear-gradient(135deg, #0f172a 0%, #1e1b4b 100%); padding: 32px 36px; text-align: left;">
          <table width="100%" cellpadding="0" cellspacing="0" border="0">
            <tr>
              <td>
                <span style="font-size: 26px; font-weight: 900; color: #ffffff;"><span style="color: #6366f1;">V</span>ILO</span>
                <span style="display: block; font-size: 10px; font-weight: 700; color: #94a3b8; letter-spacing: 2px; text-transform: uppercase; margin-top: 2px;">REAL-TIME MEETINGS</span>
              </td>
              <td align="right">
                <span style="display: inline-block; padding: 6px 14px; background: rgba(99, 102, 241, 0.2); border: 1px solid rgba(99, 102, 241, 0.5); border-radius: 8px; color: #c7d2fe; font-size: 11px; font-weight: 700; text-transform: uppercase;">
                  Meeting Rescheduled
                </span>
              </td>
            </tr>
          </table>
        </td>
      </tr>

      <!-- BODY -->
      <tr>
        <td style="padding: 32px 36px 24px; text-align: left;">
          <p style="margin: 0 0 14px; font-size: 16px; color: #334155;">Hello <strong style="color: #0f172a;">${name}</strong>,</p>
          <p style="margin: 0 0 20px; font-size: 15px; line-height: 24px; color: #475569;">
            The schedule for meeting <strong style="color: #0f172a;">"${meetingTitle}"</strong> has been updated by <strong>${hostName}</strong>.
          </p>

          ${isDeclined ? `
          <!-- DECLINED NOTICE BANNER -->
          <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #fffbeb; border: 1px solid #fde68a; border-radius: 12px; margin-bottom: 24px;">
            <tr>
              <td style="padding: 16px 18px;">
                <p style="margin: 0 0 6px; font-size: 14px; font-weight: 700; color: #92400e;">
                  ⚠️ Note: You previously declined this invitation
                </p>
                <p style="margin: 0; font-size: 13px; line-height: 20px; color: #78350f;">
                  The meeting has been rescheduled to a new date and time. Your RSVP status remains recorded as <strong>Declined</strong>. If your schedule now permits and you wish to attend, you can review the new details below and update your RSVP.
                </p>
              </td>
            </tr>
          </table>
          ` : isAccepted ? `
          <!-- ACCEPTED NOTICE BANNER -->
          <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 12px; margin-bottom: 24px;">
            <tr>
              <td style="padding: 14px 18px;">
                <p style="margin: 0; font-size: 13px; line-height: 20px; color: #166534;">
                  ✓ You previously accepted this meeting. Your calendar has been updated with the new schedule.
                </p>
              </td>
            </tr>
          </table>
          ` : ''}

          <!-- MEETING CARD -->
          <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 14px; margin-bottom: 24px;">
            <tr>
              <td style="padding: 22px 24px;">
                <h2 style="margin: 0 0 16px; font-size: 18px; font-weight: 800; color: #0f172a;">${meetingTitle}</h2>
                <table width="100%" cellpadding="0" cellspacing="0" border="0">
                  <tr>
                    <td width="26" valign="top" style="padding-bottom: 10px;">📅</td>
                    <td valign="top" style="padding-bottom: 10px; font-size: 14px; color: #334155;">
                      <strong style="color: #0f172a;">New Date:</strong> ${dateStr}
                    </td>
                  </tr>
                  <tr>
                    <td width="26" valign="top" style="padding-bottom: 10px;">⏰</td>
                    <td valign="top" style="padding-bottom: 10px; font-size: 14px; color: #334155;">
                      <strong style="color: #0f172a;">New Time:</strong> ${startTimeStr} – ${endTimeStr} (${timeZone})
                    </td>
                  </tr>
                  <tr>
                    <td width="26" valign="top" style="padding-bottom: 10px;">⏳</td>
                    <td valign="top" style="padding-bottom: 10px; font-size: 14px; color: #334155;">
                      <strong style="color: #0f172a;">Duration:</strong> ${durationMinutes} minutes
                    </td>
                  </tr>
                  <tr>
                    <td width="26" valign="top" style="padding-bottom: 10px;">👤</td>
                    <td valign="top" style="padding-bottom: 10px; font-size: 14px; color: #334155;">
                      <strong style="color: #0f172a;">Organizer:</strong> ${hostName} (${hostEmail})
                    </td>
                  </tr>
                  ${meetingCode ? `
                  <tr>
                    <td width="26" valign="top" style="padding-bottom: 10px;">🔑</td>
                    <td valign="top" style="padding-bottom: 10px; font-size: 14px; color: #334155;">
                      <strong style="color: #0f172a;">Meeting Code:</strong> ${meetingCode}
                    </td>
                  </tr>
                  ` : ''}
                  ${passcode ? `
                  <tr>
                    <td width="26" valign="top" style="padding-bottom: 10px;">🔒</td>
                    <td valign="top" style="padding-bottom: 10px; font-size: 14px; color: #334155;">
                      <strong style="color: #0f172a;">Passcode:</strong> ${passcode}
                    </td>
                  </tr>
                  ` : ''}
                </table>
              </td>
            </tr>
          </table>

          <!-- CTA BUTTON -->
          <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom: 28px;">
            <tr>
              <td align="center">
                <a href="${directJoinUrl}" style="display: inline-block; padding: 14px 32px; background: #6366f1; color: #ffffff; text-decoration: none; font-weight: 700; font-size: 15px; border-radius: 12px; box-shadow: 0 4px 14px rgba(99, 102, 241, 0.35);">
                  View Meeting Details & Join
                </a>
              </td>
            </tr>
          </table>

          <p style="margin: 0; font-size: 12px; color: #64748b; line-height: 18px;">
            An updated calendar file (.ics) has been attached to this email to sync with your calendar application.
          </p>
        </td>
      </tr>

      <!-- FOOTER -->
      <tr>
        <td style="background-color: #f8fafc; border-top: 1px solid #e2e8f0; padding: 20px 36px; text-align: center;">
          <p style="margin: 0; font-size: 12px; color: #94a3b8;">
            Sent by Vilo Meeting Platform • Respecting your notification settings
          </p>
        </td>
      </tr>
    </table>
  </center>
</body>
</html>`;
};

/**
 * Branded HTML Template for Cancelled Meeting
 */
export const buildCancellationHtml = ({
  name,
  hostName,
  hostEmail,
  meetingTitle,
  dateStr,
  startTimeStr,
  timeZone,
  cancellationReason = 'Cancelled by organizer',
  invitationStatus = 'pending',
}) => {
  const isDeclined = invitationStatus === 'declined';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Meeting Cancelled: ${meetingTitle}</title>
  <style>
    body { margin: 0; padding: 0; width: 100% !important; background-color: #f1f5f9; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #1e293b; }
    .wrapper { width: 100%; table-layout: fixed; background-color: #f1f5f9; padding: 32px 0 48px; }
    .main-card { max-width: 600px; margin: 0 auto; background-color: #ffffff; border-radius: 20px; overflow: hidden; border: 1px solid #e2e8f0; }
  </style>
</head>
<body style="margin: 0; padding: 0; background-color: #f1f5f9;">
  <center class="wrapper">
    <table role="presentation" class="main-card" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width: 600px; margin: 0 auto; background-color: #ffffff; border-radius: 20px; overflow: hidden; border: 1px solid #e2e8f0;">
      <!-- HEADER -->
      <tr>
        <td style="background: linear-gradient(135deg, #450a0a 0%, #1e1b4b 100%); padding: 32px 36px; text-align: left;">
          <table width="100%" cellpadding="0" cellspacing="0" border="0">
            <tr>
              <td>
                <span style="font-size: 26px; font-weight: 900; color: #ffffff;"><span style="color: #f43f5e;">V</span>ILO</span>
                <span style="display: block; font-size: 10px; font-weight: 700; color: #94a3b8; letter-spacing: 2px; text-transform: uppercase; margin-top: 2px;">REAL-TIME MEETINGS</span>
              </td>
              <td align="right">
                <span style="display: inline-block; padding: 6px 14px; background: rgba(244, 63, 94, 0.2); border: 1px solid rgba(244, 63, 94, 0.5); border-radius: 8px; color: #fecdd3; font-size: 11px; font-weight: 700; text-transform: uppercase;">
                  Meeting Cancelled
                </span>
              </td>
            </tr>
          </table>
        </td>
      </tr>

      <!-- BODY -->
      <tr>
        <td style="padding: 32px 36px 24px; text-align: left;">
          <p style="margin: 0 0 14px; font-size: 16px; color: #334155;">Hello <strong style="color: #0f172a;">${name}</strong>,</p>
          <p style="margin: 0 0 20px; font-size: 15px; line-height: 24px; color: #475569;">
            Please be advised that the following meeting has been <strong style="color: #dc2626;">CANCELLED</strong> by <strong>${hostName}</strong>.
          </p>

          ${isDeclined ? `
          <!-- DECLINED NOTE -->
          <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; margin-bottom: 20px;">
            <tr>
              <td style="padding: 12px 16px;">
                <p style="margin: 0; font-size: 12px; line-height: 18px; color: #64748b;">
                  ℹ️ Even though you previously declined this invitation, we are informing you that the meeting has now been officially cancelled and removed from schedules.
                </p>
              </td>
            </tr>
          </table>
          ` : ''}

          <!-- MEETING CARD -->
          <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #fef2f2; border: 1px solid #fecaca; border-radius: 14px; margin-bottom: 24px;">
            <tr>
              <td style="padding: 22px 24px;">
                <h2 style="margin: 0 0 16px; font-size: 18px; font-weight: 800; color: #991b1b; text-decoration: line-through;">
                  ${meetingTitle}
                </h2>
                <table width="100%" cellpadding="0" cellspacing="0" border="0">
                  <tr>
                    <td width="26" valign="top" style="padding-bottom: 10px;">📅</td>
                    <td valign="top" style="padding-bottom: 10px; font-size: 14px; color: #334155;">
                      <strong style="color: #0f172a;">Originally Scheduled:</strong> ${dateStr} at ${startTimeStr} (${timeZone})
                    </td>
                  </tr>
                  <tr>
                    <td width="26" valign="top" style="padding-bottom: 10px;">👤</td>
                    <td valign="top" style="padding-bottom: 10px; font-size: 14px; color: #334155;">
                      <strong style="color: #0f172a;">Organizer:</strong> ${hostName} (${hostEmail})
                    </td>
                  </tr>
                  <tr>
                    <td width="26" valign="top" style="padding-bottom: 10px;">ℹ️</td>
                    <td valign="top" style="padding-bottom: 10px; font-size: 14px; color: #334155;">
                      <strong style="color: #0f172a;">Status:</strong> Cancelled (${cancellationReason})
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
          </table>

          <p style="margin: 0; font-size: 12px; color: #64748b; line-height: 18px;">
            A cancellation calendar update (.ics) has been attached to remove this event from your calendar.
          </p>
        </td>
      </tr>

      <!-- FOOTER -->
      <tr>
        <td style="background-color: #f8fafc; border-top: 1px solid #e2e8f0; padding: 20px 36px; text-align: center;">
          <p style="margin: 0; font-size: 12px; color: #94a3b8;">
            Sent by Vilo Meeting Platform • Cancellation Notice
          </p>
        </td>
      </tr>
    </table>
  </center>
</body>
</html>`;
};

/**
 * Send cancellation email to all participants (including previously declined)
 */
export const sendMeetingCancellationEmail = async (meeting, host, options = {}) => {
  const {
    cancelToken = `cancel_${Date.now()}`,
    allInvitees = null,
    cancellationReason = 'Cancelled by host',
  } = options;

  let recipients = [];
  if (Array.isArray(allInvitees) && allInvitees.length > 0) {
    recipients = allInvitees;
  } else if (Array.isArray(meeting.participants) && meeting.participants.length > 0) {
    recipients = meeting.participants;
  }

  const hostEmail = (host?.email || meeting.hostEmail || meeting.host?.email || '').toLowerCase().trim();
  const validRecipients = recipients.filter((p) => {
    const pEmail = (p.email || '').toLowerCase().trim();
    return pEmail && pEmail !== hostEmail && p.role !== 'host';
  });

  if (validRecipients.length === 0) return { sent: 0, failed: 0, skipped: 0 };

  const resend = getResendClient();
  const hostName = host?.name || meeting.hostName || getDefaultSenderName();
  const senderEmail = getSenderEmail();
  const timeZone = meeting.timeZone || 'UTC';
  const meetingStartTime = meeting.startTime || meeting.scheduledDate;
  const dateStr = formatDisplayDate(meetingStartTime, timeZone);
  const startTimeStr = formatDisplayTime(meetingStartTime, timeZone);

  // Generate .ics cancellation file
  const icsCancellation = generateIcsContent({
    meetingId: meeting.meetingId || meeting._id,
    title: meeting.title,
    description: `Cancelled: ${meeting.title} (${cancellationReason})`,
    startDateTime: meetingStartTime,
    endDateTime: meeting.endTime || meetingStartTime,
    meetingUrl: '',
    hostName,
    hostEmail,
    status: 'CANCELLED',
    method: 'CANCEL',
    sequence: 2,
  });

  let sent = 0;
  let failed = 0;
  let skipped = 0;

  for (const recipient of validRecipients) {
    const email = recipient.email.toLowerCase().trim();
    const name = recipient.name || email.split('@')[0];
    const invitationStatus = recipient.invitationStatus || 'pending';

    // Deduplication check: prevent multiple emails for the same cancellation event
    const dedupeKey = `cancellation_${meeting.meetingId || meeting._id}_${cancelToken}_${email}`;
    if (checkAndMarkEmailDelivered(dedupeKey)) {
      skipped += 1;
      continue;
    }

    const subject = `Cancelled: Meeting "${meeting.title}" — ${dateStr}`;

    const textBody = `
Hello ${name},

Please note that the following meeting has been CANCELLED by ${hostName}:

Meeting: ${meeting.title}
Originally Scheduled: ${dateStr} at ${startTimeStr} (${timeZone})
Reason: ${cancellationReason}
${invitationStatus === 'declined' ? '\nNote: Even though you previously declined this invitation, we are notifying you that this meeting has been officially cancelled.\n' : ''}
A calendar cancellation file (.ics) has been attached to remove this meeting from your schedule.

Regards,
${hostName}
Vilo Meetings
`.trim();

    const htmlBody = buildCancellationHtml({
      name,
      hostName,
      hostEmail,
      meetingTitle: meeting.title,
      dateStr,
      startTimeStr,
      timeZone,
      cancellationReason,
      invitationStatus,
    });

    const sendAction = async () => {
      if (resend) {
        const { data, error } = await resend.emails.send({
          from: senderEmail,
          to: [email],
          reply_to: hostEmail ? `${hostName} <${hostEmail}>` : undefined,
          subject,
          text: textBody,
          html: htmlBody,
          attachments: [
            {
              filename: 'cancellation.ics',
              content: Buffer.from(icsCancellation),
            },
          ],
        });
        if (error) throw new Error(error.message);
        return data;
        return await transporter.sendMail({
          from: senderEmail,
          to: email,
          replyTo: senderEmail,
          subject,
          text: textBody,
          html: htmlBody,
          icalEvent: {
            filename: 'cancellation.ics',
            method: 'CANCEL',
            content: icsCancellation,
          },
          attachments: [
            {
              filename: 'cancellation.ics',
              content: Buffer.from(icsCancellation),
            },
          ],
          headers: {
            'X-Mailer': 'Vilo Meeting Platform',
            'Auto-Submitted': 'auto-generated',
          },
        });
      }
    };

    const deliveryResult = await sendEmailWithRetry({
      sendFn: sendAction,
      maxRetries: 2,
      baseDelayMs: 400,
      context: `cancellation email to ${email}`,
    });

    if (deliveryResult.success) {
      sent += 1;
      await recordEmailLog({
        meetingId: meeting.meetingId || meeting._id,
        recipientEmail: email,
        recipientName: name,
        emailType: 'cancellation',
        deliveryStatus: 'sent',
        providerMessageId: deliveryResult.result?.id || '',
        subject,
      });
    } else {
      failed += 1;
      await recordEmailLog({
        meetingId: meeting.meetingId || meeting._id,
        recipientEmail: email,
        recipientName: name,
        emailType: 'cancellation',
        deliveryStatus: 'failed',
        errorMessage: deliveryResult.error?.message || 'Delivery failed',
        subject,
      });
    }
  }

  return { sent, failed, skipped };
};

/**
 * Send meeting update/rescheduled email to all participants (including previously declined)
 */
export const sendMeetingUpdateEmail = async (meeting, host, options = {}) => {
  const {
    updateToken = `update_${Date.now()}`,
    allInvitees = null,
  } = options;

  let recipients = [];
  if (Array.isArray(allInvitees) && allInvitees.length > 0) {
    recipients = allInvitees;
  } else if (Array.isArray(meeting.participants) && meeting.participants.length > 0) {
    recipients = meeting.participants;
  }

  const hostEmail = (host?.email || meeting.hostEmail || meeting.host?.email || '').toLowerCase().trim();
  const validRecipients = recipients.filter((p) => {
    const pEmail = (p.email || '').toLowerCase().trim();
    return pEmail && pEmail !== hostEmail && p.role !== 'host';
  });

  if (validRecipients.length === 0) return { sent: 0, failed: 0, skipped: 0 };

  const resend = getResendClient();
  const baseUrl = getBaseUrl();
  const directJoinUrl = meeting.externalMeetingUrl || `${baseUrl}/meet/${meeting.meetingCode || meeting.meetingId}`;
  const hostName = host?.name || meeting.hostName || getDefaultSenderName();
  const senderEmail = getSenderEmail();
  const timeZone = meeting.timeZone || 'UTC';

  const meetingStartTime = meeting.startTime || meeting.scheduledDate;
  const meetingEndTime = meeting.endTime || meetingStartTime;
  const dateStr = formatDisplayDate(meetingStartTime, timeZone);
  const startTimeStr = formatDisplayTime(meetingStartTime, timeZone);
  const endTimeStr = formatDisplayTime(meetingEndTime, timeZone);

  // Generate updated .ics calendar invite
  const icsUpdated = generateIcsContent({
    meetingId: meeting.meetingId || meeting._id,
    title: meeting.title,
    description: meeting.description || 'Meeting schedule updated by host',
    startDateTime: meetingStartTime,
    endDateTime: meetingEndTime,
    meetingUrl: directJoinUrl,
    hostName,
    hostEmail,
    status: 'CONFIRMED',
    method: 'REQUEST',
    sequence: 1,
  });

  let sent = 0;
  let failed = 0;
  let skipped = 0;

  for (const recipient of validRecipients) {
    const email = recipient.email.toLowerCase().trim();
    const name = recipient.name || email.split('@')[0];
    const invitationStatus = recipient.invitationStatus || 'pending';

    // Deduplication check: prevent multiple emails for the same reschedule event
    const dedupeKey = `update_${meeting.meetingId || meeting._id}_${updateToken}_${email}`;
    if (checkAndMarkEmailDelivered(dedupeKey)) {
      skipped += 1;
      continue;
    }

    const subject = `Updated: Meeting Schedule for "${meeting.title}" — ${dateStr}`;

    const textBody = `
Hello ${name},

The schedule for meeting "${meeting.title}" has been updated by ${hostName}.

${invitationStatus === 'declined' ? 'NOTE: You previously declined this invitation. The meeting has now been rescheduled to the time below. Your response remains recorded as "Declined", but you may review the new time and update your RSVP if you wish to attend.\n' : invitationStatus === 'accepted' ? 'NOTE: You previously accepted this meeting. Your schedule has been updated with the new time.\n' : ''}
Updated Schedule:
Date: ${dateStr}
Time: ${startTimeStr} – ${endTimeStr} (${timeZone})
Duration: ${meeting.durationMinutes || 45} mins
Meeting Code: ${meeting.meetingCode || 'N/A'}
${meeting.passcode ? `Passcode: ${meeting.passcode}\n` : ''}
Join Meeting URL:
${directJoinUrl}

An updated calendar invite (.ics) has been attached to this email.

Regards,
${hostName}
Vilo Meetings
`.trim();

    const htmlBody = buildRescheduleHtml({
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
      directJoinUrl,
      invitationStatus,
    });

    const sendAction = async () => {
      if (resend) {
        const { data, error } = await resend.emails.send({
          from: senderEmail,
          to: [email],
          reply_to: hostEmail ? `${hostName} <${hostEmail}>` : undefined,
          subject,
          text: textBody,
          html: htmlBody,
          attachments: [
            {
              filename: 'updated-meeting.ics',
              content: Buffer.from(icsUpdated),
            },
          ],
        });
        if (error) throw new Error(error.message);
        return data;
        return await transporter.sendMail({
          from: senderEmail,
          to: email,
          replyTo: senderEmail,
          subject,
          text: textBody,
          html: htmlBody,
          icalEvent: {
            filename: 'updated-meeting.ics',
            method: 'REQUEST',
            content: icsUpdated,
          },
          attachments: [
            {
              filename: 'updated-meeting.ics',
              content: Buffer.from(icsUpdated),
            },
          ],
          headers: {
            'X-Mailer': 'Vilo Meeting Platform',
            'Auto-Submitted': 'auto-generated',
          },
        });
      }
    };

    const deliveryResult = await sendEmailWithRetry({
      sendFn: sendAction,
      maxRetries: 2,
      baseDelayMs: 400,
      context: `update email to ${email}`,
    });

    if (deliveryResult.success) {
      sent += 1;
      await recordEmailLog({
        meetingId: meeting.meetingId || meeting._id,
        recipientEmail: email,
        recipientName: name,
        emailType: 'update',
        deliveryStatus: 'sent',
        providerMessageId: deliveryResult.result?.id || '',
        subject,
      });
    } else {
      failed += 1;
      await recordEmailLog({
        meetingId: meeting.meetingId || meeting._id,
        recipientEmail: email,
        recipientName: name,
        emailType: 'update',
        deliveryStatus: 'failed',
        errorMessage: deliveryResult.error?.message || 'Delivery failed',
        subject,
      });
    }
  }

  return { sent, failed, skipped };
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

/**
 * Branded HTML Template for Missed Meeting Notification
 */
export const buildMissedMeetingHtml = ({
  name,
  hostName,
  hostEmail,
  meetingTitle,
  dateStr,
  startTimeStr,
  endTimeStr,
  timeZone,
  meetingLink,
  isMeetingAvailable = false,
}) => {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>You Missed Your Meeting — ${meetingTitle}</title>
  <style>
    body { margin: 0; padding: 0; width: 100% !important; background-color: #f1f5f9; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #1e293b; }
    .wrapper { width: 100%; table-layout: fixed; background-color: #f1f5f9; padding: 32px 0 48px; }
    .main-card { max-width: 600px; margin: 0 auto; background-color: #ffffff; border-radius: 20px; overflow: hidden; border: 1px solid #e2e8f0; }
  </style>
</head>
<body style="margin: 0; padding: 0; background-color: #f1f5f9;">
  <center class="wrapper">
    <table role="presentation" class="main-card" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width: 600px; margin: 0 auto; background-color: #ffffff; border-radius: 20px; overflow: hidden; border: 1px solid #e2e8f0;">
      <!-- HEADER -->
      <tr>
        <td style="background: linear-gradient(135deg, #0f172a 0%, #1e1b4b 100%); padding: 32px 36px; text-align: left;">
          <table width="100%" cellpadding="0" cellspacing="0" border="0">
            <tr>
              <td>
                <span style="font-size: 26px; font-weight: 900; color: #ffffff;"><span style="color: #6366f1;">V</span>ILO</span>
                <span style="display: block; font-size: 10px; font-weight: 700; color: #94a3b8; letter-spacing: 2px; text-transform: uppercase; margin-top: 2px;">REAL-TIME MEETINGS</span>
              </td>
              <td align="right">
                <span style="display: inline-block; padding: 6px 14px; background: rgba(239, 68, 68, 0.2); border: 1px solid rgba(239, 68, 68, 0.5); border-radius: 8px; color: #fca5a5; font-size: 11px; font-weight: 700; text-transform: uppercase;">
                  Meeting Missed
                </span>
              </td>
            </tr>
          </table>
        </td>
      </tr>

      <!-- BODY -->
      <tr>
        <td style="padding: 32px 36px 24px; text-align: left;">
          <p style="margin: 0 0 14px; font-size: 16px; color: #334155;">Hello <strong style="color: #0f172a;">${name}</strong>,</p>
          <p style="margin: 0 0 20px; font-size: 15px; line-height: 24px; color: #475569;">
            Our records show that you did not join the following scheduled meeting:
          </p>

          <!-- DETAILS CARD -->
          <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 14px; margin-bottom: 24px;">
            <tr>
              <td style="padding: 22px 24px;">
                <h2 style="margin: 0 0 16px; font-size: 18px; font-weight: 800; color: #0f172a;">${meetingTitle}</h2>
                <table width="100%" cellpadding="0" cellspacing="0" border="0">
                  <tr>
                    <td width="26" valign="top" style="padding-bottom: 10px;">📌</td>
                    <td valign="top" style="padding-bottom: 10px; font-size: 14px; color: #334155;">
                      <strong style="color: #0f172a;">Meeting:</strong> ${meetingTitle}
                    </td>
                  </tr>
                  <tr>
                    <td width="26" valign="top" style="padding-bottom: 10px;">👤</td>
                    <td valign="top" style="padding-bottom: 10px; font-size: 14px; color: #334155;">
                      <strong style="color: #0f172a;">Organizer:</strong> ${hostName}${hostEmail ? ` (${hostEmail})` : ''}
                    </td>
                  </tr>
                  <tr>
                    <td width="26" valign="top" style="padding-bottom: 10px;">⏰</td>
                    <td valign="top" style="padding-bottom: 10px; font-size: 14px; color: #334155;">
                      <strong style="color: #0f172a;">Scheduled time:</strong> ${startTimeStr} – ${endTimeStr}${timeZone ? ` (${timeZone})` : ''}
                    </td>
                  </tr>
                  <tr>
                    <td width="26" valign="top" style="padding-bottom: 10px;">📅</td>
                    <td valign="top" style="padding-bottom: 10px; font-size: 14px; color: #334155;">
                      <strong style="color: #0f172a;">Date:</strong> ${dateStr}
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
          </table>

          <p style="margin: 0 0 24px; font-size: 14px; line-height: 22px; color: #475569;">
            If you would like to follow up, please contact the meeting organizer${hostEmail ? ` at <a href="mailto:${hostEmail}" style="color: #6366f1; text-decoration: underline;">${hostEmail}</a>` : ''}.
          </p>

          ${isMeetingAvailable && meetingLink ? `
          <div style="text-align: center; margin: 24px 0;">
            <a href="${meetingLink}" style="display: inline-block; padding: 12px 28px; background-color: #4f46e5; color: #ffffff; text-decoration: none; font-weight: 700; font-size: 14px; border-radius: 10px; box-shadow: 0 4px 6px -1px rgba(79, 70, 229, 0.2);">
              View Meeting Room
            </a>
          </div>
          ` : ''}

          <p style="margin: 24px 0 0; font-size: 14px; line-height: 22px; color: #475569;">
            Thank you,<br>
            <strong style="color: #0f172a;">Vilo Team</strong>
          </p>
        </td>
      </tr>

      <!-- FOOTER -->
      <tr>
        <td style="background-color: #f8fafc; border-top: 1px solid #e2e8f0; padding: 20px 36px; text-align: center;">
          <p style="margin: 0; font-size: 12px; color: #94a3b8;">
            Sent automatically by Vilo Real-Time Meeting Platform.
          </p>
        </td>
      </tr>
    </table>
  </center>
</body>
</html>`;
};

/**
 * Send missed meeting email to an eligible participant
 */
export const sendMissedMeetingEmail = async ({
  meeting,
  participant,
  hostName,
  hostEmail,
  isMeetingAvailable = false,
}) => {
  const email = (participant.email || '').toLowerCase().trim();
  if (!email) return { skipped: true, reason: 'missing_email' };

  const meetingId = String(meeting.meetingId || meeting._id || '');
  const occurrenceIndex = meeting.occurrenceIndex || 0;
  const deduplicationKey = `missed_${meetingId}_${occurrenceIndex}_${email}`;

  // 1. In-memory deduplication check
  if (checkAndMarkEmailDelivered(deduplicationKey)) {
    logger.info(`[EmailService] Missed meeting email to ${email} skipped (in-memory deduplication triggered)`);
    return { skipped: true, reason: 'duplicate_in_memory' };
  }

  // 2. Persistent database check in EmailLog
  const { connected } = getDbStatus();
  if (connected) {
    try {
      const existingLog = await EmailLog.findOne({
        meetingId,
        recipientEmail: email,
        emailType: 'missed_meeting',
        deliveryStatus: 'sent',
      }).lean();
      if (existingLog) {
        logger.info(`[EmailService] Missed meeting email to ${email} already recorded as sent in EmailLog`);
        return { skipped: true, reason: 'already_sent_in_db' };
      }
    } catch (dbErr) {
      logger.warn(`[EmailService] Error checking existing EmailLog for missed email: ${dbErr.message}`);
    }
  } else {
    const existingMemLog = inMemoryEmailLogs.find(
      (l) =>
        l.meetingId === meetingId &&
        l.recipientEmail === email &&
        l.emailType === 'missed_meeting' &&
        l.deliveryStatus === 'sent'
    );
    if (existingMemLog) {
      return { skipped: true, reason: 'already_sent_in_memory' };
    }
  }

  const name = participant.name || email.split('@')[0];
  const resolvedHostName = hostName || meeting.hostName || meeting.host?.name || 'Organizer';
  const resolvedHostEmail = hostEmail || meeting.hostEmail || meeting.host?.email || '';
  const meetingTitle = meeting.title || 'Scheduled Meeting';
  const timeZone = meeting.timeZone || 'UTC';

  const mStart = meeting.startTime || meeting.startDateTime || meeting.scheduledDate;
  const mEnd =
    meeting.endTime ||
    meeting.endDateTime ||
    new Date(new Date(mStart).getTime() + (Number(meeting.durationMinutes) || 45) * 60000);

  const dateStr = formatDisplayDate(mStart, timeZone);
  const startTimeStr = formatDisplayTime(mStart, timeZone);
  const endTimeStr = formatDisplayTime(mEnd, timeZone);

  const baseUrl = getBaseUrl();
  const directJoinUrl =
    meeting.externalMeetingUrl || `${baseUrl}/meet/${meeting.meetingCode || meeting.meetingId}`;

  const subject = `You Missed Your Meeting — ${meetingTitle}`;
  const htmlBody = buildMissedMeetingHtml({
    name,
    hostName: resolvedHostName,
    hostEmail: resolvedHostEmail,
    meetingTitle,
    dateStr,
    startTimeStr,
    endTimeStr,
    timeZone,
    meetingLink: isMeetingAvailable ? directJoinUrl : '',
    isMeetingAvailable,
  });

  const textBody = `Hello ${name},

Our records show that you did not join the following scheduled meeting:

Meeting: ${meetingTitle}
Organizer: ${resolvedHostName}
Scheduled time: ${startTimeStr} – ${endTimeStr}${timeZone ? ` (${timeZone})` : ''}
Date: ${dateStr}

If you would like to follow up, please contact the meeting organizer.

Thank you,
Vilo Team`;

  const resend = getResendClient();
  const senderEmail = getSenderEmail();

  const sendAction = async () => {
    if (resend) {
      const { data, error } = await resend.emails.send({
        from: senderEmail,
        to: [email],
        reply_to: resolvedHostEmail ? `${resolvedHostName} <${resolvedHostEmail}>` : undefined,
        subject,
        text: textBody,
        html: htmlBody,
      });
      if (error) throw new Error(error.message);
      return data;
    } else {
      const transporter = await getTransporter();
      return await transporter.sendMail({
        from: senderEmail,
        to: email,
        replyTo: resolvedHostEmail || undefined,
        subject,
        text: textBody,
        html: htmlBody,
      });
    }
  };

  const deliveryResult = await sendEmailWithRetry({
    sendFn: sendAction,
    maxRetries: 2,
    baseDelayMs: 400,
    context: `missed meeting email to ${email}`,
  });

  if (deliveryResult.success) {
    const providerMessageId = deliveryResult.result?.id || deliveryResult.result?.messageId || '';
    await recordEmailLog({
      meetingId,
      recipientEmail: email,
      recipientName: name,
      emailType: 'missed_meeting',
      deliveryStatus: 'sent',
      providerMessageId,
      subject,
    });
    return { success: true, email, deliveryResult };
  } else {
    await recordEmailLog({
      meetingId,
      recipientEmail: email,
      recipientName: name,
      emailType: 'missed_meeting',
      deliveryStatus: 'failed',
      errorMessage: deliveryResult.error?.message || 'Delivery failed',
      subject,
    });
    return { success: false, email, error: deliveryResult.error };
  }
};

/**
 * Send AI Meeting Summary Email to Participants
 */
export const sendMeetingSummaryEmail = async (meeting, recipients, host, aiSummary, note = '', options = {}) => {
  const results = {
    total: 0,
    sent: 0,
    failed: 0,
    details: [],
  };

  if (!recipients || !Array.isArray(recipients) || recipients.length === 0) {
    return results;
  }

  const appBaseUrl = (options.baseUrl || process.env.APP_BASE_URL || 'http://localhost:5000').replace(/\/$/, '');
  const summaryUrl = `${appBaseUrl}/meetings/${meeting.meetingId || meeting._id}/summary`;

  const cleanTitle = meeting.title || 'Team Meeting';
  const senderName = host?.name || meeting.host?.name || 'Meeting Host';
  const fromAddress = getFromAddress(senderName);

  const overview = aiSummary?.overview || aiSummary?.summary || 'Meeting completed successfully.';
  const keyPoints = aiSummary?.keyPoints || [];
  const decisions = aiSummary?.decisions || [];
  const actionItems = aiSummary?.actionItems || [];

  const subject = `AI Meeting Summary: ${cleanTitle}`;

  const actionItemsHtml = actionItems.length > 0
    ? `<div style="margin: 20px 0; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 16px;">
        <h4 style="margin: 0 0 12px; color: #1e293b; font-size: 14px; font-weight: 700;">Action Items & Tasks</h4>
        <ul style="margin: 0; padding-left: 18px; color: #334155; font-size: 13px; line-height: 1.6;">
          ${actionItems.map(a => `<li><strong>${a.title}</strong> &mdash; Assigned: <em>${a.assignee || 'Unassigned'}</em> (Deadline: ${a.deadline || 'Not specified'})</li>`).join('')}
        </ul>
      </div>`
    : '';

  const decisionsHtml = decisions.length > 0
    ? `<div style="margin: 20px 0; background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 12px; padding: 16px;">
        <h4 style="margin: 0 0 12px; color: #166534; font-size: 14px; font-weight: 700;">Key Decisions</h4>
        <ul style="margin: 0; padding-left: 18px; color: #15803d; font-size: 13px; line-height: 1.6;">
          ${decisions.map(d => `<li>${d}</li>`).join('')}
        </ul>
      </div>`
    : '';

  const keyPointsHtml = keyPoints.length > 0
    ? `<div style="margin: 20px 0;">
        <h4 style="margin: 0 0 12px; color: #1e293b; font-size: 14px; font-weight: 700;">Key Discussion Points</h4>
        <ul style="margin: 0; padding-left: 18px; color: #475569; font-size: 13px; line-height: 1.6;">
          ${keyPoints.map(kp => `<li>${kp}</li>`).join('')}
        </ul>
      </div>`
    : '';

  const noteHtml = note ? `<div style="padding: 12px 16px; background: #faf5ff; border-left: 4px solid #8b5cf6; border-radius: 6px; margin: 16px 0; font-size: 13px; color: #581c87;"><strong>Host Note:</strong> ${note}</div>` : '';

  const htmlContent = `
    <!DOCTYPE html>
    <html>
    <head><meta charset="utf-8"></head>
    <body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f1f5f9; padding: 24px; margin: 0;">
      <div style="max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 12px rgba(0,0,0,0.06); border: 1px solid #e2e8f0;">
        <div style="background: linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%); padding: 32px 24px; text-align: center; color: white;">
          <h1 style="margin: 0 0 8px; font-size: 22px; font-weight: 800;">VILO AI Meeting Summary</h1>
          <p style="margin: 0; opacity: 0.9; font-size: 14px;">${cleanTitle}</p>
        </div>
        <div style="padding: 28px 24px;">
          ${noteHtml}
          <div style="margin-bottom: 20px;">
            <h3 style="margin: 0 0 8px; color: #0f172a; font-size: 16px;">Executive Overview</h3>
            <p style="margin: 0; color: #334155; font-size: 14px; line-height: 1.6;">${overview}</p>
          </div>
          ${decisionsHtml}
          ${actionItemsHtml}
          ${keyPointsHtml}
          <div style="text-align: center; margin-top: 32px; padding-top: 24px; border-top: 1px solid #e2e8f0;">
            <a href="${summaryUrl}" style="display: inline-block; background: #4f46e5; color: #ffffff; padding: 12px 28px; border-radius: 10px; text-decoration: none; font-weight: 600; font-size: 14px; box-shadow: 0 2px 4px rgba(79, 70, 229, 0.2);">
              Open Full Summary & Transcript &rarr;
            </a>
          </div>
        </div>
        <div style="background: #f8fafc; padding: 16px 24px; text-align: center; color: #64748b; font-size: 12px; border-top: 1px solid #f1f5f9;">
          Powered by Vilo Real-Time Meeting Platform &bull; AI Summarization System
        </div>
      </div>
    </body>
    </html>
  `;

  const seenEmails = new Set();
  const sanitized = recipients
    .map(r => (typeof r === 'string' ? r : r.email)?.trim().toLowerCase())
    .filter(e => e && !seenEmails.has(e) && seenEmails.add(e));

  results.total = sanitized.length;

  for (const email of sanitized) {
    try {
      const resend = getResendClient();
      const transporter = await getTransporter();

      let deliveryResult;
      if (resend) {
        deliveryResult = await sendEmailWithRetry({
          sendFn: () => resend.emails.send({
            from: fromAddress,
            to: email,
            subject,
            html: htmlContent,
          }),
          context: `summary email to ${email}`,
        });
      } else if (transporter) {
        deliveryResult = await sendEmailWithRetry({
          sendFn: () => transporter.sendMail({
            from: fromAddress,
            to: email,
            subject,
            html: htmlContent,
          }),
          context: `summary email to ${email}`,
        });
      } else {
        deliveryResult = { success: true, result: { id: 'dev_' + Date.now() } };
      }

      if (deliveryResult.success) {
        results.sent++;
        results.details.push({ email, status: 'sent' });
      } else {
        results.failed++;
        results.details.push({ email, status: 'failed', error: deliveryResult.error?.message });
      }
    } catch (err) {
      results.failed++;
      results.details.push({ email, status: 'failed', error: err.message });
    }
  }

  return results;
};
