import { useState } from 'react';
import { jsPDF } from 'jspdf';
import { AlertCircle, CheckCircle2, FileDown, Loader2, X } from 'lucide-react';
import { ATTENDANCE_ATTENTION_THRESHOLD } from '../data/sampleData';
import type {
  ProgrammeDataset,
  ProgrammeMetrics,
  SavedAiInsights,
} from '../types/programme';
import { formatNumber, formatPercent } from '../utils/analytics';

interface ReportModalProps {
  open: boolean;
  dataset: ProgrammeDataset;
  metrics: ProgrammeMetrics;
  aiInsights: SavedAiInsights | null;
  onClose: () => void;
}

const AI_HEADINGS: {
  key: keyof SavedAiInsights['analysis'];
  title: string;
}[] = [
  { key: 'programmePerformance', title: 'Programme Performance' },
  { key: 'positiveTrends', title: 'Positive Trends' },
  { key: 'areasRequiringAttention', title: 'Areas Requiring Attention' },
  { key: 'possibleExplanations', title: 'Possible Explanations' },
  { key: 'recommendedActions', title: 'Recommended Actions' },
  { key: 'missingInformation', title: 'Missing Information' },
];

function getTodayDateString(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

/**
 * Normalizes rare Unicode glyphs outside Latin-1 so built-in PDF Helvetica renders cleanly.
 */
function sanitizePdfText(value: string): string {
  return value
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2013/g, '-')
    .replace(/\u2014/g, ' - ')
    .replace(/\u2022/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/[^\x09\x0A\x0D\x20-\xFF]/g, '');
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildDirectPdf(
  dataset: ProgrammeDataset,
  metrics: ProgrammeMetrics,
  aiInsights: SavedAiInsights,
  modeLabel: string,
  generatedLabel: string
): jsPDF {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 16;
  const marginTop = 16;
  const marginBottom = 20;
  const contentWidth = pageWidth - marginX * 2;
  let y = marginTop;

  const ensureSpace = (needed: number) => {
    if (y + needed > pageHeight - marginBottom) {
      doc.addPage();
      y = marginTop;
    }
  };

  // Document Header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(13, 148, 136); // teal-600
  doc.text('NGO ImpactTrack AI', marginX, y);
  y += 7;

  doc.setFontSize(18);
  doc.setTextColor(15, 46, 74); // navy-900
  doc.text('Programme Monitoring Report', marginX, y);
  y += 6.5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text(sanitizePdfText(`${modeLabel}   |   Updated ${dataset.lastUpdated}`), marginX, y);
  y += 4.5;
  doc.text(sanitizePdfText(`Generated: ${generatedLabel}`), marginX, y);
  y += 4.5;

  const sourceLines = doc.splitTextToSize(
    sanitizePdfText(`Source: ${dataset.sourceLabel}`),
    contentWidth
  ) as string[];
  doc.text(sourceLines, marginX, y);
  y += sourceLines.length * 4 + 3;

  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.4);
  doc.line(marginX, y, pageWidth - marginX, y);
  y += 7;

  // Section 1: Key Figures (5 cards across 2 clean rows: 3 + 2 or 5 equal)
  ensureSpace(34);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 46, 74);
  doc.text('Key Figures', marginX, y);
  y += 4.5;

  const kpis = [
    {
      label: 'Enrolled',
      value: formatNumber(metrics.beneficiariesEnrolled),
      sub: metrics.beneficiariesEnrolledMonth ?? 'All rows',
      valueColor: [15, 46, 74] as [number, number, number],
    },
    {
      label: 'Sessions',
      value: formatNumber(metrics.sessionsConducted),
      sub: `${formatPercent(metrics.activityCompletionPercent)} done`,
      valueColor: [15, 46, 74] as [number, number, number],
    },
    {
      label: 'Avg. Attendance',
      value: formatPercent(metrics.averageAttendance),
      sub: metrics.averageAttendanceMethod === 'weighted' ? 'Weighted' : 'Unweighted',
      valueColor: [13, 148, 136] as [number, number, number],
    },
    {
      label: 'Assessed',
      value: formatNumber(metrics.beneficiariesAssessed),
      sub: metrics.beneficiariesAssessedMonth ?? 'All rows',
      valueColor: [15, 46, 74] as [number, number, number],
    },
    {
      label: 'Improved',
      value: formatNumber(metrics.beneficiariesImproved),
      sub: `${formatPercent(metrics.improvementSharePercent)} of assessed`,
      valueColor: [21, 128, 61] as [number, number, number],
    },
  ];

  const gap = 3;
  const cardWidth = (contentWidth - gap * (kpis.length - 1)) / kpis.length;
  const cardHeight = 20;

  kpis.forEach((kpi, idx) => {
    const x = marginX + idx * (cardWidth + gap);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.25);
    doc.roundedRect(x, y, cardWidth, cardHeight, 2, 2, 'FD');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(71, 85, 105);
    doc.text(sanitizePdfText(kpi.label), x + 2.5, y + 5.2);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(kpi.valueColor[0], kpi.valueColor[1], kpi.valueColor[2]);
    doc.text(sanitizePdfText(kpi.value), x + 2.5, y + 12.2);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(100, 116, 139);
    doc.text(sanitizePdfText(kpi.sub), x + 2.5, y + 16.8);
  });

  y += cardHeight + 8;

  // Table helper that keeps rows intact across page breaks
  const drawTable = (
    title: string,
    headers: string[],
    rows: { cells: string[]; highlightLastRed?: boolean }[],
    colAlignRight: boolean[]
  ) => {
    if (rows.length === 0) return;
    const rowHeight = 6.5;
    const headerHeight = 7;
    const colWidth = contentWidth / headers.length;

    ensureSpace(headerHeight + rowHeight * 2 + 8);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(15, 46, 74);
    doc.text(sanitizePdfText(title), marginX, y);
    y += 4;

    const renderHeader = () => {
      doc.setFillColor(241, 245, 249);
      doc.setDrawColor(203, 213, 225);
      doc.rect(marginX, y, contentWidth, headerHeight, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(71, 85, 105);
      headers.forEach((h, i) => {
        const tx = colAlignRight[i] ? marginX + (i + 1) * colWidth - 2.5 : marginX + i * colWidth + 2.5;
        doc.text(sanitizePdfText(h), tx, y + 4.7, {
          align: colAlignRight[i] ? 'right' : 'left',
        });
      });
      y += headerHeight;
    };

    renderHeader();

    rows.forEach((row) => {
      if (y + rowHeight > pageHeight - marginBottom) {
        doc.addPage();
        y = marginTop;
        renderHeader();
      }
      doc.setDrawColor(226, 232, 240);
      doc.line(marginX, y + rowHeight, marginX + contentWidth, y + rowHeight);
      doc.setFontSize(8);

      row.cells.forEach((cell, i) => {
        const isLast = i === row.cells.length - 1;
        doc.setFont('helvetica', i === 0 || isLast ? 'bold' : 'normal');
        if (isLast && row.highlightLastRed) {
          doc.setTextColor(184, 66, 43); // coral-700
        } else if (isLast && title.startsWith('Attendance')) {
          doc.setTextColor(21, 128, 61); // sage-700
        } else if (i === 0) {
          doc.setTextColor(15, 46, 74);
        } else {
          doc.setTextColor(51, 65, 85);
        }
        const tx = colAlignRight[i] ? marginX + (i + 1) * colWidth - 2.5 : marginX + i * colWidth + 2.5;
        doc.text(sanitizePdfText(cell), tx, y + 4.5, {
          align: colAlignRight[i] ? 'right' : 'left',
        });
      });
      y += rowHeight;
    });

    y += 7;
  };

  // Monthly Activity Completion Table
  drawTable(
    'Monthly Activity Completion',
    ['Month', 'Activities', 'Planned', 'Completed', 'Completion %'],
    metrics.monthlyActivities.map((row) => ({
      cells: [
        row.month,
        String(row.activityCount),
        String(row.planned),
        String(row.completed),
        formatPercent(row.completionPercent),
      ],
    })),
    [false, true, true, true, true]
  );

  // Attendance Summary Table
  drawTable(
    `Attendance Summary (target ${ATTENDANCE_ATTENTION_THRESHOLD}%)`,
    ['Period', 'Records', 'Present', 'Absent', 'Attendance %'],
    metrics.attendanceSeries.map((row) => ({
      cells: [
        row.month,
        formatNumber(row.attendanceRecords),
        formatNumber(row.presentCount),
        formatNumber(row.absentCount),
        formatPercent(row.attendancePercent),
      ],
      highlightLastRed:
        row.attendancePercent !== null &&
        row.attendancePercent < ATTENDANCE_ATTENTION_THRESHOLD,
    })),
    [false, true, true, true, true]
  );

  // Data Consistency Notes (if any)
  if (metrics.warnings.length > 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    const wrappedWarnings = metrics.warnings.map((w) =>
      doc.splitTextToSize(sanitizePdfText(`- ${w}`), contentWidth - 8) as string[]
    );
    const totalWarnLines = wrappedWarnings.reduce((sum, lines) => sum + lines.length, 0);
    const warnBoxHeight = 9 + totalWarnLines * 4;
    ensureSpace(warnBoxHeight + 6);

    doc.setFillColor(255, 251, 235);
    doc.setDrawColor(252, 211, 77);
    doc.roundedRect(marginX, y, contentWidth, warnBoxHeight, 2, 2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(120, 53, 15);
    doc.text('Data Consistency Notes', marginX + 4, y + 5.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    let wy = y + 10;
    wrappedWarnings.forEach((lines) => {
      doc.text(lines, marginX + 4, wy);
      wy += lines.length * 4;
    });
    y += warnBoxHeight + 7;
  }

  // AI Insights Summary (All 6 Sections, never split mid-card)
  ensureSpace(22);
  doc.setDrawColor(203, 213, 225);
  doc.line(marginX, y, pageWidth - marginX, y);
  y += 6;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 46, 74);
  doc.text('AI Insights Summary', marginX, y);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(
    sanitizePdfText(`Analysis generated ${new Date(aiInsights.generatedAt).toLocaleString()}`),
    pageWidth - marginX,
    y,
    { align: 'right' }
  );
  y += 5;

  doc.setFont('helvetica', 'italic');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    'This analysis is generated by AI from the loaded data. Please check it before using it in decisions.',
    marginX,
    y
  );
  y += 6;

  AI_HEADINGS.forEach(({ key, title }) => {
    const bodyText = sanitizePdfText(
      (aiInsights.analysis[key] || '').trim() || 'No details available from the loaded data.'
    );
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    const wrapped = doc.splitTextToSize(bodyText, contentWidth - 8) as string[];
    const boxHeight = 10 + wrapped.length * 4.4;

    // Never cut a section box or paragraph across pages
    ensureSpace(boxHeight + 4);

    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.25);
    doc.roundedRect(marginX, y, contentWidth, boxHeight, 2, 2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 46, 74);
    doc.text(sanitizePdfText(title), marginX + 4, y + 6);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(51, 65, 85);
    doc.text(wrapped, marginX + 4, y + 11.2);

    y += boxHeight + 4;
  });

  // Clean Footer on every page
  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i += 1) {
    doc.setPage(i);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.25);
    doc.line(marginX, pageHeight - 13, pageWidth - marginX, pageHeight - 13);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text(
      'Missing values are shown as "No data" or "-" and are never invented. Observed changes do not prove causation.',
      marginX,
      pageHeight - 8.5
    );
    doc.text(`Page ${i} of ${pageCount}`, pageWidth - marginX, pageHeight - 8.5, {
      align: 'right',
    });
  }

  return doc;
}

function openPrintableFallbackTab(
  dataset: ProgrammeDataset,
  metrics: ProgrammeMetrics,
  aiInsights: SavedAiInsights,
  modeLabel: string,
  generatedLabel: string
): boolean {
  const popup = window.open('', '_blank');
  if (!popup) return false;
  popup.opener = null;

  const activityRowsHtml = metrics.monthlyActivities
    .map(
      (r) => `
      <tr>
        <td>${escapeHtml(r.month)}</td>
        <td class="num">${r.activityCount}</td>
        <td class="num">${r.planned}</td>
        <td class="num">${r.completed}</td>
        <td class="num"><strong>${escapeHtml(formatPercent(r.completionPercent))}</strong></td>
      </tr>`
    )
    .join('');

  const attendanceRowsHtml = metrics.attendanceSeries
    .map((r) => {
      const below =
        r.attendancePercent !== null &&
        r.attendancePercent < ATTENDANCE_ATTENTION_THRESHOLD;
      return `
      <tr>
        <td>${escapeHtml(r.month)}</td>
        <td class="num">${escapeHtml(formatNumber(r.attendanceRecords))}</td>
        <td class="num">${escapeHtml(formatNumber(r.presentCount))}</td>
        <td class="num">${escapeHtml(formatNumber(r.absentCount))}</td>
        <td class="num" style="color:${below ? '#b8422b' : '#15803d'}"><strong>${escapeHtml(formatPercent(r.attendancePercent))}</strong></td>
      </tr>`;
    })
    .join('');

  const analysisHtml = AI_HEADINGS.map(
    ({ key, title }) => `
    <div class="section-card">
      <h4>${escapeHtml(title)}</h4>
      <p>${escapeHtml(aiInsights.analysis[key] || 'No details available from the loaded data.')}</p>
    </div>`
  ).join('');

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>NGO ImpactTrack AI - Programme Monitoring Report</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #fff; color: #0f2e4a; margin: 24px; line-height: 1.5; }
    h1 { font-size: 24px; margin: 4px 0 6px; }
    h3 { font-size: 14px; margin: 20px 0 8px; }
    h4 { font-size: 13px; margin: 0 0 4px; }
    .meta { font-size: 12px; color: #475569; margin-bottom: 16px; border-bottom: 1px solid #cbd5e1; padding-bottom: 12px; }
    .kpis { display: grid; grid-template-columns: repeat(5, 1fr); gap: 8px; margin-bottom: 16px; }
    .kpi { border: 1px solid #cbd5e1; border-radius: 6px; padding: 10px; background: #f8fafc; }
    .kpi-label { font-size: 10px; color: #475569; }
    .kpi-val { font-size: 18px; font-weight: 700; margin: 2px 0; }
    .kpi-sub { font-size: 10px; color: #64748b; }
    table { width: 100%; border-collapse: collapse; font-size: 11px; margin-bottom: 16px; }
    th, td { border-bottom: 1px solid #e2e8f0; padding: 6px 8px; text-align: left; }
    th { background: #f1f5f9; color: #475569; }
    .num { text-align: right; }
    .section-card { border: 1px solid #cbd5e1; border-radius: 6px; padding: 10px 12px; margin-bottom: 10px; break-inside: avoid; page-break-inside: avoid; }
    .section-card p { font-size: 12px; color: #334155; margin: 0; white-space: pre-line; }
    .note { font-size: 11px; color: #475569; background: #f8fafc; border: 1px solid #cbd5e1; padding: 8px 10px; border-radius: 6px; margin-bottom: 12px; }
    footer { font-size: 10px; color: #64748b; border-top: 1px solid #e2e8f0; margin-top: 20px; padding-top: 10px; }
    @media print { body { margin: 12mm; } }
  </style>
</head>
<body>
  <div style="font-size:11px;font-weight:700;color:#0d9488;">NGO ImpactTrack AI</div>
  <h1>Programme Monitoring Report</h1>
  <div class="meta">
    ${escapeHtml(modeLabel)} &middot; Updated ${escapeHtml(dataset.lastUpdated)}<br/>
    Generated: ${escapeHtml(generatedLabel)}<br/>
    Source: ${escapeHtml(dataset.sourceLabel)}
  </div>
  <h3>Key Figures</h3>
  <div class="kpis">
    <div class="kpi"><div class="kpi-label">Enrolled</div><div class="kpi-val">${escapeHtml(formatNumber(metrics.beneficiariesEnrolled))}</div><div class="kpi-sub">${escapeHtml(metrics.beneficiariesEnrolledMonth ?? 'All rows')}</div></div>
    <div class="kpi"><div class="kpi-label">Sessions</div><div class="kpi-val">${escapeHtml(formatNumber(metrics.sessionsConducted))}</div><div class="kpi-sub">${escapeHtml(formatPercent(metrics.activityCompletionPercent))} done</div></div>
    <div class="kpi"><div class="kpi-label">Avg. Attendance</div><div class="kpi-val" style="color:#0d9488">${escapeHtml(formatPercent(metrics.averageAttendance))}</div><div class="kpi-sub">${metrics.averageAttendanceMethod === 'weighted' ? 'Weighted' : 'Unweighted'}</div></div>
    <div class="kpi"><div class="kpi-label">Assessed</div><div class="kpi-val">${escapeHtml(formatNumber(metrics.beneficiariesAssessed))}</div><div class="kpi-sub">${escapeHtml(metrics.beneficiariesAssessedMonth ?? 'All rows')}</div></div>
    <div class="kpi"><div class="kpi-label">Improved</div><div class="kpi-val" style="color:#15803d">${escapeHtml(formatNumber(metrics.beneficiariesImproved))}</div><div class="kpi-sub">${escapeHtml(formatPercent(metrics.improvementSharePercent))} of assessed</div></div>
  </div>
  ${metrics.monthlyActivities.length > 0 ? `<h3>Monthly Activity Completion</h3><table><thead><tr><th>Month</th><th class="num">Activities</th><th class="num">Planned</th><th class="num">Completed</th><th class="num">Completion %</th></tr></thead><tbody>${activityRowsHtml}</tbody></table>` : ''}
  ${metrics.attendanceSeries.length > 0 ? `<h3>Attendance Summary (target ${ATTENDANCE_ATTENTION_THRESHOLD}%)</h3><table><thead><tr><th>Period</th><th class="num">Records</th><th class="num">Present</th><th class="num">Absent</th><th class="num">Attendance %</th></tr></thead><tbody>${attendanceRowsHtml}</tbody></table>` : ''}
  <h3>AI Insights Summary</h3>
  <div class="note">This analysis is generated by AI from the loaded data. Please check it before using it in decisions.</div>
  ${analysisHtml}
  <footer>Missing values are shown as &ldquo;No data&rdquo; or &ldquo;&mdash;&rdquo; and are never invented. Assessment score changes reflect observed progress, not proof of programme causation.</footer>
  <script>window.addEventListener('load', function () { window.focus(); window.print(); });</script>
</body>
</html>`;

  popup.document.open();
  popup.document.write(html);
  popup.document.close();
  return true;
}

export function ReportModal({
  open,
  dataset,
  metrics,
  aiInsights,
  onClose,
}: ReportModalProps) {
  const [isSaving, setIsSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (!open) return null;

  const modeLabel = dataset.isSampleData
    ? 'Fictional Demonstration Dataset'
    : 'Uploaded Real-World / Edited Dataset';

  const handleSaveReport = async () => {
    setStatusMessage(null);
    setErrorMessage(null);

    if (!aiInsights) {
      setErrorMessage(
        'No analysis has been generated yet. Please click "Analyse Programme" on the AI Insights page first.'
      );
      return;
    }

    setIsSaving(true);
    // Allow React to paint "Preparing your report..." before generating the PDF
    await new Promise((resolve) => window.setTimeout(resolve, 40));

    const generatedLabel = new Date().toLocaleString();
    const fileName = `NGO_ImpactTrack_Programme_Report_${getTodayDateString()}.pdf`;

    try {
      const doc = buildDirectPdf(
        dataset,
        metrics,
        aiInsights,
        modeLabel,
        generatedLabel
      );

      const blob = doc.output('blob');
      const blobUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = blobUrl;
      anchor.download = fileName;
      anchor.rel = 'noopener';
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);

      setStatusMessage('Report saved.');
    } catch {
      try {
        const opened = openPrintableFallbackTab(
          dataset,
          metrics,
          aiInsights,
          modeLabel,
          generatedLabel
        );
        if (!opened) {
          setErrorMessage('Please allow pop-ups and try again.');
        } else {
          setStatusMessage('Report opened in a printable tab.');
        }
      } catch {
        setErrorMessage('Please allow pop-ups and try again.');
      }
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="print-only-overlay fixed inset-0 z-50 flex items-center justify-center bg-navy-950/60 p-4 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="report-modal-title"
    >
      <div className="print-report-sheet relative w-full max-w-4xl max-h-[90vh] overflow-y-auto bg-white rounded-2xl border border-navy-900/10 shadow-2xl">
        {/* Sticky Action Bar */}
        <div className="no-print sticky top-0 z-10 bg-white/95 backdrop-blur-sm border-b border-slate-200/80 px-6 py-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 id="report-modal-title" className="font-display text-base font-bold text-navy-900">
                Programme Summary Report
              </h2>
              <p className="text-xs text-slate-500">
                Save a clean PDF copy of your loaded figures and AI Insights analysis.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleSaveReport}
                disabled={isSaving}
                className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-teal-600 hover:bg-teal-700 disabled:opacity-65 disabled:cursor-not-allowed rounded-xl transition-colors whitespace-nowrap"
              >
                {isSaving ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Preparing your report...
                  </>
                ) : (
                  <>
                    <FileDown className="w-4 h-4" />
                    Save Report
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close report preview"
                className="inline-flex items-center justify-center min-w-[40px] min-h-[40px] rounded-xl text-slate-500 hover:bg-slate-100 hover:text-navy-900"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {statusMessage && (
            <div
              role="status"
              className="flex items-center gap-2 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>{statusMessage}</span>
            </div>
          )}

          {errorMessage && (
            <div
              role="alert"
              className="flex items-center gap-2 text-xs font-semibold text-red-900 bg-red-50 border border-red-200 rounded-lg px-3 py-2"
            >
              <AlertCircle className="w-4 h-4 text-red-700 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}
        </div>

        {/* Report Preview Content */}
        <div className="p-6 sm:p-8 space-y-7 text-slate-800">
          {/* Document Header */}
          <header className="pb-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold text-teal-700">
                NGO ImpactTrack AI
              </p>
              <h1 className="text-2xl font-bold tracking-tight text-navy-900 mt-1">
                Programme Monitoring Summary
              </h1>
              <p className="text-xs text-slate-600 mt-1.5">
                {modeLabel}
                <span aria-hidden="true" className="mx-2 text-slate-300">·</span>
                Updated {dataset.lastUpdated}
              </p>
            </div>
            <div className="text-xs text-slate-500 sm:text-right">
              <p>Generated {new Date().toLocaleDateString()}</p>
              <p className="mt-0.5 max-w-xs truncate">{dataset.sourceLabel}</p>
            </div>
          </header>

          {/* 5 Core KPIs */}
          <section className="print-break-inside-avoid space-y-3">
            <h3 className="text-sm font-semibold text-navy-900">Key Indicators</h3>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <div className="border border-slate-200 rounded-lg p-3.5">
                <p className="text-[11px] font-medium text-slate-500">Enrolled</p>
                <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-navy-900">
                  {formatNumber(metrics.beneficiariesEnrolled)}
                </p>
                <p className="text-[11px] text-slate-500 mt-1">
                  {metrics.beneficiariesEnrolledMonth ?? 'All rows'}
                </p>
              </div>
              <div className="border border-slate-200 rounded-lg p-3.5">
                <p className="text-[11px] font-medium text-slate-500">Sessions</p>
                <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-navy-900">
                  {formatNumber(metrics.sessionsConducted)}
                </p>
                <p className="text-[11px] text-slate-500 mt-1">
                  {formatPercent(metrics.activityCompletionPercent)} done
                </p>
              </div>
              <div className="border border-slate-200 rounded-lg p-3.5">
                <p className="text-[11px] font-medium text-slate-500">Avg. Attendance</p>
                <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-teal-700">
                  {formatPercent(metrics.averageAttendance)}
                </p>
                <p className="text-[11px] text-slate-500 mt-1">
                  {metrics.averageAttendanceMethod === 'weighted' ? 'Weighted' : 'Unweighted'}
                </p>
              </div>
              <div className="border border-slate-200 rounded-lg p-3.5">
                <p className="text-[11px] font-medium text-slate-500">Assessed</p>
                <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-navy-900">
                  {formatNumber(metrics.beneficiariesAssessed)}
                </p>
                <p className="text-[11px] text-slate-500 mt-1">
                  {metrics.beneficiariesAssessedMonth ?? 'All rows'}
                </p>
              </div>
              <div className="border border-slate-200 rounded-lg p-3.5 col-span-2 sm:col-span-1">
                <p className="text-[11px] font-medium text-slate-500">Improved</p>
                <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-emerald-700">
                  {formatNumber(metrics.beneficiariesImproved)}
                </p>
                <p className="text-[11px] text-slate-500 mt-1">
                  {formatPercent(metrics.improvementSharePercent)} of assessed
                </p>
              </div>
            </div>
          </section>

          {/* Monthly Activity Completion Table */}
          {metrics.monthlyActivities.length > 0 && (
            <section className="print-break-inside-avoid space-y-2.5">
              <h3 className="text-sm font-semibold text-navy-900">
                Monthly Activity Completion
              </h3>
              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-xs text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                      <th className="py-2.5 px-4">Month</th>
                      <th className="py-2.5 px-4 text-right">Activities</th>
                      <th className="py-2.5 px-4 text-right">Planned</th>
                      <th className="py-2.5 px-4 text-right">Completed</th>
                      <th className="py-2.5 px-4 text-right">Completion %</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                    {metrics.monthlyActivities.map((row) => (
                      <tr key={row.month}>
                        <td className="py-2 px-4 font-sans font-medium text-navy-900">{row.month}</td>
                        <td className="py-2 px-4 text-right">{row.activityCount}</td>
                        <td className="py-2 px-4 text-right">{row.planned}</td>
                        <td className="py-2 px-4 text-right">{row.completed}</td>
                        <td className="py-2 px-4 text-right font-semibold">{formatPercent(row.completionPercent)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Attendance Breakdown Table */}
          {metrics.attendanceSeries.length > 0 && (
            <section className="print-break-inside-avoid space-y-2.5">
              <h3 className="text-sm font-semibold text-navy-900">
                Attendance Summary (target {ATTENDANCE_ATTENTION_THRESHOLD}%)
              </h3>
              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-xs text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                      <th className="py-2.5 px-4">Period</th>
                      <th className="py-2.5 px-4 text-right">Records</th>
                      <th className="py-2.5 px-4 text-right">Present</th>
                      <th className="py-2.5 px-4 text-right">Absent</th>
                      <th className="py-2.5 px-4 text-right">Attendance %</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                    {metrics.attendanceSeries.map((row, idx) => (
                      <tr key={`${row.month}-${idx}`}>
                        <td className="py-2 px-4 font-sans font-medium text-navy-900">{row.month}</td>
                        <td className="py-2 px-4 text-right">{formatNumber(row.attendanceRecords)}</td>
                        <td className="py-2 px-4 text-right">{formatNumber(row.presentCount)}</td>
                        <td className="py-2 px-4 text-right">{formatNumber(row.absentCount)}</td>
                        <td
                          className={`py-2 px-4 text-right font-semibold ${
                            row.attendancePercent !== null &&
                            row.attendancePercent < ATTENDANCE_ATTENTION_THRESHOLD
                              ? 'text-amber-700'
                              : 'text-emerald-700'
                          }`}
                        >
                          {formatPercent(row.attendancePercent)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Data Consistency Warnings */}
          {metrics.warnings.length > 0 && (
            <section className="print-break-inside-avoid bg-amber-50 border border-amber-200 rounded-lg p-4 space-y-1.5">
              <h3 className="text-xs font-semibold text-amber-950">Data Consistency Notes</h3>
              <ul className="text-xs text-amber-900 list-disc list-inside space-y-1">
                {metrics.warnings.map((w, idx) => (
                  <li key={idx}>{w}</li>
                ))}
              </ul>
            </section>
          )}

          {/* Latest AI Insights */}
          {aiInsights ? (
            <section className="print-break-inside-avoid space-y-3 pt-2 border-t border-slate-200">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="text-sm font-semibold text-navy-900">AI Insights Summary</h3>
                <span className="text-[11px] text-slate-500">
                  Generated {new Date(aiInsights.generatedAt).toLocaleString()}
                </span>
              </div>
              <p className="text-[11px] text-slate-600 bg-slate-50 border border-slate-200 rounded-md px-3 py-2">
                This analysis is generated by AI from the loaded data. Please check it before using it in decisions.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                {AI_HEADINGS.map(({ key, title }) => (
                  <div key={key} className="border border-slate-200 rounded-lg p-3.5 space-y-1">
                    <h4 className="font-semibold text-navy-900">{title}</h4>
                    <p className="text-slate-700 leading-relaxed whitespace-pre-line">
                      {aiInsights.analysis[key]}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          ) : (
            <section className="border border-dashed border-slate-200 rounded-lg p-4 text-xs text-slate-600">
              No analysis has been generated yet. Please click &ldquo;Analyse Programme&rdquo; on the AI Insights page first before saving your report.
            </section>
          )}

          <footer className="pt-4 border-t border-slate-200 text-[11px] text-slate-500 leading-relaxed">
            Missing values are shown as &ldquo;No data&rdquo; or &ldquo;—&rdquo; and are never invented. Assessment score changes reflect observed progress, not proof of programme causation.
          </footer>
        </div>
      </div>
    </div>
  );
}
