// scratch/test_pdf_generator.js
import fs from 'fs';

/**
 * Pure JavaScript PDF Generator for Meeting Reports
 * Zero external dependencies, 100% compliant with PDF-1.4 specification.
 */
class MeetingPdfDocument {
  constructor() {
    this.pages = [];
    this.currentPage = null;
    this.width = 595.28; // A4 width in points
    this.height = 841.89; // A4 height in points
    this.margin = 40;
    this.contentWidth = this.width - this.margin * 2;
    this.y = this.height - this.margin;
    this.pageNumber = 0;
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
    this.setColor(0.55, 0.6, 0.68);
    this.setFont('Helvetica', 8);
    this.drawText(this.margin, this.height - 28, 'MeetFlow Meeting Conversation Report');
    this.setStrokeColor(0.88, 0.9, 0.94);
    this.setLineWidth(0.5);
    this.drawLine(this.margin, this.height - 32, this.width - this.margin, this.height - 32);
    this.restore();
    this.y = this.height - 50;
  }

  // PDF primitives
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
    // Approximate rounded rect using bezier curves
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
      // Strip non-printable / unicode characters to standard ASCII for standard Type 1 fonts
      .replace(/[^\x20-\x7E\xA0-\xFF]/g, ' ');
  }

  drawText(x, y, text) {
    const escaped = this.escapeText(text);
    this.currentPage.commands.push(
      `BT ${x.toFixed(2)} ${y.toFixed(2)} Td (${escaped}) Tj ET`
    );
  }

  // Estimate string width in points for standard Helvetica
  getStringWidth(text, fontSize = this.currentFontSize || 10, isBold = false) {
    // Average character width factor for Helvetica: ~0.52 for normal, ~0.58 for bold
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
        // If single word is longer than line, split it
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

  buildPdfBytes() {
    // Total pages count for footers
    const totalPages = this.pages.length;

    // Draw page footers on all pages
    this.pages.forEach((page) => {
      const footerY = 28;
      const commands = page.commands;
      commands.push('q');
      commands.push('0.850 0.880 0.920 RG');
      commands.push('0.50 w');
      commands.push(`${this.margin.toFixed(2)} ${(footerY + 14).toFixed(2)} m ${(this.width - this.margin).toFixed(2)} ${(footerY + 14).toFixed(2)} l S`);
      commands.push('0.550 0.600 0.680 rg');
      commands.push('/F1 8 Tf');
      const leftNote = 'MeetFlow Confidential | Auto-Generated Meeting Record';
      commands.push(`BT ${this.margin.toFixed(2)} ${footerY.toFixed(2)} Td (${this.escapeText(leftNote)}) Tj ET`);
      const pageStr = `Page ${page.pageNumber} of ${totalPages}`;
      const pageX = this.width - this.margin - 60;
      commands.push(`BT ${pageX.toFixed(2)} ${footerY.toFixed(2)} Td (${this.escapeText(pageStr)}) Tj ET`);
      commands.push('Q');
    });

    // Construct standard PDF objects
    const objOffsets = [];
    let byteLength = 0;
    const chunks = [];

    const append = (str) => {
      const buf = Buffer.from(str, 'utf-8');
      chunks.push(buf);
      byteLength += buf.length;
    };

    append('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');

    // Obj 1: Catalog
    objOffsets[1] = byteLength;
    append('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

    // Obj 2: Pages container
    // Page objects start at obj 5, contents at obj 5 + totalPages, etc.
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

    // Content objects start after page objects
    const contentObjStart = pageObjStart + totalPages;

    // Write Page objects
    this.pages.forEach((page, i) => {
      const pageId = pageObjStart + i;
      const contentId = contentObjStart + i;
      objOffsets[pageId] = byteLength;
      append(
        `${pageId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${this.width.toFixed(2)} ${this.height.toFixed(2)}] /Contents ${contentId} 0 R /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> >>\nendobj\n`
      );
    });

    // Write Content stream objects
    this.pages.forEach((page, i) => {
      const contentId = contentObjStart + i;
      objOffsets[contentId] = byteLength;
      const streamText = page.commands.join('\n');
      const streamBuf = Buffer.from(streamText, 'utf-8');
      append(
        `${contentId} 0 obj\n<< /Length ${streamBuf.length} >>\nstream\n${streamText}\nendstream\nendobj\n`
      );
    });

    // Total objects
    const totalObjs = contentObjStart + totalPages;
    const xrefOffset = byteLength;

    append(`xref\n0 ${totalObjs}\n0000000000 65535 f \n`);
    for (let i = 1; i < totalObjs; i++) {
      const off = objOffsets[i] || 0;
      append(String(off).padStart(10, '0') + ' 00000 n \n');
    }

    append(`trailer\n<< /Size ${totalObjs} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`);

    return Buffer.concat(chunks);
  }
}

// Test generating a sample report
const doc = new MeetingPdfDocument();
doc.addPage();

// 1. Header Banner
doc.save();
doc.setColor(0.08, 0.12, 0.22); // Deep navy
doc.drawRect(0, doc.height - 110, doc.width, 110, true, false);

// Title
doc.setColor(1, 1, 1);
doc.setFont('Helvetica-Bold', 19);
doc.drawText(40, doc.height - 45, 'MEETFLOW LIVE MEETING REPORT');

// Subtitle
doc.setColor(0.68, 0.78, 0.95);
doc.setFont('Helvetica', 10);
doc.drawText(40, doc.height - 63, 'Comprehensive Conversation Transcript & Meeting Insights');

// Status badge
doc.setColor(0.18, 0.55, 0.35);
doc.drawRoundedRect(doc.width - 150, doc.height - 52, 110, 22, 6, true, false);
doc.setColor(1, 1, 1);
doc.setFont('Helvetica-Bold', 9);
doc.drawText(doc.width - 138, doc.height - 38, 'STATUS: CONCLUDED');
doc.restore();

doc.y = doc.height - 125;

// 2. Meeting Details Card
doc.save();
doc.setColor(0.97, 0.98, 1.0);
doc.setStrokeColor(0.85, 0.88, 0.94);
doc.setLineWidth(1);
doc.drawRoundedRect(40, doc.y - 72, doc.contentWidth, 72, 8, true, true);

doc.setFont('Helvetica-Bold', 9);
doc.setColor(0.38, 0.42, 0.52);
doc.drawText(55, doc.y - 20, 'MEETING TOPIC:');
doc.drawText(55, doc.y - 42, 'MEETING CODE:');
doc.drawText(55, doc.y - 64, 'HOST:');

doc.setFont('Helvetica-Bold', 10);
doc.setColor(0.1, 0.14, 0.22);
doc.drawText(150, doc.y - 20, 'Product Sprint Review & Planning');
doc.setFont('Helvetica', 10);
doc.drawText(150, doc.y - 42, 'vilo-meet-9281');
doc.drawText(150, doc.y - 64, 'Vicky Bhelave');

doc.setFont('Helvetica-Bold', 9);
doc.setColor(0.38, 0.42, 0.52);
doc.drawText(320, doc.y - 20, 'DATE & TIME:');
doc.drawText(320, doc.y - 42, 'DURATION:');
doc.drawText(320, doc.y - 64, 'PARTICIPANTS:');

doc.setFont('Helvetica', 10);
doc.setColor(0.1, 0.14, 0.22);
doc.drawText(405, doc.y - 20, 'Oct 21, 2026, 12:50 PM');
doc.drawText(405, doc.y - 42, '14 mins 20 secs');
doc.drawText(405, doc.y - 64, '3 Connected');
doc.restore();

doc.y -= 88;

// 3. Conversation Transcript Section Header
doc.save();
doc.setColor(0.35, 0.25, 0.85); // Indigo
doc.drawRoundedRect(40, doc.y - 26, doc.contentWidth, 26, 5, true, false);
doc.setColor(1, 1, 1);
doc.setFont('Helvetica-Bold', 11);
doc.drawText(50, doc.y - 17, 'FULL CONVERSATION TRANSCRIPT (Speech-to-Text Dialogue)');
doc.restore();

doc.y -= 38;

// Sample transcripts to render
const sampleTranscripts = [
  { speaker: 'Vicky Bhelave', text: 'Hey everyone, can you hear me properly? Let us test the speech-to-text recording.', timestamp: '12:50 PM' },
  { speaker: 'Alice Host', text: 'Yes Vicky, loud and clear! I see your audio stream and transcription is live.', timestamp: '12:50 PM' },
  { speaker: 'Bob Engineer', text: 'The real-time meeting platform grid and floating reactions are looking super sleek. All 15 participant layouts adapt smoothly.', timestamp: '12:51 PM' },
  { speaker: 'Vicky Bhelave', text: 'Awesome. Now when anyone leaves or ends the meeting, we need the entire conversation transcript to automatically download as a high quality PDF so no discussion points are lost.', timestamp: '12:51 PM' },
  { speaker: 'Alice Host', text: 'That is essential for meeting minutes, client syncs, and compliance records.', timestamp: '12:52 PM' },
];

sampleTranscripts.forEach((item, index) => {
  // Wrap text
  const wrappedLines = doc.wrapText(item.text, doc.contentWidth - 28, 9.5);
  const cardHeight = 26 + wrappedLines.length * 13 + 6;

  doc.ensureSpace(cardHeight + 10);

  doc.save();
  // Card background
  const isEven = index % 2 === 0;
  if (isEven) {
    doc.setColor(0.97, 0.98, 0.99);
    doc.setStrokeColor(0.88, 0.91, 0.95);
  } else {
    doc.setColor(0.99, 0.99, 1.0);
    doc.setStrokeColor(0.89, 0.90, 0.96);
  }
  doc.setLineWidth(0.75);
  doc.drawRoundedRect(40, doc.y - cardHeight, doc.contentWidth, cardHeight, 6, true, true);

  // Left accent bar
  doc.setColor(isEven ? 0.38 : 0.55, isEven ? 0.35 : 0.25, isEven ? 0.85 : 0.85);
  doc.drawRoundedRect(40, doc.y - cardHeight, 3.5, cardHeight, 2, true, false);

  // Speaker name
  doc.setFont('Helvetica-Bold', 10);
  doc.setColor(0.12, 0.16, 0.24);
  doc.drawText(52, doc.y - 15, item.speaker);

  // Timestamp
  doc.setFont('Helvetica', 8);
  doc.setColor(0.55, 0.60, 0.68);
  doc.drawText(doc.width - 110, doc.y - 15, item.timestamp);

  // Dialogue text lines
  doc.setFont('Helvetica', 9.5);
  doc.setColor(0.20, 0.24, 0.32);
  let textY = doc.y - 30;
  wrappedLines.forEach((line) => {
    doc.drawText(52, textY, line);
    textY -= 13;
  });

  doc.restore();
  doc.y -= cardHeight + 8;
});

const pdfBytes = doc.buildPdfBytes();
fs.writeFileSync('scratch/test_report.pdf', pdfBytes);
console.log(`✓ Test PDF successfully generated: ${pdfBytes.length} bytes written to scratch/test_report.pdf`);
