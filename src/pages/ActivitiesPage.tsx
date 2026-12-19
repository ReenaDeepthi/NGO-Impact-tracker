import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  ClipboardList,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { ConfirmModal } from '../components/ConfirmModal';
import { CountUpNumber } from '../components/CountUpNumber';
import { EmptyState } from '../components/EmptyState';
import type { ActivityRecord, PageId } from '../types/programme';
import {
  computeCompletionPercent,
  formatNumber,
  formatPercent,
  getMonthRank,
} from '../utils/analytics';

interface ActivitiesPageProps {
  activities: ActivityRecord[];
  onNavigate: (page: PageId) => void;
  onUpdateActivities: (next: ActivityRecord[], summary: string) => void;
}

type SortKey =
  | 'activityId'
  | 'month'
  | 'activityName'
  | 'sessionsPlanned'
  | 'sessionsCompleted'
  | 'completionPercent';

type SortDirection = 'asc' | 'desc';

interface DraftActivity {
  activityId: string;
  month: string;
  activityName: string;
  sessionsPlanned: string;
  sessionsCompleted: string;
}

const EMPTY_ACTIVITY_DRAFT: DraftActivity = {
  activityId: '',
  month: '',
  activityName: '',
  sessionsPlanned: '',
  sessionsCompleted: '',
};

function validateActivityDraft(draft: DraftActivity): {
  record: ActivityRecord | null;
  error: string | null;
} {
  const id = draft.activityId.trim();
  const month = draft.month.trim();
  const name = draft.activityName.trim();
  if (!id) return { record: null, error: 'Activity ID is required.' };
  if (!month) return { record: null, error: 'Month is required.' };
  if (!name) return { record: null, error: 'Activity name is required.' };

  const parseCount = (raw: string, label: string) => {
    const t = raw.trim();
    if (!t) return { ok: true, value: null as number | null };
    const n = Number(t);
    if (!Number.isFinite(n)) return { ok: false, value: null, err: `${label} must be a number.` };
    if (n < 0) return { ok: false, value: null, err: `${label} cannot be negative.` };
    return { ok: true, value: n };
  };

  const planned = parseCount(draft.sessionsPlanned, 'Sessions planned');
  if (!planned.ok) return { record: null, error: planned.err ?? 'Invalid planned sessions.' };
  const completed = parseCount(draft.sessionsCompleted, 'Sessions completed');
  if (!completed.ok) return { record: null, error: completed.err ?? 'Invalid completed sessions.' };

  return {
    record: {
      activityId: id,
      month,
      activityName: name,
      sessionsPlanned: planned.value,
      sessionsCompleted: completed.value,
    },
    error: null,
  };
}

export function ActivitiesPage({
  activities,
  onNavigate,
  onUpdateActivities,
}: ActivitiesPageProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [monthFilter, setMonthFilter] = useState<string>('all');
  const [sortKey, setSortKey] = useState<SortKey>('activityId');
  const [sortDir, setSortDir] = useState<SortDirection>('asc');
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [editDraft, setEditDraft] = useState<DraftActivity>(EMPTY_ACTIVITY_DRAFT);
  const [addingOpen, setAddingOpen] = useState(false);
  const [addDraft, setAddDraft] = useState<DraftActivity>(EMPTY_ACTIVITY_DRAFT);
  const [formError, setFormError] = useState<string | null>(null);
  const [deleteTargetIndex, setDeleteTargetIndex] = useState<number | null>(null);

  const monthOptions = useMemo(() => {
    const unique = new Set<string>();
    for (const item of activities) {
      unique.add(item.month.trim());
    }
    return Array.from(unique).sort((a, b) => getMonthRank(a) - getMonthRank(b));
  }, [activities]);

  const enrichedFiltered = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const filtered = activities
      .map((item, originalIndex) => ({ ...item, originalIndex }))
      .filter((item) => {
        const matchesSearch =
          query === '' ||
          item.activityId.toLowerCase().includes(query) ||
          item.activityName.toLowerCase().includes(query);
        const matchesMonth =
          monthFilter === 'all' || item.month.trim() === monthFilter;
        return matchesSearch && matchesMonth;
      })
      .map((item) => ({
        ...item,
        completionPercent: computeCompletionPercent(
          item.sessionsCompleted,
          item.sessionsPlanned
        ),
      }));

    return [...filtered].sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'activityId') {
        cmp = a.activityId.localeCompare(b.activityId, undefined, { numeric: true });
      } else if (sortKey === 'month') {
        cmp = getMonthRank(a.month) - getMonthRank(b.month);
        if (cmp === 0) cmp = a.activityId.localeCompare(b.activityId);
      } else if (sortKey === 'activityName') {
        cmp = a.activityName.localeCompare(b.activityName);
      } else if (sortKey === 'sessionsPlanned') {
        cmp = (a.sessionsPlanned ?? -Infinity) - (b.sessionsPlanned ?? -Infinity);
      } else if (sortKey === 'sessionsCompleted') {
        cmp = (a.sessionsCompleted ?? -Infinity) - (b.sessionsCompleted ?? -Infinity);
      } else {
        cmp = (a.completionPercent ?? -Infinity) - (b.completionPercent ?? -Infinity);
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [activities, searchQuery, monthFilter, sortKey, sortDir]);

  const summary = useMemo(() => {
    let planned = 0;
    let completed = 0;
    let hasPlanned = false;
    let hasCompleted = false;
    for (const item of enrichedFiltered) {
      if (item.sessionsPlanned !== null) {
        planned += item.sessionsPlanned;
        hasPlanned = true;
      }
      if (item.sessionsCompleted !== null) {
        completed += item.sessionsCompleted;
        hasCompleted = true;
      }
    }
    return {
      planned: hasPlanned ? planned : null,
      completed: hasCompleted ? completed : null,
      completionPercent:
        hasPlanned && hasCompleted ? computeCompletionPercent(completed, planned) : null,
    };
  }, [enrichedFiltered]);

  const chartData = useMemo(
    () =>
      enrichedFiltered.map((item) => ({
        label: `${item.activityId} (${item.month.slice(0, 3)})`,
        name: item.activityName,
        planned: item.sessionsPlanned ?? 0,
        completed: item.sessionsCompleted ?? 0,
      })),
    [enrichedFiltered]
  );

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  const renderSortIcon = (key: SortKey) => {
    if (sortKey !== key) {
      return <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />;
    }
    return sortDir === 'asc' ? (
      <ArrowUp className="w-3.5 h-3.5 text-teal-700" />
    ) : (
      <ArrowDown className="w-3.5 h-3.5 text-teal-700" />
    );
  };

  const handleStartEdit = (originalIndex: number) => {
    const row = activities[originalIndex];
    setAddingOpen(false);
    setFormError(null);
    setEditingIndex(originalIndex);
    setEditDraft({
      activityId: row.activityId,
      month: row.month,
      activityName: row.activityName,
      sessionsPlanned: row.sessionsPlanned !== null ? String(row.sessionsPlanned) : '',
      sessionsCompleted: row.sessionsCompleted !== null ? String(row.sessionsCompleted) : '',
    });
  };

  const handleSaveEdit = () => {
    if (editingIndex === null) return;
    const { record, error } = validateActivityDraft(editDraft);
    if (error || !record) {
      setFormError(error ?? 'Invalid values.');
      return;
    }
    const next = activities.map((item, idx) => (idx === editingIndex ? record : item));
    onUpdateActivities(next, `Edited activity ${record.activityId}`);
    setEditingIndex(null);
    setFormError(null);
  };

  const handleSaveNew = () => {
    const { record, error } = validateActivityDraft(addDraft);
    if (error || !record) {
      setFormError(error ?? 'Invalid values.');
      return;
    }
    onUpdateActivities([...activities, record], `Added activity ${record.activityId}`);
    setAddDraft(EMPTY_ACTIVITY_DRAFT);
    setAddingOpen(false);
    setFormError(null);
  };

  const handleConfirmDelete = () => {
    if (deleteTargetIndex === null) return;
    const target = activities[deleteTargetIndex];
    const next = activities.filter((_, idx) => idx !== deleteTargetIndex);
    onUpdateActivities(next, `Deleted activity ${target?.activityId ?? ''}`);
    if (editingIndex === deleteTargetIndex) setEditingIndex(null);
    setDeleteTargetIndex(null);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <section className="pb-5 border-b border-navy-900/10 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-navy-900">
            Activity Tracking
          </h2>
          <p className="text-sm text-slate-600 mt-1.5 max-w-2xl leading-relaxed">
            Compare planned and completed sessions across all recorded activities. Completion rates are calculated strictly from loaded rows.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 self-start sm:self-auto">
          <span className="text-xs text-slate-600 font-mono tabular-nums whitespace-nowrap">
            Total activities: <strong className="text-navy-900">{activities.length}</strong>
          </span>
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
            Add Activity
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
          <h3 className="text-sm font-semibold text-navy-900">Add Activity Record</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
            <label className="space-y-1">
              <span className="font-medium text-slate-700">Activity ID *</span>
              <input
                type="text"
                placeholder="e.g. A011"
                value={addDraft.activityId}
                onChange={(e) => setAddDraft({ ...addDraft, activityId: e.target.value })}
                className="w-full py-2 px-2.5 border border-slate-300 rounded-md text-slate-800"
              />
            </label>
            <label className="space-y-1">
              <span className="font-medium text-slate-700">Month *</span>
              <input
                type="text"
                placeholder="e.g. July"
                value={addDraft.month}
                onChange={(e) => setAddDraft({ ...addDraft, month: e.target.value })}
                className="w-full py-2 px-2.5 border border-slate-300 rounded-md text-slate-800"
              />
            </label>
            <label className="space-y-1">
              <span className="font-medium text-slate-700">Activity Name *</span>
              <input
                type="text"
                placeholder="e.g. Digital Literacy"
                value={addDraft.activityName}
                onChange={(e) => setAddDraft({ ...addDraft, activityName: e.target.value })}
                className="w-full py-2 px-2.5 border border-slate-300 rounded-md text-slate-800"
              />
            </label>
            <label className="space-y-1">
              <span className="font-medium text-slate-700">Sessions Planned</span>
              <input
                type="number"
                min="0"
                step="any"
                placeholder="Leave blank if none"
                value={addDraft.sessionsPlanned}
                onChange={(e) => setAddDraft({ ...addDraft, sessionsPlanned: e.target.value })}
                className="w-full py-2 px-2.5 border border-slate-300 rounded-md text-slate-800 font-mono tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="font-medium text-slate-700">Sessions Completed</span>
              <input
                type="number"
                min="0"
                step="any"
                placeholder="Leave blank if none"
                value={addDraft.sessionsCompleted}
                onChange={(e) => setAddDraft({ ...addDraft, sessionsCompleted: e.target.value })}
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
              Save Activity
            </button>
            <button
              type="button"
              onClick={() => {
                setAddingOpen(false);
                setAddDraft(EMPTY_ACTIVITY_DRAFT);
                setFormError(null);
              }}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md"
            >
              Cancel
            </button>
          </div>
        </section>
      )}

      {activities.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title="No activity records loaded"
          description="Upload an Activities CSV or the NGO_ImpactTrack_Sample_Data.xlsx workbook to track planned and completed sessions."
          actionLabel="Upload Activities Data"
          onAction={() => onNavigate('data')}
        />
      ) : (
        <>
          {/* Summary Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
            <div className="card-soft card-soft-hover p-4 sm:p-5 animate-card-in">
              <p className="text-xs font-medium text-slate-600">Activities Shown</p>
              <p className="mt-2 font-display text-3xl font-bold text-navy-900 tabular-nums leading-none">
                <CountUpNumber value={enrichedFiltered.length} />
                <span className="text-sm font-normal text-slate-500 font-sans"> / {activities.length}</span>
              </p>
            </div>
            <div className="card-soft card-soft-hover p-4 sm:p-5 animate-card-in" style={{ animationDelay: '40ms' }}>
              <p className="text-xs font-medium text-slate-600">Sessions Planned</p>
              <p className="mt-2 font-display text-3xl font-bold text-navy-900 tabular-nums leading-none">
                <CountUpNumber value={summary.planned} />
              </p>
            </div>
            <div className="card-soft card-soft-hover p-4 sm:p-5 animate-card-in" style={{ animationDelay: '80ms' }}>
              <p className="text-xs font-medium text-slate-600">Sessions Completed</p>
              <p className="mt-2 font-display text-3xl font-bold text-teal-700 tabular-nums leading-none">
                <CountUpNumber value={summary.completed} />
              </p>
            </div>
            <div className="card-soft card-soft-hover p-4 sm:p-5 animate-card-in" style={{ animationDelay: '120ms' }}>
              <p className="text-xs font-medium text-slate-600">Overall Completion</p>
              <p className="mt-2 font-display text-3xl font-bold text-sage-700 tabular-nums leading-none">
                <CountUpNumber value={summary.completionPercent} decimals={1} suffix="%" />
              </p>
            </div>
          </div>

          {/* Search & Month Filter */}
          <div className="card-soft p-4 flex flex-col sm:flex-row gap-3 sm:items-center justify-between">
            <div className="relative flex-1 max-w-sm">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <label htmlFor="activity-search" className="sr-only">
                Search activities by ID or name
              </label>
              <input
                id="activity-search"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by Activity ID or name..."
                className="w-full pl-9 pr-8 py-2 text-sm border border-slate-300 rounded-md bg-white text-slate-800 placeholder:text-slate-400"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2">
                <label htmlFor="month-filter" className="text-xs font-medium text-slate-600 whitespace-nowrap">
                  Month
                </label>
                <select
                  id="month-filter"
                  value={monthFilter}
                  onChange={(e) => setMonthFilter(e.target.value)}
                  className="py-2 px-3 text-sm border border-slate-300 rounded-md bg-white text-slate-800"
                >
                  <option value="all">All months</option>
                  {monthOptions.map((month) => (
                    <option key={month} value={month}>
                      {month}
                    </option>
                  ))}
                </select>
              </div>
              {(searchQuery || monthFilter !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setMonthFilter('all');
                  }}
                  className="text-xs font-medium text-teal-700 hover:text-teal-600 underline underline-offset-2 whitespace-nowrap"
                >
                  Clear filters
                </button>
              )}
            </div>
          </div>

          {enrichedFiltered.length === 0 ? (
            <EmptyState
              icon={Search}
              title="No matching activities"
              description="No activities match your current search or month filter. Try clearing your filters to view all recorded activities."
              actionLabel="Clear Filters"
              onAction={() => {
                setSearchQuery('');
                setMonthFilter('all');
              }}
            />
          ) : (
            <>
              {/* Planned vs Completed Chart */}
              <section className="card-soft p-5 sm:p-6 space-y-4">
                <div>
                  <h3 className="font-display text-lg font-semibold text-navy-900">
                    Completed vs. Planned Sessions
                  </h3>
                  <p className="text-xs text-slate-600 mt-1">
                    Comparison by activity for the currently filtered selection.
                  </p>
                </div>
                <div className="h-56 sm:h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData} margin={{ top: 8, right: 6, left: -18, bottom: 0 }}>
                      <defs>
                        <linearGradient id="actCompletedGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#0d9488" stopOpacity={1} />
                          <stop offset="100%" stopColor="#14b8a6" stopOpacity={0.75} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                      <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#475569' }} axisLine={{ stroke: '#cbd5e1' }} tickLine={false} />
                      <YAxis tick={{ fontSize: 12, fill: '#475569' }} axisLine={false} tickLine={false} allowDecimals={false} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#ffffff',
                          border: '1px solid rgba(15,46,74,0.1)',
                          borderRadius: '12px',
                          fontSize: '12px',
                          color: '#0f2e4a',
                          boxShadow: '0 10px 24px rgba(15,46,74,0.12)',
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                      <Bar dataKey="planned" name="Sessions Planned" fill="#cbd5e1" radius={[7, 7, 0, 0]} maxBarSize={28} />
                      <Bar dataKey="completed" name="Sessions Completed" fill="url(#actCompletedGrad)" radius={[7, 7, 0, 0]} maxBarSize={28} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <p className="text-sm text-slate-700 pt-3 border-t border-slate-100 leading-snug">
                  {summary.planned !== null && summary.completed !== null
                    ? `${formatNumber(summary.completed)} of ${formatNumber(summary.planned)} planned sessions completed across ${enrichedFiltered.length} ${
                        enrichedFiltered.length === 1 ? 'activity' : 'activities'
                      } (${formatPercent(summary.completionPercent)}).`
                    : `Showing ${enrichedFiltered.length} ${enrichedFiltered.length === 1 ? 'activity' : 'activities'}. Add planned session counts to calculate completion percentages.`}
                </p>
              </section>

              {/* Activities List / Table */}
              <div className="card-soft overflow-hidden">
                {/* Mobile Stacked Card View */}
                <div className="md:hidden divide-y divide-slate-100">
                  {enrichedFiltered.map((item) => {
                    const isEditing = editingIndex === item.originalIndex;
                    if (isEditing) {
                      return (
                        <div key={`m-edit-${item.originalIndex}`} className="p-4 bg-teal-50/40 space-y-3">
                          <p className="text-xs font-semibold text-navy-900">
                            Editing {item.activityId}
                          </p>
                          <div className="grid grid-cols-2 gap-2.5 text-xs">
                            <label className="space-y-1">
                              <span className="font-medium text-slate-600">Activity ID</span>
                              <input
                                type="text"
                                value={editDraft.activityId}
                                onChange={(e) => setEditDraft({ ...editDraft, activityId: e.target.value })}
                                className="w-full py-2 px-2.5 border border-slate-300 rounded-md bg-white font-mono"
                              />
                            </label>
                            <label className="space-y-1">
                              <span className="font-medium text-slate-600">Month</span>
                              <input
                                type="text"
                                value={editDraft.month}
                                onChange={(e) => setEditDraft({ ...editDraft, month: e.target.value })}
                                className="w-full py-2 px-2.5 border border-slate-300 rounded-md bg-white"
                              />
                            </label>
                            <label className="space-y-1 col-span-2">
                              <span className="font-medium text-slate-600">Activity Name</span>
                              <input
                                type="text"
                                value={editDraft.activityName}
                                onChange={(e) => setEditDraft({ ...editDraft, activityName: e.target.value })}
                                className="w-full py-2 px-2.5 border border-slate-300 rounded-md bg-white"
                              />
                            </label>
                            <label className="space-y-1">
                              <span className="font-medium text-slate-600">Planned</span>
                              <input
                                type="number"
                                min="0"
                                step="any"
                                value={editDraft.sessionsPlanned}
                                onChange={(e) => setEditDraft({ ...editDraft, sessionsPlanned: e.target.value })}
                                className="w-full py-2 px-2.5 border border-slate-300 rounded-md bg-white font-mono"
                              />
                            </label>
                            <label className="space-y-1">
                              <span className="font-medium text-slate-600">Completed</span>
                              <input
                                type="number"
                                min="0"
                                step="any"
                                value={editDraft.sessionsCompleted}
                                onChange={(e) => setEditDraft({ ...editDraft, sessionsCompleted: e.target.value })}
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

                    const pct = item.completionPercent;
                    const barWidth = pct !== null ? Math.min(100, Math.max(0, pct)) : 0;
                    return (
                      <article key={`m-${item.activityId}-${item.originalIndex}`} className="p-4 space-y-2.5">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 text-xs text-slate-600">
                              <span className="font-mono font-semibold text-navy-900">{item.activityId}</span>
                              <span aria-hidden="true" className="text-slate-300">·</span>
                              <span>{item.month}</span>
                            </div>
                            <p className="font-semibold text-navy-900 text-sm mt-0.5 leading-snug">
                              {item.activityName}
                            </p>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleStartEdit(item.originalIndex)}
                              aria-label={`Edit ${item.activityId}`}
                              className="inline-flex items-center justify-center w-10 h-10 rounded-lg text-slate-500 hover:text-teal-700 hover:bg-teal-50 transition-colors"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTargetIndex(item.originalIndex)}
                              aria-label={`Delete ${item.activityId}`}
                              className="inline-flex items-center justify-center w-10 h-10 rounded-lg text-slate-500 hover:text-red-700 hover:bg-red-50 transition-colors"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                        <div className="space-y-1.5 pt-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-slate-600 font-mono tabular-nums">
                              {formatNumber(item.sessionsCompleted)} / {formatNumber(item.sessionsPlanned)} sessions
                            </span>
                            <span
                              className={`font-mono tabular-nums font-semibold ${
                                pct === null
                                  ? 'text-slate-400'
                                  : pct >= 90
                                    ? 'text-emerald-700'
                                    : pct >= 80
                                      ? 'text-teal-700'
                                      : 'text-amber-700'
                              }`}
                            >
                              {formatPercent(pct)}
                            </span>
                          </div>
                          <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                pct !== null && pct >= 90
                                  ? 'bg-emerald-600'
                                  : pct !== null && pct >= 80
                                    ? 'bg-teal-600'
                                    : 'bg-amber-600'
                              }`}
                              style={{ width: `${barWidth}%` }}
                            />
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>

                {/* Tablet & Desktop Table */}
                <div className="hidden md:block overflow-x-auto scroll-touch">
                  <table className="w-full text-sm text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                        <th className="py-3 px-6">
                          <button
                            type="button"
                            onClick={() => toggleSort('activityId')}
                            className="inline-flex items-center gap-1.5 hover:text-navy-900"
                          >
                            Activity ID
                            {renderSortIcon('activityId')}
                          </button>
                        </th>
                        <th className="py-3 px-4">
                          <button
                            type="button"
                            onClick={() => toggleSort('month')}
                            className="inline-flex items-center gap-1.5 hover:text-navy-900"
                          >
                            Month
                            {renderSortIcon('month')}
                          </button>
                        </th>
                        <th className="py-3 px-4">
                          <button
                            type="button"
                            onClick={() => toggleSort('activityName')}
                            className="inline-flex items-center gap-1.5 hover:text-navy-900"
                          >
                            Activity Name
                            {renderSortIcon('activityName')}
                          </button>
                        </th>
                        <th className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => toggleSort('sessionsPlanned')}
                            className="inline-flex items-center justify-end gap-1.5 hover:text-navy-900 ml-auto"
                          >
                            Sessions Planned
                            {renderSortIcon('sessionsPlanned')}
                          </button>
                        </th>
                        <th className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => toggleSort('sessionsCompleted')}
                            className="inline-flex items-center justify-end gap-1.5 hover:text-navy-900 ml-auto"
                          >
                            Sessions Completed
                            {renderSortIcon('sessionsCompleted')}
                          </button>
                        </th>
                        <th className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => toggleSort('completionPercent')}
                            className="inline-flex items-center justify-end gap-1.5 hover:text-navy-900 ml-auto"
                          >
                            Completion
                            {renderSortIcon('completionPercent')}
                          </button>
                        </th>
                        <th className="py-3 px-4 text-right whitespace-nowrap">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {enrichedFiltered.map((item) => {
                        const isEditing = editingIndex === item.originalIndex;
                        if (isEditing) {
                          return (
                            <tr key={`edit-${item.originalIndex}`} className="bg-teal-50/40">
                              <td className="py-2 px-4">
                                <input
                                  type="text"
                                  aria-label="Activity ID"
                                  value={editDraft.activityId}
                                  onChange={(e) => setEditDraft({ ...editDraft, activityId: e.target.value })}
                                  className="w-20 py-1 px-2 text-xs font-mono border border-slate-300 rounded bg-white"
                                />
                              </td>
                              <td className="py-2 px-3">
                                <input
                                  type="text"
                                  aria-label="Month"
                                  value={editDraft.month}
                                  onChange={(e) => setEditDraft({ ...editDraft, month: e.target.value })}
                                  className="w-24 py-1 px-2 text-xs border border-slate-300 rounded bg-white"
                                />
                              </td>
                              <td className="py-2 px-3">
                                <input
                                  type="text"
                                  aria-label="Activity Name"
                                  value={editDraft.activityName}
                                  onChange={(e) => setEditDraft({ ...editDraft, activityName: e.target.value })}
                                  className="w-44 py-1 px-2 text-xs border border-slate-300 rounded bg-white"
                                />
                              </td>
                              <td className="py-2 px-3 text-right">
                                <input
                                  type="number"
                                  min="0"
                                  step="any"
                                  aria-label="Sessions Planned"
                                  value={editDraft.sessionsPlanned}
                                  onChange={(e) => setEditDraft({ ...editDraft, sessionsPlanned: e.target.value })}
                                  className="w-16 py-1 px-1.5 text-xs text-right font-mono border border-slate-300 rounded bg-white"
                                />
                              </td>
                              <td className="py-2 px-3 text-right">
                                <input
                                  type="number"
                                  min="0"
                                  step="any"
                                  aria-label="Sessions Completed"
                                  value={editDraft.sessionsCompleted}
                                  onChange={(e) => setEditDraft({ ...editDraft, sessionsCompleted: e.target.value })}
                                  className="w-16 py-1 px-1.5 text-xs text-right font-mono border border-slate-300 rounded bg-white"
                                />
                              </td>
                              <td className="py-2 px-3 text-right text-xs text-slate-400">Auto</td>
                              <td className="py-2 px-4 text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={handleSaveEdit}
                                    aria-label="Save activity changes"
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

                        const pct = item.completionPercent;
                        const barWidth = pct !== null ? Math.min(100, Math.max(0, pct)) : 0;
                        return (
                          <tr
                            key={`${item.activityId}-${item.originalIndex}`}
                            className="hover:bg-slate-50/80 transition-colors"
                          >
                            <td className="py-3.5 px-6 font-mono tabular-nums font-medium text-navy-900">
                              {item.activityId}
                            </td>
                            <td className="py-3.5 px-4 text-slate-700 whitespace-nowrap">
                              {item.month}
                            </td>
                            <td className="py-3.5 px-4 font-medium text-navy-900">
                              {item.activityName}
                            </td>
                            <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-700">
                              {formatNumber(item.sessionsPlanned)}
                            </td>
                            <td className="py-3.5 px-4 text-right font-mono tabular-nums font-medium text-navy-900">
                              {formatNumber(item.sessionsCompleted)}
                            </td>
                            <td className="py-3.5 px-4">
                              <div className="flex items-center justify-end gap-3">
                                <div className="w-20 h-2 bg-slate-100 rounded-full overflow-hidden hidden sm:block">
                                  <div
                                    className={`h-full rounded-full ${
                                      pct !== null && pct >= 90
                                        ? 'bg-emerald-600'
                                        : pct !== null && pct >= 80
                                          ? 'bg-teal-600'
                                          : 'bg-amber-600'
                                    }`}
                                    style={{ width: `${barWidth}%` }}
                                  />
                                </div>
                                <span
                                  className={`font-mono tabular-nums text-xs font-semibold w-12 text-right ${
                                    pct === null
                                      ? 'text-slate-400'
                                      : pct >= 90
                                        ? 'text-emerald-700'
                                        : pct >= 80
                                          ? 'text-teal-700'
                                          : 'text-amber-700'
                                  }`}
                                >
                                  {formatPercent(pct)}
                                </span>
                              </div>
                            </td>
                            <td className="py-3.5 px-4 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleStartEdit(item.originalIndex)}
                                  aria-label={`Edit ${item.activityId}`}
                                  className="inline-flex items-center justify-center w-7 h-7 rounded text-slate-500 hover:text-teal-700 hover:bg-teal-50 transition-colors"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeleteTargetIndex(item.originalIndex)}
                                  aria-label={`Delete ${item.activityId}`}
                                  className="inline-flex items-center justify-center w-7 h-7 rounded text-slate-500 hover:text-red-700 hover:bg-red-50 transition-colors"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </>
      )}

      <ConfirmModal
        open={deleteTargetIndex !== null}
        title="Delete activity record?"
        description={
          deleteTargetIndex !== null && activities[deleteTargetIndex]
            ? `Remove activity ${activities[deleteTargetIndex].activityId} (${activities[deleteTargetIndex].activityName})? You can undo this later in Import & Edit History.`
            : ''
        }
        confirmLabel="Delete Activity"
        cancelLabel="Cancel"
        destructive
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTargetIndex(null)}
      />
    </div>
  );
}
