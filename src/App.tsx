import { useMemo, useState } from 'react';
import { Layout } from './components/Layout';
import { ConfirmModal } from './components/ConfirmModal';
import { DashboardReportModal } from './components/DashboardReportModal';
import { ReportModal } from './components/ReportModal';
import { DashboardPage } from './pages/DashboardPage';
import { BeneficiariesPage } from './pages/BeneficiariesPage';
import { ActivitiesPage } from './pages/ActivitiesPage';
import { AttendancePage } from './pages/AttendancePage';
import { DataManagementPage } from './pages/DataManagementPage';
import { AiInsightsPage } from './pages/AiInsightsPage';
import { INITIAL_SAMPLE_DATASET } from './data/sampleData';
import type {
  ActivityRecord,
  AnyDatasetRecord,
  AttendanceRecord,
  BeneficiaryRecord,
  DatasetType,
  ImportHistoryEntry,
  ImportMode,
  PageId,
  ParsedImportResult,
  ProgrammeDataset,
  ProgrammeSummaryRecord,
  SavedAiInsights,
} from './types/programme';
import {
  calculateProgrammeMetrics,
  rollupDailyAttendanceToMonthly,
} from './utils/analytics';
import {
  clearImportHistory,
  clearStoredDataset,
  loadImportHistory,
  loadSavedAiInsights,
  loadStoredDataset,
  pushImportHistoryEntry,
  saveAiInsights,
  saveDatasetToStorage,
} from './utils/importExport';

function cloneDataset(d: ProgrammeDataset): ProgrammeDataset {
  return {
    programmeSummary: d.programmeSummary.map((item) => ({ ...item })),
    beneficiaries: d.beneficiaries.map((item) => ({ ...item })),
    activities: d.activities.map((item) => ({ ...item })),
    attendanceRecords: d.attendanceRecords.map((item) => ({ ...item })),
    lastUpdated: d.lastUpdated,
    sourceLabel: d.sourceLabel,
    isSampleData: d.isSampleData,
  };
}

export default function App() {
  const [activePage, setActivePage] = useState<PageId>('dashboard');
  const [dataset, setDataset] = useState<ProgrammeDataset>(() => loadStoredDataset());
  const [history, setHistory] = useState<ImportHistoryEntry[]>(() => loadImportHistory());
  const [savedInsights, setSavedInsights] = useState<SavedAiInsights | null>(() =>
    loadSavedAiInsights()
  );
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [dashboardReportModalOpen, setDashboardReportModalOpen] = useState(false);

  const metrics = useMemo(() => calculateProgrammeMetrics(dataset), [dataset]);

  const recordHistory = (entry: Omit<ImportHistoryEntry, 'id' | 'timestamp'>) => {
    const fullEntry: ImportHistoryEntry = {
      ...entry,
      id: `hist-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
    };
    const nextHistory = pushImportHistoryEntry(fullEntry);
    setHistory(nextHistory);
  };

  const handleApplyImport = (
    results: ParsedImportResult<AnyDatasetRecord>[],
    mode: ImportMode,
    options?: { rollupDailyAttendance?: boolean }
  ) => {
    const snapshot = cloneDataset(dataset);
    let nextSummary = [...dataset.programmeSummary];
    let nextBeneficiaries = [...dataset.beneficiaries];
    let nextActivities = [...dataset.activities];
    let nextAttendance = [...dataset.attendanceRecords];
    const importedFiles = new Set<string>();
    const affectedTypes: DatasetType[] = [];
    let acceptedCount = 0;
    let rejectedCount = 0;
    let rollupApplied = false;

    for (const result of results) {
      if (!result.isValid) continue;
      importedFiles.add(result.fileName);
      affectedTypes.push(result.datasetType);
      acceptedCount += result.records.length;
      rejectedCount += result.rejectedRows.length;

      if (result.datasetType === 'summary') {
        const rows = result.records as ProgrammeSummaryRecord[];
        nextSummary = mode === 'replace' ? rows : [...nextSummary, ...rows];
      } else if (result.datasetType === 'beneficiaries') {
        const rows = result.records as BeneficiaryRecord[];
        nextBeneficiaries =
          mode === 'replace' ? rows : [...nextBeneficiaries, ...rows];
      } else if (result.datasetType === 'activities') {
        const rows = result.records as ActivityRecord[];
        nextActivities =
          mode === 'replace' ? rows : [...nextActivities, ...rows];
      } else if (result.datasetType === 'attendance') {
        const rawRows = result.records as AttendanceRecord[];
        const shouldRollup = Boolean(
          options?.rollupDailyAttendance && result.isDailyAttendanceDetected
        );
        const rows = shouldRollup
          ? rollupDailyAttendanceToMonthly(rawRows)
          : rawRows;
        if (shouldRollup) rollupApplied = true;
        nextAttendance =
          mode === 'replace' ? rows : [...nextAttendance, ...rows];
      }
    }

    const updated: ProgrammeDataset = {
      programmeSummary: nextSummary,
      beneficiaries: nextBeneficiaries,
      activities: nextActivities,
      attendanceRecords: nextAttendance,
      lastUpdated: new Date().toISOString().slice(0, 10),
      sourceLabel: Array.from(importedFiles).join(', ') || dataset.sourceLabel,
      isSampleData: false,
    };

    recordHistory({
      action: 'import',
      fileName: Array.from(importedFiles).join(', ') || 'Imported file',
      datasetsAffected: Array.from(new Set(affectedTypes)),
      mode,
      acceptedCount,
      rejectedCount,
      rollupApplied,
      previousDataset: snapshot,
    });

    saveDatasetToStorage(updated);
    setDataset(updated);
  };

  const handleUpdateBeneficiaries = (next: BeneficiaryRecord[], summary: string) => {
    recordHistory({
      action: 'edit',
      fileName: summary,
      datasetsAffected: ['beneficiaries'],
      acceptedCount: 1,
      rejectedCount: 0,
      previousDataset: cloneDataset(dataset),
    });
    const updated: ProgrammeDataset = {
      ...dataset,
      beneficiaries: next,
      lastUpdated: new Date().toISOString().slice(0, 10),
      isSampleData: false,
    };
    saveDatasetToStorage(updated);
    setDataset(updated);
  };

  const handleUpdateActivities = (next: ActivityRecord[], summary: string) => {
    recordHistory({
      action: 'edit',
      fileName: summary,
      datasetsAffected: ['activities'],
      acceptedCount: 1,
      rejectedCount: 0,
      previousDataset: cloneDataset(dataset),
    });
    const updated: ProgrammeDataset = {
      ...dataset,
      activities: next,
      lastUpdated: new Date().toISOString().slice(0, 10),
      isSampleData: false,
    };
    saveDatasetToStorage(updated);
    setDataset(updated);
  };

  const handleUpdateAttendance = (next: AttendanceRecord[], summary: string) => {
    recordHistory({
      action: 'edit',
      fileName: summary,
      datasetsAffected: ['attendance'],
      acceptedCount: 1,
      rejectedCount: 0,
      previousDataset: cloneDataset(dataset),
    });
    const updated: ProgrammeDataset = {
      ...dataset,
      attendanceRecords: next,
      lastUpdated: new Date().toISOString().slice(0, 10),
      isSampleData: false,
    };
    saveDatasetToStorage(updated);
    setDataset(updated);
  };

  const handleUndoHistory = (entry: ImportHistoryEntry) => {
    const restored = cloneDataset(entry.previousDataset);
    if (restored.isSampleData) {
      clearStoredDataset();
    } else {
      saveDatasetToStorage(restored);
    }
    setDataset(restored);
  };

  const handleClearHistory = () => {
    clearImportHistory();
    setHistory([]);
  };

  const handleSaveInsights = (insights: SavedAiInsights) => {
    setSavedInsights(insights);
    saveAiInsights(insights);
  };

  const handleConfirmReset = () => {
    recordHistory({
      action: 'reset',
      fileName: 'Reset to Fictional Sample Dataset',
      datasetsAffected: ['summary', 'beneficiaries', 'activities', 'attendance'],
      acceptedCount:
        INITIAL_SAMPLE_DATASET.programmeSummary.length +
        INITIAL_SAMPLE_DATASET.beneficiaries.length +
        INITIAL_SAMPLE_DATASET.activities.length +
        INITIAL_SAMPLE_DATASET.attendanceRecords.length,
      rejectedCount: 0,
      previousDataset: cloneDataset(dataset),
    });

    clearStoredDataset();
    const freshSample = cloneDataset(INITIAL_SAMPLE_DATASET);
    setDataset(freshSample);
    setResetModalOpen(false);
    setActivePage('dashboard');
  };

  return (
    <>
      <Layout
        activePage={activePage}
        onNavigate={setActivePage}
        isSampleData={dataset.isSampleData}
        onResetSampleClick={() => setResetModalOpen(true)}
      >
        {activePage === 'dashboard' && (
          <DashboardPage
            dataset={dataset}
            metrics={metrics}
            onNavigate={setActivePage}
            onOpenReport={() => setDashboardReportModalOpen(true)}
          />
        )}
        {activePage === 'beneficiaries' && (
          <BeneficiariesPage
            beneficiaries={dataset.beneficiaries}
            onNavigate={setActivePage}
            onUpdateBeneficiaries={handleUpdateBeneficiaries}
          />
        )}
        {activePage === 'activities' && (
          <ActivitiesPage
            activities={dataset.activities}
            onNavigate={setActivePage}
            onUpdateActivities={handleUpdateActivities}
          />
        )}
        {activePage === 'attendance' && (
          <AttendancePage
            metrics={metrics}
            attendanceRecords={dataset.attendanceRecords}
            onNavigate={setActivePage}
            onUpdateAttendance={handleUpdateAttendance}
          />
        )}
        {activePage === 'insights' && (
          <AiInsightsPage
            dataset={dataset}
            metrics={metrics}
            savedInsights={savedInsights}
            onSaveInsights={handleSaveInsights}
            onOpenReport={() => setReportModalOpen(true)}
            onNavigate={setActivePage}
          />
        )}
        {activePage === 'data' && (
          <DataManagementPage
            dataset={dataset}
            history={history}
            onApplyImport={handleApplyImport}
            onUndoHistory={handleUndoHistory}
            onClearHistory={handleClearHistory}
            onResetSampleClick={() => setResetModalOpen(true)}
            onNavigate={setActivePage}
          />
        )}
      </Layout>

      <DashboardReportModal
        open={dashboardReportModalOpen}
        dataset={dataset}
        metrics={metrics}
        onClose={() => setDashboardReportModalOpen(false)}
      />

      <ReportModal
        open={reportModalOpen}
        dataset={dataset}
        metrics={metrics}
        aiInsights={savedInsights}
        onClose={() => setReportModalOpen(false)}
      />

      <ConfirmModal
        open={resetModalOpen}
        title="Reset to Fictional Sample Data?"
        description="This will restore the preloaded fictional demonstration dataset across Programme Summary, Beneficiaries, Activities, and Attendance Monitoring. A snapshot of your current data will be saved in Import & Edit History so you can undo if needed."
        confirmLabel="Reset to Sample Data"
        cancelLabel="Keep Current Data"
        destructive
        onConfirm={handleConfirmReset}
        onCancel={() => setResetModalOpen(false)}
      />
    </>
  );
}
