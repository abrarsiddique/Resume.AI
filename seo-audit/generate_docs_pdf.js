const PDFDocument = require('pdfkit');
const fs = require('fs');
const path = require('path');

const doc = new PDFDocument({
  size: 'A4',
  margin: 50,
  info: {
    Title: 'SEO Audit Tool Documentation',
    Author: 'Antigravity SEO',
  }
});

const outputPath = path.join(__dirname, 'SEO_Audit_Tool_Documentation.pdf');
const stream = fs.createWriteStream(outputPath);
doc.pipe(stream);

// --- Styling ---
const DARK = '#0a0a0c';
const BLUE = '#3b82f6';
const TEXT_LIGHT = '#f8fafc';
const TEXT_MUTED = '#94a3b8';
const W = 595;

// Background
doc.rect(0, 0, 595, 842).fill(DARK);

// Header
doc.fillColor(BLUE).fontSize(28).font('Helvetica-Bold').text('SEO Audit Tool', 50, 60);
doc.fillColor(TEXT_LIGHT).fontSize(16).font('Helvetica').text('Official Documentation & User Guide', 50, 95);
doc.moveTo(50, 120).lineTo(545, 120).strokeColor(BLUE).lineWidth(2).stroke();

let y = 150;

function addSection(title, content) {
  if (y > 700) {
    doc.addPage();
    doc.rect(0, 0, 595, 842).fill(DARK);
    y = 50;
  }
  doc.fillColor(BLUE).fontSize(18).font('Helvetica-Bold').text(title, 50, y);
  y += 25;
  doc.fillColor(TEXT_LIGHT).fontSize(11).font('Helvetica').text(content, 50, y, { width: 495, lineGap: 4 });
  y += doc.heightOfString(content, { width: 495, lineGap: 4 }) + 30;
}

addSection('1. Overview', 
  'The Antigravity SEO Audit Tool is a professional-grade website analysis platform designed to crawl, analyze, and provide actionable insights for any website. It transforms raw technical data into executive-level SEO strategies.'
);

addSection('2. Core Features', 
  '• Multi-Page Crawler: Powered by Playwright, it discovers and crawls internal links automatically.\n' +
  '• Insight Engine: Analyzes 15+ SEO patterns to produce structured, human-like recommendations.\n' +
  '• Pause & Resume: Uses IndexedDB to save state, allowing you to stop and resume audits anytime.\n' +
  '• Professional Export: Generates beautifully formatted PDF reports for clients or stakeholders.'
);

addSection('3. Technical Architecture',
  'The tool is built using Next.js 15 (App Router). It utilizes Playwright for headful/headless crawling and PDFKit for report generation. Data is persisted locally in the browser via IndexedDB, ensuring no data is sent to external servers unless specified.'
);

addSection('4. How to Use',
  '1. Launch using Start_SEO_Audit.bat.\n' +
  '2. Enter a URL and select an Audit Depth (Standard 50 pages is recommended).\n' +
  '3. Click "Audit Site" and watch real-time progress.\n' +
  '4. Use "Stop & View Partial Report" if you need immediate results before a full crawl finishes.'
);

addSection('5. Audit Depth Tiers',
  '• Quick Scan (10 pages): ~1 min.\n' +
  '• Standard Audit (50 pages): ~5 min.\n' +
  '• Deep Audit (200 pages): ~15 min.\n' +
  '• Enterprise Audit (1000 pages): 1+ hr (Requires 8GB+ RAM).'
);

addSection('6. Maintenance',
  'Regularly clear audit history if you perform many enterprise-level scans to maintain optimal browser performance. Ensure your system meets the minimum requirements for running Chromium via Playwright.'
);

// Footer on all pages
const range = doc.bufferedPageRange();
for (let i = range.start; i < range.start + range.count; i++) {
  doc.switchToPage(i);
  doc.fillColor(TEXT_MUTED).fontSize(8).text('© 2026 Antigravity SEO Audit Tool - Confidential & Proprietary', 50, 800, { align: 'center', width: 495 });
}

doc.end();

stream.on('finish', () => {
  console.log('Documentation PDF generated successfully at:', outputPath);
});
