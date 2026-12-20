import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Loader2,
  RotateCcw,
  Sparkles,
  TrendingUp,
  AlertTriangle,
  HelpCircle,
  CheckSquare,
  FileQuestion,
  BarChart3,
  Printer,
} from 'lucide-react';
import type {
  AnalysisSections,
  PageId,
  ProgrammeDataset,
  ProgrammeMetrics,
  SavedAiInsights,
} from '../types/programme';
import { buildConsistencyChecks } from '../utils/analytics';

interface AiInsightsPageProps {
  dataset: ProgrammeDataset;
  metrics: ProgrammeMetrics;
  savedInsights: SavedAiInsights | null;
  onSaveInsights: (insights: SavedAiInsights) => void;
  onOpenReport: () => void;
  onNavigate: (page: PageId) => void;
}

const SECTION_CONFIG: {
  key: keyof AnalysisSections;
  heading: string;
  evidenceKind: string;
  icon: typeof BarChart3;
  cardClass: string;
  iconClass: string;
  kindClass: string;
}[] = [
  {
    key: 'programmePerformance',
    heading: 'Programme Performance',
    evidenceKind: 'From your data',
    icon: BarChart3,
    cardClass: 'bg-[#f1f6fa] border-[#c8dce9]',
    iconClass: 'text-navy-900 bg-white shadow-xs',
    kindClass: 'text-navy-800',
  },
  {
    key: 'positiveTrends',
    heading: 'Positive Trends',
    evidenceKind: 'From your data',
    icon: TrendingUp,
    cardClass: 'bg-sage-50 border-[#b9e0c3]',
    iconClass: 'text-sage-700 bg-white shadow-xs',
    kindClass: 'text-sage-700',
  },
  {
    key: 'areasRequiringAttention',
    heading: 'Areas Requiring Attention',
    evidenceKind: 'From your data',
    icon: AlertTriangle,
    cardClass: 'bg-coral-50 border-[#f5c7bc]',
    iconClass: 'text-coral-700 bg-white shadow-xs',
    kindClass: 'text-coral-700',
  },
  {
    key: 'possibleExplanations',
    heading: 'Possible Explanations',
    evidenceKind: 'Possible idea — verify locally',
    icon: HelpCircle,
    cardClass: 'bg-amber-50/85 border-amber-200',
    iconClass: 'text-amber-800 bg-white shadow-xs',
    kindClass: 'text-amber-800',
  },
  {
    key: 'recommendedActions',
    heading: 'Recommended Actions',
    evidenceKind: 'Suggested next step',
    icon: CheckSquare,
    cardClass: 'bg-teal-50 border-[#b3e4dd]',
    iconClass: 'text-teal-700 bg-white shadow-xs',
    kindClass: 'text-teal-700',
  },
  {
    key: 'missingInformation',
    heading: 'Missing Information',
    evidenceKind: 'Data gap',
    icon: FileQuestion,
    cardClass: 'bg-slate-100/90 border-slate-200',
    iconClass: 'text-slate-700 bg-white shadow-xs',
    kindClass: 'text-slate-600',
  },
];

const ANALYSIS_TIMEOUT_MS = 90_000;

function countWords(analysis: AnalysisSections): number {
  const parts = SECTION_CONFIG.flatMap(({ key, heading }) => [heading, analysis[key] ?? '']);
  const combined = parts.join(' ').trim();
  if (!combined) return 0;
  return combined.split(/\s+/).length;
}

export function AiInsightsPage({
  dataset,
  metrics,
  savedInsights,
  onSaveInsights,
  onOpenReport,
  onNavigate,
}: AiInsightsPageProps) {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<AnalysisSections | null>(
    savedInsights?.analysis ?? null
  );
  const [generatedAt, setGeneratedAt] = useState<string | null>(
    savedInsights?.generatedAt ?? null
  );
  const abortControllerRef = useRef<AbortController | null>(null);
  const timeoutIdRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timeoutIdRef.current !== null) {
        window.clearTimeout(timeoutIdRef.current);
      }
      abortControllerRef.current?.abort();
    };
  }, []);

  const totalRecords =
    dataset.programmeSummary.length +
    dataset.beneficiaries.length +
    dataset.activities.length +
    dataset.attendanceRecords.length;

  const hasData = totalRecords > 0;

  const handleAnalyse = async () => {
    setError(null);
    if (!hasData) {
      setAnalysis(null);
      setError(
        'No data is currently loaded. Please load the sample data or upload a CSV/Excel file in Data Management before running the analysis.'
      );
      return;
    }

    if (timeoutIdRef.current !== null) {
      window.clearTimeout(timeoutIdRef.current);
      timeoutIdRef.current = null;
    }
    abortControllerRef.current?.abort();

    const controller = new AbortController();
    abortControllerRef.current = controller;
    let didTimeout = false;
    timeoutIdRef.current = window.setTimeout(() => {
      didTimeout = true;
      controller.abort();
    }, ANALYSIS_TIMEOUT_MS);

    setIsLoading(true);
    try {
      const consistencyChecks = buildConsistencyChecks(dataset, metrics);
      const payload = {
        isSampleData: dataset.isSampleData,
        datasetCounts: {
          programmeSummaryRows: dataset.programmeSummary.length,
          beneficiariesRows: dataset.beneficiaries.length,
          activitiesRows: dataset.activities.length,
          attendanceRows: dataset.attendanceRecords.length,
        },
        metrics: {
          beneficiariesEnrolled: metrics.beneficiariesEnrolled,
          beneficiariesEnrolledMonth: metrics.beneficiariesEnrolledMonth,
          beneficiariesEnrolledSource: metrics.beneficiariesEnrolledSource,
          sessionsConducted: metrics.sessionsConducted,
          sessionsPlannedTotal: metrics.sessionsPlannedTotal,
          activityCompletionPercent:
            metrics.activityCompletionPercent !== null
              ? Number(metrics.activityCompletionPercent.toFixed(1))
              : null,
          averageAttendance:
            metrics.averageAttendance !== null
              ? Number(metrics.averageAttendance.toFixed(1))
              : null,
          highestAttendanceMonth: metrics.highestAttendanceMonth
            ? {
                month: metrics.highestAttendanceMonth.month,
                attendancePercent: metrics.highestAttendanceMonth.attendancePercent,
              }
            : null,
          lowestAttendanceMonth: metrics.lowestAttendanceMonth
            ? {
                month: metrics.lowestAttendanceMonth.month,
                attendancePercent: metrics.lowestAttendanceMonth.attendancePercent,
              }
            : null,
          attentionMonthsBelow80: metrics.attentionMonths.map((m) => ({
            month: m.month,
            attendancePercent: m.attendancePercent,
          })),
          beneficiariesAssessed: metrics.beneficiariesAssessed,
          beneficiariesImproved: metrics.beneficiariesImproved,
          improvementSharePercent:
            metrics.improvementSharePercent !== null
              ? Number(metrics.improvementSharePercent.toFixed(1))
              : null,
          averageBaselineScore:
            metrics.averageBaselineScore !== null
              ? Number(metrics.averageBaselineScore.toFixed(1))
              : null,
          averageLatestScore:
            metrics.averageLatestScore !== null
              ? Number(metrics.averageLatestScore.toFixed(1))
              : null,
        },
        programmeSummary: metrics.orderedSummary,
        monthlyActivities: metrics.monthlyActivities.map((m) => ({
          month: m.month,
          planned: m.planned,
          completed: m.completed,
          activityCount: m.activityCount,
          completionPercent:
            m.completionPercent !== null
              ? Number(m.completionPercent.toFixed(1))
              : null,
        })),
        attendanceSeries: metrics.attendanceSeries,
        beneficiaryStatusCounts: metrics.beneficiaryStatusCounts,
        sessionDiscrepancies: metrics.sessionDiscrepancies,
        attendanceDiscrepancies: metrics.attendanceDiscrepancies,
        consistencyChecks,
        missingDatasets: metrics.missingDatasets,
        warnings: metrics.warnings,
      };

      const response = await fetch('/api/analyse-programme', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });

      const data = (await response.json().catch(() => ({}))) as {
        analysis?: AnalysisSections;
        generatedAt?: string;
        error?: string;
      };

      if (!response.ok || !data.analysis) {
        setAnalysis(null);
        setError(
          data.error ||
            'Unable to generate the AI analysis right now. Please try again in a moment.'
        );
        return;
      }

      const ts = data.generatedAt ?? new Date().toISOString();
      setAnalysis(data.analysis);
      setGeneratedAt(ts);
      onSaveInsights({
        analysis: data.analysis,
        generatedAt: ts,
        sourceLabel: dataset.sourceLabel,
        isSampleData: dataset.isSampleData,
      });
    } catch (err) {
      setAnalysis(null);
      if (didTimeout) {
        setError(
          'This took longer than 90 seconds, so we stopped waiting. No analysis was made up — please try again.'
        );
      } else if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      } else {
        setError(
          'Could not reach the analysis service. Please check your connection and try again.'
        );
      }
    } finally {
      if (timeoutIdRef.current !== null) {
        window.clearTimeout(timeoutIdRef.current);
        timeoutIdRef.current = null;
      }
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
      setIsLoading(false);
    }
  };

  const wordCount = analysis ? countWords(analysis) : 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <section className="pb-5 border-b border-navy-900/10 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-navy-900">
            AI Insights
          </h2>
          <p className="text-sm text-slate-600 mt-1.5 max-w-2xl leading-relaxed">
            A plain-language summary of your loaded data. Coloured cards separate data facts from possible explanations and suggested next steps.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
          {analysis && (
            <button
              type="button"
              onClick={onOpenReport}
              className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2.5 text-sm font-medium text-navy-900 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl transition-colors whitespace-nowrap"
            >
              <Printer className="w-4 h-4" />
              Export Report
            </button>
          )}
          <button
            type="button"
            onClick={handleAnalyse}
            disabled={isLoading}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 text-sm font-semibold text-white bg-teal-600 hover:bg-teal-700 disabled:opacity-60 disabled:cursor-not-allowed active:scale-[0.98] rounded-xl shadow-[0_4px_12px_rgba(13,148,136,0.22)] transition-all whitespace-nowrap"
          >
            {isLoading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Analysing...
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                Analyse Programme
              </>
            )}
          </button>
        </div>
      </section>

      {/* Required AI Disclaimer Note */}
      <p className="text-xs text-slate-700 bg-white border border-slate-200 rounded-2xl px-4 py-3.5 shadow-[0_1px_4px_rgba(15,46,74,0.03)]">
        This analysis is generated by AI from the loaded data. Please check it before using it in decisions.
      </p>

      {/* Currently Loaded Data Context */}
      <section className="card-soft p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="text-xs text-slate-600 flex flex-wrap items-center gap-x-2.5 gap-y-1 tabular-nums">
          <span className="font-semibold text-navy-900">
            {dataset.isSampleData ? 'Fictional Demonstration Dataset' : 'Uploaded Dataset'}
          </span>
          <span aria-hidden="true" className="text-slate-300">·</span>
          <span>Summary: {dataset.programmeSummary.length} months</span>
          <span aria-hidden="true" className="text-slate-300">·</span>
          <span>Beneficiaries: {dataset.beneficiaries.length} rows</span>
          <span aria-hidden="true" className="text-slate-300">·</span>
          <span>Activities: {dataset.activities.length} rows</span>
          <span aria-hidden="true" className="text-slate-300">·</span>
          <span>Attendance: {dataset.attendanceRecords.length} months</span>
        </div>
        {!hasData && (
          <button
            type="button"
            onClick={() => onNavigate('data')}
            className="text-xs font-semibold text-teal-700 hover:text-teal-600 underline underline-offset-2 whitespace-nowrap"
          >
            Go to Data Management
          </button>
        )}
      </section>

      {/* Error Message */}
      {error && (
        <div
          role="alert"
          className="bg-red-50 border border-red-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-red-700 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="text-sm font-semibold text-red-900">
                Analysis could not be completed
              </p>
              <p className="text-sm text-red-800 leading-relaxed">{error}</p>
            </div>
          </div>
          {hasData && (
            <button
              type="button"
              onClick={handleAnalyse}
              className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 text-sm font-semibold text-red-900 bg-white border border-red-300 hover:bg-red-100 rounded-xl transition-colors whitespace-nowrap shrink-0 self-start sm:self-center"
            >
              <RotateCcw className="w-4 h-4" />
              Try again
            </button>
          )}
        </div>
      )}

      {/* Loading State */}
      {isLoading && (
        <section
          aria-live="polite"
          className="card-soft px-6 py-14 text-center space-y-3"
        >
          <Loader2 className="w-8 h-8 text-teal-600 animate-spin mx-auto" />
          <h3 className="font-display text-lg font-semibold text-navy-900">
            Reviewing your loaded programme data...
          </h3>
          <p className="text-sm font-medium text-teal-800">
            This can take up to a minute.
          </p>
          <p className="text-xs text-slate-600 max-w-md mx-auto">
            Preparing a short plain-language summary under 300 words (including headings) based strictly on the numbers loaded in the dashboard.
          </p>
        </section>
      )}

      {/* Empty Initial Prompt */}
      {!isLoading && !analysis && !error && (
        <section className="card-soft px-6 py-14 text-center space-y-3 animate-card-in">
          <div className="relative inline-flex items-center justify-center w-20 h-20 mx-auto mb-2">
            <svg viewBox="0 0 96 96" className="absolute inset-0 w-full h-full" aria-hidden="true">
              <circle cx="48" cy="48" r="44" fill="#eefaf8" />
              <circle cx="74" cy="24" r="9" fill="#e8f6ec" />
              <circle cx="22" cy="70" r="7" fill="#fef3c7" />
            </svg>
            <span className="relative inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-white text-teal-700 shadow-[0_4px_14px_rgba(15,46,74,0.08)]">
              <Sparkles className="w-6 h-6" />
            </span>
          </div>
          <h3 className="font-display text-lg font-semibold text-navy-900">
            {hasData ? 'Ready to analyse your programme' : 'No programme data loaded'}
          </h3>
          <p className="text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
            {hasData
              ? 'Click "Analyse Programme" above to view performance, positive trends, areas requiring attention, possible explanations, recommended actions, and missing information as colour-coded cards.'
              : 'Upload a CSV or Excel dataset in Data Management first, then return here to run the analysis.'}
          </p>
        </section>
      )}

      {/* Generated Analysis Under Exact 6 Required Headings as Distinct Coloured Cards */}
      {!isLoading && analysis && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <span>
              {generatedAt
                ? `Generated ${new Date(generatedAt).toLocaleString()}`
                : 'Analysis ready'}
            </span>
            <span className="font-mono tabular-nums">{wordCount} words</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {SECTION_CONFIG.map(({ key, heading, evidenceKind, icon: Icon, cardClass, iconClass, kindClass }, idx) => (
              <article
                key={key}
                style={{ animationDelay: `${idx * 45}ms` }}
                className={`animate-card-in border rounded-2xl p-6 space-y-3 shadow-[0_2px_12px_rgba(15,46,74,0.04)] card-soft-hover ${cardClass}`}
              >
                <div className="flex items-start gap-3">
                  <span
                    className={`inline-flex items-center justify-center w-10 h-10 rounded-xl shrink-0 ${iconClass}`}
                  >
                    <Icon className="w-5 h-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="font-display text-lg font-semibold text-navy-900 leading-snug">
                      {heading}
                    </h3>
                    <p className={`text-xs font-semibold mt-0.5 ${kindClass}`}>
                      {evidenceKind}
                    </p>
                  </div>
                </div>
                <p className="text-sm text-slate-800 leading-relaxed whitespace-pre-line">
                  {analysis[key] || 'No details available for this section from the loaded data.'}
                </p>
              </article>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
