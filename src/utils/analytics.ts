import { ATTENDANCE_ATTENTION_THRESHOLD } from '../data/sampleData';
import type {
  ActivityRecord,
  AttendanceDiscrepancy,
  AttendanceRecord,
  AttendanceTrendPoint,
  BeneficiaryRecord,
  DatasetType,
  OutcomeTrendPoint,
  ProgrammeDataset,
  ProgrammeMetrics,
  SessionDiscrepancy,
} from '../types/programme';

const MONTH_ORDER: Record<string, number> = {
  january: 1,
  jan: 1,
  february: 2,
  feb: 2,
  march: 3,
  mar: 3,
  april: 4,
  apr: 4,
  may: 5,
  june: 6,
  jun: 6,
  july: 7,
  jul: 7,
  august: 8,
  aug: 8,
  september: 9,
  sep: 9,
  sept: 9,
  october: 10,
  oct: 10,
  november: 11,
  nov: 11,
  december: 12,
  dec: 12,
};

const FULL_MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export function getMonthRank(monthLabel: string): number {
  const normalized = monthLabel.trim().toLowerCase();
  if (normalized in MONTH_ORDER) {
    return MONTH_ORDER[normalized] * 100;
  }
  const isoFull = normalized.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (isoFull) {
    return ((Number(isoFull[1]) - 2000) * 12 + Number(isoFull[2])) * 100 + Number(isoFull[3]);
  }
  const isoMonth = normalized.match(/^(\d{4})[-/](\d{1,2})$/);
  if (isoMonth) {
    return ((Number(isoMonth[1]) - 2000) * 12 + Number(isoMonth[2])) * 100;
  }
  // e.g. "Day 1", "Day 12"
  const dayOnlyMatch = normalized.match(/^day\s*(\d{1,3})$/);
  if (dayOnlyMatch) {
    return 900000 + Number(dayOnlyMatch[1]);
  }
  // e.g. "15 Jan 2025" or "2 January"
  const dayFirst = normalized.match(/^(\d{1,2})[\s\-/]+([a-z]+)(?:[\s\-/,]+(20\d{2}))?$/);
  if (dayFirst && dayFirst[2] in MONTH_ORDER) {
    const yearOffset = dayFirst[3] ? (Number(dayFirst[3]) - 2000) * 12 : 0;
    return (yearOffset + MONTH_ORDER[dayFirst[2]]) * 100 + Number(dayFirst[1]);
  }
  // e.g. "Jan 15" or "January 2, 2025"
  const monthFirst = normalized.match(/^([a-z]+)[\s\-/]+(\d{1,2})(?:[\s\-/,]+(20\d{2}))?$/);
  if (monthFirst && monthFirst[1] in MONTH_ORDER) {
    const yearOffset = monthFirst[3] ? (Number(monthFirst[3]) - 2000) * 12 : 0;
    return (yearOffset + MONTH_ORDER[monthFirst[1]]) * 100 + Number(monthFirst[2]);
  }
  const firstToken = normalized.split(/[\s\-/,]+/)[0];
  if (firstToken && firstToken in MONTH_ORDER) {
    const yearMatch = normalized.match(/\b(20\d{2})\b/);
    const yearOffset = yearMatch ? (Number(yearMatch[1]) - 2000) * 12 : 0;
    return (yearOffset + MONTH_ORDER[firstToken]) * 100;
  }
  return 999999;
}

/**
 * Checks whether a label looks like a day-level date (e.g. "2025-01-02", "Jan 3", "15 Feb 2025", "Day 1").
 */
export function isDailyDateLabel(label: string): boolean {
  const trimmed = label.trim().toLowerCase();
  if (/^\d{4}[-/]\d{1,2}[-/]\d{1,2}$/.test(trimmed)) return true;
  if (/^day\s*\d{1,3}$/.test(trimmed)) return true;
  const dayFirst = trimmed.match(/^(\d{1,2})[\s\-/]+([a-z]+)(?:[\s\-/,]+(20\d{2}))?$/);
  if (dayFirst && dayFirst[2] in MONTH_ORDER) return true;
  const monthFirst = trimmed.match(/^([a-z]+)[\s\-/]+(\d{1,2})(?:[\s\-/,]+(20\d{2}))?$/);
  if (monthFirst && monthFirst[1] in MONTH_ORDER) return true;
  return false;
}

/**
 * Extracts a canonical monthly label from a date string when possible (e.g. "2025-01-02" -> "January 2025", "Jan 3" -> "January").
 * Returns null if no calendar month can be identified safely.
 */
export function extractMonthFromDateLabel(label: string): string | null {
  const trimmed = label.trim();
  const lower = trimmed.toLowerCase();

  // Exact month name (already monthly)
  if (lower in MONTH_ORDER) {
    return FULL_MONTH_NAMES[MONTH_ORDER[lower] - 1];
  }
  const isoFull = lower.match(/^(\d{4})[-/](\d{1,2})(?:[-/](\d{1,2}))?$/);
  if (isoFull) {
    const monthNum = Number(isoFull[2]);
    if (monthNum >= 1 && monthNum <= 12) {
      return `${FULL_MONTH_NAMES[monthNum - 1]} ${isoFull[1]}`;
    }
  }
  const dayFirst = lower.match(/^(\d{1,2})[\s\-/]+([a-z]+)(?:[\s\-/,]+(20\d{2}))?$/);
  if (dayFirst && dayFirst[2] in MONTH_ORDER) {
    const mName = FULL_MONTH_NAMES[MONTH_ORDER[dayFirst[2]] - 1];
    return dayFirst[3] ? `${mName} ${dayFirst[3]}` : mName;
  }
  const monthFirst = lower.match(/^([a-z]+)[\s\-/]+(\d{1,2})(?:[\s\-/,]+(20\d{2}))?$/);
  if (monthFirst && monthFirst[1] in MONTH_ORDER) {
    const mName = FULL_MONTH_NAMES[MONTH_ORDER[monthFirst[1]] - 1];
    return monthFirst[3] ? `${mName} ${monthFirst[3]}` : mName;
  }
  const monthYear = lower.match(/^([a-z]+)[\s\-/,]+(20\d{2})$/);
  if (monthYear && monthYear[1] in MONTH_ORDER) {
    return `${FULL_MONTH_NAMES[MONTH_ORDER[monthYear[1]] - 1]} ${monthYear[2]}`;
  }
  return null;
}

/**
 * Checks whether attendance rows represent daily entries (either daily date labels
 * or multiple rows belonging to the same calendar month).
 */
export function hasDailyAttendanceEntries(records: AttendanceRecord[]): boolean {
  if (records.length === 0) return false;
  if (records.some((r) => isDailyDateLabel(r.month))) return true;
  const seenMonths = new Set<string>();
  for (const r of records) {
    const key = (extractMonthFromDateLabel(r.month) ?? r.month).trim().toLowerCase();
    if (seenMonths.has(key)) return true;
    seenMonths.add(key);
  }
  return false;
}

/**
 * Rolls up daily or multi-row attendance records into monthly totals using weighted attendance %.
 * Never invents missing counts — keeps null if no row in that month provides the field.
 */
export function rollupDailyAttendanceToMonthly(records: AttendanceRecord[]): AttendanceRecord[] {
  const buckets = new Map<
    string,
    {
      month: string;
      hasRecords: boolean;
      recordsSum: number;
      hasPresent: boolean;
      presentSum: number;
      hasAbsent: boolean;
      absentSum: number;
      weightedPctNum: number;
      weightedPctDenom: number;
      simplePctSum: number;
      simplePctCount: number;
    }
  >();

  for (const row of records) {
    const monthLabel = extractMonthFromDateLabel(row.month) ?? row.month.trim();
    const key = monthLabel.toLowerCase();
    const bucket = buckets.get(key) ?? {
      month: monthLabel,
      hasRecords: false,
      recordsSum: 0,
      hasPresent: false,
      presentSum: 0,
      hasAbsent: false,
      absentSum: 0,
      weightedPctNum: 0,
      weightedPctDenom: 0,
      simplePctSum: 0,
      simplePctCount: 0,
    };

    if (row.attendanceRecords !== null) {
      bucket.hasRecords = true;
      bucket.recordsSum += row.attendanceRecords;
    }
    if (row.presentCount !== null) {
      bucket.hasPresent = true;
      bucket.presentSum += row.presentCount;
    }
    if (row.absentCount !== null) {
      bucket.hasAbsent = true;
      bucket.absentSum += row.absentCount;
    }

    if (row.attendancePercent !== null) {
      if (row.attendanceRecords !== null && row.attendanceRecords > 0) {
        bucket.weightedPctNum += row.attendancePercent * row.attendanceRecords;
        bucket.weightedPctDenom += row.attendanceRecords;
      }
      bucket.simplePctSum += row.attendancePercent;
      bucket.simplePctCount += 1;
    }

    buckets.set(key, bucket);
  }

  return sortByMonth(
    Array.from(buckets.values()).map((b) => {
      let pct: number | null = null;
      if (b.hasPresent && b.hasRecords && b.recordsSum > 0) {
        pct = Number(((b.presentSum / b.recordsSum) * 100).toFixed(1));
      } else if (b.hasPresent && b.hasAbsent && b.presentSum + b.absentSum > 0) {
        pct = Number(((b.presentSum / (b.presentSum + b.absentSum)) * 100).toFixed(1));
      } else if (b.weightedPctDenom > 0) {
        pct = Number((b.weightedPctNum / b.weightedPctDenom).toFixed(1));
      } else if (b.simplePctCount > 0) {
        pct = Number((b.simplePctSum / b.simplePctCount).toFixed(1));
      }

      return {
        month: b.month,
        attendanceRecords: b.hasRecords ? b.recordsSum : null,
        presentCount: b.hasPresent ? b.presentSum : null,
        absentCount: b.hasAbsent ? b.absentSum : null,
        attendancePercent: pct,
      };
    })
  );
}

export function normalizeMonthKey(monthLabel: string): string {
  return monthLabel.trim().toLowerCase();
}

export function sortByMonth<T extends { month: string }>(records: T[]): T[] {
  return [...records].sort((a, b) => {
    const rankA = getMonthRank(a.month);
    const rankB = getMonthRank(b.month);
    if (rankA !== rankB) {
      return rankA - rankB;
    }
    return a.month.localeCompare(b.month);
  });
}

export function computeCompletionPercent(
  completed: number | null,
  planned: number | null
): number | null {
  if (completed === null || planned === null || planned <= 0) {
    return null;
  }
  return (completed / planned) * 100;
}

export function formatNumber(value: number | null, decimals = 0): string {
  if (value === null || Number.isNaN(value)) {
    return '—';
  }
  return value.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatPercent(value: number | null, decimals = 1): string {
  if (value === null || Number.isNaN(value)) {
    return '—';
  }
  return `${value.toFixed(decimals)}%`;
}

export function isImprovementPositive(status: string): boolean {
  const normalized = status.trim().toLowerCase();
  if (!normalized) return false;
  if (
    normalized === 'no' ||
    normalized === 'false' ||
    normalized === '0' ||
    normalized.includes('no improvement') ||
    normalized.includes('not improved') ||
    normalized.includes('declin') ||
    normalized.includes('pending') ||
    normalized.includes('not assessed') ||
    normalized.includes('n/a')
  ) {
    return false;
  }
  return (
    normalized === 'yes' ||
    normalized === 'true' ||
    normalized === '1' ||
    normalized.includes('improv') ||
    normalized.includes('increased') ||
    normalized.includes('progress')
  );
}

export function isBeneficiaryAssessed(record: BeneficiaryRecord): boolean {
  if (record.assessed === true) return true;
  if (record.assessed === false) return false;
  return (
    record.baselineAssessmentScore !== null ||
    record.latestAssessmentScore !== null
  );
}

export function computeMonthlyActivities(activities: ActivityRecord[]) {
  const grouped = new Map<
    string,
    {
      month: string;
      planned: number;
      completed: number;
      hasPlanned: boolean;
      hasCompleted: boolean;
      activityCount: number;
    }
  >();

  for (const activity of activities) {
    const key = normalizeMonthKey(activity.month);
    const existing = grouped.get(key) ?? {
      month: activity.month.trim(),
      planned: 0,
      completed: 0,
      hasPlanned: false,
      hasCompleted: false,
      activityCount: 0,
    };

    if (activity.sessionsPlanned !== null) {
      existing.planned += activity.sessionsPlanned;
      existing.hasPlanned = true;
    }
    if (activity.sessionsCompleted !== null) {
      existing.completed += activity.sessionsCompleted;
      existing.hasCompleted = true;
    }
    existing.activityCount += 1;
    grouped.set(key, existing);
  }

  return sortByMonth(
    Array.from(grouped.values()).map((entry) => ({
      month: entry.month,
      planned: entry.planned,
      completed: entry.completed,
      activityCount: entry.activityCount,
      completionPercent:
        entry.hasPlanned && entry.hasCompleted
          ? computeCompletionPercent(entry.completed, entry.planned)
          : null,
    }))
  );
}

export function calculateProgrammeMetrics(dataset: ProgrammeDataset): ProgrammeMetrics {
  const orderedSummary = sortByMonth(dataset.programmeSummary);
  const orderedAttendance = sortByMonth(dataset.attendanceRecords);
  const monthlyActivities = computeMonthlyActivities(dataset.activities);
  const warnings: string[] = [];

  const missingDatasets: DatasetType[] = [];
  if (orderedSummary.length === 0) missingDatasets.push('summary');
  if (dataset.beneficiaries.length === 0) missingDatasets.push('beneficiaries');
  if (dataset.activities.length === 0) missingDatasets.push('activities');
  if (orderedAttendance.length === 0) missingDatasets.push('attendance');

  // 1. Beneficiaries Enrolled (latest snapshot from Summary, else individual count)
  const latestEnrolledRow = [...orderedSummary]
    .reverse()
    .find((row) => row.beneficiariesEnrolled !== null);

  let beneficiariesEnrolled: number | null = null;
  let beneficiariesEnrolledMonth: string | null = null;
  let beneficiariesEnrolledSource: 'summary' | 'beneficiaries' | 'none' = 'none';

  if (latestEnrolledRow) {
    beneficiariesEnrolled = latestEnrolledRow.beneficiariesEnrolled;
    beneficiariesEnrolledMonth = latestEnrolledRow.month;
    beneficiariesEnrolledSource = 'summary';
  } else if (dataset.beneficiaries.length > 0) {
    beneficiariesEnrolled = dataset.beneficiaries.length;
    beneficiariesEnrolledMonth = null;
    beneficiariesEnrolledSource = 'beneficiaries';
  }

  // 2. Programme Sessions Conducted (Summary sum first, else Activities completed sum)
  const summarySessionRows = orderedSummary.filter(
    (row) => row.sessionsConducted !== null
  );
  const summarySessionsTotal =
    summarySessionRows.length > 0
      ? summarySessionRows.reduce((sum, row) => sum + (row.sessionsConducted ?? 0), 0)
      : null;

  const activityCompletedRows = dataset.activities.filter(
    (row) => row.sessionsCompleted !== null
  );
  const activityCompletedTotal =
    activityCompletedRows.length > 0
      ? activityCompletedRows.reduce((sum, row) => sum + (row.sessionsCompleted ?? 0), 0)
      : null;

  const activityPlannedRows = dataset.activities.filter(
    (row) => row.sessionsPlanned !== null
  );
  const sessionsPlannedTotal =
    activityPlannedRows.length > 0
      ? activityPlannedRows.reduce((sum, row) => sum + (row.sessionsPlanned ?? 0), 0)
      : null;

  let sessionsConducted: number | null = null;
  let sessionsSource: 'summary' | 'activities' | 'none' = 'none';
  if (summarySessionsTotal !== null) {
    sessionsConducted = summarySessionsTotal;
    sessionsSource = 'summary';
  } else if (activityCompletedTotal !== null) {
    sessionsConducted = activityCompletedTotal;
    sessionsSource = 'activities';
  }

  const activityCompletionPercent = computeCompletionPercent(
    activityCompletedTotal,
    sessionsPlannedTotal
  );

  // 3. Attendance Monitoring series (Dedicated Attendance dataset first, else Summary)
  let attendanceSeries: AttendanceTrendPoint[] = [];
  let attendanceSource: 'attendance' | 'summary' | 'none' = 'none';

  if (orderedAttendance.length > 0) {
    attendanceSource = 'attendance';
    attendanceSeries = orderedAttendance.map((row) => {
      let pct = row.attendancePercent;
      if (pct === null && row.presentCount !== null && row.absentCount !== null) {
        const denom = row.presentCount + row.absentCount;
        if (denom > 0) {
          pct = (row.presentCount / denom) * 100;
        }
      }
      return {
        month: row.month,
        attendancePercent: pct,
        attendanceRecords: row.attendanceRecords,
        presentCount: row.presentCount,
        absentCount: row.absentCount,
        source: 'attendance',
      };
    });
  } else if (orderedSummary.some((row) => row.attendancePercent !== null)) {
    attendanceSource = 'summary';
    attendanceSeries = orderedSummary
      .filter((row) => row.attendancePercent !== null)
      .map((row) => ({
        month: row.month,
        attendancePercent: row.attendancePercent,
        attendanceRecords: null,
        presentCount: null,
        absentCount: null,
        source: 'summary',
      }));
  }

  const hasDailyAttendanceRows = hasDailyAttendanceEntries(orderedAttendance);

  const validAttendancePoints = attendanceSeries.filter(
    (row) => row.attendancePercent !== null
  );

  // Use weighted attendance average when present/record counts exist so large days/months are weighted properly.
  let averageAttendance: number | null = null;
  let averageAttendanceMethod: 'weighted' | 'unweighted' | 'none' = 'none';

  const countBasedRows = attendanceSeries.filter(
    (row) =>
      row.presentCount !== null &&
      ((row.attendanceRecords !== null && row.attendanceRecords > 0) ||
        (row.absentCount !== null && row.presentCount + row.absentCount > 0))
  );

  if (countBasedRows.length > 0 && countBasedRows.length === attendanceSeries.length) {
    const totalPresent = countBasedRows.reduce((sum, r) => sum + (r.presentCount ?? 0), 0);
    const totalDenom = countBasedRows.reduce((sum, r) => {
      if (r.attendanceRecords !== null && r.attendanceRecords > 0) {
        return sum + r.attendanceRecords;
      }
      return sum + (r.presentCount ?? 0) + (r.absentCount ?? 0);
    }, 0);
    if (totalDenom > 0) {
      averageAttendance = (totalPresent / totalDenom) * 100;
      averageAttendanceMethod = 'weighted';
    }
  } else if (validAttendancePoints.length > 0) {
    const weightedPctRows = validAttendancePoints.filter(
      (r) => r.attendanceRecords !== null && r.attendanceRecords > 0
    );
    if (weightedPctRows.length === validAttendancePoints.length) {
      const denom = weightedPctRows.reduce((s, r) => s + (r.attendanceRecords ?? 0), 0);
      if (denom > 0) {
        averageAttendance =
          weightedPctRows.reduce(
            (s, r) => s + (r.attendancePercent ?? 0) * (r.attendanceRecords ?? 0),
            0
          ) / denom;
        averageAttendanceMethod = 'weighted';
      }
    } else {
      averageAttendance =
        validAttendancePoints.reduce((sum, row) => sum + (row.attendancePercent ?? 0), 0) /
        validAttendancePoints.length;
      averageAttendanceMethod = 'unweighted';
    }
  }

  let highestAttendanceMonth: AttendanceTrendPoint | null = null;
  let lowestAttendanceMonth: AttendanceTrendPoint | null = null;
  for (const row of validAttendancePoints) {
    if (
      highestAttendanceMonth === null ||
      (row.attendancePercent ?? -Infinity) >
        (highestAttendanceMonth.attendancePercent ?? -Infinity)
    ) {
      highestAttendanceMonth = row;
    }
    if (
      lowestAttendanceMonth === null ||
      (row.attendancePercent ?? Infinity) <
        (lowestAttendanceMonth.attendancePercent ?? Infinity)
    ) {
      lowestAttendanceMonth = row;
    }
  }

  const attentionMonths = validAttendancePoints.filter(
    (row) => (row.attendancePercent ?? 100) < ATTENDANCE_ATTENTION_THRESHOLD
  );

  const hasAttendanceRecordsCol = attendanceSeries.some(
    (row) => row.attendanceRecords !== null
  );
  const totalAttendanceRecords = hasAttendanceRecordsCol
    ? attendanceSeries.reduce((sum, row) => sum + (row.attendanceRecords ?? 0), 0)
    : null;

  const hasPresentCol = attendanceSeries.some((row) => row.presentCount !== null);
  const totalPresentCount = hasPresentCol
    ? attendanceSeries.reduce((sum, row) => sum + (row.presentCount ?? 0), 0)
    : null;

  const hasAbsentCol = attendanceSeries.some((row) => row.absentCount !== null);
  const totalAbsentCount = hasAbsentCol
    ? attendanceSeries.reduce((sum, row) => sum + (row.absentCount ?? 0), 0)
    : null;

  // Beneficiary rollup
  const statusMap = new Map<string, number>();
  let beneficiariesAssessedCount = 0;
  let beneficiariesImprovedCount = 0;
  let baselineSum = 0;
  let baselineCount = 0;
  let latestSum = 0;
  let latestCount = 0;

  for (const beneficiary of dataset.beneficiaries) {
    const label = beneficiary.programmeStatus.trim() || 'Unspecified';
    statusMap.set(label, (statusMap.get(label) ?? 0) + 1);

    if (isBeneficiaryAssessed(beneficiary)) {
      beneficiariesAssessedCount += 1;
    }
    if (isImprovementPositive(beneficiary.improvementStatus)) {
      beneficiariesImprovedCount += 1;
    }
    if (beneficiary.baselineAssessmentScore !== null) {
      baselineSum += beneficiary.baselineAssessmentScore;
      baselineCount += 1;
    }
    if (beneficiary.latestAssessmentScore !== null) {
      latestSum += beneficiary.latestAssessmentScore;
      latestCount += 1;
    }
  }

  const beneficiaryStatusCounts = Array.from(statusMap.entries())
    .map(([status, count]) => ({ status, count }))
    .sort((a, b) => b.count - a.count);

  const averageBaselineScore = baselineCount > 0 ? baselineSum / baselineCount : null;
  const averageLatestScore = latestCount > 0 ? latestSum / latestCount : null;

  // 4 & 5. Beneficiaries Assessed & Showing Improvement
  const latestAssessedRow = [...orderedSummary]
    .reverse()
    .find((row) => row.beneficiariesAssessed !== null);

  let beneficiariesAssessed: number | null = null;
  let beneficiariesAssessedMonth: string | null = null;
  let assessedSource: 'summary' | 'beneficiaries' | 'none' = 'none';

  if (latestAssessedRow) {
    beneficiariesAssessed = latestAssessedRow.beneficiariesAssessed;
    beneficiariesAssessedMonth = latestAssessedRow.month;
    assessedSource = 'summary';
  } else if (dataset.beneficiaries.length > 0) {
    beneficiariesAssessed = beneficiariesAssessedCount;
    assessedSource = 'beneficiaries';
  }

  const latestImprovedRow = [...orderedSummary]
    .reverse()
    .find((row) => row.beneficiariesImproved !== null);

  let beneficiariesImproved: number | null = null;
  let beneficiariesImprovedMonth: string | null = null;
  let improvedSource: 'summary' | 'beneficiaries' | 'none' = 'none';

  if (latestImprovedRow) {
    beneficiariesImproved = latestImprovedRow.beneficiariesImproved;
    beneficiariesImprovedMonth = latestImprovedRow.month;
    improvedSource = 'summary';
  } else if (dataset.beneficiaries.length > 0) {
    beneficiariesImproved = beneficiariesImprovedCount;
    improvedSource = 'beneficiaries';
  }

  // Percentage only when required denominator exists and is positive
  const improvementSharePercent =
    beneficiariesImproved !== null &&
    beneficiariesAssessed !== null &&
    beneficiariesAssessed > 0
      ? (beneficiariesImproved / beneficiariesAssessed) * 100
      : null;

  // Outcome chart series
  let outcomeSeries: OutcomeTrendPoint[] = [];
  let outcomeSeriesSource: 'summary' | 'beneficiaries' | 'none' = 'none';

  if (
    orderedSummary.some(
      (row) => row.beneficiariesAssessed !== null || row.beneficiariesImproved !== null
    )
  ) {
    outcomeSeriesSource = 'summary';
    outcomeSeries = orderedSummary
      .filter(
        (row) => row.beneficiariesAssessed !== null || row.beneficiariesImproved !== null
      )
      .map((row) => ({
        month: row.month,
        assessed: row.beneficiariesAssessed ?? 0,
        improved: row.beneficiariesImproved ?? 0,
      }));
  } else if (dataset.beneficiaries.length > 0) {
    outcomeSeriesSource = 'beneficiaries';
    const byMonth = new Map<string, { month: string; assessed: number; improved: number }>();
    for (const b of dataset.beneficiaries) {
      const key = normalizeMonthKey(b.enrolmentMonth);
      const entry = byMonth.get(key) ?? {
        month: b.enrolmentMonth.trim(),
        assessed: 0,
        improved: 0,
      };
      if (isBeneficiaryAssessed(b)) entry.assessed += 1;
      if (isImprovementPositive(b.improvementStatus)) entry.improved += 1;
      byMonth.set(key, entry);
    }
    outcomeSeries = sortByMonth(Array.from(byMonth.values()));
  }

  // Discrepancy check 1: Sessions (Summary vs Activities)
  const sessionDiscrepancies: SessionDiscrepancy[] = [];
  if (orderedSummary.length > 0 && monthlyActivities.length > 0) {
    const activityMap = new Map(
      monthlyActivities.map((entry) => [normalizeMonthKey(entry.month), entry])
    );
    for (const row of orderedSummary) {
      if (row.sessionsConducted === null) continue;
      const activityMonth = activityMap.get(normalizeMonthKey(row.month));
      if (!activityMonth) continue;
      if (activityMonth.completed !== row.sessionsConducted) {
        sessionDiscrepancies.push({
          month: row.month,
          summarySessions: row.sessionsConducted,
          activityCompletedSessions: activityMonth.completed,
          difference: row.sessionsConducted - activityMonth.completed,
        });
      }
    }
  }

  if (sessionDiscrepancies.length > 0) {
    warnings.push(
      `Session counts differ between Programme Summary and Activities for ${sessionDiscrepancies.length} month(s). Both values are kept separate without silent adjustment.`
    );
  }

  // Discrepancy check 2: Attendance % (Summary vs Attendance Monitoring)
  const attendanceDiscrepancies: AttendanceDiscrepancy[] = [];
  if (orderedSummary.length > 0 && orderedAttendance.length > 0) {
    const attMap = new Map(
      attendanceSeries.map((entry) => [normalizeMonthKey(entry.month), entry])
    );
    for (const row of orderedSummary) {
      if (row.attendancePercent === null) continue;
      const monitoring = attMap.get(normalizeMonthKey(row.month));
      if (!monitoring || monitoring.attendancePercent === null) continue;
      const diff = monitoring.attendancePercent - row.attendancePercent;
      if (Math.abs(diff) > 0.1) {
        attendanceDiscrepancies.push({
          month: row.month,
          summaryAttendance: row.attendancePercent,
          monitoringAttendance: monitoring.attendancePercent,
          difference: diff,
        });
      }
    }
  }

  if (attendanceDiscrepancies.length > 0) {
    warnings.push(
      `Attendance percentages differ between Programme Summary and Attendance Monitoring for ${attendanceDiscrepancies.length} month(s). Both source records remain unchanged.`
    );
  }

  // Discrepancy check 3: Beneficiary counts (Summary vs Beneficiaries)
  if (
    latestEnrolledRow?.beneficiariesEnrolled !== null &&
    latestEnrolledRow?.beneficiariesEnrolled !== undefined &&
    dataset.beneficiaries.length > 0 &&
    latestEnrolledRow.beneficiariesEnrolled !== dataset.beneficiaries.length
  ) {
    warnings.push(
      `Programme Summary reports ${latestEnrolledRow.beneficiariesEnrolled} enrolled beneficiaries (${latestEnrolledRow.month}), while the Beneficiaries worksheet contains ${dataset.beneficiaries.length} individual rows. These datasets reflect different levels of detail.`
    );
  }

  return {
    beneficiariesEnrolled,
    beneficiariesEnrolledMonth,
    beneficiariesEnrolledSource,
    sessionsConducted,
    sessionsSource,
    sessionsPlannedTotal,
    activityCompletionPercent,
    averageAttendance,
    averageAttendanceMethod,
    hasDailyAttendanceRows,
    attendanceMonthsCount: validAttendancePoints.length,
    attendanceSource,
    beneficiariesAssessed,
    beneficiariesAssessedMonth,
    assessedSource,
    beneficiariesImproved,
    beneficiariesImprovedMonth,
    improvedSource,
    improvementSharePercent,
    attendanceSeries,
    highestAttendanceMonth,
    lowestAttendanceMonth,
    attentionMonths,
    totalAttendanceRecords,
    totalPresentCount,
    totalAbsentCount,
    beneficiaryStatusCounts,
    beneficiariesAssessedCount,
    beneficiariesImprovedCount,
    beneficiariesWithLatestScoreCount: latestCount,
    averageBaselineScore,
    averageLatestScore,
    outcomeSeries,
    outcomeSeriesSource,
    monthlyActivities,
    orderedSummary,
    sessionDiscrepancies,
    attendanceDiscrepancies,
    missingDatasets,
    warnings,
  };
}

/**
 * Generates a plain-English attendance trend caption directly from the loaded series.
 * Mentions the lowest month (e.g. "with a dip to 76.0% in March") ONLY when at least
 * one period falls below the given target line. Never hard-coded.
 */
export function buildAttendanceTrendCaption(
  points: { month: string; attendancePercent: number | null }[],
  threshold: number
): string {
  const valid = points.filter(
    (p): p is { month: string; attendancePercent: number } =>
      p.attendancePercent !== null && Number.isFinite(p.attendancePercent)
  );
  if (valid.length === 0) return '';
  if (valid.length === 1) {
    const only = valid[0];
    return only.attendancePercent < threshold
      ? `Attendance was ${formatPercent(only.attendancePercent)} in ${only.month}, below our ${threshold}% target.`
      : `Attendance was ${formatPercent(only.attendancePercent)} in ${only.month}.`;
  }

  const first = valid[0];
  const last = valid[valid.length - 1];
  const base = `Attendance moved from ${formatPercent(first.attendancePercent)} in ${first.month} to ${formatPercent(last.attendancePercent)} in ${last.month}`;

  const belowTarget = valid.filter((p) => p.attendancePercent < threshold);
  if (belowTarget.length === 0) {
    return `${base}.`;
  }

  let lowestIdx = 0;
  for (let i = 1; i < valid.length; i += 1) {
    if (valid[i].attendancePercent < valid[lowestIdx].attendancePercent) {
      lowestIdx = i;
    }
  }
  const lowest = valid[lowestIdx];
  if (lowestIdx > 0 && lowestIdx < valid.length - 1) {
    return `${base}, with a dip to ${formatPercent(lowest.attendancePercent)} in ${lowest.month}.`;
  }
  return `${base} (lowest: ${formatPercent(lowest.attendancePercent)} in ${lowest.month}, below the ${threshold}% target).`;
}

export interface ConsistencyCheckResult {
  check: string;
  description: string;
  status: 'passed' | 'failed' | 'not_applicable';
  checkedCount: number;
  mismatchCount: number;
}

/**
 * Runs explicit, deterministic reconciliation checks against the loaded dataset
 * so AI analysis only states checks that were actually performed.
 */
export function buildConsistencyChecks(
  dataset: ProgrammeDataset,
  metrics: ProgrammeMetrics
): ConsistencyCheckResult[] {
  const checks: ConsistencyCheckResult[] = [];

  // 1. Attendance % matches present ÷ records (within 0.15 percentage points for rounding)
  let attFormulaChecked = 0;
  let attFormulaMismatches = 0;
  for (const row of dataset.attendanceRecords) {
    if (
      row.presentCount !== null &&
      row.attendanceRecords !== null &&
      row.attendanceRecords > 0 &&
      row.attendancePercent !== null
    ) {
      attFormulaChecked += 1;
      const computed = (row.presentCount / row.attendanceRecords) * 100;
      if (Math.abs(computed - row.attendancePercent) > 0.15) {
        attFormulaMismatches += 1;
      }
    }
  }
  checks.push({
    check: 'attendance_percent_matches_present_divided_by_records',
    description: 'attendance percentages match present ÷ records',
    status:
      attFormulaChecked === 0
        ? 'not_applicable'
        : attFormulaMismatches === 0
          ? 'passed'
          : 'failed',
    checkedCount: attFormulaChecked,
    mismatchCount: attFormulaMismatches,
  });

  // 2. Present + absent equals attendance records
  let countsChecked = 0;
  let countsMismatches = 0;
  for (const row of dataset.attendanceRecords) {
    if (
      row.presentCount !== null &&
      row.absentCount !== null &&
      row.attendanceRecords !== null
    ) {
      countsChecked += 1;
      if (row.presentCount + row.absentCount !== row.attendanceRecords) {
        countsMismatches += 1;
      }
    }
  }
  checks.push({
    check: 'present_plus_absent_matches_records',
    description: 'present + absent counts equal total attendance records',
    status:
      countsChecked === 0
        ? 'not_applicable'
        : countsMismatches === 0
          ? 'passed'
          : 'failed',
    checkedCount: countsChecked,
    mismatchCount: countsMismatches,
  });

  // 3. Summary sessions match Activities completed sessions
  const overlappingSessionMonths = metrics.orderedSummary.filter(
    (s) =>
      s.sessionsConducted !== null &&
      metrics.monthlyActivities.some(
        (a) => normalizeMonthKey(a.month) === normalizeMonthKey(s.month)
      )
  ).length;
  checks.push({
    check: 'summary_sessions_match_activities_completed',
    description: 'Programme Summary sessions match Activities completed totals',
    status:
      overlappingSessionMonths === 0
        ? 'not_applicable'
        : metrics.sessionDiscrepancies.length === 0
          ? 'passed'
          : 'failed',
    checkedCount: overlappingSessionMonths,
    mismatchCount: metrics.sessionDiscrepancies.length,
  });

  // 4. Summary attendance % matches Attendance Monitoring %
  const overlappingAttMonths = metrics.orderedSummary.filter(
    (s) =>
      s.attendancePercent !== null &&
      dataset.attendanceRecords.some(
        (a) =>
          a.attendancePercent !== null &&
          normalizeMonthKey(a.month) === normalizeMonthKey(s.month)
      )
  ).length;
  checks.push({
    check: 'summary_attendance_matches_monitoring',
    description: 'Programme Summary attendance percentages match Attendance Monitoring',
    status:
      overlappingAttMonths === 0
        ? 'not_applicable'
        : metrics.attendanceDiscrepancies.length === 0
          ? 'passed'
          : 'failed',
    checkedCount: overlappingAttMonths,
    mismatchCount: metrics.attendanceDiscrepancies.length,
  });

  // 5. Latest summary enrolled count matches Beneficiary row count
  const latestSummaryEnrolled = [...metrics.orderedSummary]
    .reverse()
    .find((r) => r.beneficiariesEnrolled !== null)?.beneficiariesEnrolled ?? null;
  const enrolledCheckApplicable =
    latestSummaryEnrolled !== null && dataset.beneficiaries.length > 0;
  const enrolledMismatch =
    enrolledCheckApplicable && latestSummaryEnrolled !== dataset.beneficiaries.length
      ? 1
      : 0;
  checks.push({
    check: 'summary_enrolled_matches_beneficiary_rows',
    description: 'latest Programme Summary enrolled count matches total beneficiary rows',
    status: !enrolledCheckApplicable
      ? 'not_applicable'
      : enrolledMismatch === 0
        ? 'passed'
        : 'failed',
    checkedCount: enrolledCheckApplicable ? 1 : 0,
    mismatchCount: enrolledMismatch,
  });

  return checks;
}

