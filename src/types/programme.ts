export type PageId =
  | 'dashboard'
  | 'beneficiaries'
  | 'activities'
  | 'attendance'
  | 'data'
  | 'insights';

export type DatasetType = 'summary' | 'beneficiaries' | 'activities' | 'attendance';

export type ImportMode = 'replace' | 'append';

export interface ProgrammeSummaryRecord {
  month: string;
  beneficiariesEnrolled: number | null;
  sessionsConducted: number | null;
  attendancePercent: number | null;
  beneficiariesAssessed: number | null;
  beneficiariesImproved: number | null;
}

export interface BeneficiaryRecord {
  beneficiaryId: string;
  enrolmentMonth: string;
  programmeStatus: string;
  assessed: boolean | null;
  baselineAssessmentScore: number | null;
  latestAssessmentScore: number | null;
  improvementStatus: string;
}

export interface ActivityRecord {
  activityId: string;
  month: string;
  activityName: string;
  sessionsPlanned: number | null;
  sessionsCompleted: number | null;
}

export interface AttendanceRecord {
  month: string;
  attendanceRecords: number | null;
  presentCount: number | null;
  absentCount: number | null;
  attendancePercent: number | null;
}

export interface ProgrammeDataset {
  programmeSummary: ProgrammeSummaryRecord[];
  beneficiaries: BeneficiaryRecord[];
  activities: ActivityRecord[];
  attendanceRecords: AttendanceRecord[];
  lastUpdated: string;
  sourceLabel: string;
  isSampleData: boolean;
}

export type AnyDatasetRecord =
  | ProgrammeSummaryRecord
  | BeneficiaryRecord
  | ActivityRecord
  | AttendanceRecord;

export interface ValidationIssue {
  row: number;
  field: string;
  message: string;
  severity: 'error' | 'warning';
}

export type MatchConfidence = 'exact' | 'similar' | 'manual' | 'unmatched';

export interface ColumnMatchSuggestion {
  key: string;
  csvField: string;
  label: string;
  required: boolean;
  sourceHeader: string | null;
  confidence: MatchConfidence;
}

export interface RejectedRow {
  row: number;
  reasons: string[];
}

export interface PrivacyWarning {
  header: string;
  reason: string;
}

export interface ColumnMappingPreset {
  id: string;
  name: string;
  datasetType: DatasetType;
  mapping: Record<string, string | null>;
  createdAt: string;
}

export interface ImportHistoryEntry {
  id: string;
  timestamp: string;
  action: 'import' | 'edit' | 'reset';
  fileName: string;
  datasetsAffected: DatasetType[];
  mode?: ImportMode;
  acceptedCount: number;
  rejectedCount: number;
  rollupApplied?: boolean;
  previousDataset: ProgrammeDataset;
}

export interface AnalysisSections {
  programmePerformance: string;
  positiveTrends: string;
  areasRequiringAttention: string;
  possibleExplanations: string;
  recommendedActions: string;
  missingInformation: string;
}

export interface SavedAiInsights {
  analysis: AnalysisSections;
  generatedAt: string;
  sourceLabel: string;
  isSampleData: boolean;
}

export interface ParsedImportResult<T = AnyDatasetRecord> {
  fileName: string;
  datasetType: DatasetType;
  sheetName?: string;
  headers: string[];
  matchedColumns: { field: string; sourceHeader: string }[];
  columnMapping: Record<string, string | null>;
  matchSuggestions: Record<string, MatchConfidence>;
  records: T[];
  rejectedRows: RejectedRow[];
  rawRows: Record<string, string>[];
  errors: ValidationIssue[];
  warnings: ValidationIssue[];
  missingColumns: string[];
  privacyWarnings?: PrivacyWarning[];
  excludedHeaders?: string[];
  isDailyAttendanceDetected?: boolean;
  dailyAttendanceMonthCount?: number;
  isValid: boolean;
}

export interface SessionDiscrepancy {
  month: string;
  summarySessions: number;
  activityCompletedSessions: number;
  difference: number;
}

export interface AttendanceDiscrepancy {
  month: string;
  summaryAttendance: number;
  monitoringAttendance: number;
  difference: number;
}

export interface AttendanceTrendPoint {
  month: string;
  attendancePercent: number | null;
  attendanceRecords: number | null;
  presentCount: number | null;
  absentCount: number | null;
  source: 'attendance' | 'summary';
}

export interface OutcomeTrendPoint {
  month: string;
  assessed: number;
  improved: number;
}

export interface ProgrammeMetrics {
  // Core 5 KPIs with explicit source tracking
  beneficiariesEnrolled: number | null;
  beneficiariesEnrolledMonth: string | null;
  beneficiariesEnrolledSource: 'summary' | 'beneficiaries' | 'none';

  sessionsConducted: number | null;
  sessionsSource: 'summary' | 'activities' | 'none';
  sessionsPlannedTotal: number | null;
  activityCompletionPercent: number | null;

  averageAttendance: number | null;
  averageAttendanceMethod: 'weighted' | 'unweighted' | 'none';
  hasDailyAttendanceRows: boolean;
  attendanceMonthsCount: number;
  attendanceSource: 'attendance' | 'summary' | 'none';

  beneficiariesAssessed: number | null;
  beneficiariesAssessedMonth: string | null;
  assessedSource: 'summary' | 'beneficiaries' | 'none';

  beneficiariesImproved: number | null;
  beneficiariesImprovedMonth: string | null;
  improvedSource: 'summary' | 'beneficiaries' | 'none';
  improvementSharePercent: number | null;

  // Attendance insights
  attendanceSeries: AttendanceTrendPoint[];
  highestAttendanceMonth: AttendanceTrendPoint | null;
  lowestAttendanceMonth: AttendanceTrendPoint | null;
  attentionMonths: AttendanceTrendPoint[];
  totalAttendanceRecords: number | null;
  totalPresentCount: number | null;
  totalAbsentCount: number | null;

  // Beneficiary insights
  beneficiaryStatusCounts: { status: string; count: number }[];
  beneficiariesAssessedCount: number;
  beneficiariesImprovedCount: number;
  beneficiariesWithLatestScoreCount: number;
  averageBaselineScore: number | null;
  averageLatestScore: number | null;
  outcomeSeries: OutcomeTrendPoint[];
  outcomeSeriesSource: 'summary' | 'beneficiaries' | 'none';

  // Monthly activity rollup
  monthlyActivities: {
    month: string;
    planned: number;
    completed: number;
    activityCount: number;
    completionPercent: number | null;
  }[];

  // Ordered summary
  orderedSummary: ProgrammeSummaryRecord[];

  // Data consistency notices
  sessionDiscrepancies: SessionDiscrepancy[];
  attendanceDiscrepancies: AttendanceDiscrepancy[];
  missingDatasets: DatasetType[];
  warnings: string[];
}
