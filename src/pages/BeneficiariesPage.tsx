import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Award,
  Check,
  Pencil,
  Plus,
  Search,
  Trash2,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import { ConfirmModal } from '../components/ConfirmModal';
import { CountUpNumber } from '../components/CountUpNumber';
import { EmptyState } from '../components/EmptyState';
import type { BeneficiaryRecord, PageId } from '../types/programme';
import {
  formatNumber,
  getMonthRank,
  isBeneficiaryAssessed,
  isImprovementPositive,
} from '../utils/analytics';

interface BeneficiariesPageProps {
  beneficiaries: BeneficiaryRecord[];
  onNavigate: (page: PageId) => void;
  onUpdateBeneficiaries: (next: BeneficiaryRecord[], summary: string) => void;
}

type SortKey =
  | 'beneficiaryId'
  | 'enrolmentMonth'
  | 'programmeStatus'
  | 'assessed'
  | 'baselineAssessmentScore'
  | 'latestAssessmentScore'
  | 'improvementStatus';
type SortDirection = 'asc' | 'desc';

interface DraftBeneficiary {
  beneficiaryId: string;
  enrolmentMonth: string;
  programmeStatus: string;
  assessed: string;
  baselineAssessmentScore: string;
  latestAssessmentScore: string;
  improvementStatus: string;
}

const EMPTY_DRAFT: DraftBeneficiary = {
  beneficiaryId: '',
  enrolmentMonth: '',
  programmeStatus: 'Active',
  assessed: 'No',
  baselineAssessmentScore: '',
  latestAssessmentScore: '',
  improvementStatus: 'Not Assessed',
};

function recordToDraft(r: BeneficiaryRecord): DraftBeneficiary {
  return {
    beneficiaryId: r.beneficiaryId,
    enrolmentMonth: r.enrolmentMonth,
    programmeStatus: r.programmeStatus,
    assessed: r.assessed === true ? 'Yes' : r.assessed === false ? 'No' : '',
    baselineAssessmentScore:
      r.baselineAssessmentScore !== null ? String(r.baselineAssessmentScore) : '',
    latestAssessmentScore:
      r.latestAssessmentScore !== null ? String(r.latestAssessmentScore) : '',
    improvementStatus: r.improvementStatus,
  };
}

function validateBeneficiaryDraft(draft: DraftBeneficiary): {
  record: BeneficiaryRecord | null;
  error: string | null;
} {
  const id = draft.beneficiaryId.trim();
  const month = draft.enrolmentMonth.trim();
  if (!id) return { record: null, error: 'Beneficiary ID is required.' };
  if (!month) return { record: null, error: 'Enrolment month is required.' };

  const parseScore = (raw: string, label: string): { ok: boolean; value: number | null; err?: string } => {
    const trimmed = raw.trim();
    if (!trimmed) return { ok: true, value: null };
    const n = Number(trimmed);
    if (!Number.isFinite(n)) return { ok: false, value: null, err: `${label} must be a valid number.` };
    if (n < 0) return { ok: false, value: null, err: `${label} cannot be negative.` };
    return { ok: true, value: n };
  };

  const base = parseScore(draft.baselineAssessmentScore, 'Baseline score');
  if (!base.ok) return { record: null, error: base.err ?? 'Invalid baseline score.' };
  const latest = parseScore(draft.latestAssessmentScore, 'Latest score');
  if (!latest.ok) return { record: null, error: latest.err ?? 'Invalid latest score.' };

  const assessedVal =
    draft.assessed === 'Yes' ? true : draft.assessed === 'No' ? false : null;

  return {
    record: {
      beneficiaryId: id,
      enrolmentMonth: month,
      programmeStatus: draft.programmeStatus.trim() || 'No data',
      assessed: assessedVal,
      baselineAssessmentScore: base.value,
      latestAssessmentScore: latest.value,
      improvementStatus: draft.improvementStatus.trim() || 'No data',
    },
    error: null,
  };
}

export function BeneficiariesPage({
  beneficiaries,
  onNavigate,
  onUpdateBeneficiaries,
}: BeneficiariesPageProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [improvementFilter, setImprovementFilter] = useState<string>('all');
  const [sortKey, setSortKey] = useState<SortKey>('beneficiaryId');
  const [sortDir, setSortDir] = useState<SortDirection>('asc');
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [editDraft, setEditDraft] = useState<DraftBeneficiary>(EMPTY_DRAFT);
  const [addingOpen, setAddingOpen] = useState(false);
  const [addDraft, setAddDraft] = useState<DraftBeneficiary>(EMPTY_DRAFT);
  const [formError, setFormError] = useState<string | null>(null);
  const [deleteTargetIndex, setDeleteTargetIndex] = useState<number | null>(null);

  const statusOptions = useMemo(() => {
    const unique = new Set<string>();
    for (const record of beneficiaries) {
      unique.add(record.programmeStatus.trim() || 'Unspecified');
    }
    return Array.from(unique).sort((a, b) => a.localeCompare(b));
  }, [beneficiaries]);

  const improvementOptions = useMemo(() => {
    const unique = new Set<string>();
    for (const record of beneficiaries) {
      unique.add(record.improvementStatus.trim() || 'Not specified');
    }
    return Array.from(unique).sort((a, b) => a.localeCompare(b));
  }, [beneficiaries]);

  const indexedRecords = useMemo(
    () => beneficiaries.map((record, originalIndex) => ({ record, originalIndex })),
    [beneficiaries]
  );

  const filteredIndexed = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const filtered = indexedRecords.filter(({ record }) => {
      const matchesId =
        query === '' || record.beneficiaryId.toLowerCase().includes(query);
      const status = record.programmeStatus.trim() || 'Unspecified';
      const matchesStatus = statusFilter === 'all' || status === statusFilter;
      const improvement = record.improvementStatus.trim() || 'Not specified';
      const matchesImprovement =
        improvementFilter === 'all' || improvement === improvementFilter;
      return matchesId && matchesStatus && matchesImprovement;
    });

    return [...filtered].sort((itemA, itemB) => {
      const a = itemA.record;
      const b = itemB.record;
      let cmp = 0;
      if (sortKey === 'beneficiaryId') {
        cmp = a.beneficiaryId.localeCompare(b.beneficiaryId, undefined, { numeric: true });
      } else if (sortKey === 'enrolmentMonth') {
        cmp = getMonthRank(a.enrolmentMonth) - getMonthRank(b.enrolmentMonth);
        if (cmp === 0) cmp = a.enrolmentMonth.localeCompare(b.enrolmentMonth);
      } else if (sortKey === 'programmeStatus') {
        cmp = a.programmeStatus.localeCompare(b.programmeStatus);
      } else if (sortKey === 'assessed') {
        cmp = Number(isBeneficiaryAssessed(a)) - Number(isBeneficiaryAssessed(b));
      } else if (sortKey === 'baselineAssessmentScore') {
        cmp = (a.baselineAssessmentScore ?? -Infinity) - (b.baselineAssessmentScore ?? -Infinity);
      } else if (sortKey === 'latestAssessmentScore') {
        cmp = (a.latestAssessmentScore ?? -Infinity) - (b.latestAssessmentScore ?? -Infinity);
      } else {
        cmp = a.improvementStatus.localeCompare(b.improvementStatus);
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [indexedRecords, searchQuery, statusFilter, improvementFilter, sortKey, sortDir]);

  const filteredRecords = useMemo(
    () => filteredIndexed.map((item) => item.record),
    [filteredIndexed]
  );

  const summary = useMemo(() => {
    let assessedCount = 0;
    let improvedCount = 0;
    let baselineSum = 0;
    let baselineN = 0;
    let latestSum = 0;
    let latestN = 0;

    for (const r of filteredRecords) {
      if (isBeneficiaryAssessed(r)) assessedCount += 1;
      if (isImprovementPositive(r.improvementStatus)) improvedCount += 1;
      if (r.baselineAssessmentScore !== null) {
        baselineSum += r.baselineAssessmentScore;
        baselineN += 1;
      }
      if (r.latestAssessmentScore !== null) {
        latestSum += r.latestAssessmentScore;
        latestN += 1;
      }
    }
    return {
      assessedCount,
      improvedCount,
      avgBaseline: baselineN > 0 ? baselineSum / baselineN : null,
      avgLatest: latestN > 0 ? latestSum / latestN : null,
    };
  }, [filteredRecords]);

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

  const hasFilters =
    searchQuery !== '' || statusFilter !== 'all' || improvementFilter !== 'all';

  const handleStartEdit = (originalIndex: number) => {
    setAddingOpen(false);
    setFormError(null);
    setEditingIndex(originalIndex);
    setEditDraft(recordToDraft(beneficiaries[originalIndex]));
  };

  const handleSaveEdit = () => {
    if (editingIndex === null) return;
    const { record, error } = validateBeneficiaryDraft(editDraft);
    if (error || !record) {
      setFormError(error ?? 'Invalid values.');
      return;
    }
    const next = beneficiaries.map((item, idx) => (idx === editingIndex ? record : item));
    onUpdateBeneficiaries(next, `Edited beneficiary ${record.beneficiaryId}`);
    setEditingIndex(null);
    setFormError(null);
  };

  const handleSaveNew = () => {
    const { record, error } = validateBeneficiaryDraft(addDraft);
    if (error || !record) {
      setFormError(error ?? 'Invalid values.');
      return;
    }
    onUpdateBeneficiaries([record, ...beneficiaries], `Added beneficiary ${record.beneficiaryId}`);
    setAddDraft(EMPTY_DRAFT);
    setAddingOpen(false);
    setFormError(null);
  };

  const handleConfirmDelete = () => {
    if (deleteTargetIndex === null) return;
    const target = beneficiaries[deleteTargetIndex];
    const next = beneficiaries.filter((_, idx) => idx !== deleteTargetIndex);
    onUpdateBeneficiaries(next, `Deleted beneficiary ${target?.beneficiaryId ?? ''}`);
    if (editingIndex === deleteTargetIndex) setEditingIndex(null);
    setDeleteTargetIndex(null);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <section className="pb-5 border-b border-navy-900/10 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-navy-900">
            Beneficiaries &amp; Outcomes
          </h2>
          <p className="text-sm text-slate-600 mt-1.5 max-w-2xl leading-relaxed">
            Anonymous records showing enrolment, assessments, and observed learning progress. No personal names or contact details are stored.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 self-start sm:self-auto">
          <span className="text-xs text-slate-600 font-mono tabular-nums whitespace-nowrap">
            Total records: <strong className="text-navy-900">{beneficiaries.length}</strong>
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
            Add Record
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
          <h3 className="text-sm font-semibold text-navy-900">Add Anonymous Beneficiary Record</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <label className="space-y-1">
              <span className="font-medium text-slate-700">Beneficiary ID *</span>
              <input
                type="text"
                placeholder="e.g. B037"
                value={addDraft.beneficiaryId}
                onChange={(e) => setAddDraft({ ...addDraft, beneficiaryId: e.target.value })}
                className="w-full py-2 px-2.5 border border-slate-300 rounded-md text-slate-800"
              />
            </label>
            <label className="space-y-1">
              <span className="font-medium text-slate-700">Enrolment Month *</span>
              <input
                type="text"
                placeholder="e.g. July"
                value={addDraft.enrolmentMonth}
                onChange={(e) => setAddDraft({ ...addDraft, enrolmentMonth: e.target.value })}
                className="w-full py-2 px-2.5 border border-slate-300 rounded-md text-slate-800"
              />
            </label>
            <label className="space-y-1">
              <span className="font-medium text-slate-700">Programme Status</span>
              <select
                value={addDraft.programmeStatus}
                onChange={(e) => setAddDraft({ ...addDraft, programmeStatus: e.target.value })}
                className="w-full py-2 px-2.5 border border-slate-300 rounded-md bg-white text-slate-800"
              >
                <option value="Active">Active</option>
                <option value="Completed">Completed</option>
                <option value="Paused">Paused</option>
                <option value="Withdrawn">Withdrawn</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="font-medium text-slate-700">Assessed</span>
              <select
                value={addDraft.assessed}
                onChange={(e) => setAddDraft({ ...addDraft, assessed: e.target.value })}
                className="w-full py-2 px-2.5 border border-slate-300 rounded-md bg-white text-slate-800"
              >
                <option value="No">No</option>
                <option value="Yes">Yes</option>
                <option value="">No data</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="font-medium text-slate-700">Baseline Score (optional)</span>
              <input
                type="number"
                min="0"
                step="any"
                placeholder="Leave blank if none"
                value={addDraft.baselineAssessmentScore}
                onChange={(e) => setAddDraft({ ...addDraft, baselineAssessmentScore: e.target.value })}
                className="w-full py-2 px-2.5 border border-slate-300 rounded-md text-slate-800 font-mono tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="font-medium text-slate-700">Latest Score (optional)</span>
              <input
                type="number"
                min="0"
                step="any"
                placeholder="Leave blank if none"
                value={addDraft.latestAssessmentScore}
                onChange={(e) => setAddDraft({ ...addDraft, latestAssessmentScore: e.target.value })}
                className="w-full py-2 px-2.5 border border-slate-300 rounded-md text-slate-800 font-mono tabular-nums"
              />
            </label>
            <label className="space-y-1 sm:col-span-2">
              <span className="font-medium text-slate-700">Improvement Status</span>
              <select
                value={addDraft.improvementStatus}
                onChange={(e) => setAddDraft({ ...addDraft, improvementStatus: e.target.value })}
                className="w-full py-2 px-2.5 border border-slate-300 rounded-md bg-white text-slate-800"
              >
                <option value="Not Assessed">Not Assessed</option>
                <option value="Improved">Improved</option>
                <option value="Stable">Stable</option>
                <option value="Declined">Declined</option>
                <option value="No data">No data</option>
              </select>
            </label>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleSaveNew}
              className="px-4 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-md"
            >
              Save Record
            </button>
            <button
              type="button"
              onClick={() => {
                setAddingOpen(false);
                setAddDraft(EMPTY_DRAFT);
                setFormError(null);
              }}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md"
            >
              Cancel
            </button>
          </div>
        </section>
      )}

      {beneficiaries.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No assessment data yet"
          description="No assessment data yet. Upload it to see learning progress, enrolment counts, and baseline-to-latest score comparisons."
          actionLabel="Upload Beneficiaries Data"
          onAction={() => onNavigate('data')}
          secondaryLabel="Return to Dashboard"
          onSecondaryAction={() => onNavigate('dashboard')}
        />
      ) : (
        <>
          {/* Summary Metrics Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
            <div className="card-soft card-soft-hover p-4 sm:p-5 animate-card-in">
              <p className="text-xs font-medium text-slate-600">Records Displayed</p>
              <p className="mt-2 font-display text-3xl font-bold text-navy-900 tabular-nums leading-none">
                <CountUpNumber value={filteredRecords.length} />
                <span className="text-sm font-normal text-slate-500 font-sans"> / {beneficiaries.length}</span>
              </p>
            </div>
            <div className="card-soft card-soft-hover p-4 sm:p-5 animate-card-in" style={{ animationDelay: '40ms' }}>
              <p className="text-xs font-medium text-slate-600">Assessed</p>
              <p className="mt-2 font-display text-3xl font-bold text-navy-900 tabular-nums leading-none">
                <CountUpNumber value={summary.assessedCount} />
              </p>
            </div>
            <div className="card-soft card-soft-hover p-4 sm:p-5 animate-card-in" style={{ animationDelay: '80ms' }}>
              <p className="text-xs font-medium text-slate-600">Showing Improvement</p>
              <p className="mt-2 font-display text-3xl font-bold text-sage-700 tabular-nums leading-none">
                <CountUpNumber value={summary.improvedCount} />
              </p>
            </div>
            <div className="card-soft card-soft-hover p-4 sm:p-5 animate-card-in" style={{ animationDelay: '120ms' }}>
              <p className="text-xs font-medium text-slate-600">Avg. Base / Latest</p>
              <p className="mt-2 font-display text-3xl font-bold text-teal-700 tabular-nums leading-none">
                {formatNumber(summary.avgBaseline, 1)}
                <span className="text-slate-300 mx-1 text-xl font-normal">/</span>
                {formatNumber(summary.avgLatest, 1)}
              </p>
            </div>
          </div>

          {/* Simple Outcomes Progress-Style View */}
          {summary.assessedCount > 0 ? (
            <section className="card-soft p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-5 animate-card-in">
              <div className="flex items-start gap-3.5 max-w-xl">
                <span className="inline-flex items-center justify-center w-11 h-11 rounded-2xl bg-sage-100 text-sage-700 shrink-0">
                  <TrendingUp className="w-5 h-5" aria-hidden="true" />
                </span>
                <div>
                  <h3 className="font-display text-lg font-semibold text-navy-900">
                    <span className="tabular-nums">{summary.improvedCount}</span> of{' '}
                    <span className="tabular-nums">{summary.assessedCount}</span> assessed children improved
                  </h3>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                    Based on the currently filtered selection. Score changes show observed progress, not proof that the programme alone caused them.
                  </p>
                </div>
              </div>
              <div className="md:w-72 shrink-0 space-y-2">
                <div className="flex items-baseline justify-between gap-2 text-xs">
                  <span className="font-medium text-slate-600">Observed improvement share</span>
                  <span className="font-display text-lg font-bold text-sage-700 tabular-nums">
                    {((summary.improvedCount / summary.assessedCount) * 100).toFixed(1)}%
                  </span>
                </div>
                <div className="h-3.5 w-full bg-sage-100 rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-teal-600 to-sage-600 transition-[width] duration-700 ease-out"
                    style={{
                      width: `${Math.min(100, Math.max(0, (summary.improvedCount / summary.assessedCount) * 100))}%`,
                    }}
                  />
                </div>
              </div>
            </section>
          ) : (
            <section className="card-soft p-5 flex items-center gap-3.5">
              <span className="inline-flex items-center justify-center w-10 h-10 rounded-2xl bg-sage-50 text-sage-700 shrink-0">
                <Award className="w-5 h-5" />
              </span>
              <p className="text-sm text-slate-600">
                No assessment data yet for the selected records. Upload or add assessment details to see learning progress.
              </p>
            </section>
          )}

          {/* Search & Filter Toolbar */}
          <div className="card-soft p-4 flex flex-col lg:flex-row gap-3 lg:items-center justify-between">
            <div className="relative flex-1 max-w-sm">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <label htmlFor="beneficiary-search" className="sr-only">
                Search by beneficiary ID
              </label>
              <input
                id="beneficiary-search"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by Beneficiary ID..."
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
                <label htmlFor="status-filter" className="text-xs font-medium text-slate-600 whitespace-nowrap">
                  Status
                </label>
                <select
                  id="status-filter"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="py-2 px-3 text-sm border border-slate-300 rounded-md bg-white text-slate-800"
                >
                  <option value="all">All statuses</option>
                  {statusOptions.map((status) => (
                    <option key={status} value={status}>
                      {status}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-center gap-2">
                <label htmlFor="improvement-filter" className="text-xs font-medium text-slate-600 whitespace-nowrap">
                  Improvement
                </label>
                <select
                  id="improvement-filter"
                  value={improvementFilter}
                  onChange={(e) => setImprovementFilter(e.target.value)}
                  className="py-2 px-3 text-sm border border-slate-300 rounded-md bg-white text-slate-800"
                >
                  <option value="all">All outcomes</option>
                  {improvementOptions.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </div>
              {hasFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setStatusFilter('all');
                    setImprovementFilter('all');
                  }}
                  className="text-xs font-medium text-teal-700 hover:text-teal-600 underline underline-offset-2 whitespace-nowrap"
                >
                  Clear filters
                </button>
              )}
            </div>
          </div>

          {/* Data Table */}
          {filteredRecords.length === 0 ? (
            <EmptyState
              icon={Search}
              title="No matching beneficiaries"
              description="No records match your current search or filters. Clear the filters to see all loaded beneficiaries."
              actionLabel="Clear Filters"
              onAction={() => {
                setSearchQuery('');
                setStatusFilter('all');
                setImprovementFilter('all');
              }}
            />
          ) : (
            <div className="card-soft overflow-hidden">
              {/* Mobile / Small Phone Stacked Card View */}
              <div className="md:hidden divide-y divide-slate-100">
                {filteredIndexed.map(({ record, originalIndex }) => {
                  const isEditing = editingIndex === originalIndex;
                  if (isEditing) {
                    return (
                      <div key={`m-edit-${originalIndex}`} className="p-4 bg-teal-50/40 space-y-3">
                        <p className="text-xs font-semibold text-navy-900">
                          Editing {record.beneficiaryId}
                        </p>
                        <div className="grid grid-cols-2 gap-2.5 text-xs">
                          <label className="space-y-1">
                            <span className="font-medium text-slate-600">ID</span>
                            <input
                              type="text"
                              value={editDraft.beneficiaryId}
                              onChange={(e) => setEditDraft({ ...editDraft, beneficiaryId: e.target.value })}
                              className="w-full py-2 px-2.5 border border-slate-300 rounded-md bg-white font-mono"
                            />
                          </label>
                          <label className="space-y-1">
                            <span className="font-medium text-slate-600">Month</span>
                            <input
                              type="text"
                              value={editDraft.enrolmentMonth}
                              onChange={(e) => setEditDraft({ ...editDraft, enrolmentMonth: e.target.value })}
                              className="w-full py-2 px-2.5 border border-slate-300 rounded-md bg-white"
                            />
                          </label>
                          <label className="space-y-1">
                            <span className="font-medium text-slate-600">Status</span>
                            <input
                              type="text"
                              value={editDraft.programmeStatus}
                              onChange={(e) => setEditDraft({ ...editDraft, programmeStatus: e.target.value })}
                              className="w-full py-2 px-2.5 border border-slate-300 rounded-md bg-white"
                            />
                          </label>
                          <label className="space-y-1">
                            <span className="font-medium text-slate-600">Assessed</span>
                            <select
                              value={editDraft.assessed}
                              onChange={(e) => setEditDraft({ ...editDraft, assessed: e.target.value })}
                              className="w-full py-2 px-2.5 border border-slate-300 rounded-md bg-white"
                            >
                              <option value="Yes">Yes</option>
                              <option value="No">No</option>
                              <option value="">No data</option>
                            </select>
                          </label>
                          <label className="space-y-1">
                            <span className="font-medium text-slate-600">Baseline</span>
                            <input
                              type="number"
                              min="0"
                              step="any"
                              value={editDraft.baselineAssessmentScore}
                              onChange={(e) => setEditDraft({ ...editDraft, baselineAssessmentScore: e.target.value })}
                              className="w-full py-2 px-2.5 border border-slate-300 rounded-md bg-white font-mono"
                            />
                          </label>
                          <label className="space-y-1">
                            <span className="font-medium text-slate-600">Latest</span>
                            <input
                              type="number"
                              min="0"
                              step="any"
                              value={editDraft.latestAssessmentScore}
                              onChange={(e) => setEditDraft({ ...editDraft, latestAssessmentScore: e.target.value })}
                              className="w-full py-2 px-2.5 border border-slate-300 rounded-md bg-white font-mono"
                            />
                          </label>
                          <label className="space-y-1 col-span-2">
                            <span className="font-medium text-slate-600">Improvement</span>
                            <input
                              type="text"
                              value={editDraft.improvementStatus}
                              onChange={(e) => setEditDraft({ ...editDraft, improvementStatus: e.target.value })}
                              className="w-full py-2 px-2.5 border border-slate-300 rounded-md bg-white"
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

                  const positive = isImprovementPositive(record.improvementStatus);
                  const assessedText =
                    record.assessed === true
                      ? 'Yes'
                      : record.assessed === false
                        ? 'No'
                        : isBeneficiaryAssessed(record)
                          ? 'Yes'
                          : '—';

                  return (
                    <article key={`m-${record.beneficiaryId}-${originalIndex}`} className="p-4 space-y-2.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-mono tabular-nums font-semibold text-navy-900 text-sm">
                              {record.beneficiaryId}
                            </span>
                            <span aria-hidden="true" className="text-slate-300">·</span>
                            <span className="text-xs text-slate-600">{record.enrolmentMonth}</span>
                          </div>
                          <p className="text-xs text-slate-600 mt-0.5">
                            {record.programmeStatus}
                            <span aria-hidden="true" className="mx-1.5 text-slate-300">·</span>
                            Assessed: <strong className="font-medium text-navy-900">{assessedText}</strong>
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleStartEdit(originalIndex)}
                            aria-label={`Edit ${record.beneficiaryId}`}
                            className="inline-flex items-center justify-center w-10 h-10 rounded-lg text-slate-500 hover:text-teal-700 hover:bg-teal-50 transition-colors"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTargetIndex(originalIndex)}
                            aria-label={`Delete ${record.beneficiaryId}`}
                            className="inline-flex items-center justify-center w-10 h-10 rounded-lg text-slate-500 hover:text-red-700 hover:bg-red-50 transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                      <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100 text-xs">
                        <div>
                          <span className="block text-[11px] text-slate-500">Baseline</span>
                          <span className="font-mono tabular-nums font-medium text-slate-800">
                            {record.baselineAssessmentScore !== null
                              ? formatNumber(record.baselineAssessmentScore, 1).replace(/\.0$/, '')
                              : '—'}
                          </span>
                        </div>
                        <div>
                          <span className="block text-[11px] text-slate-500">Latest</span>
                          <span className="font-mono tabular-nums font-semibold text-navy-900">
                            {record.latestAssessmentScore !== null
                              ? formatNumber(record.latestAssessmentScore, 1).replace(/\.0$/, '')
                              : '—'}
                          </span>
                        </div>
                        <div className="text-right">
                          <span className="block text-[11px] text-slate-500">Outcome</span>
                          <span className={`font-semibold ${positive ? 'text-emerald-700' : 'text-slate-600'}`}>
                            {record.improvementStatus}
                          </span>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>

              {/* Tablet & Desktop Sortable Table */}
              <div className="hidden md:block overflow-x-auto scroll-touch">
                <table className="w-full text-sm text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                      <th className="py-3 px-6 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => toggleSort('beneficiaryId')}
                          className="inline-flex items-center gap-1.5 hover:text-navy-900"
                        >
                          Beneficiary ID
                          {renderSortIcon('beneficiaryId')}
                        </button>
                      </th>
                      <th className="py-3 px-4 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => toggleSort('enrolmentMonth')}
                          className="inline-flex items-center gap-1.5 hover:text-navy-900"
                        >
                          Enrolment Month
                          {renderSortIcon('enrolmentMonth')}
                        </button>
                      </th>
                      <th className="py-3 px-4 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => toggleSort('programmeStatus')}
                          className="inline-flex items-center gap-1.5 hover:text-navy-900"
                        >
                          Programme Status
                          {renderSortIcon('programmeStatus')}
                        </button>
                      </th>
                      <th className="py-3 px-4 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => toggleSort('assessed')}
                          className="inline-flex items-center gap-1.5 hover:text-navy-900"
                        >
                          Assessed
                          {renderSortIcon('assessed')}
                        </button>
                      </th>
                      <th className="py-3 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => toggleSort('baselineAssessmentScore')}
                          className="inline-flex items-center justify-end gap-1.5 hover:text-navy-900 ml-auto"
                        >
                          Baseline Score
                          {renderSortIcon('baselineAssessmentScore')}
                        </button>
                      </th>
                      <th className="py-3 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => toggleSort('latestAssessmentScore')}
                          className="inline-flex items-center justify-end gap-1.5 hover:text-navy-900 ml-auto"
                        >
                          Latest Score
                          {renderSortIcon('latestAssessmentScore')}
                        </button>
                      </th>
                      <th className="py-3 px-4 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => toggleSort('improvementStatus')}
                          className="inline-flex items-center gap-1.5 hover:text-navy-900"
                        >
                          Improvement Status
                          {renderSortIcon('improvementStatus')}
                        </button>
                      </th>
                      <th className="py-3 px-4 text-right whitespace-nowrap">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredIndexed.map(({ record, originalIndex }) => {
                      const isEditing = editingIndex === originalIndex;
                      if (isEditing) {
                        return (
                          <tr key={`edit-${originalIndex}`} className="bg-teal-50/40">
                            <td className="py-2 px-4">
                              <input
                                type="text"
                                aria-label="Beneficiary ID"
                                value={editDraft.beneficiaryId}
                                onChange={(e) => setEditDraft({ ...editDraft, beneficiaryId: e.target.value })}
                                className="w-24 py-1 px-2 text-xs font-mono border border-slate-300 rounded bg-white"
                              />
                            </td>
                            <td className="py-2 px-3">
                              <input
                                type="text"
                                aria-label="Enrolment Month"
                                value={editDraft.enrolmentMonth}
                                onChange={(e) => setEditDraft({ ...editDraft, enrolmentMonth: e.target.value })}
                                className="w-24 py-1 px-2 text-xs border border-slate-300 rounded bg-white"
                              />
                            </td>
                            <td className="py-2 px-3">
                              <input
                                type="text"
                                aria-label="Programme Status"
                                value={editDraft.programmeStatus}
                                onChange={(e) => setEditDraft({ ...editDraft, programmeStatus: e.target.value })}
                                className="w-24 py-1 px-2 text-xs border border-slate-300 rounded bg-white"
                              />
                            </td>
                            <td className="py-2 px-3">
                              <select
                                aria-label="Assessed"
                                value={editDraft.assessed}
                                onChange={(e) => setEditDraft({ ...editDraft, assessed: e.target.value })}
                                className="py-1 px-1.5 text-xs border border-slate-300 rounded bg-white"
                              >
                                <option value="Yes">Yes</option>
                                <option value="No">No</option>
                                <option value="">No data</option>
                              </select>
                            </td>
                            <td className="py-2 px-3 text-right">
                              <input
                                type="number"
                                min="0"
                                step="any"
                                aria-label="Baseline Score"
                                value={editDraft.baselineAssessmentScore}
                                onChange={(e) => setEditDraft({ ...editDraft, baselineAssessmentScore: e.target.value })}
                                className="w-16 py-1 px-1.5 text-xs text-right font-mono border border-slate-300 rounded bg-white"
                              />
                            </td>
                            <td className="py-2 px-3 text-right">
                              <input
                                type="number"
                                min="0"
                                step="any"
                                aria-label="Latest Score"
                                value={editDraft.latestAssessmentScore}
                                onChange={(e) => setEditDraft({ ...editDraft, latestAssessmentScore: e.target.value })}
                                className="w-16 py-1 px-1.5 text-xs text-right font-mono border border-slate-300 rounded bg-white"
                              />
                            </td>
                            <td className="py-2 px-3">
                              <input
                                type="text"
                                aria-label="Improvement Status"
                                value={editDraft.improvementStatus}
                                onChange={(e) => setEditDraft({ ...editDraft, improvementStatus: e.target.value })}
                                className="w-28 py-1 px-2 text-xs border border-slate-300 rounded bg-white"
                              />
                            </td>
                            <td className="py-2 px-4 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={handleSaveEdit}
                                  aria-label="Save changes"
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

                      const positive = isImprovementPositive(record.improvementStatus);
                      const assessedText =
                        record.assessed === true
                          ? 'Yes'
                          : record.assessed === false
                            ? 'No'
                            : isBeneficiaryAssessed(record)
                              ? 'Yes'
                              : '—';
                      return (
                        <tr
                          key={`${record.beneficiaryId}-${originalIndex}`}
                          className="hover:bg-slate-50/80 transition-colors"
                        >
                          <td className="py-3 px-6 font-mono tabular-nums font-medium text-navy-900 whitespace-nowrap">
                            {record.beneficiaryId}
                          </td>
                          <td className="py-3 px-4 text-slate-700 whitespace-nowrap">
                            {record.enrolmentMonth}
                          </td>
                          <td className="py-3 px-4 text-slate-700 whitespace-nowrap">
                            {record.programmeStatus}
                          </td>
                          <td className="py-3 px-4 text-slate-700 whitespace-nowrap">
                            {assessedText}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                            {record.baselineAssessmentScore !== null
                              ? formatNumber(record.baselineAssessmentScore, 1).replace(/\.0$/, '')
                              : '—'}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-navy-900">
                            {record.latestAssessmentScore !== null
                              ? formatNumber(record.latestAssessmentScore, 1).replace(/\.0$/, '')
                              : '—'}
                          </td>
                          <td
                            className={`py-3 px-4 font-medium whitespace-nowrap ${
                              positive ? 'text-emerald-700' : 'text-slate-600'
                            }`}
                          >
                            {record.improvementStatus}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleStartEdit(originalIndex)}
                                aria-label={`Edit ${record.beneficiaryId}`}
                                className="inline-flex items-center justify-center w-7 h-7 rounded text-slate-500 hover:text-teal-700 hover:bg-teal-50 transition-colors"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTargetIndex(originalIndex)}
                                aria-label={`Delete ${record.beneficiaryId}`}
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
              <div className="px-6 py-3 bg-slate-50 border-t border-slate-200 text-xs text-slate-600 flex flex-wrap items-center justify-between gap-2">
                <span>
                  Note: Assessment score changes indicate observed progress, not proof of programme-caused improvement.
                </span>
                <span className="font-mono tabular-nums">
                  Showing {filteredRecords.length} of {beneficiaries.length}
                </span>
              </div>
            </div>
          )}
        </>
      )}

      <ConfirmModal
        open={deleteTargetIndex !== null}
        title="Delete beneficiary record?"
        description={
          deleteTargetIndex !== null && beneficiaries[deleteTargetIndex]
            ? `Remove anonymous record ${beneficiaries[deleteTargetIndex].beneficiaryId} from the dashboard? You can undo this later in Import & Edit History.`
            : ''
        }
        confirmLabel="Delete Record"
        cancelLabel="Cancel"
        destructive
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTargetIndex(null)}
      />
    </div>
  );
}
