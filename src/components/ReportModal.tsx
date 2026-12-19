import { Download, Printer, X } from 'lucide-react';
import { ATTENDANCE_ATTENTION_THRESHOLD } from '../data/sampleData';
import type {
  ProgrammeDataset,
  ProgrammeMetrics,
  SavedAiInsights,
} from '../types/programme';
import { formatNumber, formatPercent } from '../utils/analytics';
import { downloadProgrammeReportMarkdown } from '../utils/importExport';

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

export function ReportModal({
  open,
  dataset,
  metrics,
  aiInsights,
  onClose,
}: ReportModalProps) {
  if (!open) return null;

  const modeLabel = dataset.isSampleData
    ? 'Fictional Demonstration Dataset'
    : 'Uploaded Real-World / Edited Dataset';

  return (
    <div
      className="print-only-overlay fixed inset-0 z-50 flex items-center justify-center bg-navy-950/60 p-4 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="report-modal-title"
    >
      <div className="print-report-sheet relative w-full max-w-4xl max-h-[90vh] overflow-y-auto bg-white rounded-2xl border border-navy-900/10 shadow-2xl">
        {/* Sticky Action Bar (hidden when printing) */}
        <div className="no-print sticky top-0 z-10 bg-white/95 backdrop-blur-sm border-b border-slate-200/80 px-6 py-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 id="report-modal-title" className="font-display text-base font-bold text-navy-900">
              Programme Summary Report
            </h2>
            <p className="text-xs text-slate-500">
              Print or save as PDF, or download a Markdown copy for team review.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => downloadProgrammeReportMarkdown(dataset, metrics, aiInsights)}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 text-xs font-semibold text-navy-900 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Download (.md)
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-xl transition-colors whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              Print / Save PDF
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

        {/* Printable Document Content */}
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
            <section className="border border-dashed border-slate-200 rounded-lg p-4 text-xs text-slate-500">
              No AI Insights analysis saved yet. Visit the AI Insights page and click &ldquo;Analyse Programme&rdquo; to include a written summary in this report.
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
