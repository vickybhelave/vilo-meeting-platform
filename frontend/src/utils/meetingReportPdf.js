// frontend/src/utils/meetingReportPdf.js
import { formatDate, formatTime, formatDateTime } from './dateFormatter.js';

/**
 * Pure JavaScript PDF Generator for Executive Meeting Reports & Conversation Transcripts
 * - 100% compliant with PDF-1.4 specification.
 * - Zero external dependencies (no npm install required, completely resilient).
 * - Full multi-page support with dynamic word-wrapping, running headers, and footers.
 */
class MeetingPdfDocument {
  constructor() {
    this.pages = [];
    this.currentPage = null;
    this.width = 595.28; // Standard A4 width in points (72 pt/inch)
    this.height = 841.89; // Standard A4 height in points
    this.margin = 40;
    this.contentWidth = this.width - this.margin * 2;
    this.y = this.height - this.margin;
    this.pageNumber = 0;
    this.runningHeaderTitle = 'MeetFlow Meeting Conversation Report';
  }

  addPage() {
    this.pageNumber++;
    this.currentPage = {
      pageNumber: this.pageNumber,
      commands: [],
    };
    this.pages.push(this.currentPage);
    this.y = this.height - 45;

    // Running header on page 2 onwards
    if (this.pageNumber > 1) {
      this.drawRunningHeader();
    }
  }

  ensureSpace(neededHeight) {
    if (!this.currentPage || this.y - neededHeight < 60) {
      this.addPage();
    }
  }

  drawRunningHeader() {
    this.save();
    this.setColor(0.52, 0.58, 0.65);
    this.setFont('Helvetica', 8);
    this.drawText(this.margin, this.height - 28, this.runningHeaderTitle);
    this.setStrokeColor(0.88, 0.90, 0.94);
    this.setLineWidth(0.5);
    this.drawLine(this.margin, this.height - 32, this.width - this.margin, this.height - 32);
    this.restore();
    this.y = this.height - 50;
  }

  save() {
    this.currentPage.commands.push('q');
  }

  restore() {
    this.currentPage.commands.push('Q');
  }

  setColor(r, g, b) {
    this.currentPage.commands.push(`${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} rg`);
  }

  setStrokeColor(r, g, b) {
    this.currentPage.commands.push(`${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} RG`);
  }

  setLineWidth(w) {
    this.currentPage.commands.push(`${w.toFixed(2)} w`);
  }

  drawRect(x, y, w, h, fill = true, stroke = false) {
    let cmd = `${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re`;
    if (fill && stroke) cmd += ' B';
    else if (fill) cmd += ' f';
    else if (stroke) cmd += ' S';
    this.currentPage.commands.push(cmd);
  }

  drawRoundedRect(x, y, w, h, r = 4, fill = true, stroke = false) {
    const k = 0.5522847498;
    const kr = r * k;
    const x0 = x, x1 = x + r, x2 = x + w - r, x3 = x + w;
    const y0 = y, y1 = y + r, y2 = y + h - r, y3 = y + h;

    const cmds = [
      `${x1.toFixed(2)} ${y0.toFixed(2)} m`,
      `${x2.toFixed(2)} ${y0.toFixed(2)} l`,
      `${(x2 + kr).toFixed(2)} ${y0.toFixed(2)} ${x3.toFixed(2)} ${(y1 - kr).toFixed(2)} ${x3.toFixed(2)} ${y1.toFixed(2)} c`,
      `${x3.toFixed(2)} ${y2.toFixed(2)} l`,
      `${x3.toFixed(2)} ${(y2 + kr).toFixed(2)} ${(x2 + kr).toFixed(2)} ${y3.toFixed(2)} ${x2.toFixed(2)} ${y3.toFixed(2)} c`,
      `${x1.toFixed(2)} ${y3.toFixed(2)} l`,
      `${(x1 - kr).toFixed(2)} ${y3.toFixed(2)} ${x0.toFixed(2)} ${(y2 + kr).toFixed(2)} ${x0.toFixed(2)} ${y2.toFixed(2)} c`,
      `${x0.toFixed(2)} ${y1.toFixed(2)} l`,
      `${x0.toFixed(2)} ${(y1 - kr).toFixed(2)} ${(x1 - kr).toFixed(2)} ${y0.toFixed(2)} ${x1.toFixed(2)} ${y0.toFixed(2)} c`,
    ];
    let tail = 'f';
    if (fill && stroke) tail = 'B';
    else if (stroke) tail = 'S';
    this.currentPage.commands.push(cmds.join(' ') + ' ' + tail);
  }

  drawLine(x1, y1, x2, y2) {
    this.currentPage.commands.push(
      `${x1.toFixed(2)} ${y1.toFixed(2)} m ${x2.toFixed(2)} ${y2.toFixed(2)} l S`
    );
  }

  setFont(fontName, size) {
    const fId = fontName === 'Helvetica-Bold' ? '/F2' : '/F1';
    this.currentPage.commands.push(`${fId} ${size} Tf`);
    this.currentFontSize = size;
    this.currentFontName = fontName;
  }

  escapeText(str) {
    if (!str) return '';
    return String(str)
      .replace(/\\/g, '\\\\')
      .replace(/\(/g, '\\(')
      .replace(/\)/g, '\\)')
      // Sanitize non-standard ascii characters to ensure clean rendering in standard Type 1 fonts
      .replace(/[^\x20-\x7E\xA0-\xFF]/g, ' ');
  }

  drawText(x, y, text) {
    const escaped = this.escapeText(text);
    this.currentPage.commands.push(
      `BT ${x.toFixed(2)} ${y.toFixed(2)} Td (${escaped}) Tj ET`
    );
  }

  getStringWidth(text, fontSize = this.currentFontSize || 10, isBold = false) {
    const factor = isBold ? 0.56 : 0.50;
    return (text || '').length * fontSize * factor;
  }

  wrapText(text, maxWidth, fontSize = 10, isBold = false) {
    const words = String(text || '').split(/\s+/);
    const lines = [];
    let currentLine = '';

    for (const w of words) {
      if (!w) continue;
      const testLine = currentLine ? `${currentLine} ${w}` : w;
      const width = this.getStringWidth(testLine, fontSize, isBold);

      if (width <= maxWidth) {
        currentLine = testLine;
      } else {
        if (currentLine) lines.push(currentLine);
        if (this.getStringWidth(w, fontSize, isBold) > maxWidth) {
          let chunk = '';
          for (const char of w) {
            if (this.getStringWidth(chunk + char, fontSize, isBold) <= maxWidth) {
              chunk += char;
            } else {
              lines.push(chunk);
              chunk = char;
            }
          }
          currentLine = chunk;
        } else {
          currentLine = w;
        }
      }
    }
    if (currentLine) lines.push(currentLine);
    return lines.length > 0 ? lines : [''];
  }

  buildPdfBlob() {
    const totalPages = this.pages.length;

    // Stamp footers on each page
    this.pages.forEach((page) => {
      const footerY = 26;
      const commands = page.commands;
      commands.push('q');
      commands.push('0.850 0.880 0.920 RG');
      commands.push('0.50 w');
      commands.push(`${this.margin.toFixed(2)} ${(footerY + 12).toFixed(2)} m ${(this.width - this.margin).toFixed(2)} ${(footerY + 12).toFixed(2)} l S`);
      commands.push('0.520 0.580 0.660 rg');
      commands.push('/F1 8 Tf');
      const leftNote = 'MeetFlow Executive Record | Confidential Meeting Document';
      commands.push(`BT ${this.margin.toFixed(2)} ${footerY.toFixed(2)} Td (${this.escapeText(leftNote)}) Tj ET`);
      const pageStr = `Page ${page.pageNumber} of ${totalPages}`;
      const pageX = this.width - this.margin - 65;
      commands.push(`BT ${pageX.toFixed(2)} ${footerY.toFixed(2)} Td (${this.escapeText(pageStr)}) Tj ET`);
      commands.push('Q');
    });

    // Assemble PDF-1.4 file
    const objOffsets = [];
    let byteLength = 0;
    const chunks = [];

    const append = (str) => {
      // In browser, use Uint8Array text encoding
      const encoder = new TextEncoder();
      const bytes = encoder.encode(str);
      chunks.push(bytes);
      byteLength += bytes.length;
    };

    append('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');

    // Obj 1: Catalog
    objOffsets[1] = byteLength;
    append('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

    // Obj 2: Pages
    const pageObjStart = 5;
    const pageObjIds = this.pages.map((_, i) => pageObjStart + i);

    objOffsets[2] = byteLength;
    append(
      `2 0 obj\n<< /Type /Pages /Count ${totalPages} /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(' ')}] >>\nendobj\n`
    );

    // Obj 3: Font Helvetica
    objOffsets[3] = byteLength;
    append('3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n');

    // Obj 4: Font Helvetica-Bold
    objOffsets[4] = byteLength;
    append('4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\nendobj\n');

    const contentObjStart = pageObjStart + totalPages;

    // Page objects
    this.pages.forEach((page, i) => {
      const pageId = pageObjStart + i;
      const contentId = contentObjStart + i;
      objOffsets[pageId] = byteLength;
      append(
        `${pageId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${this.width.toFixed(2)} ${this.height.toFixed(2)}] /Contents ${contentId} 0 R /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> >>\nendobj\n`
      );
    });

    // Content streams
    this.pages.forEach((page, i) => {
      const contentId = contentObjStart + i;
      objOffsets[contentId] = byteLength;
      const streamText = page.commands.join('\n');
      const encoder = new TextEncoder();
      const streamBytes = encoder.encode(streamText);
      append(`${contentId} 0 obj\n<< /Length ${streamBytes.length} >>\nstream\n`);
      chunks.push(streamBytes);
      byteLength += streamBytes.length;
      append('\nendstream\nendobj\n');
    });

    const totalObjs = contentObjStart + totalPages;
    const xrefOffset = byteLength;

    append(`xref\n0 ${totalObjs}\n0000000000 65535 f \n`);
    for (let i = 1; i < totalObjs; i++) {
      const off = objOffsets[i] || 0;
      append(String(off).padStart(10, '0') + ' 00000 n \n');
    }

    append(`trailer\n<< /Size ${totalObjs} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`);

    return new Blob(chunks, { type: 'application/pdf' });
  }
}

/**
 * Generate and trigger download of the Meeting Report PDF
 */
export const downloadMeetingReportPdf = ({
  meeting = {},
  transcripts = [],
  aiSummary = null,
  chatMessages = [],
  participants = [],
  durationFormatted = '',
  hostName = 'Host',
  currentUser = null,
} = {}) => {
  try {
    const doc = new MeetingPdfDocument();
    const meetingTitle = meeting.title || meeting.meetingTitle || 'Live Meeting Session';
    const meetingCode = meeting.meetingCode || meeting.meetingId || 'meetflow-session';
    const cleanTitle = meetingTitle.replace(/[^a-zA-Z0-9_-]/g, '_').substring(0, 30);
    const dateStr = new Date().toISOString().slice(0, 10);

    doc.runningHeaderTitle = `MeetFlow Report - ${meetingTitle} (${meetingCode})`;
    doc.addPage();

    // 1. Executive Top Header Banner
    doc.save();
    doc.setColor(0.08, 0.12, 0.22); // Deep premium navy
    doc.drawRect(0, doc.height - 110, doc.width, 110, true, false);

    // Platform Logo & Document Title
    doc.setColor(1, 1, 1);
    doc.setFont('Helvetica-Bold', 18);
    doc.drawText(40, doc.height - 44, 'MEETFLOW LIVE MEETING REPORT');

    // Subtitle
    doc.setColor(0.68, 0.78, 0.95);
    doc.setFont('Helvetica', 10);
    doc.drawText(40, doc.height - 62, 'Official Executive Record of Spoken Conversation & Live Insights');

    // Concluded Badge
    doc.setColor(0.16, 0.52, 0.35);
    doc.drawRoundedRect(doc.width - 150, doc.height - 52, 110, 22, 6, true, false);
    doc.setColor(1, 1, 1);
    doc.setFont('Helvetica-Bold', 9);
    doc.drawText(doc.width - 138, doc.height - 38, 'STATUS: CONCLUDED');

    // Generated timestamp
    doc.setFont('Helvetica', 8);
    doc.setColor(0.55, 0.65, 0.82);
    doc.drawText(40, doc.height - 80, `Generated on ${formatDateTime(new Date().toISOString())}`);
    doc.restore();

    doc.y = doc.height - 125;

    // 2. Meeting Details Card
    doc.save();
    doc.setColor(0.97, 0.98, 1.0);
    doc.setStrokeColor(0.85, 0.88, 0.94);
    doc.setLineWidth(1);
    doc.drawRoundedRect(40, doc.y - 74, doc.contentWidth, 74, 8, true, true);

    // Left column labels
    doc.setFont('Helvetica-Bold', 9);
    doc.setColor(0.40, 0.45, 0.55);
    doc.drawText(55, doc.y - 20, 'MEETING TOPIC:');
    doc.drawText(55, doc.y - 42, 'MEETING CODE:');
    doc.drawText(55, doc.y - 64, 'HOST:');

    // Left column values
    doc.setFont('Helvetica-Bold', 10);
    doc.setColor(0.1, 0.14, 0.22);
    doc.drawText(150, doc.y - 20, meetingTitle.substring(0, 32));
    doc.setFont('Helvetica', 10);
    doc.drawText(150, doc.y - 42, meetingCode);
    doc.drawText(150, doc.y - 64, hostName || 'Meeting Organizer');

    // Right column labels
    doc.setFont('Helvetica-Bold', 9);
    doc.setColor(0.40, 0.45, 0.55);
    doc.drawText(315, doc.y - 20, 'DATE & TIME:');
    doc.drawText(315, doc.y - 42, 'CALL DURATION:');
    doc.drawText(315, doc.y - 64, 'ATTENDEES:');

    // Right column values
    doc.setFont('Helvetica', 10);
    doc.setColor(0.1, 0.14, 0.22);
    doc.drawText(405, doc.y - 20, formatDateTime(meeting.createdAt || new Date()));
    doc.drawText(405, doc.y - 42, durationFormatted || 'Active Session');

    const totalParticipants = Math.max(1, (participants?.length || 0) + 1);
    doc.drawText(405, doc.y - 64, `${totalParticipants} Participant${totalParticipants > 1 ? 's' : ''}`);
    doc.restore();

    doc.y -= 90;

    // 3. AI Executive Summary (If available)
    if (aiSummary && (aiSummary.summary || aiSummary.keyPoints?.length > 0)) {
      doc.ensureSpace(120);

      doc.save();
      doc.setColor(0.45, 0.22, 0.88); // Violet header
      doc.drawRoundedRect(40, doc.y - 26, doc.contentWidth, 26, 5, true, false);
      doc.setColor(1, 1, 1);
      doc.setFont('Helvetica-Bold', 11);
      doc.drawText(50, doc.y - 17, 'AI EXECUTIVE SUMMARY & STRATEGIC INSIGHTS');
      doc.restore();

      doc.y -= 36;

      // Summary text block
      if (aiSummary.summary) {
        const sumLines = doc.wrapText(aiSummary.summary, doc.contentWidth - 28, 9.5);
        const boxHeight = sumLines.length * 13 + 18;
        doc.ensureSpace(boxHeight + 10);

        doc.save();
        doc.setColor(0.97, 0.96, 1.0);
        doc.setStrokeColor(0.88, 0.85, 0.96);
        doc.setLineWidth(0.75);
        doc.drawRoundedRect(40, doc.y - boxHeight, doc.contentWidth, boxHeight, 6, true, true);

        doc.setFont('Helvetica-Bold', 9);
        doc.setColor(0.40, 0.22, 0.80);
        doc.drawText(52, doc.y - 14, 'Overview:');

        doc.setFont('Helvetica', 9.5);
        doc.setColor(0.18, 0.22, 0.30);
        let sy = doc.y - 28;
        sumLines.forEach((l) => {
          doc.drawText(52, sy, l);
          sy -= 13;
        });
        doc.restore();
        doc.y -= boxHeight + 12;
      }

      // Key Points
      if (aiSummary.keyPoints?.length > 0) {
        doc.ensureSpace(35);
        doc.save();
        doc.setFont('Helvetica-Bold', 10);
        doc.setColor(0.35, 0.20, 0.75);
        doc.drawText(42, doc.y - 12, 'Key Discussion Points:');
        doc.restore();
        doc.y -= 18;

        aiSummary.keyPoints.forEach((point) => {
          const lines = doc.wrapText(point, doc.contentWidth - 30, 9.5);
          doc.ensureSpace(lines.length * 13 + 6);
          doc.save();
          doc.setColor(0.45, 0.22, 0.88);
          doc.drawText(46, doc.y - 11, '*');
          doc.setFont('Helvetica', 9.5);
          doc.setColor(0.20, 0.24, 0.32);
          let py = doc.y - 11;
          lines.forEach((l, li) => {
            doc.drawText(56, py, l);
            py -= 13;
          });
          doc.restore();
          doc.y -= lines.length * 13 + 4;
        });
        doc.y -= 8;
      }

      // Decisions
      if (aiSummary.decisions?.length > 0) {
        doc.ensureSpace(35);
        doc.save();
        doc.setFont('Helvetica-Bold', 10);
        doc.setColor(0.12, 0.50, 0.35);
        doc.drawText(42, doc.y - 12, 'Decisions & Agreements:');
        doc.restore();
        doc.y -= 18;

        aiSummary.decisions.forEach((dec) => {
          const lines = doc.wrapText(dec, doc.contentWidth - 30, 9.5);
          doc.ensureSpace(lines.length * 13 + 6);
          doc.save();
          doc.setColor(0.12, 0.50, 0.35);
          doc.drawText(46, doc.y - 11, '[OK]');
          doc.setFont('Helvetica', 9.5);
          doc.setColor(0.20, 0.24, 0.32);
          let py = doc.y - 11;
          lines.forEach((l) => {
            doc.drawText(68, py, l);
            py -= 13;
          });
          doc.restore();
          doc.y -= lines.length * 13 + 4;
        });
        doc.y -= 8;
      }

      // Action Items
      if (aiSummary.actionItems?.length > 0) {
        doc.ensureSpace(35);
        doc.save();
        doc.setFont('Helvetica-Bold', 10);
        doc.setColor(0.10, 0.40, 0.70);
        doc.drawText(42, doc.y - 12, 'Action Items & Next Steps:');
        doc.restore();
        doc.y -= 18;

        aiSummary.actionItems.forEach((act) => {
          const lines = doc.wrapText(act, doc.contentWidth - 30, 9.5);
          doc.ensureSpace(lines.length * 13 + 6);
          doc.save();
          doc.setColor(0.10, 0.40, 0.70);
          doc.drawText(46, doc.y - 11, '->');
          doc.setFont('Helvetica', 9.5);
          doc.setColor(0.20, 0.24, 0.32);
          let py = doc.y - 11;
          lines.forEach((l) => {
            doc.drawText(62, py, l);
            py -= 13;
          });
          doc.restore();
          doc.y -= lines.length * 13 + 4;
        });
        doc.y -= 12;
      }
    }

    // 4. Complete Conversation Transcripts Section ("bhuth achse likh hoan chiye pura conversion")
    doc.ensureSpace(60);
    doc.save();
    doc.setColor(0.20, 0.32, 0.72); // Royal Indigo Header
    doc.drawRoundedRect(40, doc.y - 26, doc.contentWidth, 26, 5, true, false);
    doc.setColor(1, 1, 1);
    doc.setFont('Helvetica-Bold', 11);
    doc.drawText(50, doc.y - 17, 'COMPLETE CONVERSATION TRANSCRIPT (Speech-to-Text Dialogue)');
    doc.restore();

    doc.y -= 36;

    if (!transcripts || transcripts.length === 0) {
      doc.ensureSpace(60);
      doc.save();
      doc.setColor(0.97, 0.98, 0.99);
      doc.setStrokeColor(0.88, 0.90, 0.94);
      doc.drawRoundedRect(40, doc.y - 45, doc.contentWidth, 45, 6, true, true);
      doc.setFont('Helvetica', 9.5);
      doc.setColor(0.48, 0.52, 0.60);
      doc.drawText(55, doc.y - 25, 'No live speech transcripts were recorded during this session.');
      doc.setFont('Helvetica', 8.5);
      doc.drawText(55, doc.y - 38, 'Tip: Click "Start Transcribing" during meetings to capture real-time speech dialogue.');
      doc.restore();
      doc.y -= 55;
    } else {
      // Color palette for distinctive speaker turn highlights
      const speakerAccents = [
        [0.25, 0.42, 0.88], // Indigo
        [0.55, 0.22, 0.85], // Violet
        [0.10, 0.55, 0.45], // Emerald
        [0.85, 0.40, 0.15], // Amber
        [0.75, 0.18, 0.35], // Rose
      ];
      const speakerColorMap = new Map();

      transcripts.forEach((t, idx) => {
        const speakerName = t.speaker || 'Speaker';
        if (!speakerColorMap.has(speakerName)) {
          const color = speakerAccents[speakerColorMap.size % speakerAccents.length];
          speakerColorMap.set(speakerName, color);
        }
        const accent = speakerColorMap.get(speakerName);

        // Format speech text
        const textLines = doc.wrapText(t.text, doc.contentWidth - 28, 9.5);
        const cardHeight = 24 + textLines.length * 13 + 6;

        doc.ensureSpace(cardHeight + 10);

        doc.save();
        // Alternating background for clean contrast
        const isEven = idx % 2 === 0;
        if (isEven) {
          doc.setColor(0.975, 0.982, 0.995);
          doc.setStrokeColor(0.87, 0.90, 0.94);
        } else {
          doc.setColor(0.99, 0.99, 1.0);
          doc.setStrokeColor(0.89, 0.91, 0.96);
        }
        doc.setLineWidth(0.75);
        doc.drawRoundedRect(40, doc.y - cardHeight, doc.contentWidth, cardHeight, 6, true, true);

        // Colored vertical speaker accent pill on the left
        doc.setColor(accent[0], accent[1], accent[2]);
        doc.drawRoundedRect(40, doc.y - cardHeight, 3.5, cardHeight, 2, true, false);

        // Speaker Name
        doc.setFont('Helvetica-Bold', 10);
        doc.setColor(0.12, 0.16, 0.25);
        doc.drawText(52, doc.y - 15, speakerName);

        // Timestamp
        doc.setFont('Helvetica', 8);
        doc.setColor(0.50, 0.55, 0.65);
        const timeFormatted = t.timestamp ? formatTime(t.timestamp) : '';
        if (timeFormatted) {
          doc.drawText(doc.width - 110, doc.y - 15, `[${timeFormatted}]`);
        }

        // Dialogue text lines
        doc.setFont('Helvetica', 9.5);
        doc.setColor(0.18, 0.22, 0.30);
        let textY = doc.y - 30;
        textLines.forEach((line) => {
          doc.drawText(52, textY, line);
          textY -= 13;
        });

        doc.restore();
        doc.y -= cardHeight + 8;
      });
    }

    // 5. In-Meeting Chat Conversation (if any chat messages exist)
    if (chatMessages && chatMessages.length > 0) {
      doc.ensureSpace(60);

      doc.save();
      doc.setColor(0.18, 0.45, 0.65); // Teal / Cyan Header
      doc.drawRoundedRect(40, doc.y - 26, doc.contentWidth, 26, 5, true, false);
      doc.setColor(1, 1, 1);
      doc.setFont('Helvetica-Bold', 11);
      doc.drawText(50, doc.y - 17, `IN-MEETING CHAT MESSAGES (${chatMessages.length} Messages)`);
      doc.restore();

      doc.y -= 36;

      chatMessages.forEach((msg, idx) => {
        const sender = msg.senderName || msg.sender || 'Participant';
        const msgText = msg.text || msg.message || '';
        const lines = doc.wrapText(msgText, doc.contentWidth - 28, 9);
        const cardH = 22 + lines.length * 12 + 6;

        doc.ensureSpace(cardH + 8);

        doc.save();
        doc.setColor(0.98, 0.985, 0.995);
        doc.setStrokeColor(0.89, 0.91, 0.94);
        doc.setLineWidth(0.6);
        doc.drawRoundedRect(40, doc.y - cardH, doc.contentWidth, cardH, 5, true, true);

        // Sender
        doc.setFont('Helvetica-Bold', 9.5);
        doc.setColor(0.15, 0.25, 0.45);
        doc.drawText(50, doc.y - 14, sender);

        // Time
        if (msg.timestamp) {
          doc.setFont('Helvetica', 7.5);
          doc.setColor(0.55, 0.60, 0.68);
          doc.drawText(doc.width - 110, doc.y - 14, formatTime(msg.timestamp));
        }

        // Text
        doc.setFont('Helvetica', 9);
        doc.setColor(0.20, 0.24, 0.32);
        let my = doc.y - 27;
        lines.forEach((l) => {
          doc.drawText(50, my, l);
          my -= 12;
        });

        doc.restore();
        doc.y -= cardH + 6;
      });
    }

    // Generate PDF Blob
    const blob = doc.buildPdfBlob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Meeting_Report_${cleanTitle}_${dateStr}.pdf`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);

    setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 2000);

    return true;
  } catch (err) {
    console.error('[MeetingReportPdf] Failed to generate PDF:', err);
    return false;
  }
};
