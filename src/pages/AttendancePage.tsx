import { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  ReferenceArea,
  Legend,
} from 'recharts';
import {
  AlertTriangle,
  CalendarCheck,
  Check,
  CheckCircle2,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { ConfirmModal } from '../components/ConfirmModal';
import { CountUpNumber } from '../components/CountUpNumber';
import { EmptyState } from '../components/EmptyState';
import { ATTENDANCE_ATTENTION_THRESHOLD } from '../data/sampleData';
import type { AttendanceRecord, PageId, ProgrammeMetrics } from '../types/programme';
import {
  formatNumber,
  formatPercent,
  rollupDailyAttendanceToMonthly,
} from '../utils/analytics';

interface AttendancePageProps {
  metrics: ProgrammeMetrics;
  attendanceRecords: AttendanceRecord[];
  onNavigate: (page: PageId) => void;
  onUpdateAttendance: (next: AttendanceRecord[], summary: string) => void;
}

interface DraftAttendance {
  month: string;
  attendanceRecords: string;
  presentCount: string;
  absentCount: string;
  attendancePercent: string;
}

const EMPTY_ATTENDANCE_DRAFT: DraftAttendance = {
  month: '',
  attendanceRecords: '',
  presentCount: '',
  absentCount: '',
  attendancePercent: '',
};

function validateAttendanceDraft(draft: DraftAttendance): {
  record: AttendanceRecord | null;
  error: string | null;
} {
  const month = draft.month.trim();
  if (!month) return { record: null, error: 'Month or date label is required.' };

  const parseNum = (raw: string, label: string) => {
    const t = raw.trim();
    if (!t) return { ok: true, value: null as number | null };
    const n = Number(t);
    if (!Number.isFinite(n)) return { ok: false, value: null, err: `${label} must be a number.` };
    if (n < 0) return { ok: false, value: null, err: `${label} cannot be negative.` };
    return { ok: true, value: n };
  };

  const total = parseNum(draft.attendanceRecords, 'Attendance records');
  if (!total.ok) return { record: null, error: total.err ?? 'Invalid attendance records.' };
  const present = parseNum(draft.presentCount, 'Present count');
  if (!present.ok) return { record: null, error: present.err ?? 'Invalid present count.' };
  const absent = parseNum(draft.absentCount, 'Absent count');
  if (!absent.ok) return { record: null, error: absent.err ?? 'Invalid absent count.' };
  const pct = parseNum(draft.attendancePercent, 'Attendance %');
  if (!pct.ok) return { record: null, error: pct.err ?? 'Invalid attendance %.' };
  if (pct.value !== null && (pct.value < 0 || pct.value > 100)) {
    return { record: null, error: 'Attendance % must be between 0 and 100.' };
  }

  return {
    record: {
      month,
      attendanceRecords: total.value,
      presentCount: present.value,
      absentCount: absent.value,
      attendancePercent: pct.value,
    },
    error: null,
  };
}

export function AttendancePage({
  metrics,
  attendanceRecords,
  onNavigate,
  onUpdateAttendance,
}: AttendancePageProps) {
  const [threshold, setThreshold] = useState<number>(ATTENDANCE_ATTENTION_THRESHOLD);
  const [viewMode, setViewMode] = useState<'monthly' | 'daily'>('monthly');
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [editDraft, setEditDraft] = useState<DraftAttendance>(EMPTY_ATTENDANCE_DRAFT);
  const [addingOpen, setAddingOpen] = useState(false);
  const [addDraft, setAddDraft] = useState<DraftAttendance>(EMPTY_ATTENDANCE_DRAFT);
  const [formError, setFormError] = useState<string | null>(null);
  const [deleteTargetIndex, setDeleteTargetIndex] = useState<number | null>(null);

  const hasCountBreakdown = metrics.attendanceSource === 'attendance';
  const showRollupToggle = metrics.hasDailyAttendanceRows && hasCountBreakdown;

  const displayedSeries = useMemo(() => {
    if (showRollupToggle && viewMode === 'monthly') {
      return rollupDailyAttendanceToMonthly(attendanceRecords).map((r) => ({
        month: r.month,
        attendanceRecords: r.attendanceRecords,
        presentCount: r.presentCount,
        absentCount: r.absentCount,
        attendancePercent: r.attendancePercent,
        originalIndex: -1,
      }));
    }
    return metrics.attendanceSeries.map((r) => {
      const idx = hasCountBreakdown
        ? attendanceRecords.findIndex(
            (rec) =>
              rec.month === r.month &&
              rec.attendanceRecords === r.attendanceRecords &&
              rec.presentCount === r.presentCount &&
              rec.attendancePercent === r.attendancePercent
          )
        : -1;
      return {
        month: r.month,
        attendanceRecords: r.attendanceRecords,
        presentCount: r.presentCount,
        absentCount: r.absentCount,
        attendancePercent: r.attendancePercent,
        originalIndex: idx,
      };
    });
  }, [showRollupToggle, viewMode, attendanceRecords, metrics.attendanceSeries, hasCountBreakdown]);

  const attendanceRows = useMemo(
    () => displayedSeries.filter((row) => row.attendancePercent !== null),
    [displayedSeries]
  );

  const attentionMonths = useMemo(
    () => attendanceRows.filter((row) => (row.attendancePercent ?? 100) < threshold),
    [attendanceRows, threshold]
  );

  const canEditRows = hasCountBreakdown && (!showRollupToggle || viewMode === 'daily');

  const handleStartEdit = (originalIndex: number) => {
    if (originalIndex < 0) return;
    const row = attendanceRecords[originalIndex];
    setAddingOpen(false);
    setFormError(null);
    setEditingIndex(originalIndex);
    setEditDraft({
      month: row.month,
      attendanceRecords: row.attendanceRecords !== null ? String(row.attendanceRecords) : '',
      presentCount: row.presentCount !== null ? String(row.presentCount) : '',
      absentCount: row.absentCount !== null ? String(row.absentCount) : '',
      attendancePercent: row.attendancePercent !== null ? String(row.attendancePercent) : '',
    });
  };

  const handleSaveEdit = () => {
    if (editingIndex === null) return;
    const { record, error } = validateAttendanceDraft(editDraft);
    if (error || !record) {
      setFormError(error ?? 'Invalid values.');
      return;
    }
    const next = attendanceRecords.map((item, idx) => (idx === editingIndex ? record : item));
    onUpdateAttendance(next, `Edited attendance row ${record.month}`);
    setEditingIndex(null);
    setFormError(null);
  };

  const handleSaveNew = () => {
    const { record, error } = validateAttendanceDraft(addDraft);
    if (error || !record) {
      setFormError(error ?? 'Invalid values.');
      return;
    }
    onUpdateAttendance([...attendanceRecords, record], `Added attendance row ${record.month}`);
    setAddDraft(EMPTY_ATTENDANCE_DRAFT);
    setAddingOpen(false);
    setFormError(null);
  };

  const handleConfirmDelete = () => {
    if (deleteTargetIndex === null) return;
    const target = attendanceRecords[deleteTargetIndex];
    const next = attendanceRecords.filter((_, idx) => idx !== deleteTargetIndex);
    onUpdateAttendance(next, `Deleted attendance row ${target?.month ?? ''}`);
    if (editingIndex === deleteTargetIndex) setEditingIndex(null);
    setDeleteTargetIndex(null);
  };

  const computeDraftPercent = (draft: DraftAttendance): string => {
    const present = Number(draft.presentCount);
    const total = Number(draft.attendanceRecords);
    const absent = Number(draft.absentCount);
    if (Number.isFinite(present) && Number.isFinite(total) && total > 0 && draft.presentCount !== '' && draft.attendanceRecords !== '') {
      return ((present / total) * 100).toFixed(1);
    }
    if (Number.isFinite(present) && Number.isFinite(absent) && present + absent > 0 && draft.presentCount !== '' && draft.absentCount !== '') {
      return ((present / (present + absent)) * 100).toFixed(1);
    }
    return draft.attendancePercent;
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <section className="pb-5 border-b border-navy-900/10 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-navy-900">
            Attendance Monitoring
          </h2>
          <p className="text-sm text-slate-600 mt-1.5 max-w-2xl leading-relaxed">
            {hasCountBreakdown
              ? 'Track attendance counts and percentages over time. Months below the target line are highlighted in warm coral so they are easy to spot.'
              : 'Showing monthly attendance percentages. Months below the target line are highlighted in warm coral.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 self-start sm:self-auto shrink-0">
          {attendanceRows.length > 0 && (
            <div className="flex items-center gap-2 text-xs text-slate-700">
              <label htmlFor="attention-threshold" className="font-medium whitespace-nowrap">
                Target line
              </label>
              <select
                id="attention-threshold"
                value={threshold}
                onChange={(e) => setThreshold(Number(e.target.value))}
                className="min-h-[40px] py-1.5 px-3 text-sm border border-slate-200 rounded-xl bg-white text-navy-900 font-mono tabular-nums"
              >
                <option value={70}>70%</option>
                <option value={75}>75%</option>
                <option value={80}>80%</option>
                <option value={85}>85%</option>
                <option value={90}>90%</option>
              </select>
            </div>
          )}
          <button
            type="button"
            onClick={() => {
              setEditingIndex(null);
              setFormError(null);
              setAddingOpen((v) => !v);
            }}
            className="inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 active:scale-[0.98] rounded-xl shadow-[0_3px_10px_rgba(13,148,136,0.2)] transition-all whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Add Row
          </button>
        </div>
      </section>

      {formError && (
        <div role="alert" className="bg-red-50 border border-red-200 rounded-lg px-4 py-3 text-xs text-red-900 flex items-center justify-between gap-2">
          <span>{formError}</span>
          <button type="button" onClick={() => setFormError(null)} aria-label="Dismiss error">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {addingOpen && (
        <section className="bg-white border border-teal-300 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-navy-900">Add Attendance Record</h3>
            <button
              type="button"
              onClick={() => setAddDraft({ ...addDraft, attendancePercent: computeDraftPercent(addDraft) })}
              className="text-xs font-medium text-teal-700 hover:text-teal-600 underline underline-offset-2"
            >
              Calculate % from counts
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
            <label className="space-y-1">
              <span className="font-medium text-slate-700">Month or Date *</span>
              <input
                type="text"
                placeholder="e.g. July or 2025-07-02"
                value={addDraft.month}
                onChange={(e) => setAddDraft({ ...addDraft, month: e.target.value })}
                className="w-full py-2 px-2.5 border border-slate-300 rounded-md text-slate-800"
              />
            </label>
            <label className="space-y-1">
              <span className="font-medium text-slate-700">Total Records</span>
              <input
                type="number"
                min="0"
                step="any"
                placeholder="Optional"
                value={addDraft.attendanceRecords}
                onChange={(e) => setAddDraft({ ...addDraft, attendanceRecords: e.target.value })}
                className="w-full py-2 px-2.5 border border-slate-300 rounded-md text-slate-800 font-mono tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="font-medium text-slate-700">Present Count</span>
              <input
                type="number"
                min="0"
                step="any"
                placeholder="Optional"
                value={addDraft.presentCount}
                onChange={(e) => setAddDraft({ ...addDraft, presentCount: e.target.value })}
                className="w-full py-2 px-2.5 border border-slate-300 rounded-md text-slate-800 font-mono tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="font-medium text-slate-700">Absent Count</span>
              <input
                type="number"
                min="0"
                step="any"
                placeholder="Optional"
                value={addDraft.absentCount}
                onChange={(e) => setAddDraft({ ...addDraft, absentCount: e.target.value })}
                className="w-full py-2 px-2.5 border border-slate-300 rounded-md text-slate-800 font-mono tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="font-medium text-slate-700">Attendance % (0–100)</span>
              <input
                type="number"
                min="0"
                max="100"
                step="any"
                placeholder="Optional"
                value={addDraft.attendancePercent}
                onChange={(e) => setAddDraft({ ...addDraft, attendancePercent: e.target.value })}
                className="w-full py-2 px-2.5 border border-slate-300 rounded-md text-slate-800 font-mono tabular-nums"
              />
            </label>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleSaveNew}
              className="px-4 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-md"
            >
              Save Row
            </button>
            <button
              type="button"
              onClick={() => {
                setAddingOpen(false);
                setAddDraft(EMPTY_ATTENDANCE_DRAFT);
                setFormError(null);
              }}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md"
            >
              Cancel
            </button>
          </div>
        </section>
      )}

      {metrics.attendanceSeries.length === 0 ? (
        <EmptyState
          icon={CalendarCheck}
          title="No attendance monitoring records loaded"
          description="Upload an Attendance Monitoring CSV containing month (or daily dates), attendance_records, present_count, absent_count, and attendance_percentage — or click Add Row above."
          actionLabel="Upload Attendance Data"
          onAction={() => onNavigate('data')}
          secondaryLabel="Return to Dashboard"
          onSecondaryAction={() => onNavigate('dashboard')}
        />
      ) : (
        <>
          {/* Daily vs Monthly Segmented Toggle when day-level rows exist */}
          {showRollupToggle && (
            <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-lg px-4 py-3">
              <p className="text-xs text-slate-700">
                Daily attendance rows detected. Switch between weighted monthly totals and individual daily entries.
              </p>
              <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => setViewMode('monthly')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    viewMode === 'monthly'
                      ? 'bg-white text-navy-900 shadow-xs'
                      : 'text-slate-600 hover:text-navy-900'
                  }`}
                >
                  Monthly Rollup
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('daily')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    viewMode === 'daily'
                      ? 'bg-white text-navy-900 shadow-xs'
                      : 'text-slate-600 hover:text-navy-900'
                  }`}
                >
                  Daily Rows ({attendanceRecords.length})
                </button>
              </div>
            </div>
          )}

          {/* Attendance Summary Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
            <div className="card-soft card-soft-hover p-4 sm:p-5 animate-card-in">
              <p className="text-xs font-medium text-slate-600">Average Attendance</p>
              <p className="mt-2 font-display text-3xl sm:text-4xl font-bold text-teal-700 tabular-nums leading-none">
                <CountUpNumber value={metrics.averageAttendance} decimals={1} suffix="%" />
              </p>
              <p className="text-xs text-slate-500 mt-2">
                {metrics.averageAttendanceMethod === 'weighted'
                  ? 'Weighted across records'
                  : `Across ${metrics.attendanceMonthsCount} period${metrics.attendanceMonthsCount === 1 ? '' : 's'}`}
              </p>
            </div>
            <div className="card-soft card-soft-hover p-4 sm:p-5 animate-card-in" style={{ animationDelay: '40ms' }}>
              <p className="text-xs font-medium text-slate-600">Highest Attendance</p>
              <p className="mt-2 font-display text-3xl sm:text-4xl font-bold text-sage-700 tabular-nums leading-none">
                <CountUpNumber value={metrics.highestAttendanceMonth?.attendancePercent ?? null} decimals={1} suffix="%" />
              </p>
              <p className="text-xs text-slate-600 mt-2 font-medium">
                {metrics.highestAttendanceMonth?.month ?? '—'}
              </p>
            </div>
            <div className="card-soft card-soft-hover p-4 sm:p-5 animate-card-in" style={{ animationDelay: '80ms' }}>
              <p className="text-xs font-medium text-slate-600">Lowest Attendance</p>
              <p
                className={`mt-2 font-display text-3xl sm:text-4xl font-bold tabular-nums leading-none ${
                  (metrics.lowestAttendanceMonth?.attendancePercent ?? 100) < threshold
                    ? 'text-coral-700'
                    : 'text-amber-700'
                }`}
              >
                <CountUpNumber value={metrics.lowestAttendanceMonth?.attendancePercent ?? null} decimals={1} suffix="%" />
              </p>
              <p className="text-xs text-slate-600 mt-2 font-medium">
                {metrics.lowestAttendanceMonth?.month ?? '—'}
              </p>
            </div>
            <div className="card-soft card-soft-hover p-4 sm:p-5 animate-card-in" style={{ animationDelay: '120ms' }}>
              <p className="text-xs font-medium text-slate-600">Below {threshold}% Target</p>
              <p
                className={`mt-2 font-display text-3xl sm:text-4xl font-bold tabular-nums leading-none ${
                  attentionMonths.length > 0 ? 'text-coral-700' : 'text-sage-700'
                }`}
              >
                <CountUpNumber value={attentionMonths.length} />
              </p>
              <p className="text-xs text-slate-500 mt-2">
                {attentionMonths.length > 0 ? 'Periods to review' : 'All periods on track'}
              </p>
            </div>
          </div>

          {hasCountBreakdown && (
            <div className="grid grid-cols-3 gap-3 sm:gap-4">
              <div className="card-soft p-3.5 sm:p-5">
                <p className="text-xs font-medium text-slate-600">Total Records</p>
                <p className="mt-1 font-display text-xl sm:text-2xl font-bold text-navy-900 tabular-nums">
                  <CountUpNumber value={metrics.totalAttendanceRecords} />
                </p>
              </div>
              <div className="card-soft p-3.5 sm:p-5">
                <p className="text-xs font-medium text-slate-600">Present</p>
                <p className="mt-1 font-display text-xl sm:text-2xl font-bold text-sage-700 tabular-nums">
                  <CountUpNumber value={metrics.totalPresentCount} />
                </p>
              </div>
              <div className="card-soft p-3.5 sm:p-5">
                <p className="text-xs font-medium text-slate-600">Absent</p>
                <p className="mt-1 font-display text-xl sm:text-2xl font-bold text-coral-700 tabular-nums">
                  <CountUpNumber value={metrics.totalAbsentCount} />
                </p>
              </div>
            </div>
          )}

          {/* Warm Plain-English Note When Periods Fall Below Threshold */}
          {attentionMonths.length > 0 ? (
            <div
              role="note"
              className="bg-coral-50 border border-coral-200 rounded-2xl p-4 sm:p-5 flex items-start gap-3"
            >
              <span className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-coral-100 text-coral-700 shrink-0">
                <AlertTriangle className="w-5 h-5" aria-hidden="true" />
              </span>
              <div className="space-y-1">
                <p className="font-display text-sm font-semibold text-navy-900">
                  {attentionMonths.length} {attentionMonths.length === 1 ? 'period' : 'periods'} fell below our {threshold}% attendance target
                </p>
                <p className="text-sm text-slate-700 leading-relaxed">
                  Highlighted in warm coral:{' '}
                  <strong className="font-semibold text-coral-700">
                    {attentionMonths.map((m) => `${m.month} (${formatPercent(m.attendancePercent)})`).join(', ')}
                  </strong>
                  . This signals lower participation than planned and may be worth checking for scheduling, travel, or seasonal barriers.
                </p>
              </div>
            </div>
          ) : (
            attendanceRows.length > 0 && (
              <div className="bg-sage-50 border border-sage-100 rounded-2xl p-4 sm:p-5 flex items-center gap-3">
                <span className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-sage-100 text-sage-700 shrink-0">
                  <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
                </span>
                <p className="text-sm text-sage-700 font-medium">
                  Every recorded period met or exceeded our {threshold}% attendance target.
                </p>
              </div>
            )
          )}

          {/* Trend Chart */}
          <section className="card-soft p-5 sm:p-6 space-y-4">
            <div>
              <h3 className="font-display text-lg font-semibold text-navy-900">
                {showRollupToggle && viewMode === 'monthly'
                  ? 'Monthly Attendance Trend (Rolled Up)'
                  : 'Attendance Trend'}
              </h3>
              <p className="text-xs text-slate-600 mt-1">
                The shaded coral zone marks participation below our {threshold}% target line.
              </p>
            </div>
            <div className="h-56 sm:h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={attendanceRows} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <ReferenceArea y1={0} y2={threshold} fill="#fdebe7" fillOpacity={0.5} />
                  <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#475569' }} axisLine={{ stroke: '#cbd5e1' }} tickLine={false} />
                  <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 12, fill: '#475569' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#ffffff',
                      border: '1px solid rgba(15,46,74,0.1)',
                      borderRadius: '12px',
                      fontSize: '12px',
                      color: '#0f2e4a',
                      boxShadow: '0 10px 24px rgba(15,46,74,0.12)',
                    }}
                    formatter={(val) => [`${Number(val).toFixed(1)}%`, 'Attendance']}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                  <ReferenceLine
                    y={threshold}
                    stroke="#d9553b"
                    strokeWidth={1.75}
                    strokeDasharray="5 4"
                    label={{ value: `${threshold}% target`, position: 'insideTopRight', fontSize: 11, fill: '#b8422b' }}
                  />
                  <Line
                    type="monotone"
                    dataKey="attendancePercent"
                    name="Attendance %"
                    stroke="#0d9488"
                    strokeWidth={2.5}
                    dot={(props) => {
                      const { cx, cy, payload, index } = props;
                      if (typeof cx !== 'number' || typeof cy !== 'number') return <g key={`empty-${index}`} />;
                      const val = payload?.attendancePercent;
                      const below = typeof val === 'number' && val < threshold;
                      return (
                        <circle
                          key={`dot-${index}`}
                          cx={cx}
                          cy={cy}
                          r={below ? 6.5 : 5}
                          fill={below ? '#d9553b' : '#0d9488'}
                          stroke="#ffffff"
                          strokeWidth={2}
                        />
                      );
                    }}
                    activeDot={{ r: 8 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
            <p className="text-sm text-slate-700 pt-3 border-t border-slate-100 leading-snug">
              {attendanceRows.length >= 2
                ? `Attendance moved from ${formatPercent(attendanceRows[0].attendancePercent)} in ${attendanceRows[0].month} to ${formatPercent(
                    attendanceRows[attendanceRows.length - 1].attendancePercent
                  )} in ${attendanceRows[attendanceRows.length - 1].month}.`
                : attendanceRows.length === 1
                  ? `Showing ${attendanceRows[0].month} attendance at ${formatPercent(attendanceRows[0].attendancePercent)}.`
                  : 'Add at least one period with an attendance percentage to display the trend.'}
            </p>
          </section>

          {/* Breakdown List / Table */}
          <section className="card-soft overflow-hidden">
            <div className="px-4 sm:px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-semibold text-navy-900">
                {showRollupToggle && viewMode === 'monthly'
                  ? 'Monthly Rollup Breakdown'
                  : 'Attendance Breakdown'}
              </h3>
              {showRollupToggle && viewMode === 'monthly' && (
                <span className="text-xs text-slate-500">
                  Switch to &ldquo;Daily Rows&rdquo; to edit individual entries.
                </span>
              )}
            </div>

            {/* Mobile Stacked Card View */}
            <div className="md:hidden divide-y divide-slate-100">
              {displayedSeries.map((row, rowIdx) => {
                const isEditing =
                  canEditRows &&
                  row.originalIndex >= 0 &&
                  editingIndex === row.originalIndex;
                if (isEditing) {
                  return (
                    <div key={`m-edit-${row.originalIndex}`} className="p-4 bg-teal-50/40 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold text-navy-900">Editing {row.month}</p>
                        <button
                          type="button"
                          onClick={() =>
                            setEditDraft({
                              ...editDraft,
                              attendancePercent: computeDraftPercent(editDraft),
                            })
                          }
                          className="text-xs font-medium text-teal-700 underline"
                        >
                          Calculate %
                        </button>
                      </div>
                      <div className="grid grid-cols-2 gap-2.5 text-xs">
                        <label className="space-y-1 col-span-2">
                          <span className="font-medium text-slate-600">Period / Date</span>
                          <input
                            type="text"
                            value={editDraft.month}
                            onChange={(e) => setEditDraft({ ...editDraft, month: e.target.value })}
                            className="w-full py-2 px-2.5 border border-slate-300 rounded-md bg-white"
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="font-medium text-slate-600">Total Records</span>
                          <input
                            type="number"
                            min="0"
                            step="any"
                            value={editDraft.attendanceRecords}
                            onChange={(e) => setEditDraft({ ...editDraft, attendanceRecords: e.target.value })}
                            className="w-full py-2 px-2.5 border border-slate-300 rounded-md bg-white font-mono"
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="font-medium text-slate-600">Attendance %</span>
                          <input
                            type="number"
                            min="0"
                            max="100"
                            step="any"
                            value={editDraft.attendancePercent}
                            onChange={(e) => setEditDraft({ ...editDraft, attendancePercent: e.target.value })}
                            className="w-full py-2 px-2.5 border border-slate-300 rounded-md bg-white font-mono"
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="font-medium text-slate-600">Present</span>
                          <input
                            type="number"
                            min="0"
                            step="any"
                            value={editDraft.presentCount}
                            onChange={(e) => setEditDraft({ ...editDraft, presentCount: e.target.value })}
                            className="w-full py-2 px-2.5 border border-slate-300 rounded-md bg-white font-mono"
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="font-medium text-slate-600">Absent</span>
                          <input
                            type="number"
                            min="0"
                            step="any"
                            value={editDraft.absentCount}
                            onChange={(e) => setEditDraft({ ...editDraft, absentCount: e.target.value })}
                            className="w-full py-2 px-2.5 border border-slate-300 rounded-md bg-white font-mono"
                          />
                        </label>
                      </div>
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={handleSaveEdit}
                          className="inline-flex items-center justify-center gap-1.5 flex-1 min-h-[40px] px-3 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-md"
                        >
                          <Check className="w-4 h-4" />
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingIndex(null);
                            setFormError(null);
                          }}
                          className="inline-flex items-center justify-center gap-1.5 flex-1 min-h-[40px] px-3 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md"
                        >
                          <X className="w-4 h-4" />
                          Cancel
                        </button>
                      </div>
                    </div>
                  );
                }

                const value = row.attendancePercent;
                const diff = value !== null ? value - threshold : null;
                const needsAttention = value !== null && value < threshold;

                return (
                  <article
                    key={`m-${row.month}-${rowIdx}`}
                    className={`p-4 space-y-2.5 ${needsAttention ? 'bg-coral-50/60' : ''}`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-display font-semibold text-navy-900 text-sm">{row.month}</span>
                          <span
                            className={`font-mono tabular-nums text-sm font-bold ${
                              needsAttention ? 'text-coral-700' : 'text-teal-700'
                            }`}
                          >
                            {formatPercent(value)}
                          </span>
                        </div>
                        <div className="mt-1">
                          {value === null ? (
                            <span className="text-xs text-slate-500">Missing %</span>
                          ) : needsAttention ? (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-coral-700">
                              <AlertTriangle className="w-3.5 h-3.5" />
                              Below target ({diff !== null ? `${diff.toFixed(1)}%` : '—'} vs {threshold}%)
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-sage-700">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Meets target ({diff !== null ? `+${diff.toFixed(1)}%` : '—'})
                            </span>
                          )}
                        </div>
                      </div>
                      {canEditRows && row.originalIndex >= 0 && (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleStartEdit(row.originalIndex)}
                            aria-label={`Edit ${row.month}`}
                            className="inline-flex items-center justify-center w-10 h-10 rounded-lg text-slate-500 hover:text-teal-700 hover:bg-teal-50 transition-colors"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTargetIndex(row.originalIndex)}
                            aria-label={`Delete ${row.month}`}
                            className="inline-flex items-center justify-center w-10 h-10 rounded-lg text-slate-500 hover:text-red-700 hover:bg-red-50 transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>
                    {hasCountBreakdown && (
                      <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100 text-xs">
                        <div>
                          <span className="block text-[11px] text-slate-500">Records</span>
                          <span className="font-mono tabular-nums font-medium text-navy-900">
                            {formatNumber(row.attendanceRecords)}
                          </span>
                        </div>
                        <div>
                          <span className="block text-[11px] text-slate-500">Present</span>
                          <span className="font-mono tabular-nums font-medium text-emerald-700">
                            {formatNumber(row.presentCount)}
                          </span>
                        </div>
                        <div>
                          <span className="block text-[11px] text-slate-500">Absent</span>
                          <span className="font-mono tabular-nums font-medium text-amber-700">
                            {formatNumber(row.absentCount)}
                          </span>
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>

            {/* Tablet & Desktop Table */}
            <div className="hidden md:block overflow-x-auto scroll-touch">
              <table className="w-full text-sm text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-6">Period</th>
                    {hasCountBreakdown && (
                      <>
                        <th className="py-3 px-4 text-right">Attendance Records</th>
                        <th className="py-3 px-4 text-right">Present Count</th>
                        <th className="py-3 px-4 text-right">Absent Count</th>
                      </>
                    )}
                    <th className="py-3 px-4 text-right">Attendance %</th>
                    <th className="py-3 px-4 text-right">vs Threshold</th>
                    <th className="py-3 px-4">Monitoring Status</th>
                    {canEditRows && (
                      <th className="py-3 px-4 text-right whitespace-nowrap">Actions</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {displayedSeries.map((row, rowIdx) => {
                    const isEditing =
                      canEditRows &&
                      row.originalIndex >= 0 &&
                      editingIndex === row.originalIndex;
                    if (isEditing) {
                      return (
                        <tr key={`edit-${row.originalIndex}`} className="bg-teal-50/40">
                          <td className="py-2 px-4">
                            <input
                              type="text"
                              aria-label="Month or date"
                              value={editDraft.month}
                              onChange={(e) => setEditDraft({ ...editDraft, month: e.target.value })}
                              className="w-28 py-1 px-2 text-xs border border-slate-300 rounded bg-white"
                            />
                          </td>
                          <td className="py-2 px-3 text-right">
                            <input
                              type="number"
                              min="0"
                              step="any"
                              aria-label="Attendance records"
                              value={editDraft.attendanceRecords}
                              onChange={(e) => setEditDraft({ ...editDraft, attendanceRecords: e.target.value })}
                              className="w-20 py-1 px-1.5 text-xs text-right font-mono border border-slate-300 rounded bg-white"
                            />
                          </td>
                          <td className="py-2 px-3 text-right">
                            <input
                              type="number"
                              min="0"
                              step="any"
                              aria-label="Present count"
                              value={editDraft.presentCount}
                              onChange={(e) => setEditDraft({ ...editDraft, presentCount: e.target.value })}
                              className="w-20 py-1 px-1.5 text-xs text-right font-mono border border-slate-300 rounded bg-white"
                            />
                          </td>
                          <td className="py-2 px-3 text-right">
                            <input
                              type="number"
                              min="0"
                              step="any"
                              aria-label="Absent count"
                              value={editDraft.absentCount}
                              onChange={(e) => setEditDraft({ ...editDraft, absentCount: e.target.value })}
                              className="w-20 py-1 px-1.5 text-xs text-right font-mono border border-slate-300 rounded bg-white"
                            />
                          </td>
                          <td className="py-2 px-3 text-right">
                            <input
                              type="number"
                              min="0"
                              max="100"
                              step="any"
                              aria-label="Attendance percent"
                              value={editDraft.attendancePercent}
                              onChange={(e) => setEditDraft({ ...editDraft, attendancePercent: e.target.value })}
                              className="w-20 py-1 px-1.5 text-xs text-right font-mono border border-slate-300 rounded bg-white"
                            />
                          </td>
                          <td className="py-2 px-3 text-right text-xs text-slate-400">Auto</td>
                          <td className="py-2 px-3 text-xs text-slate-400">
                            <button
                              type="button"
                              onClick={() =>
                                setEditDraft({
                                  ...editDraft,
                                  attendancePercent: computeDraftPercent(editDraft),
                                })
                              }
                              className="text-teal-700 underline"
                            >
                              Calc %
                            </button>
                          </td>
                          <td className="py-2 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={handleSaveEdit}
                                aria-label="Save attendance changes"
                                className="inline-flex items-center justify-center w-7 h-7 rounded bg-teal-600 text-white hover:bg-teal-700"
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingIndex(null);
                                  setFormError(null);
                                }}
                                aria-label="Cancel editing"
                                className="inline-flex items-center justify-center w-7 h-7 rounded border border-slate-300 bg-white text-slate-600 hover:bg-slate-100"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    }

                    const value = row.attendancePercent;
                    const diff = value !== null ? value - threshold : null;
                    const needsAttention = value !== null && value < threshold;
                    return (
                      <tr
                        key={`${row.month}-${rowIdx}`}
                        className={`transition-colors ${
                          needsAttention ? 'bg-coral-50/55 hover:bg-coral-50' : 'hover:bg-teal-50/30'
                        }`}
                      >
                        <td className="py-3.5 px-6 font-medium text-navy-900 whitespace-nowrap">
                          {row.month}
                        </td>
                        {hasCountBreakdown && (
                          <>
                            <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-700">
                              {formatNumber(row.attendanceRecords)}
                            </td>
                            <td className="py-3.5 px-4 text-right font-mono tabular-nums text-sage-700">
                              {formatNumber(row.presentCount)}
                            </td>
                            <td className="py-3.5 px-4 text-right font-mono tabular-nums text-coral-700">
                              {formatNumber(row.absentCount)}
                            </td>
                          </>
                        )}
                        <td
                          className={`py-3.5 px-4 text-right font-mono tabular-nums font-semibold ${
                            needsAttention ? 'text-coral-700' : 'text-navy-900'
                          }`}
                        >
                          {formatPercent(value)}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-700">
                          {diff === null
                            ? '—'
                            : diff >= 0
                              ? `+${diff.toFixed(1)}%`
                              : `${diff.toFixed(1)}%`}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          {value === null ? (
                            <span className="text-xs text-slate-500">Missing %</span>
                          ) : needsAttention ? (
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-coral-700">
                              <AlertTriangle className="w-3.5 h-3.5" />
                              Below target
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-sage-700">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Meets target
                            </span>
                          )}
                        </td>
                        {canEditRows && (
                          <td className="py-3.5 px-4 text-right whitespace-nowrap">
                            {row.originalIndex >= 0 && (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleStartEdit(row.originalIndex)}
                                  aria-label={`Edit ${row.month}`}
                                  className="inline-flex items-center justify-center w-7 h-7 rounded text-slate-500 hover:text-teal-700 hover:bg-teal-50 transition-colors"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeleteTargetIndex(row.originalIndex)}
                                  aria-label={`Delete ${row.month}`}
                                  className="inline-flex items-center justify-center w-7 h-7 rounded text-slate-500 hover:text-red-700 hover:bg-red-50 transition-colors"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      <ConfirmModal
        open={deleteTargetIndex !== null}
        title="Delete attendance row?"
        description={
          deleteTargetIndex !== null && attendanceRecords[deleteTargetIndex]
            ? `Remove attendance record for "${attendanceRecords[deleteTargetIndex].month}"? You can undo this later in Import & Edit History.`
            : ''
        }
        confirmLabel="Delete Row"
        cancelLabel="Cancel"
        destructive
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTargetIndex(null)}
      />
    </div>
  );
}
