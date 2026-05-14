import { NextRequest } from 'next/server';
import PDFDocument from 'pdfkit';
import { SiteAuditResult } from '@/lib/audit';
import { URL } from 'url';

export const runtime = 'nodejs';
export const maxDuration = 300;

function scoreColor(score: number): [number, number, number] {
  if (score >= 80) return [34, 197, 94];   // green
  if (score >= 50) return [251, 191, 36];  // yellow
  return [239, 68, 68];                    // red
}

function severityColor(severity: string): [number, number, number] {
  if (severity === 'high') return [239, 68, 68];
  if (severity === 'medium') return [251, 191, 36];
  return [96, 165, 250];
}

export async function POST(request: NextRequest) {
  let report: SiteAuditResult;
  try {
    report = await request.json();
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON body' }), { status: 400 });
  }

  const hostname = (() => {
    try { return new URL(report.rootUrl).hostname; }
    catch { return report.rootUrl; }
  })();

  return new Promise<Response>((resolve) => {
    const chunks: Buffer[] = [];
    const doc = new PDFDocument({
      size: 'A4',
      margin: 0,
      info: {
        Title: `SEO Audit Report — ${hostname}`,
        Author: 'RankForge',
        Subject: 'Professional SEO Audit',
      },
    });

    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => {
      const buf = Buffer.concat(chunks);
      resolve(
        new Response(buf, {
          headers: {
            'Content-Type': 'application/pdf',
            'Content-Disposition': `attachment; filename="SEO-Report-${hostname}.pdf"`,
            'Content-Length': buf.length.toString(),
          },
        })
      );
    });

    const W = 595; // A4 Width
    const H = 842; // A4 Height
    const DARK = '#0a0a0c';
    const CARD_BG = '#141419';
    const BLUE = '#3b82f6';
    const TEXT_LIGHT = '#f8fafc';
    const TEXT_MUTED = '#94a3b8';

    const renderHeader = (title: string, subtitle: string) => {
      doc.rect(0, 0, W, H).fill(DARK);
      doc.rect(0, 0, W, 100).fill('#0f172a');
      doc.fillColor(BLUE).fontSize(20).font('Helvetica-Bold').text('RankForge', 40, 30);
      doc.fillColor(TEXT_LIGHT).fontSize(14).text(title, 40, 60);
      doc.fillColor(TEXT_MUTED).fontSize(10).font('Helvetica').text(subtitle, W - 240, 62, { width: 200, align: 'right' });
    };

    // ── Cover Page ───────────────────────────────────────────────────────────
    doc.rect(0, 0, W, H).fill(DARK);

    // Decorative gradient-like shapes
    doc.circle(W, 0, 300).fill('#1e3a8a');
    doc.circle(0, H, 200).fill('#0f172a');

    doc.fillColor(BLUE).fontSize(36).font('Helvetica-Bold')
      .text('Website Audit Report', 50, 150);

    doc.fillColor(TEXT_LIGHT).fontSize(18).font('Helvetica')
      .text(report.rootUrl, 50, 200);

    doc.fillColor(TEXT_MUTED).fontSize(12)
      .text(`Date: ${new Date(report.crawledAt).toLocaleDateString()}`, 50, 230)
      .text(`Total Pages Analyzed: ${report.totalPages}`, 50, 250);

    // Giant Score
    const [sr, sg, sb] = scoreColor(report.overallScore);
    const scoreColorHex = `#${sr.toString(16).padStart(2, '0')}${sg.toString(16).padStart(2, '0')}${sb.toString(16).padStart(2, '0')}`;
    
    doc.roundedRect(50, 300, W - 100, 180, 20).fill(CARD_BG);
    doc.fillColor(scoreColorHex).fontSize(80).font('Helvetica-Bold')
      .text(`${report.overallScore}`, 50, 330, { width: W - 100, align: 'center' });
    doc.fillColor(TEXT_LIGHT).fontSize(16).font('Helvetica')
      .text('Overall SEO Score', 50, 420, { width: W - 100, align: 'center' });

    // Sub-scores
    let bx = 50;
    const subW = (W - 140) / 3;
    const subScores = [
      { label: 'Technical', val: report.techScore },
      { label: 'On-Page', val: report.onPageScore },
      { label: 'Performance', val: report.perfScore },
    ];
    for (const sub of subScores) {
      doc.roundedRect(bx, 500, subW, 100, 15).fill(CARD_BG);
      doc.fillColor(TEXT_LIGHT).fontSize(32).font('Helvetica-Bold')
        .text(String(sub.val), bx, 520, { width: subW, align: 'center' });
      doc.fillColor(TEXT_MUTED).fontSize(12).font('Helvetica')
        .text(sub.label, bx, 565, { width: subW, align: 'center' });
      bx += subW + 20;
    }

    // Issues summary
    bx = 50;
    const issueBoxes = [
      { label: 'High', count: report.issuesSummary.high, color: '#ef4444' },
      { label: 'Medium', count: report.issuesSummary.medium, color: '#fbbf24' },
      { label: 'Low', count: report.issuesSummary.low, color: '#60a5fa' },
    ];
    for (const box of issueBoxes) {
      doc.roundedRect(bx, 620, subW, 80, 15).fillOpacity(0.15).fill(box.color);
      doc.fillOpacity(1);
      doc.fillColor(box.color).fontSize(28).font('Helvetica-Bold')
        .text(String(box.count), bx, 635, { width: subW, align: 'center' });
      doc.fillColor(box.color).fontSize(10).font('Helvetica')
        .text(`${box.label} Issues`, bx, 670, { width: subW, align: 'center' });
      bx += subW + 20;
    }

    // ── Page 2: Key SEO Insights ────────────────────────────────────────────
    if (report.insights && report.insights.length > 0) {
      doc.addPage();
      renderHeader('Key SEO Insights', 'Expert analysis of your site');
      let y = 140;

      const priorityColors: Record<string, string> = { high: '#ef4444', medium: '#fbbf24', low: '#60a5fa' };

      for (const insight of report.insights) {
        // Each insight needs ~200px. Check for page break.
        if (y > 580) { doc.addPage(); renderHeader('Key SEO Insights', 'Continued'); y = 140; }

        const pColor = priorityColors[insight.priority] || '#60a5fa';

        // Priority badge & title
        doc.roundedRect(40, y, W - 80, 28, 8).fillOpacity(0.12).fill(pColor);
        doc.fillOpacity(1);
        doc.fillColor(pColor).fontSize(8).font('Helvetica-Bold')
          .text(insight.priority.toUpperCase(), 52, y + 9);
        doc.fillColor(TEXT_LIGHT).fontSize(13).font('Helvetica-Bold')
          .text(insight.title, 100, y + 7, { width: W - 160 });
        y += 38;

        // Affected scope
        const scopeText = typeof insight.affectedScope === 'number'
          ? `Affects ${insight.affectedScope} pages`
          : `Scope: ${insight.affectedScope}`;
        doc.fillColor(TEXT_MUTED).fontSize(9).font('Helvetica').text(scopeText, 52, y);
        y += 18;

        // Description
        doc.fillColor(TEXT_LIGHT).fontSize(10).font('Helvetica')
          .text(insight.description, 52, y, { width: W - 110, lineGap: 3 });
        y += doc.heightOfString(insight.description, { width: W - 110, lineGap: 3 }) + 10;

        // Why it matters
        doc.fillColor(pColor).fontSize(9).font('Helvetica-Bold').text('WHY THIS MATTERS:', 52, y);
        y += 14;
        doc.fillColor(TEXT_MUTED).fontSize(9).font('Helvetica')
          .text(insight.whyItMatters, 52, y, { width: W - 110, lineGap: 2 });
        y += doc.heightOfString(insight.whyItMatters, { width: W - 110, lineGap: 2 }) + 8;

        // Action
        doc.fillColor('#10b981').fontSize(9).font('Helvetica-Bold').text('RECOMMENDED ACTION:', 52, y);
        y += 14;
        doc.fillColor(TEXT_MUTED).fontSize(9).font('Helvetica')
          .text(insight.action, 52, y, { width: W - 110, lineGap: 2 });
        y += doc.heightOfString(insight.action, { width: W - 110, lineGap: 2 }) + 20;

        // Separator line
        doc.moveTo(60, y).lineTo(W - 60, y).strokeOpacity(0.1).strokeColor(TEXT_MUTED).stroke();
        doc.strokeOpacity(1);
        y += 15;
      }
    }

    // ── Page 3: Quick Wins ─────────────────────────────────────────────────
    if (report.quickWins && report.quickWins.length > 0) {
      doc.addPage();
      renderHeader('Quick Wins', 'High-impact, low-effort fixes');
      let y = 140;

      for (const win of report.quickWins) {
        if (y > 560) { doc.addPage(); renderHeader('Quick Wins', 'Continued'); y = 140; }

        // Title bar
        doc.roundedRect(40, y, W - 80, 28, 8).fillOpacity(0.12).fill('#10b981');
        doc.fillOpacity(1);
        doc.fillColor('#10b981').fontSize(8).font('Helvetica-Bold')
          .text(`${win.effort.toUpperCase()} EFFORT`, 52, y + 9);
        doc.fillColor(TEXT_LIGHT).fontSize(13).font('Helvetica-Bold')
          .text(win.title, 130, y + 7, { width: W - 190 });
        y += 38;

        // Pages affected
        doc.fillColor(TEXT_MUTED).fontSize(9).font('Helvetica')
          .text(`Affects ${win.pagesAffected} pages`, 52, y);
        y += 18;

        // Description
        doc.fillColor(TEXT_LIGHT).fontSize(10).font('Helvetica')
          .text(win.description, 52, y, { width: W - 110, lineGap: 3 });
        y += doc.heightOfString(win.description, { width: W - 110, lineGap: 3 }) + 10;

        // Why it matters
        doc.fillColor('#10b981').fontSize(9).font('Helvetica-Bold').text('WHY THIS MATTERS:', 52, y);
        y += 14;
        doc.fillColor(TEXT_MUTED).fontSize(9).font('Helvetica')
          .text(win.whyItMatters, 52, y, { width: W - 110, lineGap: 2 });
        y += doc.heightOfString(win.whyItMatters, { width: W - 110, lineGap: 2 }) + 8;

        // Example URLs
        if (win.exampleUrls && win.exampleUrls.length > 0) {
          doc.fillColor(BLUE).fontSize(9).font('Helvetica-Bold').text('EXAMPLE PAGES:', 52, y);
          y += 14;
          for (const url of win.exampleUrls.slice(0, 3)) {
            doc.fillColor(TEXT_MUTED).fontSize(8).font('Helvetica')
              .text(url.slice(0, 80), 52, y, { width: W - 110 });
            y += 12;
          }
          y += 4;
        }

        // Separator
        doc.moveTo(60, y).lineTo(W - 60, y).strokeOpacity(0.1).strokeColor(TEXT_MUTED).stroke();
        doc.strokeOpacity(1);
        y += 15;
      }
    }

    // ── Page 4: Priority Action Plan ─────────────────────────────────────────
    doc.addPage();
    renderHeader('Priority Action Plan', 'What to fix first');

    let y = 140;

    const renderActionList = (title: string, color: string, groups: any[]) => {
      if (y > 700) { doc.addPage(); renderHeader('Priority Action Plan', 'Continued'); y = 140; }
      doc.fillColor(color).fontSize(18).font('Helvetica-Bold').text(title, 40, y);
      y += 30;

      if (!groups || groups.length === 0) {
        doc.fillColor(TEXT_MUTED).fontSize(12).font('Helvetica').text('No issues found in this category.', 40, y);
        y += 40;
        return;
      }

      for (const group of groups.slice(0, 6)) {
        if (y > 720) { doc.addPage(); renderHeader('Priority Action Plan', 'Continued'); y = 140; }
        
        doc.roundedRect(40, y, W - 80, 90, 10).fill(CARD_BG);
        doc.fillColor(TEXT_LIGHT).fontSize(14).font('Helvetica-Bold').text(group.type, 55, y + 15);
        
        doc.roundedRect(W - 140, y + 15, 80, 20, 10).fillOpacity(0.15).fill(color);
        doc.fillOpacity(1);
        doc.fillColor(color).fontSize(10).font('Helvetica-Bold').text(`Affects ${group.count} pages`, W - 140, y + 20, { width: 80, align: 'center' });

        doc.fillColor(TEXT_MUTED).fontSize(10).font('Helvetica').text(`Fix: ${group.recommendation}`, 55, y + 40, { width: W - 110 });
        
        if (group.exampleUrls && group.exampleUrls.length > 0) {
           doc.fillColor(TEXT_MUTED).fontSize(8).text(`Examples: ${group.exampleUrls.slice(0, 2).join(', ')}`, 55, y + 65, { width: W - 110 });
        }
        
        y += 105;
      }
    };

    renderActionList('Critical Fixes', '#ef4444', report.priorityFixes.critical);
    y += 20;
    renderActionList('Quick Wins', '#10b981', report.priorityFixes.quickWins);

    // ── Page 4: Site-Wide Architecture ───────────────────────────────────────
    doc.addPage();
    renderHeader('Site-Wide Architecture', 'Domain-level health');
    y = 140;

    const sw = report.siteWideIssues;
    const archBoxes = [
      { label: 'Duplicate Content', count: sw.duplicateContent.length, color: '#ef4444' },
      { label: 'Duplicate Titles', count: sw.duplicateTitles.length, color: '#fbbf24' },
      { label: 'Broken Links', count: sw.brokenLinks.length, color: '#ef4444' },
      { label: 'Orphan Pages', count: sw.orphanPages.length, color: '#fbbf24' },
      { label: 'Multiple H1s', count: sw.multipleH1s.length, color: '#60a5fa' },
      { label: 'Thin Content', count: sw.thinContentPages.length, color: '#60a5fa' },
    ];

    bx = 40;
    let bW = (W - 100) / 2;
    for (let i = 0; i < archBoxes.length; i++) {
      const box = archBoxes[i];
      doc.roundedRect(bx, y, bW, 90, 15).fill(CARD_BG);
      doc.fillColor(box.color).fontSize(36).font('Helvetica-Bold').text(String(box.count), bx + 20, y + 20);
      doc.fillColor(TEXT_LIGHT).fontSize(12).font('Helvetica').text(box.label, bx + 20, y + 60);
      
      bx += bW + 20;
      if (i % 2 === 1) {
        bx = 40;
        y += 110;
      }
    }

    y += 40;
    doc.fillColor(TEXT_MUTED).fontSize(10).font('Helvetica')
      .text('Note: Site-wide issues heavily impact the overall technical and on-page score as they represent structural problems across multiple URLs.', 40, y, { width: W - 80, align: 'center' });

    // ── Page 5+: Worst-Performing Pages ──────────────────────────────────────
    doc.addPage();
    renderHeader('Worst-Performing Pages', 'Top 10 pages needing attention');
    y = 140;

    // Sort pages by seoScore ascending, and slice top 10 worst
    const worstPages = [...report.pages].sort((a, b) => a.seoScore - b.seoScore).slice(0, 10);

    for (const page of worstPages) {
      if (y > 700) {
        doc.addPage();
        renderHeader('Worst-Performing Pages', 'Continued');
        y = 140;
      }

      const [pr, pg, pb] = scoreColor(page.seoScore);
      const pColorHex = `#${pr.toString(16).padStart(2, '0')}${pg.toString(16).padStart(2, '0')}${pb.toString(16).padStart(2, '0')}`;
      
      doc.roundedRect(40, y, W - 80, 50, 10).fill(CARD_BG);
      doc.fillColor(pColorHex).fontSize(18).font('Helvetica-Bold')
        .text(`${page.seoScore}`, 55, y + 16);
      doc.fillColor(TEXT_LIGHT).fontSize(11).font('Helvetica')
        .text(page.url.slice(0, 60) + (page.url.length > 60 ? '...' : ''), 95, y + 12);
      
      const highCount = page.issues.filter((i) => i.severity === 'high').length;
      const medCount = page.issues.filter((i) => i.severity === 'medium').length;

      doc.fillColor(TEXT_MUTED).fontSize(9).font('Helvetica')
        .text(`High Issues: ${highCount} | Med: ${medCount} | Words: ${page.wordCount} | Status: ${page.statusCode} | FCP: ${(page.fcp / 1000).toFixed(1)}s`, 95, y + 28);
      
      y += 65;

      for (const issue of page.issues.slice(0, 3)) {
        if (y > 780) {
          doc.addPage();
          renderHeader('Worst-Performing Pages', 'Continued');
          y = 140;
        }
        const [ir, ig, ib] = severityColor(issue.severity);
        const iColorHex = `#${ir.toString(16).padStart(2, '0')}${ig.toString(16).padStart(2, '0')}${ib.toString(16).padStart(2, '0')}`;
        
        doc.fillColor(iColorHex).fontSize(9).font('Helvetica-Bold')
          .text(`[${issue.severity.toUpperCase()}]`, 60, y);
        doc.fillColor(TEXT_MUTED).fontSize(9).font('Helvetica')
          .text(`${issue.type}: ${issue.explanation.slice(0, 90)}`, 110, y, { width: W - 150 });
        y += 16;
      }
      y += 15;
    }

    doc.end();
  });
}
