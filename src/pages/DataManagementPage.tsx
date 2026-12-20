import { useRef, useState } from 'react';
import type { ChangeEvent, DragEvent } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Bookmark,
  Check,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  History,
  RotateCcw,
  ShieldAlert,
  Trash2,
  Undo2,
  Upload,
  X,
} from 'lucide-react';
import { ConfirmModal } from '../components/ConfirmModal';
import type {
  AnyDatasetRecord,
  AttendanceRecord,
  ColumnMappingPreset,
  DatasetType,
  ImportHistoryEntry,
  ImportMode,
  MatchConfidence,
  PageId,
  ParsedImportResult,
  ProgrammeDataset,
} from '../types/programme';
import { rollupDailyAttendanceToMonthly } from '../utils/analytics';
import {
  DATASET_SCHEMAS,
  applyMappingPreset,
  deleteMappingPreset,
  downloadBrightStartTestCsv,
  downloadBrightStartTestWorkbook,
  downloadDatasetCsv,
  downloadFullExcelWorkbook,
  excludeSensitiveHeader,
  loadMappingPresets,
  parseCsvFile,
  parseExcelWorkbook,
  revalidateImportResult,
  saveMappingPreset,
  updateColumnMapping,
} from '../utils/importExport';

interface DataManagementPageProps {
  dataset: ProgrammeDataset;
  history: ImportHistoryEntry[];
  onApplyImport: (
    results: ParsedImportResult<AnyDatasetRecord>[],
    mode: ImportMode,
    options?: { rollupDailyAttendance?: boolean }
  ) => void;
  onUndoHistory: (entry: ImportHistoryEntry) => void;
  onClearHistory: () => void;
  onResetSampleClick: () => void;
  onNavigate?: (page: PageId) => void;
}

const DATASET_ORDER: DatasetType[] = [
  'summary',
  'beneficiaries',
  'activities',
  'attendance',
];

function getConfidenceText(confidence: MatchConfidence, required: boolean) {
  if (confidence === 'exact') {
    return { label: 'Matched automatically', className: 'text-emerald-700' };
  }
  if (confidence === 'similar') {
    return { label: 'Please check this match', className: 'text-amber-700 font-medium' };
  }
  if (confidence === 'manual') {
    return { label: 'Selected by you', className: 'text-teal-700' };
  }
  return {
    label: required ? 'Required — not matched yet' : 'Optional — leave blank if missing',
    className: required ? 'text-red-700 font-medium' : 'text-slate-500',
  };
}

function getMappedPreviewValue(
  record: AnyDatasetRecord,
  fieldKey: string
): string {
  const val = (record as unknown as Record<string, unknown>)[fieldKey];
  if (val === null || val === undefined || String(val).trim() === '') {
    return 'No data';
  }
  if (typeof val === 'boolean') {
    return val ? 'Yes' : 'No';
  }
  return String(val);
}

export function DataManagementPage({
  dataset,
  history,
  onApplyImport,
  onUndoHistory,
  onClearHistory,
  onResetSampleClick,
  onNavigate,
}: DataManagementPageProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedType, setSelectedType] = useState<DatasetType | 'auto'>('auto');
  const [importMode, setImportMode] = useState<ImportMode>('replace');
  const [rollupDaily, setRollupDaily] = useState(true);
  const [pendingResults, setPendingResults] = useState<
    ParsedImportResult<AnyDatasetRecord>[]
  >([]);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [importSuccess, setImportSuccess] = useState<string | null>(null);
  const [isParsing, setIsParsing] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [presets, setPresets] = useState<ColumnMappingPreset[]>(() => loadMappingPresets());
  const [presetNameInput, setPresetNameInput] = useState<Record<number, string>>({});
  const [presetFeedback, setPresetFeedback] = useState<string | null>(null);
  const [undoTarget, setUndoTarget] = useState<ImportHistoryEntry | null>(null);

  const processFile = async (file: File) => {
    setUploadError(null);
    setImportSuccess(null);
    setPendingResults([]);
    setIsParsing(true);

    try {
      const lowerName = file.name.toLowerCase();
      if (lowerName.endsWith('.csv')) {
        const result = await parseCsvFile(file, selectedType);
        setPendingResults([result]);
      } else if (lowerName.endsWith('.xlsx') || lowerName.endsWith('.xls')) {
        const results = await parseExcelWorkbook(file);
        if (results.length === 0) {
          setUploadError('The selected Excel workbook contains no readable worksheets.');
        } else {
          setPendingResults(results);
        }
      } else {
        setUploadError(
          `Unsupported file format for "${file.name}". Please upload a .csv, .xlsx, or .xls file.`
        );
      }
    } catch (err) {
      setUploadError(
        err instanceof Error
          ? err.message
          : 'Could not read the selected file. Please verify it is a valid CSV or Excel spreadsheet.'
      );
    } finally {
      setIsParsing(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    void processFile(file);
  };

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    setIsDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (!file) return;
    void processFile(file);
  };

  const handleRemapDatasetType = (index: number, nextType: DatasetType) => {
    setPendingResults((prev) =>
      prev.map((item, idx) =>
        idx === index ? revalidateImportResult(item, nextType) : item
      )
    );
  };

  const handleChangeColumnMapping = (
    resultIndex: number,
    fieldKey: string,
    selectedHeader: string
  ) => {
    setPendingResults((prev) =>
      prev.map((item, idx) =>
        idx === resultIndex
          ? updateColumnMapping(item, fieldKey, selectedHeader === '' ? null : selectedHeader)
          : item
      )
    );
  };

  const handleExcludeHeader = (resultIndex: number, header: string) => {
    setPendingResults((prev) =>
      prev.map((item, idx) =>
        idx === resultIndex ? excludeSensitiveHeader(item, header) : item
      )
    );
  };

  const handleSavePreset = (resultIndex: number) => {
    const result = pendingResults[resultIndex];
    const name = (presetNameInput[resultIndex] ?? '').trim();
    if (!result || !name) return;
    const updated = saveMappingPreset(name, result.datasetType, result.columnMapping);
    setPresets(updated);
    setPresetNameInput((prev) => ({ ...prev, [resultIndex]: '' }));
    setPresetFeedback(`Saved preset "${name}" for ${DATASET_SCHEMAS[result.datasetType].label}.`);
  };

  const handleApplyPreset = (resultIndex: number, presetId: string) => {
    const preset = presets.find((p) => p.id === presetId);
    if (!preset) return;
    setPendingResults((prev) =>
      prev.map((item, idx) =>
        idx === resultIndex ? applyMappingPreset(item, preset) : item
      )
    );
    setPresetFeedback(`Applied preset "${preset.name}". Check the mapping rows below.`);
  };

  const handleDeletePreset = (presetId: string) => {
    const updated = deleteMappingPreset(presetId);
    setPresets(updated);
  };

  const validPendingResults = pendingResults.filter((res) => res.isValid);
  const allMissingRequired = pendingResults.flatMap((res) => res.missingColumns);
  const hasAnyDailyAttendance = pendingResults.some(
    (res) => res.datasetType === 'attendance' && res.isDailyAttendanceDetected
  );
  const canConfirm =
    pendingResults.length > 0 &&
    validPendingResults.length > 0 &&
    (pendingResults.length === 1 ? allMissingRequired.length === 0 : true);

  const handleConfirmImport = () => {
    if (!canConfirm) return;
    onApplyImport(validPendingResults, importMode, {
      rollupDailyAttendance: hasAnyDailyAttendance && rollupDaily,
    });
    const summaryText = validPendingResults
      .map((res) => {
        const finalCount =
          res.datasetType === 'attendance' && res.isDailyAttendanceDetected && rollupDaily
            ? rollupDailyAttendanceToMonthly(res.records as AttendanceRecord[]).length
            : res.records.length;
        const rollupTag =
          res.datasetType === 'attendance' && res.isDailyAttendanceDetected && rollupDaily
            ? ' monthly rolled-up'
            : '';
        return `${finalCount}${rollupTag} ${DATASET_SCHEMAS[res.datasetType].label} row(s)`;
      })
      .join(', ');
    setImportSuccess(
      `Successfully ${importMode === 'replace' ? 'replaced data with' : 'added'} ${summaryText}. All dashboard indicators, charts, and tables have been updated. You can undo this change anytime from Import History below.${
        validPendingResults.length === 1 && validPendingResults[0].datasetType === 'summary' && dataset.attendanceRecords.length > 0
          ? ' Note: Because this was a single CSV, your previous Attendance Monitoring sheet is still loaded and takes priority for the Average Attendance card. Upload all sheets (.xlsx) to replace everything together.'
          : ''
      }`
    );
    setPendingResults([]);
    setPresetFeedback(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCancelPreview = () => {
    setPendingResults([]);
    setUploadError(null);
    setPresetFeedback(null);
  };

  const getRowCount = (type: DatasetType) => {
    if (type === 'summary') return dataset.programmeSummary.length;
    if (type === 'beneficiaries') return dataset.beneficiaries.length;
    if (type === 'activities') return dataset.activities.length;
    return dataset.attendanceRecords.length;
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <section className="pb-5 border-b border-navy-900/10 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-navy-900">
            Data Management
          </h2>
          <p className="text-sm text-slate-600 mt-1.5 max-w-2xl leading-relaxed">
            Follow four simple steps to bring in your CSV or Excel file — even when column names are different.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => downloadFullExcelWorkbook(dataset)}
            className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 text-sm font-semibold text-white bg-teal-600 hover:bg-teal-700 active:scale-[0.98] rounded-xl shadow-[0_3px_10px_rgba(13,148,136,0.2)] transition-all whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            Download Full Excel (.xlsx)
          </button>
          <button
            type="button"
            onClick={onResetSampleClick}
            className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 text-sm font-medium text-navy-900 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl transition-colors whitespace-nowrap"
          >
            <RotateCcw className="w-4 h-4 text-slate-600" />
            Reset to Sample Data
          </button>
        </div>
      </section>

      {/* Friendly 4-Step Progress Bar (reflects real current state) */}
      {(() => {
        const currentStep = importSuccess
          ? 4
          : pendingResults.length === 0
            ? 1
            : allMissingRequired.length > 0
              ? 2
              : canConfirm
                ? 3
                : 2;
        const steps = [
          { num: 1, label: 'Choose file', hint: 'CSV or Excel' },
          { num: 2, label: 'Match columns', hint: 'Check names' },
          { num: 3, label: 'Check', hint: 'Preview 5 rows' },
          { num: 4, label: 'Confirm', hint: 'Update dashboard' },
        ];
        return (
          <nav aria-label="Import steps" className="card-soft p-4 sm:p-5">
            <ol className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
              {steps.map((step) => {
                const isDone = importSuccess ? true : step.num < currentStep;
                const isCurrent = !importSuccess && step.num === currentStep;
                return (
                  <li
                    key={step.num}
                    aria-current={isCurrent ? 'step' : undefined}
                    className={`flex items-center gap-3 rounded-xl px-3 py-2.5 transition-colors ${
                      isCurrent
                        ? 'bg-teal-50 ring-1 ring-teal-200'
                        : isDone
                          ? 'bg-sage-50'
                          : 'bg-slate-50/70'
                    }`}
                  >
                    <span
                      className={`inline-flex items-center justify-center w-8 h-8 rounded-full text-xs font-bold shrink-0 ${
                        isDone
                          ? 'bg-sage-600 text-white'
                          : isCurrent
                            ? 'bg-teal-600 text-white'
                            : 'bg-white text-slate-500 border border-slate-200'
                      }`}
                    >
                      {isDone ? <Check className="w-4 h-4" /> : step.num}
                    </span>
                    <div className="min-w-0">
                      <p className="font-display text-sm font-semibold text-navy-900 leading-tight truncate">
                        {step.num}. {step.label}
                      </p>
                      <p className="text-[11px] text-slate-500 leading-tight mt-0.5 truncate">
                        {step.hint}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ol>
          </nav>
        );
      })()}

      {/* Success Banner */}
      {importSuccess && (
        <div
          role="status"
          className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-3">
            <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
            <p className="text-sm text-emerald-900 leading-relaxed">{importSuccess}</p>
          </div>
          <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('dashboard')}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-xl transition-colors whitespace-nowrap"
              >
                Open Dashboard
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setImportSuccess(null)}
              aria-label="Dismiss success message"
              className="p-2 text-emerald-700 hover:text-emerald-900 rounded-lg"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Drag-and-Drop Upload Card */}
      <section className="card-soft p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h3 className="font-display text-lg font-semibold text-navy-900">
              1. Choose your CSV or Excel file
            </h3>
            <p className="text-xs text-slate-600 mt-1">
              1. Choose file
              <span aria-hidden="true" className="mx-2 text-slate-300">·</span>
              2. Match columns
              <span aria-hidden="true" className="mx-2 text-slate-300">·</span>
              3. Check
              <span aria-hidden="true" className="mx-2 text-slate-300">·</span>
              4. Confirm
            </p>
          </div>
          <div className="flex items-center gap-2">
            <label htmlFor="dataset-type-select" className="text-xs font-medium text-slate-700 whitespace-nowrap">
              Dataset type
            </label>
            <select
              id="dataset-type-select"
              value={selectedType}
              onChange={(e) => setSelectedType(e.target.value as DatasetType | 'auto')}
              className="py-2 px-3 text-xs sm:text-sm border border-slate-300 rounded-md bg-white text-slate-800"
            >
              <option value="auto">Auto-detect from columns</option>
              <option value="summary">Programme Summary</option>
              <option value="beneficiaries">Beneficiaries</option>
              <option value="activities">Activities</option>
              <option value="attendance">Attendance Monitoring</option>
            </select>
          </div>
        </div>

        <input
          ref={fileInputRef}
          id="data-file-upload"
          type="file"
          accept=".csv,.xlsx,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
          onChange={handleFileChange}
          className="sr-only"
        />

        <div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              fileInputRef.current?.click();
            }
          }}
          role="button"
          tabIndex={0}
          aria-label="Upload CSV or Excel file by dragging and dropping or clicking to browse"
          className={`cursor-pointer rounded-xl border-2 border-dashed px-6 py-10 text-center transition-colors ${
            isDragging
              ? 'border-teal-500 bg-teal-50/70'
              : 'border-slate-300 bg-slate-50/60 hover:border-teal-400 hover:bg-teal-50/30'
          }`}
        >
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-white border border-slate-200 text-teal-700 mb-4 shadow-xs">
            <Upload className="w-5 h-5" />
          </div>
          <p className="text-sm sm:text-base font-semibold text-navy-900">
            {isParsing
              ? 'Reading your file...'
              : isDragging
                ? 'Drop your file here to map columns'
                : 'Drag and drop your CSV or Excel file here'}
          </p>
          <p className="text-xs sm:text-sm text-slate-600 mt-1.5">
            Supports <span className="font-mono text-xs">.csv</span>, <span className="font-mono text-xs">.xlsx</span>, and <span className="font-mono text-xs">.xls</span> files with different column names
          </p>
          <span className="mt-5 inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-navy-900 hover:bg-navy-800 rounded-md transition-colors">
            Browse Files
          </span>
        </div>

        <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
            Need a ready-made fictional file to test? Download the <strong className="font-semibold text-navy-900">BrightStart</strong> sample (6 months, matched tables):
          </p>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={downloadBrightStartTestWorkbook}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 text-xs font-semibold text-teal-800 bg-white border border-teal-200 hover:bg-teal-50 rounded-xl transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Test Excel (.xlsx)
            </button>
            <button
              type="button"
              onClick={downloadBrightStartTestCsv}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 text-xs font-semibold text-navy-900 bg-white border border-slate-200 hover:bg-slate-100 rounded-xl transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Test CSV
            </button>
          </div>
        </div>

        {uploadError && (
          <div
            role="alert"
            className="bg-red-50 border border-red-200 rounded-lg p-4 flex items-start gap-3"
          >
            <AlertCircle className="w-5 h-5 text-red-700 shrink-0 mt-0.5" />
            <p className="text-sm text-red-900">{uploadError}</p>
          </div>
        )}
      </section>

      {/* Column Mapping + Validation + First 5 Rows Preview */}
      {pendingResults.length > 0 && (
        <section className="card-soft overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/70">
            <div>
              <h3 className="font-display text-base font-semibold text-navy-900">
                2–4. Match columns, check preview &amp; confirm
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                File: <strong className="text-navy-900">{pendingResults[0].fileName}</strong>
                {pendingResults.length > 1 && ` · ${pendingResults.length} worksheets found`}
                <span aria-hidden="true" className="mx-1.5 text-slate-300">·</span>
                Dashboard updates only after you click Confirm Import.
              </p>
            </div>
            <button
              type="button"
              onClick={handleCancelPreview}
              className="text-xs font-medium text-slate-600 hover:text-navy-900 underline underline-offset-2 self-start sm:self-auto"
            >
              Cancel upload
            </button>
          </div>

          <div className="divide-y divide-slate-200">
            {pendingResults.map((result, idx) => {
              const schema = DATASET_SCHEMAS[result.datasetType];
              const isAttendanceRollupActive =
                result.datasetType === 'attendance' &&
                Boolean(result.isDailyAttendanceDetected) &&
                rollupDaily;
              const previewRecords = isAttendanceRollupActive
                ? rollupDailyAttendanceToMonthly(result.records as AttendanceRecord[])
                : result.records;
              const mappedPreviewRows = previewRecords.slice(0, 5);
              const needsReviewCount = schema.columns.filter(
                (col) => result.matchSuggestions[col.key] === 'similar'
              ).length;
              const matchingPresets = presets.filter((p) => p.datasetType === result.datasetType);
              const privacyWarnings = result.privacyWarnings ?? [];

              return (
                <div key={`${result.sheetName ?? 'csv'}-${idx}`} className="p-6 space-y-6">
                  {/* Worksheet / Dataset Header */}
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <span className="inline-flex items-center justify-center w-10 h-10 rounded-lg bg-teal-50 text-teal-700 shrink-0">
                        <FileSpreadsheet className="w-5 h-5" />
                      </span>
                      <div>
                        <h4 className="text-sm font-semibold text-navy-900">
                          {result.sheetName ? `${result.sheetName} → ` : ''}
                          {schema.label}
                        </h4>
                        <p className="text-xs text-slate-600 tabular-nums mt-0.5">
                          {result.headers.length} column(s) in file
                          <span aria-hidden="true" className="mx-1.5 text-slate-300">·</span>
                          {result.rawRows.length} data row(s) found
                          {needsReviewCount > 0 && (
                            <>
                              <span aria-hidden="true" className="mx-1.5 text-slate-300">·</span>
                              <span className="text-amber-700 font-medium">
                                {needsReviewCount} suggested match{needsReviewCount === 1 ? '' : 'es'} to check
                              </span>
                            </>
                          )}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <label
                        htmlFor={`remap-type-${idx}`}
                        className="text-xs font-medium text-slate-600 whitespace-nowrap"
                      >
                        Dataset type
                      </label>
                      <select
                        id={`remap-type-${idx}`}
                        value={result.datasetType}
                        onChange={(e) =>
                          handleRemapDatasetType(idx, e.target.value as DatasetType)
                        }
                        className="py-1.5 px-2.5 text-xs font-medium border border-slate-300 rounded-md bg-white text-navy-900"
                      >
                        <option value="summary">Programme Summary</option>
                        <option value="beneficiaries">Beneficiaries</option>
                        <option value="activities">Activities</option>
                        <option value="attendance">Attendance Monitoring</option>
                      </select>
                    </div>
                  </div>

                  {/* Privacy Warning Banner */}
                  {privacyWarnings.length > 0 && (
                    <div
                      role="alert"
                      className="bg-amber-50 border border-amber-300 rounded-lg p-4 space-y-2.5"
                    >
                      <div className="flex items-start gap-2.5">
                        <ShieldAlert className="w-5 h-5 text-amber-800 shrink-0 mt-0.5" />
                        <div className="space-y-1">
                          <p className="text-sm font-semibold text-amber-950">
                            Privacy Check: Possible personal details detected
                          </p>
                          <p className="text-xs text-amber-900 leading-relaxed">
                            This dashboard is designed for anonymous IDs (like <span className="font-mono">B001</span>). Uploaded data stays inside your browser, and unmapped columns are not imported — or you can remove flagged columns from this import below.
                          </p>
                        </div>
                      </div>
                      <ul className="space-y-1.5 pl-7">
                        {privacyWarnings.map((pw) => (
                          <li
                            key={pw.header}
                            className="flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900 bg-white/70 border border-amber-200 rounded-md px-3 py-1.5"
                          >
                            <span>
                              <strong className="font-mono text-amber-950">{pw.header}</strong>
                              <span aria-hidden="true" className="mx-1.5 text-amber-400">·</span>
                              {pw.reason}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleExcludeHeader(idx, pw.header)}
                              className="font-semibold text-amber-900 hover:text-red-700 underline underline-offset-2 whitespace-nowrap"
                            >
                              Remove from import
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {(result.excludedHeaders?.length ?? 0) > 0 && (
                    <p className="text-xs text-emerald-700">
                      Excluded column(s) for privacy: <span className="font-mono">{result.excludedHeaders?.join(', ')}</span>
                    </p>
                  )}

                  {/* Daily Attendance Rollup Option */}
                  {result.datasetType === 'attendance' && result.isDailyAttendanceDetected && (
                    <div className="bg-teal-50/70 border border-teal-200 rounded-lg p-4 flex items-start gap-3">
                      <input
                        id={`rollup-daily-${idx}`}
                        type="checkbox"
                        checked={rollupDaily}
                        onChange={(e) => setRollupDaily(e.target.checked)}
                        className="mt-1 accent-teal-600"
                      />
                      <label htmlFor={`rollup-daily-${idx}`} className="text-xs text-navy-900 cursor-pointer space-y-1">
                        <span className="block font-semibold text-sm">
                          Daily attendance entries detected — roll up into monthly totals?
                        </span>
                        <span className="block text-slate-700 leading-relaxed">
                          When checked, {result.records.length} daily rows will be combined into {result.dailyAttendanceMonthCount} monthly row(s) using weighted attendance percentages (sum of present ÷ sum of total records). Uncheck to keep each day row individually.
                        </span>
                      </label>
                    </div>
                  )}

                  {/* Step 2: Column Mapping Table + Saved Presets */}
                  {result.headers.length > 0 && (
                    <div className="space-y-3">
                      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3">
                        <div>
                          <h5 className="text-sm font-semibold text-navy-900">
                            Column Mapping
                          </h5>
                          <p className="text-xs text-slate-600 mt-0.5">
                            We tried to match your columns automatically. Review each row below and adjust any dropdown if needed.
                          </p>
                        </div>

                        {/* Mapping Preset Controls */}
                        <div className="flex flex-wrap items-center gap-2">
                          {matchingPresets.length > 0 && (
                            <select
                              aria-label="Apply saved column mapping preset"
                              defaultValue=""
                              onChange={(e) => {
                                if (e.target.value) {
                                  handleApplyPreset(idx, e.target.value);
                                  e.target.value = '';
                                }
                              }}
                              className="py-1.5 px-2.5 text-xs border border-slate-300 rounded-md bg-white text-slate-800"
                            >
                              <option value="">Apply saved preset...</option>
                              {matchingPresets.map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.name}
                                </option>
                              ))}
                            </select>
                          )}
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={presetNameInput[idx] ?? ''}
                              onChange={(e) =>
                                setPresetNameInput((prev) => ({
                                  ...prev,
                                  [idx]: e.target.value,
                                }))
                              }
                              placeholder="Preset name..."
                              aria-label="New mapping preset name"
                              className="py-1.5 px-2.5 text-xs border border-slate-300 rounded-md bg-white text-slate-800 w-36"
                            />
                            <button
                              type="button"
                              onClick={() => handleSavePreset(idx)}
                              disabled={!(presetNameInput[idx] ?? '').trim()}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-navy-900 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 disabled:cursor-not-allowed rounded-md transition-colors whitespace-nowrap"
                            >
                              <Bookmark className="w-3.5 h-3.5" />
                              Save Preset
                            </button>
                          </div>
                        </div>
                      </div>
                      {presetFeedback && (
                        <p className="text-xs text-teal-700">{presetFeedback}</p>
                      )}
                      <div className="overflow-x-auto scroll-touch border border-slate-200 rounded-lg">
                        <table className="w-full text-sm text-left border-collapse">
                          <thead>
                            <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                              <th className="py-2.5 px-4">Our Column</th>
                              <th className="py-2.5 px-4">Column in Your File</th>
                              <th className="py-2.5 px-4">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {schema.columns.map((col) => {
                              const selectedHeader = result.columnMapping[col.key] ?? '';
                              const confidence = result.matchSuggestions[col.key] ?? 'unmatched';
                              const confInfo = getConfidenceText(confidence, col.required);
                              const missingRequired = col.required && !selectedHeader;

                              return (
                                <tr
                                  key={col.key}
                                  className={missingRequired ? 'bg-red-50/40' : 'hover:bg-slate-50/60'}
                                >
                                  <td className="py-3 px-4 align-middle">
                                    <div className="font-mono text-xs font-semibold text-navy-900">
                                      {col.csvField}
                                    </div>
                                    <div className="text-xs text-slate-500 mt-0.5">
                                      {col.label}
                                      <span aria-hidden="true" className="mx-1.5 text-slate-300">·</span>
                                      <span className={col.required ? 'text-navy-900 font-medium' : 'text-slate-400'}>
                                        {col.required ? 'Required' : 'Optional'}
                                      </span>
                                    </div>
                                  </td>
                                  <td className="py-3 px-4 align-middle">
                                    <label htmlFor={`map-${idx}-${col.key}`} className="sr-only">
                                      Select uploaded column for {col.csvField}
                                    </label>
                                    <select
                                      id={`map-${idx}-${col.key}`}
                                      value={selectedHeader}
                                      onChange={(e) =>
                                        handleChangeColumnMapping(idx, col.key, e.target.value)
                                      }
                                      className={`w-full min-w-[160px] max-w-full sm:max-w-xs py-2 px-3 text-sm border rounded-md bg-white text-slate-800 ${
                                        missingRequired
                                          ? 'border-red-300'
                                          : confidence === 'similar'
                                            ? 'border-amber-300'
                                            : 'border-slate-300'
                                      }`}
                                    >
                                      <option value="">— Not mapped —</option>
                                      {result.headers.map((header) => (
                                        <option key={header} value={header}>
                                          {header}
                                        </option>
                                      ))}
                                    </select>
                                  </td>
                                  <td className="py-3 px-4 align-middle text-xs whitespace-nowrap">
                                    <span className={`inline-flex items-center gap-1.5 ${confInfo.className}`}>
                                      {confidence === 'exact' || confidence === 'manual' ? (
                                        <Check className="w-3.5 h-3.5 shrink-0" />
                                      ) : confidence === 'similar' ? (
                                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                                      ) : col.required ? (
                                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                                      ) : null}
                                      {confInfo.label}
                                    </span>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {/* Missing Required Columns Validation Message */}
                  {result.missingColumns.length > 0 && (
                    <div role="alert" className="bg-red-50 border border-red-200 rounded-lg p-4 space-y-1.5">
                      <p className="text-xs font-semibold text-red-900 inline-flex items-center gap-1.5">
                        <AlertCircle className="w-4 h-4 shrink-0" />
                        Please match all required columns before continuing:
                      </p>
                      <ul className="text-xs text-red-800 space-y-1 list-disc list-inside">
                        {result.missingColumns.map((csvField) => (
                          <li key={csvField}>Please choose a column for {csvField}.</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Row Data Checks Summary (only once required columns are mapped) */}
                  {result.missingColumns.length === 0 && (
                    <div className="space-y-4">
                      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 py-3 px-4 rounded-lg bg-slate-50 border border-slate-200 text-xs">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 tabular-nums">
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                          {result.records.length} row{result.records.length === 1 ? '' : 's'} accepted
                        </span>
                        <span
                          className={`inline-flex items-center gap-1.5 font-semibold tabular-nums ${
                            result.rejectedRows.length > 0 ? 'text-red-700' : 'text-slate-600'
                          }`}
                        >
                          <AlertCircle className="w-4 h-4 shrink-0" />
                          {result.rejectedRows.length} row{result.rejectedRows.length === 1 ? '' : 's'} rejected
                        </span>
                        {result.warnings.length > 0 && (
                          <span className="inline-flex items-center gap-1.5 font-semibold text-amber-700 tabular-nums">
                            <AlertTriangle className="w-4 h-4 shrink-0" />
                            {result.warnings.length} warning{result.warnings.length === 1 ? '' : 's'}
                          </span>
                        )}
                      </div>

                      {/* Rejected Rows Details */}
                      {result.rejectedRows.length > 0 && (
                        <div className="bg-red-50 border border-red-200 rounded-lg p-4 space-y-1.5">
                          <p className="text-xs font-semibold text-red-900">
                            Rejected rows (these will not be imported):
                          </p>
                          <ul className="text-xs text-red-800 space-y-1 list-disc list-inside max-h-40 overflow-y-auto">
                            {result.rejectedRows.slice(0, 20).map((rej) => (
                              <li key={rej.row}>
                                Row {rej.row}: {rej.reasons.join('; ')}
                              </li>
                            ))}
                            {result.rejectedRows.length > 20 && (
                              <li>And {result.rejectedRows.length - 20} more rejected row(s)...</li>
                            )}
                          </ul>
                        </div>
                      )}

                      {/* Warnings */}
                      {result.warnings.length > 0 && (
                        <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 space-y-1.5">
                          <p className="text-xs font-semibold text-amber-900">
                            Warnings (rows can still be imported):
                          </p>
                          <ul className="text-xs text-amber-800 space-y-1 list-disc list-inside max-h-32 overflow-y-auto">
                            {result.warnings.slice(0, 10).map((issue, i) => (
                              <li key={i}>
                                Row {issue.row} ({issue.field}): {issue.message}
                              </li>
                            ))}
                            {result.warnings.length > 10 && (
                              <li>And {result.warnings.length - 10} more warning(s)...</li>
                            )}
                          </ul>
                        </div>
                      )}

                      {/* First 5 Rows Preview AFTER Mapping */}
                      <div className="space-y-2">
                        <h5 className="text-sm font-semibold text-navy-900">
                          {isAttendanceRollupActive
                            ? `Preview After Mapping & Monthly Rollup (first 5 of ${previewRecords.length} month(s))`
                            : 'Preview After Mapping (first 5 accepted rows)'}
                        </h5>
                        {mappedPreviewRows.length === 0 ? (
                          <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg p-4">
                            No valid rows are available to preview yet. Review the rejected rows or adjust your column mapping above.
                          </p>
                        ) : (
                          <div className="overflow-x-auto scroll-touch border border-slate-200 rounded-lg">
                            <table className="w-full text-xs text-left border-collapse">
                              <thead>
                                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                                  {schema.columns.map((col) => (
                                    <th key={col.key} className="py-2.5 px-3 font-mono font-semibold whitespace-nowrap">
                                      {col.csvField}
                                    </th>
                                  ))}
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100">
                                {mappedPreviewRows.map((record, rowIndex) => (
                                  <tr key={rowIndex} className="hover:bg-slate-50/70">
                                    {schema.columns.map((col) => {
                                      const display = getMappedPreviewValue(record, col.key);
                                      const isNoData = display === 'No data';
                                      return (
                                        <td
                                          key={col.key}
                                          className={`py-2 px-3 whitespace-nowrap ${
                                            isNoData
                                              ? 'text-slate-400 italic'
                                              : 'text-slate-800 font-mono tabular-nums'
                                          }`}
                                        >
                                          {display}
                                        </td>
                                      );
                                    })}
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                        {previewRecords.length > 5 && (
                          <p className="text-xs text-slate-500">
                            Showing first 5 of {previewRecords.length} rows. Missing values are kept as &ldquo;No data&rdquo; and never invented.
                          </p>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Import Choice & Confirm Footer */}
          <div className="px-6 py-5 bg-slate-50 border-t border-slate-200 space-y-4">
            <fieldset className="space-y-2.5">
              <legend className="text-sm font-semibold text-navy-900">
                Choose how to import accepted records
              </legend>
              <div className="flex flex-col sm:flex-row gap-4">
                <label className="flex items-start gap-2.5 text-sm text-slate-700 cursor-pointer">
                  <input
                    type="radio"
                    name="import-mode"
                    value="replace"
                    checked={importMode === 'replace'}
                    onChange={() => setImportMode('replace')}
                    className="mt-1 accent-teal-600"
                  />
                  <span>
                    <strong className="font-semibold text-navy-900">Replace Existing Data</strong>
                    <span className="block text-xs text-slate-500 mt-0.5">
                      Replaces only the matching dataset(s) included in this upload.
                    </span>
                  </span>
                </label>
                <label className="flex items-start gap-2.5 text-sm text-slate-700 cursor-pointer">
                  <input
                    type="radio"
                    name="import-mode"
                    value="append"
                    checked={importMode === 'append'}
                    onChange={() => setImportMode('append')}
                    className="mt-1 accent-teal-600"
                  />
                  <span>
                    <strong className="font-semibold text-navy-900">Add Records to Existing Data</strong>
                    <span className="block text-xs text-slate-500 mt-0.5">
                      Appends the accepted rows below your currently loaded records.
                    </span>
                  </span>
                </label>
              </div>
            </fieldset>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={handleConfirmImport}
                disabled={!canConfirm}
                className="px-5 py-2.5 text-sm font-semibold text-white bg-teal-600 hover:bg-teal-700 disabled:bg-slate-300 disabled:cursor-not-allowed rounded-md transition-colors"
              >
                {!canConfirm
                  ? 'Match required columns to confirm'
                  : `Confirm Import (${validPendingResults.reduce((s, r) => s + r.records.length, 0)} accepted row${validPendingResults.reduce((s, r) => s + r.records.length, 0) === 1 ? '' : 's'})`}
              </button>
              <button
                type="button"
                onClick={handleCancelPreview}
                className="px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors"
              >
                Cancel
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Currently Loaded Datasets */}
      <section aria-label="Currently loaded datasets" className="space-y-3">
        <h3 className="text-base font-semibold text-navy-900">
          Currently Loaded Datasets
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {DATASET_ORDER.map((type) => {
            const schema = DATASET_SCHEMAS[type];
            const count = getRowCount(type);
            return (
              <div
                key={type}
                className="card-soft card-soft-hover p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-sm font-semibold text-navy-900">{schema.label}</h4>
                    <span className="font-mono tabular-nums text-xs font-medium text-slate-600">
                      {count} {count === 1 ? 'row' : 'rows'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                    {schema.description}
                  </p>
                </div>
                <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                  <span
                    className={`text-xs font-medium ${
                      count > 0 ? 'text-emerald-700' : 'text-amber-700'
                    }`}
                  >
                    {count > 0 ? 'Loaded' : 'No data'}
                  </span>
                  <button
                    type="button"
                    onClick={() => downloadDatasetCsv(type, dataset)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 hover:text-teal-600 whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    {count > 0 ? 'Download CSV' : 'Sample Template'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Saved Mapping Presets */}
      {presets.length > 0 && (
        <section className="card-soft p-6 space-y-3">
          <div className="flex items-center gap-2">
            <Bookmark className="w-4 h-4 text-teal-700" />
            <h3 className="text-base font-semibold text-navy-900">
              Saved Column Mapping Presets
            </h3>
          </div>
          <p className="text-xs text-slate-600">
            Reuse saved mappings when uploading recurring files from partner centres or schools.
          </p>
          <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
            {presets.map((preset) => (
              <div
                key={preset.id}
                className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div>
                  <span className="font-semibold text-navy-900">{preset.name}</span>
                  <span aria-hidden="true" className="mx-2 text-slate-300">·</span>
                  <span className="text-slate-600">
                    {DATASET_SCHEMAS[preset.datasetType].label}
                  </span>
                  <span aria-hidden="true" className="mx-2 text-slate-300">·</span>
                  <span className="text-slate-500 tabular-nums">
                    {Object.values(preset.mapping).filter(Boolean).length} mapped columns
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeletePreset(preset.id)}
                  className="inline-flex items-center gap-1 text-slate-500 hover:text-red-700 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Import History & One-Click Undo */}
      <section className="card-soft p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-navy-900" />
            <h3 className="text-base font-semibold text-navy-900">
              Import &amp; Edit History
            </h3>
          </div>
          {history.length > 0 && (
            <button
              type="button"
              onClick={onClearHistory}
              className="text-xs font-medium text-slate-500 hover:text-red-700 underline underline-offset-2"
            >
              Clear history
            </button>
          )}
        </div>
        {history.length === 0 ? (
          <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg p-4">
            No uploads or manual edits recorded in this browser yet. Whenever you import a file, edit a row, or reset data, a snapshot is saved here so you can undo it in one click.
          </p>
        ) : (
          <div className="overflow-x-auto scroll-touch border border-slate-200 rounded-lg">
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                  <th className="py-2.5 px-4">Time</th>
                  <th className="py-2.5 px-4">Action</th>
                  <th className="py-2.5 px-4">Source / Details</th>
                  <th className="py-2.5 px-4 text-right">Rows</th>
                  <th className="py-2.5 px-4 text-right">Undo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {history.map((entry) => (
                  <tr key={entry.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                      {new Date(entry.timestamp).toLocaleString()}
                    </td>
                    <td className="py-3 px-4 font-medium text-navy-900 whitespace-nowrap">
                      {entry.action === 'import'
                        ? entry.mode === 'append'
                          ? 'Added CSV/Excel'
                          : 'Replaced with CSV/Excel'
                        : entry.action === 'edit'
                          ? 'Manual Edit'
                          : 'Reset to Sample'}
                    </td>
                    <td className="py-3 px-4 text-slate-700">
                      <span className="font-medium">{entry.fileName}</span>
                      <span aria-hidden="true" className="mx-1.5 text-slate-300">·</span>
                      <span className="text-slate-500">
                        {entry.datasetsAffected.map((t) => DATASET_SCHEMAS[t].label).join(', ')}
                      </span>
                      {entry.rollupApplied && (
                        <span className="text-teal-700 ml-1.5">· Daily rolled up</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                      <span className="text-emerald-700">{entry.acceptedCount} ok</span>
                      {entry.rejectedCount > 0 && (
                        <span className="text-red-700 ml-1.5">/ {entry.rejectedCount} rej</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setUndoTarget(entry)}
                        className="inline-flex items-center gap-1 font-semibold text-teal-700 hover:text-teal-600"
                      >
                        <Undo2 className="w-3.5 h-3.5" />
                        Undo
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Supported Column Formats */}
      <section className="card-soft p-6 space-y-4">
        <div>
          <h3 className="text-base font-semibold text-navy-900">
            Standard Column Formats
          </h3>
          <p className="text-xs text-slate-600 mt-1">
            You do not have to rename your spreadsheet headers before uploading — similar names like <span className="font-mono text-[11px]">Children Enrolled</span>, <span className="font-mono text-[11px]">Sessions Held</span>, <span className="font-mono text-[11px]">Avg Attendance</span>, and <span className="font-mono text-[11px]">Date</span> are matched automatically and can be adjusted in the mapping step.
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-6 text-xs text-slate-600">
          {DATASET_ORDER.map((type) => {
            const schema = DATASET_SCHEMAS[type];
            return (
              <div key={type} className="space-y-2">
                <h4 className="text-sm font-semibold text-navy-900">{schema.label}</h4>
                <ul className="space-y-1">
                  {schema.columns.map((col) => (
                    <li key={col.key} className="flex items-center justify-between gap-2 py-1 border-b border-slate-100 last:border-b-0">
                      <span className="font-mono text-[11px] text-slate-800 truncate">{col.csvField}</span>
                      <span className={col.required ? 'text-navy-900 font-medium shrink-0' : 'text-slate-400 shrink-0'}>
                        {col.required ? 'Required' : 'Optional'}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      </section>

      <ConfirmModal
        open={undoTarget !== null}
        title="Undo this change?"
        description={
          undoTarget
            ? `This will restore the dataset snapshot from before "${undoTarget.fileName}" (${new Date(undoTarget.timestamp).toLocaleString()}).`
            : ''
        }
        confirmLabel="Restore Snapshot"
        cancelLabel="Cancel"
        onConfirm={() => {
          if (undoTarget) {
            onUndoHistory(undoTarget);
            setImportSuccess(`Restored data snapshot from before "${undoTarget.fileName}".`);
            setUndoTarget(null);
          }
        }}
        onCancel={() => setUndoTarget(null)}
      />
    </div>
  );
}
