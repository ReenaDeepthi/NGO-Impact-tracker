import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import {
  INITIAL_SAMPLE_DATASET,
  LEGACY_STORAGE_KEYS,
  STORAGE_KEY,
} from '../data/sampleData';
import type {
  ActivityRecord,
  AnyDatasetRecord,
  AttendanceRecord,
  BeneficiaryRecord,
  ColumnMappingPreset,
  DatasetType,
  ImportHistoryEntry,
  MatchConfidence,
  ParsedImportResult,
  PrivacyWarning,
  ProgrammeDataset,
  ProgrammeMetrics,
  ProgrammeSummaryRecord,
  RejectedRow,
  SavedAiInsights,
  ValidationIssue,
} from '../types/programme';
import {
  extractMonthFromDateLabel,
  formatNumber,
  formatPercent,
  hasDailyAttendanceEntries,
} from './analytics';

export interface ColumnSpec {
  key: string;
  label: string;
  csvField: string;
  required: boolean;
  aliases: string[];
  keywords: string[];
}

export const DATASET_SCHEMAS: Record<
  DatasetType,
  {
    label: string;
    description: string;
    columns: ColumnSpec[];
    templateFilename: string;
  }
> = {
  summary: {
    label: 'Programme Summary',
    description:
      'Monthly snapshots: enrolled beneficiaries, sessions conducted, attendance %, assessed, and improved counts.',
    templateFilename: 'programme_summary_template.csv',
    columns: [
      {
        key: 'month',
        label: 'Month',
        csvField: 'month',
        required: true,
        aliases: [
          'month',
          'month name',
          'date',
          'reporting month',
          'report month',
          'report date',
          'period',
          'month year',
          'time period',
          'calendar month',
        ],
        keywords: ['month', 'date', 'period'],
      },
      {
        key: 'beneficiariesEnrolled',
        label: 'Beneficiaries Enrolled',
        csvField: 'beneficiaries_enrolled',
        required: true,
        aliases: [
          'beneficiaries enrolled',
          'enrolled beneficiaries',
          'children enrolled',
          'total students',
          'students enrolled',
          'no of beneficiaries',
          'number of beneficiaries',
          'no of students',
          'number of students',
          'no of children',
          'number of children',
          'total beneficiaries',
          'total children',
          'total participants',
          'participants enrolled',
          'learners enrolled',
          'total learners',
          'enrolled count',
          'enrolled',
          'beneficiary count',
          'student count',
          'reach',
          'enrolment',
          'enrollment',
          'headcount',
        ],
        keywords: ['enrolled', 'enrolment', 'enrollment', 'beneficiaries', 'students', 'children', 'participants', 'learners', 'reach'],
      },
      {
        key: 'sessionsConducted',
        label: 'Sessions Conducted',
        csvField: 'sessions_conducted',
        required: true,
        aliases: [
          'sessions conducted',
          'programme sessions conducted',
          'conducted sessions',
          'sessions held',
          'classes conducted',
          'classes held',
          'workshops conducted',
          'workshops held',
          'sessions delivered',
          'sessions completed',
          'total sessions',
          'total classes',
          'training sessions',
          'meetings held',
          'sessions',
          'classes',
        ],
        keywords: ['sessions', 'classes', 'workshops', 'conducted', 'held', 'delivered'],
      },
      {
        key: 'attendancePercent',
        label: 'Attendance %',
        csvField: 'attendance_percentage',
        required: true,
        aliases: [
          'attendance percentage',
          'attendance percent',
          'attendance rate',
          'avg attendance',
          'average attendance',
          'avg attendance percent',
          'average attendance percent',
          'attendance ratio',
          'participation rate',
          'present percent',
          'present percentage',
          'attendance',
        ],
        keywords: ['attendance', 'participation', 'present'],
      },
      {
        key: 'beneficiariesAssessed',
        label: 'Beneficiaries Assessed',
        csvField: 'beneficiaries_assessed',
        required: false,
        aliases: [
          'beneficiaries assessed',
          'assessed beneficiaries',
          'children assessed',
          'students assessed',
          'participants assessed',
          'learners assessed',
          'total assessed',
          'assessed count',
          'number assessed',
          'no of assessed',
          'assessed',
          'evaluated',
          'tested',
        ],
        keywords: ['assessed', 'evaluated', 'tested', 'assessment'],
      },
      {
        key: 'beneficiariesImproved',
        label: 'Beneficiaries Improved',
        csvField: 'beneficiaries_improved',
        required: false,
        aliases: [
          'beneficiaries improved',
          'beneficiaries showing improvement',
          'improved beneficiaries',
          'children improved',
          'students improved',
          'participants improved',
          'learners improved',
          'showing improvement',
          'total improved',
          'improved count',
          'number improved',
          'improved',
          'progressed',
        ],
        keywords: ['improved', 'improvement', 'progressed', 'progress', 'outcome'],
      },
    ],
  },
  beneficiaries: {
    label: 'Beneficiaries',
    description:
      'Anonymous beneficiary records with enrolment month, status, assessment flag, baseline/latest scores, and improvement status.',
    templateFilename: 'beneficiaries_template.csv',
    columns: [
      {
        key: 'beneficiaryId',
        label: 'Beneficiary ID',
        csvField: 'beneficiary_id',
        required: true,
        aliases: [
          'beneficiary id',
          'student id',
          'child id',
          'participant id',
          'learner id',
          'member id',
          'anon id',
          'anonymous id',
          'code',
          'id',
        ],
        keywords: ['beneficiary', 'student', 'child', 'participant', 'learner', 'id'],
      },
      {
        key: 'enrolmentMonth',
        label: 'Enrolment Month',
        csvField: 'enrolment_month',
        required: true,
        aliases: [
          'enrolment month',
          'enrollment month',
          'month enrolled',
          'join month',
          'joined month',
          'admission month',
          'start month',
          'date joined',
          'enrolment date',
          'enrollment date',
          'date',
          'month name',
          'month',
        ],
        keywords: ['enrolment', 'enrollment', 'join', 'admission', 'month', 'date'],
      },
      {
        key: 'programmeStatus',
        label: 'Programme Status',
        csvField: 'programme_status',
        required: true,
        aliases: [
          'programme status',
          'program status',
          'current status',
          'enrolment status',
          'enrollment status',
          'student status',
          'participant status',
          'status',
        ],
        keywords: ['status', 'programme', 'program', 'state'],
      },
      {
        key: 'assessed',
        label: 'Assessed',
        csvField: 'assessed',
        required: false,
        aliases: [
          'assessed',
          'is assessed',
          'assessment completed',
          'assessment status',
          'evaluated',
          'tested',
        ],
        keywords: ['assessed', 'evaluated', 'tested'],
      },
      {
        key: 'baselineAssessmentScore',
        label: 'Baseline Assessment Score',
        csvField: 'baseline_assessment_score',
        required: false,
        aliases: [
          'baseline assessment score',
          'baseline score',
          'pre score',
          'pre test score',
          'initial score',
          'starting score',
          'entry score',
        ],
        keywords: ['baseline', 'pre', 'initial', 'starting', 'entry'],
      },
      {
        key: 'latestAssessmentScore',
        label: 'Latest Assessment Score',
        csvField: 'latest_assessment_score',
        required: false,
        aliases: [
          'latest assessment score',
          'latest score',
          'current score',
          'post score',
          'post test score',
          'final score',
          'endline score',
          'assessment score',
          'score',
        ],
        keywords: ['latest', 'post', 'final', 'endline', 'current', 'score'],
      },
      {
        key: 'improvementStatus',
        label: 'Improvement Status',
        csvField: 'improvement_status',
        required: false,
        aliases: [
          'improvement status',
          'improved status',
          'showing improvement',
          'improvement',
          'outcome status',
          'progress status',
          'outcome',
          'result',
        ],
        keywords: ['improvement', 'improved', 'outcome', 'progress', 'result'],
      },
    ],
  },
  activities: {
    label: 'Activities',
    description:
      'Monthly activity records showing activity ID, month, activity name, sessions planned, and sessions completed.',
    templateFilename: 'activities_sample.csv',
    columns: [
      {
        key: 'activityId',
        label: 'Activity ID',
        csvField: 'activity_id',
        required: true,
        aliases: ['activity id', 'session id', 'class id', 'event id', 'workshop id', 'code', 'id'],
        keywords: ['activity', 'session', 'event', 'code', 'id'],
      },
      {
        key: 'month',
        label: 'Month',
        csvField: 'month',
        required: true,
        aliases: ['month', 'month name', 'date', 'reporting month', 'activity month', 'period'],
        keywords: ['month', 'date', 'period'],
      },
      {
        key: 'activityName',
        label: 'Activity Name',
        csvField: 'activity_name',
        required: true,
        aliases: [
          'activity name',
          'activity title',
          'activity',
          'session name',
          'class name',
          'workshop name',
          'programme activity',
          'program activity',
          'topic',
          'title',
          'name',
        ],
        keywords: ['activity', 'topic', 'title', 'name', 'workshop', 'class'],
      },
      {
        key: 'sessionsPlanned',
        label: 'Sessions Planned',
        csvField: 'sessions_planned',
        required: true,
        aliases: [
          'sessions planned',
          'planned sessions',
          'classes planned',
          'planned classes',
          'target sessions',
          'scheduled sessions',
          'sessions scheduled',
          'planned',
          'target',
        ],
        keywords: ['planned', 'scheduled', 'target'],
      },
      {
        key: 'sessionsCompleted',
        label: 'Sessions Completed',
        csvField: 'sessions_completed',
        required: true,
        aliases: [
          'sessions completed',
          'completed sessions',
          'sessions held',
          'sessions conducted',
          'classes conducted',
          'classes held',
          'classes completed',
          'actual sessions',
          'completed',
          'conducted',
          'held',
        ],
        keywords: ['completed', 'conducted', 'held', 'delivered', 'actual'],
      },
    ],
  },
  attendance: {
    label: 'Attendance Monitoring',
    description:
      'Monthly attendance counts: total attendance records, present count, absent count, and attendance percentage.',
    templateFilename: 'attendance_monitoring_template.csv',
    columns: [
      {
        key: 'month',
        label: 'Month',
        csvField: 'month',
        required: true,
        aliases: ['month', 'month name', 'date', 'reporting month', 'period'],
        keywords: ['month', 'date', 'period'],
      },
      {
        key: 'attendanceRecords',
        label: 'Attendance Records',
        csvField: 'attendance_records',
        required: true,
        aliases: [
          'attendance records',
          'total records',
          'total attendance',
          'total entries',
          'expected attendance',
          'records count',
          'records',
          'total count',
        ],
        keywords: ['records', 'entries', 'expected', 'total'],
      },
      {
        key: 'presentCount',
        label: 'Present Count',
        csvField: 'present_count',
        required: true,
        aliases: [
          'present count',
          'total present',
          'no present',
          'number present',
          'students present',
          'children present',
          'attended',
          'present',
        ],
        keywords: ['present', 'attended'],
      },
      {
        key: 'absentCount',
        label: 'Absent Count',
        csvField: 'absent_count',
        required: true,
        aliases: [
          'absent count',
          'total absent',
          'no absent',
          'number absent',
          'students absent',
          'children absent',
          'missed',
          'absent',
        ],
        keywords: ['absent', 'missed', 'absence'],
      },
      {
        key: 'attendancePercent',
        label: 'Attendance %',
        csvField: 'attendance_percentage',
        required: true,
        aliases: [
          'attendance percentage',
          'attendance percent',
          'attendance rate',
          'avg attendance',
          'average attendance',
          'present percent',
          'present percentage',
          'attendance',
        ],
        keywords: ['attendance', 'percent', 'rate', 'avg', 'average'],
      },
    ],
  },
};

/**
 * Normalizes column names ignoring case, spaces, underscores, and symbols.
 * Preserves "%" as the word "percent" so "Attendance %" matches "attendance_percentage".
 */
function normalizeHeader(value: string): string {
  return value
    .replace(/^\uFEFF/, '')
    .toLowerCase()
    .replace(/%/g, ' percent ')
    .replace(/&/g, ' and ')
    .replace(/\bno\./g, 'no ')
    .replace(/\bavg\./g, 'avg ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenize(value: string): string[] {
  const stopWords = new Set(['of', 'the', 'in', 'for', 'and', 'to', 'by']);
  return normalizeHeader(value)
    .split(' ')
    .filter((tok) => tok.length > 0 && !stopWords.has(tok));
}

function scoreHeaderForSpec(
  header: string,
  spec: ColumnSpec
): { score: number; confidence: MatchConfidence } {
  const normHeader = normalizeHeader(header);
  if (!normHeader) return { score: 0, confidence: 'unmatched' };

  const exactField = normalizeHeader(spec.csvField);
  const exactLabel = normalizeHeader(spec.label);
  const normAliases = spec.aliases.map(normalizeHeader);

  if (normHeader === exactField || normHeader === exactLabel) {
    return { score: 100, confidence: 'exact' };
  }
  if (normAliases.includes(normHeader)) {
    return { score: 95, confidence: 'exact' };
  }

  // Fuzzy similarity: token overlap & substring check (marked "similar" so user reviews it)
  const headerTokens = tokenize(header);
  if (headerTokens.length === 0) return { score: 0, confidence: 'unmatched' };

  let bestScore = 0;
  const targets = [exactField, exactLabel, ...normAliases];
  for (const target of targets) {
    const targetTokens = tokenize(target);
    if (targetTokens.length === 0) continue;
    const overlap = headerTokens.filter((t) => targetTokens.includes(t)).length;
    if (overlap === 0) continue;
    const union = new Set([...headerTokens, ...targetTokens]).size;
    const jaccard = overlap / union;
    const candidate = Math.round(jaccard * 75);
    if (candidate > bestScore) bestScore = candidate;
  }

  // Keyword hit (useful for creative column names like "Total Kids", "Att. %", etc.)
  const keywordHits = spec.keywords.filter((kw) => headerTokens.includes(kw)).length;
  if (keywordHits > 0) {
    const kwScore = Math.min(72, 42 + keywordHits * 15);
    if (kwScore > bestScore) bestScore = kwScore;
  }

  // Partial substring bonus when header contains an alias or vice versa
  for (const alias of normAliases) {
    if (alias.length >= 4 && (normHeader.includes(alias) || alias.includes(normHeader))) {
      bestScore = Math.max(bestScore, 60);
    }
  }

  if (bestScore >= 40) {
    return { score: bestScore, confidence: 'similar' };
  }
  return { score: 0, confidence: 'unmatched' };
}

/**
 * Generates smart initial column mapping without mapping the same uploaded header twice.
 */
export function suggestColumnMapping(
  headers: string[],
  datasetType: DatasetType
): {
  columnMapping: Record<string, string | null>;
  matchSuggestions: Record<string, MatchConfidence>;
} {
  const schema = DATASET_SCHEMAS[datasetType];
  const candidates: {
    key: string;
    header: string;
    score: number;
    confidence: MatchConfidence;
  }[] = [];

  for (const col of schema.columns) {
    for (const header of headers) {
      const { score, confidence } = scoreHeaderForSpec(header, col);
      if (score > 0) {
        candidates.push({ key: col.key, header, score, confidence });
      }
    }
  }

  // Highest confidence / score first so strong exact matches claim columns before fuzzy ones
  candidates.sort((a, b) => b.score - a.score);

  const usedHeaders = new Set<string>();
  const assignedKeys = new Set<string>();
  const columnMapping: Record<string, string | null> = {};
  const matchSuggestions: Record<string, MatchConfidence> = {};

  for (const col of schema.columns) {
    columnMapping[col.key] = null;
    matchSuggestions[col.key] = 'unmatched';
  }

  for (const cand of candidates) {
    if (assignedKeys.has(cand.key) || usedHeaders.has(cand.header)) continue;
    columnMapping[cand.key] = cand.header;
    matchSuggestions[cand.key] = cand.confidence;
    assignedKeys.add(cand.key);
    usedHeaders.add(cand.header);
  }

  return { columnMapping, matchSuggestions };
}

function parseNumericValue(raw: string | undefined): { value: number | null; invalid: boolean; rawText: string } {
  const rawText = raw === undefined || raw === null ? '' : String(raw).trim();
  if (rawText === '' || rawText === '-' || rawText.toLowerCase() === 'n/a' || rawText.toLowerCase() === 'no data') {
    return { value: null, invalid: false, rawText };
  }
  const cleaned = rawText.replace(/[%,\s]+/g, '');
  const parsed = Number(cleaned);
  if (!Number.isFinite(parsed)) {
    return { value: null, invalid: true, rawText };
  }
  return { value: parsed, invalid: false, rawText };
}

function parseBooleanValue(raw: string | undefined): { value: boolean | null; invalid: boolean; rawText: string } {
  const rawText = raw === undefined || raw === null ? '' : String(raw).trim();
  if (rawText === '' || rawText === '-' || rawText.toLowerCase() === 'n/a' || rawText.toLowerCase() === 'no data') {
    return { value: null, invalid: false, rawText };
  }
  const cleaned = rawText.toLowerCase();
  if (['yes', 'y', 'true', '1', 'assessed', 'completed'].includes(cleaned)) {
    return { value: true, invalid: false, rawText };
  }
  if (['no', 'n', 'false', '0', 'not assessed', 'pending'].includes(cleaned)) {
    return { value: false, invalid: false, rawText };
  }
  return { value: null, invalid: true, rawText };
}

export function detectDatasetTypeFromHeaders(headers: string[]): DatasetType | null {
  const scores: Record<DatasetType, number> = {
    summary: 0,
    beneficiaries: 0,
    activities: 0,
    attendance: 0,
  };

  (Object.keys(DATASET_SCHEMAS) as DatasetType[]).forEach((type) => {
    const schema = DATASET_SCHEMAS[type];
    const { columnMapping, matchSuggestions } = suggestColumnMapping(headers, type);
    for (const col of schema.columns) {
      if (columnMapping[col.key]) {
        const confWeight = matchSuggestions[col.key] === 'exact' ? 2 : 1;
        const reqWeight = col.required ? 2 : 1;
        scores[type] += confWeight * reqWeight;
      }
    }
  });

  // Strong tie-breakers on uniquely identifying column headers
  const normSet = new Set(headers.map((h) => normalizeHeader(h)));
  if (normSet.has('present count') || normSet.has('absent count') || normSet.has('attendance records')) {
    return 'attendance';
  }
  if (normSet.has('beneficiary id') || normSet.has('baseline assessment score') || normSet.has('latest assessment score')) {
    return 'beneficiaries';
  }
  if (normSet.has('activity id') || normSet.has('activity name') || normSet.has('sessions planned')) {
    return 'activities';
  }

  const sorted = (Object.entries(scores) as [DatasetType, number][]).sort(
    (a, b) => b[1] - a[1]
  );
  if (sorted[0][1] >= 4) {
    return sorted[0][0];
  }
  return null;
}

export function detectDatasetTypeFromSheetName(sheetName: string): DatasetType | null {
  const normalized = normalizeHeader(sheetName);
  if (normalized.includes('attendance')) return 'attendance';
  if (normalized.includes('summary') || normalized.includes('programme') || normalized.includes('program')) {
    return 'summary';
  }
  if (normalized.includes('beneficiar') || normalized.includes('student') || normalized.includes('child')) {
    return 'beneficiaries';
  }
  if (normalized.includes('activit') || normalized.includes('session')) {
    return 'activities';
  }
  return null;
}

const SENSITIVE_HEADER_RULES: { match: RegExp; reason: string }[] = [
  {
    match: /\b(student|child|beneficiary|participant|learner|member|guardian|parent|first|last|middle|full)\s*name\b|\bsurname\b|\bfamily\s*name\b/i,
    reason: 'May contain personal names',
  },
  {
    match: /^name$/i,
    reason: 'May contain personal names (use anonymous IDs instead)',
  },
  {
    match: /\b(e?\s*mail|email\s*address)\b/i,
    reason: 'Contains email addresses',
  },
  {
    match: /\b(phone|mobile|cell|telephone|tel|whatsapp|contact\s*(no|num|number))\b/i,
    reason: 'Contains phone or contact numbers',
  },
  {
    match: /\b(home\s*address|street|residential|postal\s*code|pin\s*code|zip\s*code|^address$)\b/i,
    reason: 'Contains physical addresses',
  },
  {
    match: /\b(aadhaar|aadhar|ssn|social\s*security|passport|national\s*id|driver.*licen[sc]e|pan\s*(no|num|number|card))\b/i,
    reason: 'Contains government ID numbers',
  },
  {
    match: /\b(dob|date\s*of\s*birth|birth\s*date|birthday)\b/i,
    reason: 'Contains dates of birth',
  },
];

/**
 * Flags spreadsheet headers that likely contain identifiable personal data.
 * Explicitly skips safe programme columns such as activity_name, month_name, or programme_name.
 */
export function detectSensitiveHeaders(headers: string[]): PrivacyWarning[] {
  const safePatterns = /\b(activity|month|programme|program|course|module|topic|center|centre|batch|workshop|session|class)\s*name\b/i;
  const warnings: PrivacyWarning[] = [];

  for (const header of headers) {
    const cleaned = header.replace(/[_-]+/g, ' ').trim();
    if (!cleaned || safePatterns.test(cleaned)) continue;

    for (const rule of SENSITIVE_HEADER_RULES) {
      if (rule.match.test(cleaned)) {
        warnings.push({ header, reason: rule.reason });
        break;
      }
    }
  }
  return warnings;
}

/**
 * Validates rows using an explicit user-confirmed (or auto-suggested) columnMapping.
 * Never invents missing values — leaves missing optional/blank values as null.
 */
export function buildResultWithMapping<T extends AnyDatasetRecord>(
  fileName: string,
  datasetType: DatasetType,
  headers: string[],
  rawRows: Record<string, string>[],
  columnMapping: Record<string, string | null>,
  matchSuggestions: Record<string, MatchConfidence>,
  sheetName?: string,
  excludedHeaders: string[] = []
): ParsedImportResult<T> {
  const schema = DATASET_SCHEMAS[datasetType];
  const matchedColumns: { field: string; sourceHeader: string }[] = [];
  const missingColumns: string[] = [];
  const errors: ValidationIssue[] = [];
  const warnings: ValidationIssue[] = [];
  const rejectedRows: RejectedRow[] = [];
  const records: T[] = [];

  for (const col of schema.columns) {
    const sourceHeader = columnMapping[col.key] ?? null;
    if (sourceHeader && headers.includes(sourceHeader)) {
      matchedColumns.push({ field: col.csvField, sourceHeader });
    } else if (col.required) {
      missingColumns.push(col.csvField);
      errors.push({
        row: 0,
        field: col.csvField,
        message: `Please choose a column for ${col.csvField}.`,
        severity: 'error',
      });
    }
  }

  const nonEmptyRows = rawRows.filter((row) =>
    Object.values(row).some((val) => String(val ?? '').trim() !== '')
  );

  if (nonEmptyRows.length === 0) {
    errors.push({
      row: 0,
      field: 'Rows',
      message: 'The uploaded file does not contain any data rows.',
      severity: 'error',
    });
  }

  if (missingColumns.length === 0 && nonEmptyRows.length > 0) {
    const seenIds = new Set<string>();

    nonEmptyRows.forEach((row, idx) => {
      const rowNumber = idx + 2;
      const rowReasons: string[] = [];
      const getVal = (key: string) => {
        const header = columnMapping[key];
        return header ? String(row[header] ?? '').trim() : '';
      };

      const reject = (field: string, message: string) => {
        rowReasons.push(`${field}: ${message}`);
        errors.push({ row: rowNumber, field, message, severity: 'error' });
      };

      if (datasetType === 'summary') {
        const month = getVal('month');
        const enrolled = parseNumericValue(getVal('beneficiariesEnrolled'));
        const sessions = parseNumericValue(getVal('sessionsConducted'));
        const attendance = parseNumericValue(getVal('attendancePercent'));
        const assessed = parseNumericValue(getVal('beneficiariesAssessed'));
        const improved = parseNumericValue(getVal('beneficiariesImproved'));

        if (!month) {
          reject('month', 'Month is missing.');
        }
        if (enrolled.invalid) {
          reject('beneficiaries_enrolled', `Expected a number, found "${enrolled.rawText}".`);
        } else if (enrolled.value !== null && enrolled.value < 0) {
          reject('beneficiaries_enrolled', 'Cannot be negative.');
        }
        if (sessions.invalid) {
          reject('sessions_conducted', `Expected a number, found "${sessions.rawText}".`);
        } else if (sessions.value !== null && sessions.value < 0) {
          reject('sessions_conducted', 'Cannot be negative.');
        }
        if (attendance.invalid) {
          reject('attendance_percentage', `Expected a percentage number, found "${attendance.rawText}".`);
        } else if (attendance.value !== null && (attendance.value < 0 || attendance.value > 100)) {
          reject('attendance_percentage', `Percentage must be between 0 and 100 (found "${attendance.rawText}").`);
        }
        if (assessed.invalid) {
          reject('beneficiaries_assessed', `Expected a number, found "${assessed.rawText}".`);
        } else if (assessed.value !== null && assessed.value < 0) {
          reject('beneficiaries_assessed', 'Cannot be negative.');
        }
        if (improved.invalid) {
          reject('beneficiaries_improved', `Expected a number, found "${improved.rawText}".`);
        } else if (improved.value !== null && improved.value < 0) {
          reject('beneficiaries_improved', 'Cannot be negative.');
        }

        if (assessed.value !== null && improved.value !== null && improved.value > assessed.value) {
          warnings.push({
            row: rowNumber,
            field: 'beneficiaries_improved',
            message: `Improved count (${improved.value}) exceeds assessed count (${assessed.value}).`,
            severity: 'warning',
          });
        }

        const key = month.toLowerCase();
        if (month && seenIds.has(key)) {
          warnings.push({
            row: rowNumber,
            field: 'month',
            message: `Duplicate month "${month}" found.`,
            severity: 'warning',
          });
        } else if (month) {
          seenIds.add(key);
        }

        if (rowReasons.length > 0) {
          rejectedRows.push({ row: rowNumber, reasons: rowReasons });
        } else {
          records.push({
            month,
            beneficiariesEnrolled: enrolled.value,
            sessionsConducted: sessions.value,
            attendancePercent: attendance.value,
            beneficiariesAssessed: assessed.value,
            beneficiariesImproved: improved.value,
          } as ProgrammeSummaryRecord as T);
        }
      } else if (datasetType === 'beneficiaries') {
        const beneficiaryId = getVal('beneficiaryId');
        const enrolmentMonth = getVal('enrolmentMonth');
        const programmeStatus = getVal('programmeStatus');
        const assessed = parseBooleanValue(getVal('assessed'));
        const baseline = parseNumericValue(getVal('baselineAssessmentScore'));
        const latest = parseNumericValue(getVal('latestAssessmentScore'));
        const improvementStatus = getVal('improvementStatus');

        if (!beneficiaryId) {
          reject('beneficiary_id', 'Beneficiary ID is missing.');
        } else if (seenIds.has(beneficiaryId.toLowerCase())) {
          warnings.push({
            row: rowNumber,
            field: 'beneficiary_id',
            message: `Duplicate Beneficiary ID "${beneficiaryId}".`,
            severity: 'warning',
          });
        } else {
          seenIds.add(beneficiaryId.toLowerCase());
        }
        if (!enrolmentMonth) {
          reject('enrolment_month', 'Enrolment month is missing.');
        }
        if (assessed.invalid) {
          reject('assessed', `Use Yes/No or True/False (found "${assessed.rawText}").`);
        }
        if (baseline.invalid) {
          reject('baseline_assessment_score', `Expected a number, found "${baseline.rawText}".`);
        } else if (baseline.value !== null && baseline.value < 0) {
          reject('baseline_assessment_score', 'Cannot be negative.');
        }
        if (latest.invalid) {
          reject('latest_assessment_score', `Expected a number, found "${latest.rawText}".`);
        } else if (latest.value !== null && latest.value < 0) {
          reject('latest_assessment_score', 'Cannot be negative.');
        }

        if (rowReasons.length > 0) {
          rejectedRows.push({ row: rowNumber, reasons: rowReasons });
        } else {
          records.push({
            beneficiaryId,
            enrolmentMonth,
            programmeStatus: programmeStatus || 'No data',
            assessed: assessed.value,
            baselineAssessmentScore: baseline.value,
            latestAssessmentScore: latest.value,
            improvementStatus: improvementStatus || 'No data',
          } as BeneficiaryRecord as T);
        }
      } else if (datasetType === 'attendance') {
        const month = getVal('month');
        const attendanceRecords = parseNumericValue(getVal('attendanceRecords'));
        const presentCount = parseNumericValue(getVal('presentCount'));
        const absentCount = parseNumericValue(getVal('absentCount'));
        const attendancePercent = parseNumericValue(getVal('attendancePercent'));

        if (!month) {
          reject('month', 'Month is missing.');
        }
        if (attendanceRecords.invalid) {
          reject('attendance_records', `Expected a number, found "${attendanceRecords.rawText}".`);
        } else if (attendanceRecords.value !== null && attendanceRecords.value < 0) {
          reject('attendance_records', 'Cannot be negative.');
        }
        if (presentCount.invalid) {
          reject('present_count', `Expected a number, found "${presentCount.rawText}".`);
        } else if (presentCount.value !== null && presentCount.value < 0) {
          reject('present_count', 'Cannot be negative.');
        }
        if (absentCount.invalid) {
          reject('absent_count', `Expected a number, found "${absentCount.rawText}".`);
        } else if (absentCount.value !== null && absentCount.value < 0) {
          reject('absent_count', 'Cannot be negative.');
        }
        if (attendancePercent.invalid) {
          reject('attendance_percentage', `Expected a percentage number, found "${attendancePercent.rawText}".`);
        } else if (
          attendancePercent.value !== null &&
          (attendancePercent.value < 0 || attendancePercent.value > 100)
        ) {
          reject('attendance_percentage', `Percentage must be between 0 and 100 (found "${attendancePercent.rawText}").`);
        }

        if (
          attendanceRecords.value !== null &&
          presentCount.value !== null &&
          absentCount.value !== null &&
          presentCount.value + absentCount.value !== attendanceRecords.value
        ) {
          warnings.push({
            row: rowNumber,
            field: 'attendance_records',
            message: `present_count (${presentCount.value}) + absent_count (${absentCount.value}) does not equal attendance_records (${attendanceRecords.value}).`,
            severity: 'warning',
          });
        }

        const key = month.toLowerCase();
        if (month && seenIds.has(key)) {
          warnings.push({
            row: rowNumber,
            field: 'month',
            message: `Duplicate month "${month}" found.`,
            severity: 'warning',
          });
        } else if (month) {
          seenIds.add(key);
        }

        if (rowReasons.length > 0) {
          rejectedRows.push({ row: rowNumber, reasons: rowReasons });
        } else {
          records.push({
            month,
            attendanceRecords: attendanceRecords.value,
            presentCount: presentCount.value,
            absentCount: absentCount.value,
            attendancePercent: attendancePercent.value,
          } as AttendanceRecord as T);
        }
      } else {
        const activityId = getVal('activityId');
        const month = getVal('month');
        const activityName = getVal('activityName');
        const planned = parseNumericValue(getVal('sessionsPlanned'));
        const completed = parseNumericValue(getVal('sessionsCompleted'));

        if (!activityId) {
          reject('activity_id', 'Activity ID is missing.');
        } else if (seenIds.has(activityId.toLowerCase())) {
          warnings.push({
            row: rowNumber,
            field: 'activity_id',
            message: `Duplicate Activity ID "${activityId}".`,
            severity: 'warning',
          });
        } else {
          seenIds.add(activityId.toLowerCase());
        }
        if (!month) {
          reject('month', 'Month is missing.');
        }
        if (!activityName) {
          reject('activity_name', 'Activity name is missing.');
        }
        if (planned.invalid) {
          reject('sessions_planned', `Expected a number, found "${planned.rawText}".`);
        } else if (planned.value !== null && planned.value < 0) {
          reject('sessions_planned', 'Cannot be negative.');
        }
        if (completed.invalid) {
          reject('sessions_completed', `Expected a number, found "${completed.rawText}".`);
        } else if (completed.value !== null && completed.value < 0) {
          reject('sessions_completed', 'Cannot be negative.');
        }
        if (planned.value !== null && completed.value !== null && completed.value > planned.value) {
          warnings.push({
            row: rowNumber,
            field: 'sessions_completed',
            message: `Completed sessions (${completed.value}) exceed planned sessions (${planned.value}).`,
            severity: 'warning',
          });
        }

        if (rowReasons.length > 0) {
          rejectedRows.push({ row: rowNumber, reasons: rowReasons });
        } else {
          records.push({
            activityId,
            month,
            activityName,
            sessionsPlanned: planned.value,
            sessionsCompleted: completed.value,
          } as ActivityRecord as T);
        }
      }
    });
  }

  const isDailyAttendanceDetected =
    datasetType === 'attendance' &&
    hasDailyAttendanceEntries(records as unknown as AttendanceRecord[]);

  const dailyAttendanceMonthCount = isDailyAttendanceDetected
    ? new Set(
        (records as unknown as AttendanceRecord[]).map((r) =>
          (extractMonthFromDateLabel(r.month) ?? r.month).trim().toLowerCase()
        )
      ).size
    : 0;

  return {
    fileName,
    datasetType,
    sheetName,
    headers,
    matchedColumns,
    columnMapping,
    matchSuggestions,
    records,
    rejectedRows,
    rawRows: nonEmptyRows,
    errors,
    warnings,
    missingColumns,
    privacyWarnings: detectSensitiveHeaders(headers),
    excludedHeaders,
    isDailyAttendanceDetected,
    dailyAttendanceMonthCount,
    isValid: missingColumns.length === 0 && records.length > 0,
  };
}

function validateAndBuildRecords<T extends AnyDatasetRecord>(
  fileName: string,
  datasetType: DatasetType,
  headers: string[],
  rawRows: Record<string, string>[],
  sheetName?: string
): ParsedImportResult<T> {
  const { columnMapping, matchSuggestions } = suggestColumnMapping(headers, datasetType);
  return buildResultWithMapping(
    fileName,
    datasetType,
    headers,
    rawRows,
    columnMapping,
    matchSuggestions,
    sheetName
  );
}

export function revalidateImportResult(
  existing: ParsedImportResult<AnyDatasetRecord>,
  nextType: DatasetType
): ParsedImportResult<AnyDatasetRecord> {
  const { columnMapping, matchSuggestions } = suggestColumnMapping(existing.headers, nextType);
  return buildResultWithMapping(
    existing.fileName,
    nextType,
    existing.headers,
    existing.rawRows,
    columnMapping,
    matchSuggestions,
    existing.sheetName,
    existing.excludedHeaders ?? []
  );
}

export function updateColumnMapping(
  existing: ParsedImportResult<AnyDatasetRecord>,
  fieldKey: string,
  selectedHeader: string | null
): ParsedImportResult<AnyDatasetRecord> {
  const nextMapping: Record<string, string | null> = {
    ...existing.columnMapping,
    [fieldKey]: selectedHeader,
  };
  const nextSuggestions: Record<string, MatchConfidence> = {
    ...existing.matchSuggestions,
    [fieldKey]: selectedHeader ? 'manual' : 'unmatched',
  };
  return buildResultWithMapping(
    existing.fileName,
    existing.datasetType,
    existing.headers,
    existing.rawRows,
    nextMapping,
    nextSuggestions,
    existing.sheetName,
    existing.excludedHeaders ?? []
  );
}

/**
 * Removes a potentially sensitive column from the import preview and clears any mapping referencing it.
 */
export function excludeSensitiveHeader(
  existing: ParsedImportResult<AnyDatasetRecord>,
  headerToRemove: string
): ParsedImportResult<AnyDatasetRecord> {
  const nextHeaders = existing.headers.filter((h) => h !== headerToRemove);
  const nextMapping: Record<string, string | null> = { ...existing.columnMapping };
  const nextSuggestions: Record<string, MatchConfidence> = { ...existing.matchSuggestions };

  for (const [key, mappedHeader] of Object.entries(nextMapping)) {
    if (mappedHeader === headerToRemove) {
      nextMapping[key] = null;
      nextSuggestions[key] = 'unmatched';
    }
  }

  const nextExcluded = Array.from(
    new Set([...(existing.excludedHeaders ?? []), headerToRemove])
  );

  return buildResultWithMapping(
    existing.fileName,
    existing.datasetType,
    nextHeaders,
    existing.rawRows,
    nextMapping,
    nextSuggestions,
    existing.sheetName,
    nextExcluded
  );
}

/**
 * Applies a saved column-mapping preset to an active import preview, keeping only headers present in this file.
 */
export function applyMappingPreset(
  existing: ParsedImportResult<AnyDatasetRecord>,
  preset: ColumnMappingPreset
): ParsedImportResult<AnyDatasetRecord> {
  const targetType = preset.datasetType;
  const schema = DATASET_SCHEMAS[targetType];
  const headerSet = new Set(existing.headers);
  const nextMapping: Record<string, string | null> = {};
  const nextSuggestions: Record<string, MatchConfidence> = {};

  for (const col of schema.columns) {
    const presetHeader = preset.mapping[col.key] ?? null;
    if (presetHeader && headerSet.has(presetHeader)) {
      nextMapping[col.key] = presetHeader;
      nextSuggestions[col.key] = 'manual';
    } else {
      nextMapping[col.key] = null;
      nextSuggestions[col.key] = 'unmatched';
    }
  }

  return buildResultWithMapping(
    existing.fileName,
    targetType,
    existing.headers,
    existing.rawRows,
    nextMapping,
    nextSuggestions,
    existing.sheetName,
    existing.excludedHeaders ?? []
  );
}

export async function parseCsvFile(
  file: File,
  selectedType: DatasetType | 'auto'
): Promise<ParsedImportResult<AnyDatasetRecord>> {
  return new Promise((resolve, reject) => {
    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: 'greedy',
      transformHeader: (header) => header.replace(/^\uFEFF/, '').trim(),
      complete: (results) => {
        if (results.errors.length > 0 && results.data.length === 0) {
          reject(new Error(`Unable to read CSV file: ${results.errors[0].message}`));
          return;
        }
        const headers = results.meta.fields ?? [];
        if (headers.length === 0) {
          resolve({
            fileName: file.name,
            datasetType: selectedType === 'auto' ? 'summary' : selectedType,
            headers: [],
            matchedColumns: [],
            columnMapping: {},
            matchSuggestions: {},
            records: [],
            rejectedRows: [],
            rawRows: [],
            errors: [
              {
                row: 0,
                field: 'File',
                message: 'No header row was found in this CSV file. Include column names in the first row.',
                severity: 'error',
              },
            ],
            warnings: [],
            missingColumns: [],
            isValid: false,
          });
          return;
        }

        const detected =
          selectedType === 'auto'
            ? detectDatasetTypeFromHeaders(headers) ?? 'summary'
            : selectedType;

        resolve(validateAndBuildRecords(file.name, detected, headers, results.data));
      },
      error: (err) => reject(new Error(err.message || 'Failed to parse CSV file.')),
    });
  });
}

export async function parseExcelWorkbook(
  file: File
): Promise<ParsedImportResult<AnyDatasetRecord>[]> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const results: ParsedImportResult<AnyDatasetRecord>[] = [];

  for (const sheetName of workbook.SheetNames) {
    const worksheet = workbook.Sheets[sheetName];
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(worksheet, {
      defval: '',
      raw: false,
    });
    const stringRows = rows.map((row) => {
      const clean: Record<string, string> = {};
      for (const [key, value] of Object.entries(row)) {
        clean[key.trim()] = String(value ?? '').trim();
      }
      return clean;
    });
    const headers = stringRows.length > 0 ? Object.keys(stringRows[0]) : [];
    const typeByHeader = headers.length > 0 ? detectDatasetTypeFromHeaders(headers) : null;
    const typeByName = detectDatasetTypeFromSheetName(sheetName);
    const resolvedType = typeByHeader ?? typeByName ?? 'summary';

    results.push(validateAndBuildRecords(file.name, resolvedType, headers, stringRows, sheetName));
  }

  return results;
}

export function triggerCsvDownload(
  filename: string,
  headers: string[],
  rows: (string | number | boolean | null)[][]
) {
  const escapeCell = (val: string | number | boolean | null) => {
    const str = val === null || val === undefined ? '' : String(val);
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csvContent = [
    headers.map(escapeCell).join(','),
    ...rows.map((row) => row.map(escapeCell).join(',')),
  ].join('\r\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export function downloadDatasetCsv(datasetType: DatasetType, dataset: ProgrammeDataset) {
  const schema = DATASET_SCHEMAS[datasetType];
  const headers = schema.columns.map((col) => col.csvField);

  if (datasetType === 'activities') {
    const rows = dataset.activities.map((item) => [
      item.activityId,
      item.month,
      item.activityName,
      item.sessionsPlanned,
      item.sessionsCompleted,
    ]);
    triggerCsvDownload('ngo_impacttrack_activities.csv', headers, rows);
  } else if (datasetType === 'beneficiaries') {
    const rows = dataset.beneficiaries.map((item) => [
      item.beneficiaryId,
      item.enrolmentMonth,
      item.programmeStatus,
      item.assessed === null ? '' : item.assessed ? 'Yes' : 'No',
      item.baselineAssessmentScore,
      item.latestAssessmentScore,
      item.improvementStatus,
    ]);
    triggerCsvDownload(
      dataset.beneficiaries.length > 0
        ? 'ngo_impacttrack_beneficiaries.csv'
        : schema.templateFilename,
      headers,
      rows
    );
  } else if (datasetType === 'attendance') {
    const rows = dataset.attendanceRecords.map((item) => [
      item.month,
      item.attendanceRecords,
      item.presentCount,
      item.absentCount,
      item.attendancePercent,
    ]);
    triggerCsvDownload(
      dataset.attendanceRecords.length > 0
        ? 'ngo_impacttrack_attendance_monitoring.csv'
        : schema.templateFilename,
      headers,
      rows
    );
  } else {
    const rows = dataset.programmeSummary.map((item) => [
      item.month,
      item.beneficiariesEnrolled,
      item.sessionsConducted,
      item.attendancePercent,
      item.beneficiariesAssessed,
      item.beneficiariesImproved,
    ]);
    triggerCsvDownload(
      dataset.programmeSummary.length > 0
        ? 'ngo_impacttrack_programme_summary.csv'
        : schema.templateFilename,
      headers,
      rows
    );
  }
}

export function downloadFullExcelWorkbook(dataset: ProgrammeDataset) {
  const workbook = XLSX.utils.book_new();

  const summaryRows = dataset.programmeSummary.map((item) => ({
    month: item.month,
    beneficiaries_enrolled: item.beneficiariesEnrolled ?? '',
    sessions_conducted: item.sessionsConducted ?? '',
    attendance_percentage: item.attendancePercent ?? '',
    beneficiaries_assessed: item.beneficiariesAssessed ?? '',
    beneficiaries_improved: item.beneficiariesImproved ?? '',
  }));
  XLSX.utils.book_append_sheet(
    workbook,
    XLSX.utils.json_to_sheet(summaryRows, {
      header: DATASET_SCHEMAS.summary.columns.map((c) => c.csvField),
    }),
    'Programme Summary'
  );

  const beneficiaryRows = dataset.beneficiaries.map((item) => ({
    beneficiary_id: item.beneficiaryId,
    enrolment_month: item.enrolmentMonth,
    programme_status: item.programmeStatus,
    assessed: item.assessed === null ? '' : item.assessed ? 'Yes' : 'No',
    baseline_assessment_score: item.baselineAssessmentScore ?? '',
    latest_assessment_score: item.latestAssessmentScore ?? '',
    improvement_status: item.improvementStatus,
  }));
  XLSX.utils.book_append_sheet(
    workbook,
    XLSX.utils.json_to_sheet(beneficiaryRows, {
      header: DATASET_SCHEMAS.beneficiaries.columns.map((c) => c.csvField),
    }),
    'Beneficiaries'
  );

  const activityRows = dataset.activities.map((item) => ({
    activity_id: item.activityId,
    month: item.month,
    activity_name: item.activityName,
    sessions_planned: item.sessionsPlanned ?? '',
    sessions_completed: item.sessionsCompleted ?? '',
  }));
  XLSX.utils.book_append_sheet(
    workbook,
    XLSX.utils.json_to_sheet(activityRows, {
      header: DATASET_SCHEMAS.activities.columns.map((c) => c.csvField),
    }),
    'Activities'
  );

  const attendanceRows = dataset.attendanceRecords.map((item) => ({
    month: item.month,
    attendance_records: item.attendanceRecords ?? '',
    present_count: item.presentCount ?? '',
    absent_count: item.absentCount ?? '',
    attendance_percentage: item.attendancePercent ?? '',
  }));
  XLSX.utils.book_append_sheet(
    workbook,
    XLSX.utils.json_to_sheet(attendanceRows, {
      header: DATASET_SCHEMAS.attendance.columns.map((c) => c.csvField),
    }),
    'Attendance Monitoring'
  );

  XLSX.writeFile(workbook, 'NGO_ImpactTrack_Complete_Dataset.xlsx');
}

function migrateBeneficiaryRow(raw: Record<string, unknown>): BeneficiaryRecord {
  return {
    beneficiaryId: String(raw.beneficiaryId ?? ''),
    enrolmentMonth: String(raw.enrolmentMonth ?? ''),
    programmeStatus: String(raw.programmeStatus ?? 'No data'),
    assessed: typeof raw.assessed === 'boolean' ? raw.assessed : null,
    baselineAssessmentScore:
      typeof raw.baselineAssessmentScore === 'number'
        ? raw.baselineAssessmentScore
        : null,
    latestAssessmentScore:
      typeof raw.latestAssessmentScore === 'number'
        ? raw.latestAssessmentScore
        : typeof raw.assessmentScore === 'number'
          ? raw.assessmentScore
          : null,
    improvementStatus:
      typeof raw.improvementStatus === 'string' && raw.improvementStatus.trim()
        ? raw.improvementStatus
        : 'No data',
  };
}

export function loadStoredDataset(): ProgrammeDataset {
  try {
    let raw = window.localStorage.getItem(STORAGE_KEY);
    let fromLegacy = false;
    if (!raw) {
      for (const legacyKey of LEGACY_STORAGE_KEYS) {
        const legacyRaw = window.localStorage.getItem(legacyKey);
        if (legacyRaw) {
          raw = legacyRaw;
          fromLegacy = true;
          break;
        }
      }
    }
    if (!raw) {
      return INITIAL_SAMPLE_DATASET;
    }
    const parsed = JSON.parse(raw) as Partial<ProgrammeDataset>;
    if (
      !Array.isArray(parsed.programmeSummary) ||
      !Array.isArray(parsed.beneficiaries) ||
      !Array.isArray(parsed.activities)
    ) {
      return INITIAL_SAMPLE_DATASET;
    }
    if (
      fromLegacy &&
      (parsed.isSampleData ||
        (parsed.programmeSummary.length === 0 && parsed.beneficiaries.length === 0))
    ) {
      return INITIAL_SAMPLE_DATASET;
    }
    return {
      programmeSummary: parsed.programmeSummary,
      beneficiaries: parsed.beneficiaries.map((item) =>
        migrateBeneficiaryRow(item as unknown as Record<string, unknown>)
      ),
      activities: parsed.activities,
      attendanceRecords: Array.isArray(parsed.attendanceRecords)
        ? parsed.attendanceRecords
        : [],
      lastUpdated:
        typeof parsed.lastUpdated === 'string'
          ? parsed.lastUpdated
          : INITIAL_SAMPLE_DATASET.lastUpdated,
      sourceLabel:
        typeof parsed.sourceLabel === 'string'
          ? parsed.sourceLabel
          : 'Imported dataset',
      isSampleData: Boolean(parsed.isSampleData),
    };
  } catch {
    return INITIAL_SAMPLE_DATASET;
  }
}

export function saveDatasetToStorage(dataset: ProgrammeDataset): boolean {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(dataset));
    return true;
  } catch {
    return false;
  }
}

export function clearStoredDataset(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
    for (const legacyKey of LEGACY_STORAGE_KEYS) {
      window.localStorage.removeItem(legacyKey);
    }
  } catch {
    // Ignore storage removal errors in restricted environments
  }
}

const PRESETS_STORAGE_KEY = 'ngo_impacttrack_mapping_presets_v1';
const HISTORY_STORAGE_KEY = 'ngo_impacttrack_import_history_v1';
const AI_INSIGHTS_STORAGE_KEY = 'ngo_impacttrack_ai_insights_v1';
const MAX_HISTORY_ENTRIES = 10;

export function loadMappingPresets(): ColumnMappingPreset[] {
  try {
    const raw = window.localStorage.getItem(PRESETS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ColumnMappingPreset[]) : [];
  } catch {
    return [];
  }
}

export function saveMappingPreset(
  name: string,
  datasetType: DatasetType,
  mapping: Record<string, string | null>
): ColumnMappingPreset[] {
  const trimmed = name.trim();
  if (!trimmed) return loadMappingPresets();
  const nextPreset: ColumnMappingPreset = {
    id: `preset-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: trimmed,
    datasetType,
    mapping: { ...mapping },
    createdAt: new Date().toISOString(),
  };
  const existing = loadMappingPresets().filter(
    (p) => !(p.name.toLowerCase() === trimmed.toLowerCase() && p.datasetType === datasetType)
  );
  const updated = [nextPreset, ...existing].slice(0, 20);
  try {
    window.localStorage.setItem(PRESETS_STORAGE_KEY, JSON.stringify(updated));
  } catch {
    // Ignore storage quota errors
  }
  return updated;
}

export function deleteMappingPreset(id: string): ColumnMappingPreset[] {
  const updated = loadMappingPresets().filter((p) => p.id !== id);
  try {
    window.localStorage.setItem(PRESETS_STORAGE_KEY, JSON.stringify(updated));
  } catch {
    // Ignore storage errors
  }
  return updated;
}

export function loadImportHistory(): ImportHistoryEntry[] {
  try {
    const raw = window.localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ImportHistoryEntry[]) : [];
  } catch {
    return [];
  }
}

export function pushImportHistoryEntry(entry: ImportHistoryEntry): ImportHistoryEntry[] {
  const next = [entry, ...loadImportHistory()].slice(0, MAX_HISTORY_ENTRIES);
  for (let limit = next.length; limit >= 1; limit -= 1) {
    try {
      window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(next.slice(0, limit)));
      return next.slice(0, limit);
    } catch {
      // Retry with fewer snapshots if browser storage quota is tight
    }
  }
  return next.slice(0, 1);
}

export function clearImportHistory(): void {
  try {
    window.localStorage.removeItem(HISTORY_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function loadSavedAiInsights(): SavedAiInsights | null {
  try {
    const raw = window.localStorage.getItem(AI_INSIGHTS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedAiInsights;
    if (!parsed || !parsed.analysis) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveAiInsights(insights: SavedAiInsights | null): void {
  try {
    if (!insights) {
      window.localStorage.removeItem(AI_INSIGHTS_STORAGE_KEY);
    } else {
      window.localStorage.setItem(AI_INSIGHTS_STORAGE_KEY, JSON.stringify(insights));
    }
  } catch {
    // Ignore storage errors
  }
}

export function downloadProgrammeReportMarkdown(
  dataset: ProgrammeDataset,
  metrics: ProgrammeMetrics,
  aiInsights: SavedAiInsights | null
): void {
  const lines: string[] = [];
  const modeLabel = dataset.isSampleData
    ? 'Fictional Demonstration Dataset'
    : 'Uploaded Real-World / Edited Dataset';

  lines.push('# NGO ImpactTrack AI — Programme Summary Report');
  lines.push('');
  lines.push(`- **Generated:** ${new Date().toLocaleString()}`);
  lines.push(`- **Data Mode:** ${modeLabel}`);
  lines.push(`- **Source:** ${dataset.sourceLabel}`);
  lines.push(`- **Last Updated:** ${dataset.lastUpdated}`);
  lines.push('');
  lines.push('## Key Indicators');
  lines.push('');
  lines.push(`| Indicator | Value | Notes |`);
  lines.push(`| --- | ---: | --- |`);
  lines.push(
    `| Beneficiaries Enrolled | ${formatNumber(metrics.beneficiariesEnrolled)} | ${
      metrics.beneficiariesEnrolledSource === 'summary'
        ? `Latest snapshot (${metrics.beneficiariesEnrolledMonth})`
        : metrics.beneficiariesEnrolledSource === 'beneficiaries'
          ? 'Count of beneficiary rows'
          : 'No data'
    } |`
  );
  lines.push(
    `| Programme Sessions Conducted | ${formatNumber(metrics.sessionsConducted)} | ${
      metrics.sessionsPlannedTotal !== null
        ? `Of ${formatNumber(metrics.sessionsPlannedTotal)} planned (${formatPercent(metrics.activityCompletionPercent)})`
        : 'From loaded records'
    } |`
  );
  lines.push(
    `| Average Attendance | ${formatPercent(metrics.averageAttendance)} | ${
      metrics.attendanceMonthsCount > 0
        ? `${metrics.averageAttendanceMethod === 'weighted' ? 'Weighted' : 'Unweighted'} across ${metrics.attendanceMonthsCount} periods`
        : 'No data'
    } |`
  );
  lines.push(
    `| Beneficiaries Assessed | ${formatNumber(metrics.beneficiariesAssessed)} | ${
      metrics.assessedSource === 'summary'
        ? `Latest snapshot (${metrics.beneficiariesAssessedMonth})`
        : metrics.assessedSource === 'beneficiaries'
          ? 'From beneficiary rows'
          : 'No data'
    } |`
  );
  lines.push(
    `| Showing Improvement | ${formatNumber(metrics.beneficiariesImproved)} | ${
      metrics.improvementSharePercent !== null
        ? `${formatPercent(metrics.improvementSharePercent)} of assessed (correlation only)`
        : 'Correlation only'
    } |`
  );
  lines.push('');

  if (metrics.monthlyActivities.length > 0) {
    lines.push('## Monthly Activity Completion');
    lines.push('');
    lines.push('| Month | Activities | Sessions Planned | Sessions Completed | Completion % |');
    lines.push('| --- | ---: | ---: | ---: | ---: |');
    for (const row of metrics.monthlyActivities) {
      lines.push(
        `| ${row.month} | ${row.activityCount} | ${row.planned} | ${row.completed} | ${formatPercent(row.completionPercent)} |`
      );
    }
    lines.push('');
  }

  if (metrics.attendanceSeries.length > 0) {
    lines.push('## Attendance Summary');
    lines.push('');
    lines.push('| Period | Records | Present | Absent | Attendance % |');
    lines.push('| --- | ---: | ---: | ---: | ---: |');
    for (const row of metrics.attendanceSeries) {
      lines.push(
        `| ${row.month} | ${formatNumber(row.attendanceRecords)} | ${formatNumber(row.presentCount)} | ${formatNumber(row.absentCount)} | ${formatPercent(row.attendancePercent)} |`
      );
    }
    lines.push('');
  }

  if (metrics.warnings.length > 0) {
    lines.push('## Data Consistency Notes');
    lines.push('');
    for (const w of metrics.warnings) {
      lines.push(`- ${w}`);
    }
    lines.push('');
  }

  if (aiInsights) {
    lines.push('## AI Insights Summary');
    lines.push('');
    lines.push(
      '> This analysis is generated by AI from the loaded data. Please check it before using it in decisions.'
    );
    lines.push('');
    lines.push(`### Programme Performance\n${aiInsights.analysis.programmePerformance}\n`);
    lines.push(`### Positive Trends\n${aiInsights.analysis.positiveTrends}\n`);
    lines.push(`### Areas Requiring Attention\n${aiInsights.analysis.areasRequiringAttention}\n`);
    lines.push(`### Possible Explanations\n${aiInsights.analysis.possibleExplanations}\n`);
    lines.push(`### Recommended Actions\n${aiInsights.analysis.recommendedActions}\n`);
    lines.push(`### Missing Information\n${aiInsights.analysis.missingInformation}\n`);
  }

  lines.push('---');
  lines.push(
    'Missing values are displayed as "No data" / "—" and are never invented. Assessment score changes indicate observed progress, not proof of programme causation.'
  );

  const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `ngo_impacttrack_summary_report_${new Date().toISOString().slice(0, 10)}.md`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

const BRIGHTSTART_SUMMARY_HEADERS = [
  'Reporting Period',
  'Children Enrolled',
  'Classes Held',
  'Avg. Attendance (%)',
  'Students Tested',
  'Children Progressed',
];

const BRIGHTSTART_SUMMARY_ROWS: (string | number)[][] = [
  ['Jan 2026', 18, 20, 86.7, 0, 0],
  ['Feb 2026', 20, 22, 88.0, 10, 6],
  ['Mar 2026', 22, 24, 81.4, 14, 10],
  ['Apr 2026', 24, 18, 74.3, 16, 11],
  ['May 2026', 24, 25, 83.3, 18, 13],
  ['Jun 2026', 24, 26, 89.1, 20, 15],
];

const BRIGHTSTART_BENEFICIARIES_HEADERS = [
  'Student ID',
  'Month Enrolled',
  'Current Status',
  'Assessed',
  'Pre Score',
  'Post Score',
  'Outcome Status',
];

const BRIGHTSTART_BENEFICIARIES_ROWS: (string | number | null)[][] = [
  ['BS-001', 'Jan 2026', 'Active', 'Yes', 42, 68, 'Improved'],
  ['BS-002', 'Jan 2026', 'Active', 'Yes', 38, 55, 'Improved'],
  ['BS-003', 'Jan 2026', 'Active', 'Yes', 50, 50, 'No change'],
  ['BS-004', 'Jan 2026', 'Active', 'Yes', 45, 72, 'Improved'],
  ['BS-005', 'Jan 2026', 'Active', 'Yes', 30, 48, 'Improved'],
  ['BS-006', 'Jan 2026', 'Active', 'Yes', 60, 79, 'Improved'],
  ['BS-007', 'Jan 2026', 'Active', 'Yes', 52, 47, 'Declined'],
  ['BS-008', 'Jan 2026', 'Active', 'Yes', 35, 58, 'Improved'],
  ['BS-009', 'Jan 2026', 'Active', 'Yes', 48, 66, 'Improved'],
  ['BS-010', 'Jan 2026', 'Completed', 'Yes', 65, 86, 'Improved'],
  ['BS-011', 'Jan 2026', 'Active', 'Yes', 40, 40, 'No change'],
  ['BS-012', 'Jan 2026', 'Active', 'Yes', 28, 51, 'Improved'],
  ['BS-013', 'Jan 2026', 'Active', 'Yes', 54, 70, 'Improved'],
  ['BS-014', 'Jan 2026', 'Active', 'Yes', 46, 63, 'Improved'],
  ['BS-015', 'Jan 2026', 'Inactive', 'Yes', 39, 34, 'Declined'],
  ['BS-016', 'Jan 2026', 'Active', 'Yes', 55, 74, 'Improved'],
  ['BS-017', 'Jan 2026', 'Active', 'Yes', 44, 44, 'No change'],
  ['BS-018', 'Jan 2026', 'Active', 'Yes', 33, 57, 'Improved'],
  ['BS-019', 'Feb 2026', 'Active', 'Yes', 41, 62, 'Improved'],
  ['BS-020', 'Feb 2026', 'Active', 'Yes', 49, 69, 'Improved'],
  ['BS-021', 'Mar 2026', 'Active', 'No', null, null, 'Pending'],
  ['BS-022', 'Mar 2026', 'Active', 'No', null, null, 'Pending'],
  ['BS-023', 'Apr 2026', 'Active', 'No', null, null, 'Pending'],
  ['BS-024', 'Apr 2026', 'Active', 'No', null, null, 'Pending'],
];

const BRIGHTSTART_ACTIVITIES_HEADERS = [
  'Activity ID',
  'Month',
  'Activity Name',
  'Sessions Planned',
  'Sessions Completed',
];

const BRIGHTSTART_ACTIVITIES_ROWS: (string | number)[][] = [
  ['ACT-101', 'Jan 2026', 'Reading Circle', 10, 10],
  ['ACT-102', 'Jan 2026', 'Phonics Lab', 8, 6],
  ['ACT-103', 'Jan 2026', 'Parent Literacy Talk', 4, 4],
  ['ACT-104', 'Feb 2026', 'Reading Circle', 12, 11],
  ['ACT-105', 'Feb 2026', 'Phonics Lab', 8, 7],
  ['ACT-106', 'Feb 2026', 'Library Hour', 4, 4],
  ['ACT-107', 'Mar 2026', 'Reading Circle', 12, 12],
  ['ACT-108', 'Mar 2026', 'Phonics Lab', 8, 8],
  ['ACT-109', 'Mar 2026', 'Story Writing', 4, 4],
  ['ACT-110', 'Apr 2026', 'Reading Circle', 12, 9],
  ['ACT-111', 'Apr 2026', 'Phonics Lab', 8, 6],
  ['ACT-112', 'Apr 2026', 'Library Hour', 4, 3],
  ['ACT-113', 'May 2026', 'Reading Circle', 12, 12],
  ['ACT-114', 'May 2026', 'Phonics Lab', 8, 8],
  ['ACT-115', 'May 2026', 'Story Writing', 5, 5],
  ['ACT-116', 'Jun 2026', 'Reading Circle', 12, 12],
  ['ACT-117', 'Jun 2026', 'Phonics Lab', 8, 8],
  ['ACT-118', 'Jun 2026', 'Assessment Review', 6, 6],
];

const BRIGHTSTART_ATTENDANCE_HEADERS = [
  'Month',
  'Attendance Records',
  'Present Count',
  'Absent Count',
  'Attendance %',
];

const BRIGHTSTART_ATTENDANCE_ROWS: (string | number)[][] = [
  ['Jan 2026', 360, 312, 48, 86.7],
  ['Feb 2026', 440, 387, 53, 88.0],
  ['Mar 2026', 528, 430, 98, 81.4],
  ['Apr 2026', 432, 321, 111, 74.3],
  ['May 2026', 600, 500, 100, 83.3],
  ['Jun 2026', 624, 556, 68, 89.1],
];

/**
 * Downloads a fictional 4-sheet BrightStart Excel workbook (.xlsx) for testing uploads.
 */
export function downloadBrightStartTestWorkbook() {
  const wb = XLSX.utils.book_new();
  const sheets: { name: string; data: (string | number | null)[][] }[] = [
    { name: 'Programme Summary', data: [BRIGHTSTART_SUMMARY_HEADERS, ...BRIGHTSTART_SUMMARY_ROWS] },
    { name: 'Beneficiaries', data: [BRIGHTSTART_BENEFICIARIES_HEADERS, ...BRIGHTSTART_BENEFICIARIES_ROWS] },
    { name: 'Activities', data: [BRIGHTSTART_ACTIVITIES_HEADERS, ...BRIGHTSTART_ACTIVITIES_ROWS] },
    { name: 'Attendance', data: [BRIGHTSTART_ATTENDANCE_HEADERS, ...BRIGHTSTART_ATTENDANCE_ROWS] },
  ];

  for (const sheet of sheets) {
    const ws = XLSX.utils.aoa_to_sheet(sheet.data);
    XLSX.utils.book_append_sheet(wb, ws, sheet.name);
  }

  XLSX.writeFile(wb, 'BrightStart_Test_Data.xlsx');
}

/**
 * Downloads a fictional BrightStart Programme Summary CSV with alternate headers for testing column matching.
 */
export function downloadBrightStartTestCsv() {
  triggerCsvDownload(
    'brightstart_programme_summary.csv',
    BRIGHTSTART_SUMMARY_HEADERS,
    BRIGHTSTART_SUMMARY_ROWS
  );
}

