import { useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ReferenceLine,
  ReferenceArea,
} from 'recharts';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Award,
  CalendarCheck,
  Camera,
  Check,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Database,
  FileSpreadsheet,
  Minus,
  Printer,
  RotateCcw,
  Target,
  TrendingUp,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { CountUpNumber } from '../components/CountUpNumber';
import { ATTENDANCE_ATTENTION_THRESHOLD } from '../data/sampleData';
import type {
  DatasetType,
  PageId,
  ProgrammeDataset,
  ProgrammeMetrics,
} from '../types/programme';
import { formatNumber, formatPercent } from '../utils/analytics';

interface DashboardPageProps {
  dataset: ProgrammeDataset;
  metrics: ProgrammeMetrics;
  onNavigate: (page: PageId) => void;
  onOpenReport: () => void;
}

const DATASET_LABELS: Record<DatasetType, string> = {
  summary: 'Programme Summary',
  beneficiaries: 'Beneficiaries',
  activities: 'Activities',
  attendance: 'Attendance Monitoring',
};

const HERO_PHOTO_STORAGE_KEY = 'ngo_impacttrack_hero_photo_v1';

const PRESET_HERO_PHOTOS = [
  {
    id: 'learning_hall',
    label: 'Learning Hall',
    src: '/src/assets/images/ngo_impact_banner_1797672407005.jpg',
    alt: 'Young learners smiling and collaborating around a bright wooden table with notebooks and a laptop during a community education session',
  },
  {
    id: 'outdoor_workshop',
    label: 'Outdoor Workshop',
    src: '/src/assets/images/ngo_community_workshop_1797672403958.jpg',
    alt: 'Community teacher guiding an outdoor learning circle with young students under shade trees',
  },
];

const DEFAULT_HERO_PHOTO = PRESET_HERO_PHOTOS[0].src;

function loadStoredHeroPhoto(): string {
  try {
    const saved = window.localStorage.getItem(HERO_PHOTO_STORAGE_KEY);
    if (saved && (saved.startsWith('data:image/') || saved.startsWith('/src/assets/'))) {
      return saved;
    }
  } catch {
    // Ignore storage errors
  }
  return DEFAULT_HERO_PHOTO;
}

function saveHeroPhoto(src: string): boolean {
  try {
    if (src === DEFAULT_HERO_PHOTO) {
      window.localStorage.removeItem(HERO_PHOTO_STORAGE_KEY);
    } else {
      window.localStorage.setItem(HERO_PHOTO_STORAGE_KEY, src);
    }
    return true;
  } catch {
    return false;
  }
}

function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('The selected file is not a readable image.'));
      img.onload = () => {
        const maxWidth = 1280;
        const maxHeight = 760;
        let { width, height } = img;
        const ratio = Math.min(maxWidth / width, maxHeight / height, 1);
        width = Math.round(width * ratio);
        height = Math.round(height * ratio);

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Browser image processing is unavailable.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

type TrendDirection = 'up' | 'down' | 'flat' | 'none';

interface TrendComparison {
  direction: TrendDirection;
  label: string;
}

function computeSeriesTrend(
  entries: { label: string; value: number | null }[],
  options?: { isPercent?: boolean; decimals?: number }
): TrendComparison {
  const valid = entries.filter((e): e is { label: string; value: number } => e.value !== null && Number.isFinite(e.value));
  if (valid.length < 2) {
    return {
      direction: 'none',
      label: valid.length === 1 ? `Only ${valid[0].label} loaded` : 'No prior month yet',
    };
  }
  const latest = valid[valid.length - 1];
  const prev = valid[valid.length - 2];
  const delta = latest.value - prev.value;
  const decimals = options?.decimals ?? (options?.isPercent ? 1 : 0);
  const unit = options?.isPercent ? '%' : '';

  if (Math.abs(delta) < (options?.isPercent ? 0.05 : 0.01)) {
    return { direction: 'flat', label: `Flat vs ${prev.label}` };
  }
  const formattedDelta = `${delta > 0 ? '+' : ''}${delta.toFixed(decimals)}${unit}`;
  return {
    direction: delta > 0 ? 'up' : 'down',
    label: `${delta > 0 ? 'Up' : 'Down'} ${formattedDelta} vs ${prev.label}`,
  };
}

function TrendBadge({
  trend,
  positiveWhenDown = false,
}: {
  trend: TrendComparison;
  positiveWhenDown?: boolean;
}) {
  if (trend.direction === 'none') {
    return <span className="text-xs text-slate-500">{trend.label}</span>;
  }
  if (trend.direction === 'flat') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 tabular-nums">
        <Minus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>{trend.label}</span>
      </span>
    );
  }
  const isGood = positiveWhenDown ? trend.direction === 'down' : trend.direction === 'up';
  const Icon = trend.direction === 'up' ? ArrowUpRight : ArrowDownRight;
  return (
    <span
      className={`inline-flex items-center gap-1 text-xs font-semibold tabular-nums ${
        isGood ? 'text-sage-700' : 'text-coral-700'
      }`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{trend.label}</span>
    </span>
  );
}

function ChartEmptyNotice({
  title,
  message,
  actionLabel,
  onUploadClick,
}: {
  title: string;
  message: string;
  actionLabel: string;
  onUploadClick: () => void;
}) {
  return (
    <div className="h-56 sm:h-64 flex flex-col items-center justify-center text-center px-6 rounded-2xl bg-slate-50/70 border border-dashed border-slate-200">
      <div className="relative inline-flex items-center justify-center w-14 h-14 mb-3">
        <svg viewBox="0 0 64 64" className="absolute inset-0 w-full h-full" aria-hidden="true">
          <circle cx="32" cy="32" r="28" fill="#eefaf8" />
          <circle cx="50" cy="14" r="6" fill="#e8f6ec" />
        </svg>
        <FileSpreadsheet className="relative w-6 h-6 text-teal-700" />
      </div>
      <p className="font-display text-sm font-semibold text-navy-900">{title}</p>
      <p className="text-xs text-slate-600 mt-1 max-w-xs leading-relaxed">
        {message}
      </p>
      <button
        type="button"
        onClick={onUploadClick}
        className="mt-3.5 inline-flex items-center gap-1.5 min-h-[38px] px-3.5 text-xs font-semibold text-teal-700 hover:text-teal-600 bg-white border border-teal-200 rounded-xl transition-colors"
      >
        {actionLabel}
        <ArrowRight className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}

const TOOLTIP_STYLE = {
  backgroundColor: '#ffffff',
  border: '1px solid rgba(15, 46, 74, 0.1)',
  borderRadius: '12px',
  fontSize: '12px',
  color: '#0f2e4a',
  boxShadow: '0 10px 24px rgba(15, 46, 74, 0.12)',
  padding: '10px 12px',
};

export function DashboardPage({
  dataset,
  metrics,
  onNavigate,
  onOpenReport,
}: DashboardPageProps) {
  const [heroImgSrc, setHeroImgSrc] = useState<string>(() => loadStoredHeroPhoto());
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [photoPickerOpen, setPhotoPickerOpen] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [isProcessingPhoto, setIsProcessingPhoto] = useState(false);
  const photoInputRef = useRef<HTMLInputElement>(null);

  const isCustomPhoto = !PRESET_HERO_PHOTOS.some((p) => p.src === heroImgSrc);
  const activePresetAlt =
    PRESET_HERO_PHOTOS.find((p) => p.src === heroImgSrc)?.alt ??
    'Custom uploaded NGO programme banner photograph';

  const handleSelectPresetPhoto = (src: string) => {
    setPhotoError(null);
    setHeroImgFailed(false);
    setHeroImgSrc(src);
    saveHeroPhoto(src);
    setPhotoPickerOpen(false);
  };

  const handleCustomPhotoUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setPhotoError(null);

    if (!file.type.startsWith('image/')) {
      setPhotoError('Please select a valid image file (JPG, PNG, or WebP).');
      return;
    }
    if (file.size > 12 * 1024 * 1024) {
      setPhotoError('Image file is too large. Please choose a photo under 12 MB.');
      return;
    }

    setIsProcessingPhoto(true);
    try {
      const dataUrl = await compressImageToDataUrl(file);
      const saved = saveHeroPhoto(dataUrl);
      if (!saved) {
        setPhotoError(
          'Your browser storage is full. The photo is shown now, or choose a smaller image.'
        );
      }
      setHeroImgFailed(false);
      setHeroImgSrc(dataUrl);
      setPhotoPickerOpen(false);
    } catch (err) {
      setPhotoError(
        err instanceof Error ? err.message : 'Unable to process the selected photo.'
      );
    } finally {
      setIsProcessingPhoto(false);
      if (photoInputRef.current) {
        photoInputRef.current.value = '';
      }
    }
  };

  const handleResetPhoto = () => {
    setPhotoError(null);
    setHeroImgFailed(false);
    setHeroImgSrc(DEFAULT_HERO_PHOTO);
    saveHeroPhoto(DEFAULT_HERO_PHOTO);
    setPhotoPickerOpen(false);
  };

  const hasSummary = metrics.orderedSummary.length > 0;
  const hasEnrolmentData = metrics.orderedSummary.some(
    (row) => row.beneficiariesEnrolled !== null
  );
  const hasAttendanceData = metrics.attendanceSeries.some(
    (row) => row.attendancePercent !== null
  );
  const hasOutcomesData = metrics.outcomeSeries.length > 0;

  const showSummarySessionsBar =
    hasSummary && metrics.orderedSummary.some((r) => r.sessionsConducted !== null);

  const sessionsChartData: Array<{
    month: string;
    conducted?: number | null;
    completed?: number;
    planned?: number;
  }> = showSummarySessionsBar
    ? metrics.orderedSummary.map((row) => ({
        month: row.month,
        conducted: row.sessionsConducted,
      }))
    : metrics.monthlyActivities.map((row) => ({
        month: row.month,
        completed: row.completed,
        planned: row.planned,
      }));

  const sessionsChartHasData = sessionsChartData.length > 0;

  const missingNoticeList = metrics.missingDatasets.filter((type) => {
    if (type === 'attendance' && hasAttendanceData) return false;
    return true;
  });

  // ── Pure presentational trends comparing latest month vs previous month (from real data) ──
  const sessionsTrend = computeSeriesTrend(
    showSummarySessionsBar
      ? metrics.orderedSummary.map((r) => ({ label: r.month, value: r.sessionsConducted }))
      : metrics.monthlyActivities.map((r) => ({ label: r.month, value: r.completed }))
  );

  const completionTrend = computeSeriesTrend(
    metrics.monthlyActivities.map((r) => ({ label: r.month, value: r.completionPercent })),
    { isPercent: true }
  );

  const enrolmentTrend = computeSeriesTrend(
    metrics.orderedSummary.map((r) => ({ label: r.month, value: r.beneficiariesEnrolled }))
  );

  const attendanceTrend = computeSeriesTrend(
    metrics.attendanceSeries.map((r) => ({ label: r.month, value: r.attendancePercent })),
    { isPercent: true }
  );

  const assessedTrend = computeSeriesTrend(
    metrics.outcomeSeries.map((r) => ({ label: r.month, value: r.assessed }))
  );

  const improvedTrend = computeSeriesTrend(
    metrics.outcomeSeries.map((r) => ({ label: r.month, value: r.improved }))
  );

  // ── Plain-language one-line programme summary (strictly from real loaded data) ──
  const summaryParts: string[] = [];
  if (metrics.beneficiariesEnrolled !== null) {
    summaryParts.push(`reaching ${formatNumber(metrics.beneficiariesEnrolled)} beneficiaries`);
  }
  if (metrics.sessionsConducted !== null) {
    summaryParts.push(`${formatNumber(metrics.sessionsConducted)} sessions delivered`);
  }
  if (metrics.averageAttendance !== null) {
    summaryParts.push(`${formatPercent(metrics.averageAttendance)} average attendance`);
  }
  const plainLanguageOverview =
    summaryParts.length > 0
      ? `Currently ${summaryParts.join(', ')}${
          metrics.attendanceMonthsCount > 0
            ? ` across ${metrics.attendanceMonthsCount} period${metrics.attendanceMonthsCount === 1 ? '' : 's'}.`
            : '.'
        }`
      : 'Upload a CSV or Excel file to see your programme summary, attendance trends, and learning progress.';

  // ── Data-generated plain-English chart captions (never invented) ──
  const enrolmentCaption = (() => {
    const pts = metrics.orderedSummary.filter(
      (r): r is typeof r & { beneficiariesEnrolled: number } => r.beneficiariesEnrolled !== null
    );
    if (pts.length === 0) return '';
    if (pts.length === 1) {
      return `Enrolment reached ${pts[0].beneficiariesEnrolled} beneficiaries in ${pts[0].month}.`;
    }
    const first = pts[0];
    const last = pts[pts.length - 1];
    const diff = last.beneficiariesEnrolled - first.beneficiariesEnrolled;
    if (diff > 0) {
      return `Enrolment grew from ${first.beneficiariesEnrolled} in ${first.month} to ${last.beneficiariesEnrolled} in ${last.month} (+${diff}).`;
    }
    if (diff < 0) {
      return `Enrolment moved from ${first.beneficiariesEnrolled} in ${first.month} to ${last.beneficiariesEnrolled} in ${last.month} (${diff}).`;
    }
    return `Enrolment stayed steady at ${last.beneficiariesEnrolled} from ${first.month} through ${last.month}.`;
  })();

  const attendanceCaption = (() => {
    const pts = metrics.attendanceSeries.filter(
      (r): r is typeof r & { attendancePercent: number } => r.attendancePercent !== null
    );
    if (pts.length === 0) return '';
    const below = pts.filter((p) => p.attendancePercent < ATTENDANCE_ATTENTION_THRESHOLD);
    if (below.length === 0) {
      return `Attendance stayed at or above our ${ATTENDANCE_ATTENTION_THRESHOLD}% target across all ${pts.length} period${pts.length === 1 ? '' : 's'}.`;
    }
    // Check if trailing consecutive months are below target ("since X")
    let trailingStart: string | null = null;
    for (let i = pts.length - 1; i >= 0; i--) {
      if (pts[i].attendancePercent < ATTENDANCE_ATTENTION_THRESHOLD) {
        trailingStart = pts[i].month;
      } else {
        break;
      }
    }
    if (trailingStart && below.length >= 2 && pts[pts.length - 1].attendancePercent < ATTENDANCE_ATTENTION_THRESHOLD) {
      return `Attendance has dropped below our ${ATTENDANCE_ATTENTION_THRESHOLD}% target since ${trailingStart}.`;
    }
    return `Attendance fell below our ${ATTENDANCE_ATTENTION_THRESHOLD}% target in ${below.map((b) => b.month).join(', ')}.`;
  })();

  const sessionsCaption = (() => {
    if (showSummarySessionsBar) {
      const pts = metrics.orderedSummary.filter(
        (r): r is typeof r & { sessionsConducted: number } => r.sessionsConducted !== null
      );
      if (pts.length === 0) return '';
      const best = pts.reduce((a, b) => (b.sessionsConducted > a.sessionsConducted ? b : a));
      const total = pts.reduce((s, p) => s + p.sessionsConducted, 0);
      return `${total} total sessions recorded across ${pts.length} month${pts.length === 1 ? '' : 's'}, peaking at ${best.sessionsConducted} in ${best.month}.`;
    }
    if (metrics.monthlyActivities.length === 0) return '';
    const completed = metrics.monthlyActivities.reduce((s, m) => s + m.completed, 0);
    const planned = metrics.monthlyActivities.reduce((s, m) => s + m.planned, 0);
    return `${completed} of ${planned} planned sessions were completed (${formatPercent(metrics.activityCompletionPercent)} overall).`;
  })();

  const outcomesCaption = (() => {
    if (metrics.outcomeSeries.length === 0) return '';
    const latest = metrics.outcomeSeries[metrics.outcomeSeries.length - 1];
    const pct = latest.assessed > 0 ? (latest.improved / latest.assessed) * 100 : null;
    return `In ${latest.month}, ${latest.improved} of ${latest.assessed} assessed beneficiaries showed improvement${
      pct !== null ? ` (${pct.toFixed(1)}%)` : ''
    }.`;
  })();

  const avgAttBelowTarget =
    metrics.averageAttendance !== null &&
    metrics.averageAttendance < ATTENDANCE_ATTENTION_THRESHOLD;

  const progressBarPct =
    metrics.improvementSharePercent !== null
      ? Math.min(100, Math.max(0, metrics.improvementSharePercent))
      : 0;

  return (
    <div className="space-y-8">
      {/* Welcoming Editorial Hero Header with Uploadable Photo */}
      <section className="relative overflow-hidden rounded-[22px] bg-gradient-to-br from-navy-950 via-navy-900 to-[#0e4a52] text-white grid grid-cols-1 lg:grid-cols-12 items-stretch shadow-[0_10px_30px_rgba(10,31,51,0.14)] animate-card-in">
        {/* Left Copy & Actions */}
        <div className="relative z-10 lg:col-span-6 p-6 sm:p-8 lg:p-10 flex flex-col justify-between gap-6">
          <div className="space-y-3">
            <p className="text-xs font-semibold text-teal-200">
              {dataset.isSampleData ? 'Fictional Demonstration Dataset' : 'Uploaded Programme Data'}
              <span aria-hidden="true" className="mx-2 text-white/35">·</span>
              <span className="text-slate-200 font-normal tabular-nums">
                {metrics.attendanceMonthsCount > 0
                  ? `${metrics.attendanceMonthsCount} periods tracked`
                  : `${dataset.activities.length} activities loaded`}
              </span>
            </p>
            <h2 className="font-display text-2xl sm:text-3xl lg:text-[34px] font-bold tracking-tight text-white leading-[1.15]">
              Welcome back to your programme overview
            </h2>
            <p className="text-sm sm:text-[15px] text-slate-200/95 max-w-lg leading-relaxed">
              {plainLanguageOverview}
            </p>
          </div>

          <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={() => onNavigate('data')}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 text-sm font-semibold text-white bg-teal-600 hover:bg-teal-500 active:scale-[0.98] rounded-xl shadow-[0_4px_14px_rgba(13,148,136,0.3)] transition-all whitespace-nowrap"
            >
              <Upload className="w-4 h-4" />
              Upload CSV / Excel
            </button>
            <div className="grid grid-cols-2 sm:flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => onNavigate('insights')}
                className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2.5 text-sm font-medium text-white bg-white/10 hover:bg-white/20 border border-white/20 rounded-xl transition-colors whitespace-nowrap"
              >
                AI Insights
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onOpenReport}
                className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2.5 text-sm font-medium text-white/95 bg-white/5 hover:bg-white/15 border border-white/15 rounded-xl transition-colors whitespace-nowrap"
              >
                <Printer className="w-4 h-4" />
                Export Report
              </button>
            </div>
          </div>
        </div>

        {/* Right Editorial Photo with Change Photo Control */}
        <div className="relative lg:col-span-6 min-h-[220px] sm:min-h-[280px] lg:min-h-full bg-gradient-to-br from-navy-800 to-teal-900">
          {!heroImgFailed ? (
            <img
              src={heroImgSrc}
              alt={activePresetAlt}
              referrerPolicy="no-referrer"
              onError={() => setHeroImgFailed(true)}
              className="w-full h-full object-cover object-center lg:absolute lg:inset-0"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center p-8 text-center">
              <div className="space-y-2">
                <Users className="w-10 h-10 text-teal-200 mx-auto" />
                <p className="text-sm font-medium text-slate-200">
                  Community Programme Monitoring
                </p>
              </div>
            </div>
          )}

          {/* Measured contrast scrims */}
          <div
            className="hidden lg:block absolute inset-y-0 left-0 w-32 bg-gradient-to-r from-navy-900 via-navy-900/50 to-transparent pointer-events-none"
            aria-hidden="true"
          />
          <div
            className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-navy-950/90 via-navy-950/45 to-transparent pointer-events-none"
            aria-hidden="true"
          />

          <button
            type="button"
            onClick={() => {
              setPhotoError(null);
              setPhotoPickerOpen(true);
            }}
            aria-label="Change dashboard banner photo"
            className="no-print absolute top-3.5 right-3.5 sm:top-4 sm:right-4 z-10 inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 text-xs font-semibold text-white bg-navy-950/75 hover:bg-navy-950/90 backdrop-blur-md border border-white/25 rounded-xl transition-colors"
          >
            <Camera className="w-3.5 h-3.5 text-teal-200" />
            Change Photo
          </button>

          <div className="absolute inset-x-0 bottom-0 z-10 px-5 sm:px-6 py-4 flex items-end gap-6 sm:gap-8">
            <div>
              <p className="text-[11px] text-slate-200/90">Completion</p>
              <p className="font-display text-lg sm:text-xl font-bold tabular-nums text-white leading-tight">
                {formatPercent(metrics.activityCompletionPercent)}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-slate-200/90">Attendance</p>
              <p className="font-display text-lg sm:text-xl font-bold tabular-nums text-teal-200 leading-tight">
                {formatPercent(metrics.averageAttendance)}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-slate-200/90">Improved</p>
              <p className="font-display text-lg sm:text-xl font-bold tabular-nums text-emerald-300 leading-tight">
                {formatPercent(metrics.improvementSharePercent)}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Honest Data Validation Notice when required datasets are absent */}
      {missingNoticeList.length > 0 && (
        <section
          aria-label="Missing dataset validation notice"
          className="bg-amber-50/90 border border-amber-200 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 animate-card-in"
        >
          <div className="flex items-start gap-3">
            <span className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-amber-100 text-amber-800 shrink-0">
              <AlertCircle className="w-5 h-5" />
            </span>
            <div className="space-y-1">
              <p className="font-display text-sm font-semibold text-navy-900">
                Some data is missing — no numbers are invented
              </p>
              <p className="text-sm text-slate-700 leading-relaxed">
                Missing:{' '}
                <strong className="font-semibold text-navy-900">
                  {missingNoticeList.map((type) => DATASET_LABELS[type]).join(', ')}
                </strong>
                . Upload it in Data Management whenever you are ready.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('data')}
            className="min-h-[42px] px-4 py-2 text-xs font-semibold text-amber-950 bg-white border border-amber-300 hover:bg-amber-50 rounded-xl transition-colors whitespace-nowrap shrink-0 self-start sm:self-center"
          >
            Upload Datasets
          </button>
        </section>
      )}

      {/* Cross-dataset Consistency Notes */}
      {metrics.warnings.length > 0 && (
        <section
          aria-label="Data consistency notices"
          className="card-soft border-amber-200/80 p-5 sm:p-6 space-y-3"
        >
          <div className="flex items-center gap-2.5 text-sm font-semibold text-amber-900">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
            <span className="font-display">Data consistency notes</span>
          </div>
          <ul className="space-y-1.5 text-sm text-slate-700 list-disc list-inside">
            {metrics.warnings.map((warning, idx) => (
              <li key={idx}>{warning}</li>
            ))}
          </ul>

          {metrics.sessionDiscrepancies.length > 0 && (
            <div className="pt-2 overflow-x-auto scroll-touch">
              <p className="text-xs font-semibold text-navy-900 mb-1.5">
                Sessions Conducted: Programme Summary vs. Activities Completed
              </p>
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 pr-4 font-medium">Month</th>
                    <th className="py-2 px-4 font-medium text-right">Summary Sessions</th>
                    <th className="py-2 px-4 font-medium text-right">Activities Completed</th>
                    <th className="py-2 pl-4 font-medium text-right">Difference</th>
                  </tr>
                </thead>
                <tbody className="font-mono tabular-nums text-slate-800">
                  {metrics.sessionDiscrepancies.map((item) => (
                    <tr key={item.month} className="border-b border-slate-100 last:border-b-0">
                      <td className="py-1.5 pr-4 font-sans">{item.month}</td>
                      <td className="py-1.5 px-4 text-right">{item.summarySessions}</td>
                      <td className="py-1.5 px-4 text-right">{item.activityCompletedSessions}</td>
                      <td className="py-1.5 pl-4 text-right text-amber-800">
                        {item.difference > 0 ? `+${item.difference}` : item.difference}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {metrics.attendanceDiscrepancies.length > 0 && (
            <div className="pt-2 overflow-x-auto scroll-touch">
              <p className="text-xs font-semibold text-navy-900 mb-1.5">
                Attendance %: Programme Summary vs. Attendance Monitoring
              </p>
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 pr-4 font-medium">Month</th>
                    <th className="py-2 px-4 font-medium text-right">Summary Attendance</th>
                    <th className="py-2 px-4 font-medium text-right">Monitoring Attendance</th>
                    <th className="py-2 pl-4 font-medium text-right">Difference</th>
                  </tr>
                </thead>
                <tbody className="font-mono tabular-nums text-slate-800">
                  {metrics.attendanceDiscrepancies.map((item) => (
                    <tr key={item.month} className="border-b border-slate-100 last:border-b-0">
                      <td className="py-1.5 pr-4 font-sans">{item.month}</td>
                      <td className="py-1.5 px-4 text-right">{formatPercent(item.summaryAttendance)}</td>
                      <td className="py-1.5 px-4 text-right">{formatPercent(item.monitoringAttendance)}</td>
                      <td className="py-1.5 pl-4 text-right text-amber-800">
                        {item.difference > 0 ? `+${item.difference.toFixed(1)}%` : `${item.difference.toFixed(1)}%`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Grouped Summary Cards: "What we did", "Who we reached", "What changed" */}
      <section aria-label="Programme summary grouped by theme" className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Group 1: What we did */}
        <div className="space-y-3 animate-card-in" style={{ animationDelay: '40ms' }}>
          <div className="flex items-center justify-between gap-2 px-1">
            <h3 className="font-display text-lg font-semibold text-navy-900">What we did</h3>
            <span className="text-xs text-slate-500">Activity delivery</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-4">
            <div className="card-soft card-soft-hover p-5 flex items-start justify-between gap-4">
              <div className="space-y-1.5 min-w-0">
                <p className="text-xs font-medium text-slate-600">Sessions Conducted</p>
                <p className="font-display text-4xl font-bold tracking-tight text-navy-900 tabular-nums leading-none">
                  <CountUpNumber value={metrics.sessionsConducted} />
                </p>
                <div className="pt-1.5">
                  <TrendBadge trend={sessionsTrend} />
                </div>
              </div>
              <span className="inline-flex items-center justify-center w-11 h-11 rounded-2xl bg-teal-50 text-teal-700 shrink-0">
                <ClipboardList className="w-5 h-5" aria-hidden="true" />
              </span>
            </div>

            <div className="card-soft card-soft-hover p-5 flex items-start justify-between gap-4">
              <div className="space-y-1.5 min-w-0">
                <p className="text-xs font-medium text-slate-600">Activity Completion</p>
                <p className="font-display text-4xl font-bold tracking-tight text-teal-700 tabular-nums leading-none">
                  <CountUpNumber value={metrics.activityCompletionPercent} decimals={1} suffix="%" />
                </p>
                <div className="pt-1.5">
                  <TrendBadge trend={completionTrend} />
                </div>
              </div>
              <span className="inline-flex items-center justify-center w-11 h-11 rounded-2xl bg-navy-100 text-navy-900 shrink-0">
                <Target className="w-5 h-5" aria-hidden="true" />
              </span>
            </div>
          </div>
        </div>

        {/* Group 2: Who we reached */}
        <div className="space-y-3 animate-card-in" style={{ animationDelay: '90ms' }}>
          <div className="flex items-center justify-between gap-2 px-1">
            <h3 className="font-display text-lg font-semibold text-navy-900">Who we reached</h3>
            <span className="text-xs text-slate-500">Enrolment &amp; presence</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-4">
            <div className="card-soft card-soft-hover p-5 flex items-start justify-between gap-4">
              <div className="space-y-1.5 min-w-0">
                <p className="text-xs font-medium text-slate-600">
                  Beneficiaries Enrolled
                  {metrics.beneficiariesEnrolledMonth ? ` (${metrics.beneficiariesEnrolledMonth})` : ''}
                </p>
                <p className="font-display text-4xl font-bold tracking-tight text-navy-900 tabular-nums leading-none">
                  <CountUpNumber value={metrics.beneficiariesEnrolled} />
                </p>
                <div className="pt-1.5">
                  <TrendBadge trend={enrolmentTrend} />
                </div>
              </div>
              <span className="inline-flex items-center justify-center w-11 h-11 rounded-2xl bg-navy-100 text-navy-900 shrink-0">
                <Users className="w-5 h-5" aria-hidden="true" />
              </span>
            </div>

            <div className="card-soft card-soft-hover p-5 flex items-start justify-between gap-4">
              <div className="space-y-1.5 min-w-0">
                <p className="text-xs font-medium text-slate-600">
                  Average Attendance
                  {metrics.averageAttendanceMethod === 'weighted' ? ' (weighted)' : ''}
                </p>
                <p
                  className={`font-display text-4xl font-bold tracking-tight tabular-nums leading-none ${
                    avgAttBelowTarget ? 'text-coral-700' : 'text-teal-700'
                  }`}
                >
                  <CountUpNumber value={metrics.averageAttendance} decimals={1} suffix="%" />
                </p>
                <div className="pt-1.5">
                  <TrendBadge trend={attendanceTrend} />
                </div>
              </div>
              <span
                className={`inline-flex items-center justify-center w-11 h-11 rounded-2xl shrink-0 ${
                  avgAttBelowTarget
                    ? 'bg-coral-100 text-coral-700'
                    : 'bg-teal-50 text-teal-700'
                }`}
              >
                <CalendarCheck className="w-5 h-5" aria-hidden="true" />
              </span>
            </div>
          </div>
        </div>

        {/* Group 3: What changed */}
        <div className="space-y-3 animate-card-in" style={{ animationDelay: '140ms' }}>
          <div className="flex items-center justify-between gap-2 px-1">
            <h3 className="font-display text-lg font-semibold text-navy-900">What changed</h3>
            <span className="text-xs text-slate-500">Observed progress</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-4">
            <div className="card-soft card-soft-hover p-5 flex items-start justify-between gap-4">
              <div className="space-y-1.5 min-w-0">
                <p className="text-xs font-medium text-slate-600">Beneficiaries Assessed</p>
                <p className="font-display text-4xl font-bold tracking-tight text-navy-900 tabular-nums leading-none">
                  <CountUpNumber value={metrics.beneficiariesAssessed} />
                </p>
                <div className="pt-1.5">
                  <TrendBadge trend={assessedTrend} />
                </div>
              </div>
              <span className="inline-flex items-center justify-center w-11 h-11 rounded-2xl bg-sage-100 text-sage-700 shrink-0">
                <ClipboardCheck className="w-5 h-5" aria-hidden="true" />
              </span>
            </div>

            <div className="card-soft card-soft-hover p-5 flex items-start justify-between gap-4">
              <div className="space-y-1.5 min-w-0">
                <p className="text-xs font-medium text-slate-600">Showing Improvement</p>
                <p className="font-display text-4xl font-bold tracking-tight text-sage-700 tabular-nums leading-none">
                  <CountUpNumber value={metrics.beneficiariesImproved} />
                </p>
                <div className="pt-1.5">
                  <TrendBadge trend={improvedTrend} />
                </div>
              </div>
              <span className="inline-flex items-center justify-center w-11 h-11 rounded-2xl bg-sage-100 text-sage-700 shrink-0">
                <Award className="w-5 h-5" aria-hidden="true" />
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Simple Outcomes Progress-Style View */}
      <section aria-label="Learning progress summary" className="card-soft p-6 sm:p-7 animate-card-in">
        {metrics.beneficiariesAssessed !== null && metrics.beneficiariesImproved !== null ? (
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-1.5 max-w-xl">
              <div className="flex items-center gap-2 text-xs font-semibold text-sage-700">
                <TrendingUp className="w-4 h-4" aria-hidden="true" />
                <span>Outcomes Snapshot</span>
              </div>
              <h3 className="font-display text-xl font-semibold text-navy-900">
                <span className="tabular-nums">{metrics.beneficiariesImproved}</span> of{' '}
                <span className="tabular-nums">{metrics.beneficiariesAssessed}</span> assessed children showed improvement
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                This reflects observed score changes between baseline and latest checks — it does not prove the programme alone caused the change.
              </p>
            </div>
            <div className="md:w-80 shrink-0 space-y-2.5">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-xs font-medium text-slate-600">Share showing improvement</span>
                <span className="font-display text-2xl font-bold text-sage-700 tabular-nums">
                  {formatPercent(metrics.improvementSharePercent)}
                </span>
              </div>
              <div className="h-4 w-full bg-sage-100 rounded-full overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-teal-600 to-sage-600 transition-[width] duration-700 ease-out"
                  style={{ width: `${progressBarPct}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-xs text-slate-500 tabular-nums">
                <span>{metrics.beneficiariesImproved} improved</span>
                <span>
                  {Math.max(0, metrics.beneficiariesAssessed - metrics.beneficiariesImproved)} other / steady
                </span>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <span className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-sage-50 text-sage-700 shrink-0">
                <Award className="w-6 h-6" />
              </span>
              <div>
                <h3 className="font-display text-base font-semibold text-navy-900">
                  No assessment data yet
                </h3>
                <p className="text-sm text-slate-600 mt-0.5">
                  No assessment data yet. Upload it to see learning progress.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('data')}
              className="min-h-[42px] px-4 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-xl transition-colors whitespace-nowrap self-start sm:self-center"
            >
              Upload Beneficiaries
            </button>
          </div>
        )}
      </section>

      {/* Interactive Charts with Soft Gradients & Plain-English Data Captions */}
      <section aria-label="Programme trends and charts" className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* A. Monthly Beneficiary Enrolment */}
        <article className="card-soft p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div>
            <h3 className="font-display text-lg font-semibold text-navy-900">
              Monthly Beneficiary Enrolment
            </h3>
            <p className="text-xs text-slate-600 mt-1">
              Number of learners enrolled each month (monthly snapshots).
            </p>
          </div>
          {hasEnrolmentData ? (
            <>
              <div className="h-56 sm:h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={metrics.orderedSummary} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                    <defs>
                      <linearGradient id="enrolmentGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#0f2e4a" stopOpacity={0.26} />
                        <stop offset="95%" stopColor="#0f2e4a" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#475569' }} axisLine={{ stroke: '#cbd5e1' }} tickLine={false} />
                    <YAxis tick={{ fontSize: 12, fill: '#475569' }} axisLine={false} tickLine={false} allowDecimals={false} />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                    <Area
                      type="monotone"
                      dataKey="beneficiariesEnrolled"
                      name="Beneficiaries Enrolled"
                      stroke="#0f2e4a"
                      strokeWidth={2.5}
                      fill="url(#enrolmentGrad)"
                      dot={{ r: 4.5, fill: '#0f2e4a', strokeWidth: 2, stroke: '#ffffff' }}
                      activeDot={{ r: 7 }}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
              <p className="text-sm text-slate-700 pt-3 border-t border-slate-100 leading-snug">
                {enrolmentCaption}
              </p>
            </>
          ) : (
            <ChartEmptyNotice
              title="No enrolment data yet"
              message="Upload Programme Summary data with beneficiaries_enrolled to see monthly reach."
              actionLabel="Upload Summary Data"
              onUploadClick={() => onNavigate('data')}
            />
          )}
        </article>

        {/* B. Attendance Trends (highlights months below 80% in warm coral) */}
        <article className="card-soft p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div>
            <h3 className="font-display text-lg font-semibold text-navy-900">
              Attendance Trends
            </h3>
            <p className="text-xs text-slate-600 mt-1">
              Months below the {ATTENDANCE_ATTENTION_THRESHOLD}% target are highlighted in warm coral.
            </p>
          </div>
          {hasAttendanceData ? (
            <>
              <div className="h-56 sm:h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={metrics.attendanceSeries} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                    <defs>
                      <linearGradient id="attendanceGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#0d9488" stopOpacity={0.28} />
                        <stop offset="95%" stopColor="#0d9488" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <ReferenceArea
                      y1={0}
                      y2={ATTENDANCE_ATTENTION_THRESHOLD}
                      fill="#fdebe7"
                      fillOpacity={0.45}
                    />
                    <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#475569' }} axisLine={{ stroke: '#cbd5e1' }} tickLine={false} />
                    <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 12, fill: '#475569' }} axisLine={false} tickLine={false} />
                    <Tooltip
                      contentStyle={TOOLTIP_STYLE}
                      formatter={(val) => [`${Number(val).toFixed(1)}%`, 'Attendance']}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                    <ReferenceLine
                      y={ATTENDANCE_ATTENTION_THRESHOLD}
                      stroke="#d9553b"
                      strokeDasharray="5 4"
                      strokeWidth={1.5}
                      label={{ value: `${ATTENDANCE_ATTENTION_THRESHOLD}% target`, position: 'insideTopRight', fontSize: 11, fill: '#b8422b' }}
                    />
                    <Area
                      type="monotone"
                      dataKey="attendancePercent"
                      name="Attendance %"
                      stroke="#0d9488"
                      strokeWidth={2.5}
                      fill="url(#attendanceGrad)"
                      dot={(props) => {
                        const { cx, cy, payload, index } = props;
                        if (typeof cx !== 'number' || typeof cy !== 'number') return <g key={`empty-${index}`} />;
                        const val = payload?.attendancePercent;
                        const isLow = typeof val === 'number' && val < ATTENDANCE_ATTENTION_THRESHOLD;
                        return (
                          <circle
                            key={`att-dot-${index}`}
                            cx={cx}
                            cy={cy}
                            r={isLow ? 6 : 4.5}
                            fill={isLow ? '#d9553b' : '#0d9488'}
                            stroke="#ffffff"
                            strokeWidth={2}
                          />
                        );
                      }}
                      activeDot={{ r: 7 }}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
              <p
                className={`text-sm pt-3 border-t border-slate-100 leading-snug flex items-start gap-2 ${
                  metrics.attentionMonths.length > 0 ? 'text-coral-700 font-medium' : 'text-sage-700'
                }`}
              >
                {metrics.attentionMonths.length > 0 ? (
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                )}
                <span>{attendanceCaption}</span>
              </p>
            </>
          ) : (
            <ChartEmptyNotice
              title="No attendance data yet"
              message="Upload Attendance Monitoring or Programme Summary records to see attendance trends."
              actionLabel="Upload Attendance Data"
              onUploadClick={() => onNavigate('data')}
            />
          )}
        </article>

        {/* C. Programme Sessions */}
        <article className="card-soft p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div>
            <h3 className="font-display text-lg font-semibold text-navy-900">
              Programme Sessions
            </h3>
            <p className="text-xs text-slate-600 mt-1">
              {showSummarySessionsBar
                ? 'Monthly sessions conducted from Programme Summary.'
                : 'Sessions completed compared with sessions planned each month.'}
            </p>
          </div>
          {sessionsChartHasData ? (
            <>
              <div className="h-56 sm:h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={sessionsChartData} margin={{ top: 10, right: 8, left: -18, bottom: 0 }}>
                    <defs>
                      <linearGradient id="sessionsBarGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#0d9488" stopOpacity={1} />
                        <stop offset="100%" stopColor="#14b8a6" stopOpacity={0.75} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#475569' }} axisLine={{ stroke: '#cbd5e1' }} tickLine={false} />
                    <YAxis tick={{ fontSize: 12, fill: '#475569' }} axisLine={false} tickLine={false} allowDecimals={false} />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                    {showSummarySessionsBar ? (
                      <Bar dataKey="conducted" name="Sessions Conducted" fill="url(#sessionsBarGrad)" radius={[8, 8, 0, 0]} maxBarSize={42} />
                    ) : (
                      <>
                        <Bar dataKey="planned" name="Sessions Planned" fill="#cbd5e1" radius={[8, 8, 0, 0]} maxBarSize={28} />
                        <Bar dataKey="completed" name="Sessions Completed" fill="url(#sessionsBarGrad)" radius={[8, 8, 0, 0]} maxBarSize={28} />
                      </>
                    )}
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <p className="text-sm text-slate-700 pt-3 border-t border-slate-100 leading-snug">
                {sessionsCaption}
              </p>
            </>
          ) : (
            <ChartEmptyNotice
              title="No session data yet"
              message="Upload an Activities or Programme Summary file to see monthly session delivery."
              actionLabel="Upload Sessions Data"
              onUploadClick={() => onNavigate('data')}
            />
          )}
        </article>

        {/* D. Beneficiary Outcomes */}
        <article className="card-soft p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div>
            <h3 className="font-display text-lg font-semibold text-navy-900">
              Beneficiary Outcomes
            </h3>
            <p className="text-xs text-slate-600 mt-1">
              Learners assessed vs. showing improvement (observed progress, not causation).
            </p>
          </div>
          {hasOutcomesData ? (
            <>
              <div className="h-56 sm:h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={metrics.outcomeSeries} margin={{ top: 10, right: 8, left: -18, bottom: 0 }}>
                    <defs>
                      <linearGradient id="improvedBarGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#15803d" stopOpacity={1} />
                        <stop offset="100%" stopColor="#22c55e" stopOpacity={0.78} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#475569' }} axisLine={{ stroke: '#cbd5e1' }} tickLine={false} />
                    <YAxis tick={{ fontSize: 12, fill: '#475569' }} axisLine={false} tickLine={false} allowDecimals={false} />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                    <Bar dataKey="assessed" name="Assessed" fill="#0f2e4a" radius={[8, 8, 0, 0]} maxBarSize={28} />
                    <Bar dataKey="improved" name="Showing Improvement" fill="url(#improvedBarGrad)" radius={[8, 8, 0, 0]} maxBarSize={28} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <p className="text-sm text-slate-700 pt-3 border-t border-slate-100 leading-snug">
                {outcomesCaption}
              </p>
            </>
          ) : (
            <ChartEmptyNotice
              title="No assessment data yet"
              message="No assessment data yet. Upload it to see learning progress."
              actionLabel="Upload Assessment Data"
              onUploadClick={() => onNavigate('data')}
            />
          )}
        </article>
      </section>

      {/* Quick Actions Strip */}
      <section aria-label="Quick tasks" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            page: 'beneficiaries' as PageId,
            icon: Users,
            tone: 'bg-navy-100 text-navy-900',
            title: 'Review Beneficiaries',
            desc: `${dataset.beneficiaries.length} anonymous records · edit & sort`,
          },
          {
            page: 'activities' as PageId,
            icon: ClipboardList,
            tone: 'bg-teal-50 text-teal-700',
            title: 'Track Activities',
            desc: `${dataset.activities.length} activities · planned vs done`,
          },
          {
            page: 'attendance' as PageId,
            icon: CalendarCheck,
            tone: metrics.attentionMonths.length > 0 ? 'bg-coral-100 text-coral-700' : 'bg-sage-100 text-sage-700',
            title: 'Check Attendance',
            desc:
              metrics.attentionMonths.length > 0
                ? `${metrics.attentionMonths.length} period below ${ATTENDANCE_ATTENTION_THRESHOLD}%`
                : 'Monitor monthly & daily logs',
          },
          {
            page: 'data' as PageId,
            icon: Database,
            tone: 'bg-sage-100 text-sage-700',
            title: 'Upload or Export',
            desc: 'CSV/Excel import & undo history',
          },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.page}
              type="button"
              onClick={() => onNavigate(item.page)}
              className="group min-h-[76px] card-soft card-soft-hover p-4 text-left flex items-center gap-3.5 active:scale-[0.99]"
            >
              <span className={`inline-flex items-center justify-center w-11 h-11 rounded-2xl shrink-0 ${item.tone}`}>
                <Icon className="w-5 h-5" />
              </span>
              <span className="min-w-0">
                <span className="font-display block text-sm font-semibold text-navy-900 group-hover:text-teal-700 transition-colors">
                  {item.title}
                </span>
                <span className="block text-xs text-slate-600 mt-0.5 leading-snug">
                  {item.desc}
                </span>
              </span>
            </button>
          );
        })}
      </section>

      {/* Monthly Activity Completion Summary */}
      {metrics.monthlyActivities.length > 0 && (
        <section className="card-soft overflow-hidden">
          <div className="px-5 py-4 sm:px-6 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-lg font-semibold text-navy-900">
                Monthly Activity Completion
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                Calculated from the {dataset.activities.length} loaded activity records.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('activities')}
              className="inline-flex items-center gap-1.5 min-h-[38px] text-xs font-semibold text-teal-700 hover:text-teal-600 self-start sm:self-auto whitespace-nowrap"
            >
              View all activities
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Mobile Stacked Cards */}
          <div className="md:hidden divide-y divide-slate-100">
            {metrics.monthlyActivities.map((row) => {
              const pct = row.completionPercent;
              const barWidth = pct !== null ? Math.min(100, Math.max(0, pct)) : 0;
              return (
                <div key={row.month} className="p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-sm font-semibold text-navy-900">{row.month}</span>
                    <span
                      className={`font-mono tabular-nums text-xs font-semibold ${
                        pct !== null && pct >= 90
                          ? 'text-sage-700'
                          : pct !== null && pct >= 80
                            ? 'text-teal-700'
                            : 'text-coral-700'
                      }`}
                    >
                      {formatPercent(pct)}
                    </span>
                  </div>
                  <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        pct !== null && pct >= 90
                          ? 'bg-sage-600'
                          : pct !== null && pct >= 80
                            ? 'bg-teal-600'
                            : 'bg-coral-600'
                      }`}
                      style={{ width: `${barWidth}%` }}
                    />
                  </div>
                  <p className="text-xs text-slate-600 font-mono tabular-nums">
                    {row.activityCount} activities · {row.completed} / {row.planned} sessions
                  </p>
                </div>
              );
            })}
          </div>

          {/* Tablet / Desktop Table */}
          <div className="hidden md:block overflow-x-auto scroll-touch">
            <table className="w-full text-sm text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-100 text-xs font-semibold text-slate-600">
                  <th className="py-3.5 px-6">Month</th>
                  <th className="py-3.5 px-4 text-right">Activities</th>
                  <th className="py-3.5 px-4 text-right">Sessions Planned</th>
                  <th className="py-3.5 px-4 text-right">Sessions Completed</th>
                  <th className="py-3.5 px-6 text-right">Completion Rate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {metrics.monthlyActivities.map((row) => {
                  const pct = row.completionPercent;
                  const barWidth = pct !== null ? Math.min(100, Math.max(0, pct)) : 0;
                  return (
                    <tr key={row.month} className="hover:bg-teal-50/30 transition-colors">
                      <td className="py-3.5 px-6 font-medium text-navy-900">{row.month}</td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-700">
                        {row.activityCount}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-700">
                        {row.planned}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums font-medium text-navy-900">
                        {row.completed}
                      </td>
                      <td className="py-3.5 px-6">
                        <div className="flex items-center justify-end gap-3">
                          <div className="w-24 h-2.5 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                pct !== null && pct >= 90
                                  ? 'bg-sage-600'
                                  : pct !== null && pct >= 80
                                    ? 'bg-teal-600'
                                    : 'bg-coral-600'
                              }`}
                              style={{ width: `${barWidth}%` }}
                            />
                          </div>
                          <span
                            className={`font-mono tabular-nums text-xs font-semibold w-12 text-right ${
                              pct !== null && pct >= 90
                                ? 'text-sage-700'
                                : pct !== null && pct >= 80
                                  ? 'text-teal-700'
                                  : 'text-coral-700'
                            }`}
                          >
                            {formatPercent(pct)}
                          </span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot className="bg-slate-50/80 border-t border-slate-200/80 font-semibold text-navy-900">
                <tr>
                  <td className="py-3.5 px-6">Total</td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums">
                    {dataset.activities.length}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums">
                    {formatNumber(metrics.sessionsPlannedTotal)}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums">
                    {formatNumber(
                      dataset.activities.reduce(
                        (sum, item) => sum + (item.sessionsCompleted ?? 0),
                        0
                      )
                    )}
                  </td>
                  <td className="py-3.5 px-6 text-right font-mono tabular-nums text-teal-700">
                    {formatPercent(metrics.activityCompletionPercent)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </section>
      )}

      {/* Banner Photo Upload & Switcher Modal */}
      {photoPickerOpen && (
        <div
          className="no-print fixed inset-0 z-50 flex items-center justify-center bg-navy-950/60 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="photo-modal-title"
        >
          <div className="bg-white rounded-2xl border border-navy-900/10 shadow-2xl w-full max-w-lg overflow-hidden animate-card-in">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
              <div>
                <h3 id="photo-modal-title" className="font-display text-base font-bold text-navy-900">
                  Change Dashboard Photo
                </h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  Upload your own photo from phone or computer, or pick a built-in scene.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPhotoPickerOpen(false)}
                aria-label="Close photo selector"
                className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-navy-900"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-5">
              <div>
                <input
                  ref={photoInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/*"
                  onChange={handleCustomPhotoUpload}
                  className="sr-only"
                />
                <button
                  type="button"
                  disabled={isProcessingPhoto}
                  onClick={() => photoInputRef.current?.click()}
                  className="w-full min-h-[96px] rounded-2xl border-2 border-dashed border-teal-200 hover:border-teal-500 bg-teal-50/40 hover:bg-teal-50/70 px-4 py-5 flex flex-col items-center justify-center gap-1.5 transition-colors"
                >
                  <Camera className="w-6 h-6 text-teal-700" />
                  <span className="font-display text-sm font-semibold text-navy-900">
                    {isProcessingPhoto ? 'Preparing photo...' : 'Upload Your Own Photo'}
                  </span>
                  <span className="text-xs text-slate-600">
                    JPG, PNG, or WebP · Saved privately in your browser
                  </span>
                </button>
              </div>

              {photoError && (
                <div
                  role="alert"
                  className="bg-coral-50 border border-coral-200 rounded-xl px-3.5 py-2.5 text-xs text-coral-700"
                >
                  {photoError}
                </div>
              )}

              <div className="space-y-2.5">
                <p className="text-xs font-semibold text-slate-700">Or choose a built-in photo</p>
                <div className="grid grid-cols-2 gap-3">
                  {PRESET_HERO_PHOTOS.map((preset) => {
                    const selected = heroImgSrc === preset.src;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => handleSelectPresetPhoto(preset.src)}
                        className={`relative rounded-xl overflow-hidden border-2 text-left transition-all ${
                          selected
                            ? 'border-teal-600 ring-2 ring-teal-500/20'
                            : 'border-slate-200 hover:border-teal-400'
                        }`}
                      >
                        <img
                          src={preset.src}
                          alt={preset.alt}
                          className="w-full h-24 object-cover"
                        />
                        <div className="px-3 py-2 bg-white flex items-center justify-between gap-1">
                          <span className="text-xs font-medium text-navy-900 truncate">
                            {preset.label}
                          </span>
                          {selected && <Check className="w-3.5 h-3.5 text-teal-700 shrink-0" />}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-3">
                {isCustomPhoto ? (
                  <button
                    type="button"
                    onClick={handleResetPhoto}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-navy-900 underline underline-offset-2"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Reset to default photo
                  </button>
                ) : (
                  <span className="text-xs text-slate-500">
                    Anyone viewing can upload their own photo.
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setPhotoPickerOpen(false)}
                  className="min-h-[40px] px-4 py-2 text-xs font-semibold text-navy-900 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
