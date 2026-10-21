// scratch/test_multi_page_pdf.js
import fs from 'fs';

// Import our logic from scratch/test_pdf_generator.js or test a 50-item conversation
class TestPdfDoc {
  constructor() {
    this.pages = [];
    this.currentPage = null;
    this.width = 595.28;
    this.height = 841.89;
    this.margin = 40;
    this.contentWidth = this.width - this.margin * 2;
    this.y = this.height - this.margin;
    this.pageNumber = 0;
  }

  addPage() {
    this.pageNumber++;
    this.currentPage = { pageNumber: this.pageNumber, commands: [] };
    this.pages.push(this.currentPage);
    this.y = this.height - 45;
  }

  ensureSpace(h) {
    if (!this.currentPage || this.y - h < 60) {
      this.addPage();
    }
  }

  save() { this.currentPage.commands.push('q'); }
  restore() { this.currentPage.commands.push('Q'); }
  setColor(r, g, b) { this.currentPage.commands.push(`${r} ${g} ${b} rg`); }
  setStrokeColor(r, g, b) { this.currentPage.commands.push(`${r} ${g} ${b} RG`); }
  setLineWidth(w) { this.currentPage.commands.push(`${w} w`); }
  drawRect(x, y, w, h, fill = true, stroke = false) {
    let cmd = `${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re`;
    if (fill && stroke) cmd += ' B';
    else if (fill) cmd += ' f';
    else if (stroke) cmd += ' S';
    this.currentPage.commands.push(cmd);
  }
  setFont(font, size) {
    const fId = font === 'Helvetica-Bold' ? '/F2' : '/F1';
    this.currentPage.commands.push(`${fId} ${size} Tf`);
  }
  drawText(x, y, text) {
    const esc = String(text).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
    this.currentPage.commands.push(`BT ${x.toFixed(2)} ${y.toFixed(2)} Td (${esc}) Tj ET`);
  }
}

const doc = new TestPdfDoc();
doc.addPage();
for (let i = 1; i <= 60; i++) {
  doc.ensureSpace(35);
  doc.drawText(40, doc.y - 15, `Item #${i}: Vicky Bhelave speaks conversation turn statement in live meeting.`);
  doc.y -= 25;
}

console.log(`Generated ${doc.pages.length} pages smoothly!`);
