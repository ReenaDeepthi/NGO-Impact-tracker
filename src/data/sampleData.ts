import type {
  ActivityRecord,
  AttendanceRecord,
  BeneficiaryRecord,
  ProgrammeDataset,
  ProgrammeSummaryRecord,
} from '../types/programme';

/**
 * Activities worksheet preserved verbatim from the attached CSV:
 * /public/assets/aistudio/NGO_ImpactTrack_Sample_Data_a0075ae0.csv
 */
export const SAMPLE_ACTIVITIES: ActivityRecord[] = [
  { activityId: 'A001', month: 'January', activityName: 'Basic Computer Skills', sessionsPlanned: 8, sessionsCompleted: 7 },
  { activityId: 'A002', month: 'January', activityName: 'Digital Literacy', sessionsPlanned: 12, sessionsCompleted: 10 },
  { activityId: 'A003', month: 'February', activityName: 'Communication Skills', sessionsPlanned: 10, sessionsCompleted: 9 },
  { activityId: 'A004', month: 'February', activityName: 'Computer Training', sessionsPlanned: 14, sessionsCompleted: 12 },
  { activityId: 'A005', month: 'March', activityName: 'Career Awareness', sessionsPlanned: 12, sessionsCompleted: 10 },
  { activityId: 'A006', month: 'March', activityName: 'Digital Literacy', sessionsPlanned: 16, sessionsCompleted: 14 },
  { activityId: 'A007', month: 'April', activityName: 'Computer Training', sessionsPlanned: 15, sessionsCompleted: 15 },
  { activityId: 'A008', month: 'April', activityName: 'Communication Skills', sessionsPlanned: 15, sessionsCompleted: 14 },
  { activityId: 'A009', month: 'May', activityName: 'Career Awareness', sessionsPlanned: 16, sessionsCompleted: 15 },
  { activityId: 'A010', month: 'June', activityName: 'Digital Literacy', sessionsPlanned: 18, sessionsCompleted: 17 },
];

/**
 * Fictional demonstration dataset — Attendance Monitoring (January–June).
 * Exact math: presentCount + absentCount = attendanceRecords,
 * attendancePercent = (presentCount / attendanceRecords) * 100.
 * March (76.0%) sits below the 80% threshold to demonstrate attention flagging.
 */
export const SAMPLE_ATTENDANCE: AttendanceRecord[] = [
  { month: 'January', attendanceRecords: 200, presentCount: 164, absentCount: 36, attendancePercent: 82.0 },
  { month: 'February', attendanceRecords: 250, presentCount: 210, absentCount: 40, attendancePercent: 84.0 },
  { month: 'March', attendanceRecords: 250, presentCount: 190, absentCount: 60, attendancePercent: 76.0 },
  { month: 'April', attendanceRecords: 300, presentCount: 267, absentCount: 33, attendancePercent: 89.0 },
  { month: 'May', attendanceRecords: 300, presentCount: 261, absentCount: 39, attendancePercent: 87.0 },
  { month: 'June', attendanceRecords: 300, presentCount: 270, absentCount: 30, attendancePercent: 90.0 },
];

/**
 * Fictional demonstration dataset — 36 anonymous beneficiaries (B001–B036).
 * Cumulative enrolment, assessed counts, and improved counts reconcile
 * exactly with SAMPLE_PROGRAMME_SUMMARY.
 */
export const SAMPLE_BENEFICIARIES: BeneficiaryRecord[] = [
  // January: 8 enrolled (6 assessed, 4 improved)
  { beneficiaryId: 'B001', enrolmentMonth: 'January', programmeStatus: 'Completed', assessed: true, baselineAssessmentScore: 44, latestAssessmentScore: 76, improvementStatus: 'Improved' },
  { beneficiaryId: 'B002', enrolmentMonth: 'January', programmeStatus: 'Completed', assessed: true, baselineAssessmentScore: 51, latestAssessmentScore: 79, improvementStatus: 'Improved' },
  { beneficiaryId: 'B003', enrolmentMonth: 'January', programmeStatus: 'Active', assessed: true, baselineAssessmentScore: 38, latestAssessmentScore: 62, improvementStatus: 'Improved' },
  { beneficiaryId: 'B004', enrolmentMonth: 'January', programmeStatus: 'Active', assessed: true, baselineAssessmentScore: 60, latestAssessmentScore: 62, improvementStatus: 'Stable' },
  { beneficiaryId: 'B005', enrolmentMonth: 'January', programmeStatus: 'Completed', assessed: true, baselineAssessmentScore: 47, latestAssessmentScore: 74, improvementStatus: 'Improved' },
  { beneficiaryId: 'B006', enrolmentMonth: 'January', programmeStatus: 'Active', assessed: true, baselineAssessmentScore: 55, latestAssessmentScore: 49, improvementStatus: 'Declined' },
  { beneficiaryId: 'B007', enrolmentMonth: 'January', programmeStatus: 'Paused', assessed: false, baselineAssessmentScore: null, latestAssessmentScore: null, improvementStatus: 'Not Assessed' },
  { beneficiaryId: 'B008', enrolmentMonth: 'January', programmeStatus: 'Withdrawn', assessed: false, baselineAssessmentScore: null, latestAssessmentScore: null, improvementStatus: 'Not Assessed' },

  // February: +7 enrolled → 15 cumulative (+6 assessed → 12, +4 improved → 8)
  { beneficiaryId: 'B009', enrolmentMonth: 'February', programmeStatus: 'Completed', assessed: true, baselineAssessmentScore: 42, latestAssessmentScore: 71, improvementStatus: 'Improved' },
  { beneficiaryId: 'B010', enrolmentMonth: 'February', programmeStatus: 'Active', assessed: true, baselineAssessmentScore: 49, latestAssessmentScore: 68, improvementStatus: 'Improved' },
  { beneficiaryId: 'B011', enrolmentMonth: 'February', programmeStatus: 'Active', assessed: true, baselineAssessmentScore: 53, latestAssessmentScore: 55, improvementStatus: 'Stable' },
  { beneficiaryId: 'B012', enrolmentMonth: 'February', programmeStatus: 'Completed', assessed: true, baselineAssessmentScore: 36, latestAssessmentScore: 64, improvementStatus: 'Improved' },
  { beneficiaryId: 'B013', enrolmentMonth: 'February', programmeStatus: 'Active', assessed: true, baselineAssessmentScore: 61, latestAssessmentScore: 84, improvementStatus: 'Improved' },
  { beneficiaryId: 'B014', enrolmentMonth: 'February', programmeStatus: 'Active', assessed: true, baselineAssessmentScore: 58, latestAssessmentScore: 56, improvementStatus: 'Stable' },
  { beneficiaryId: 'B015', enrolmentMonth: 'February', programmeStatus: 'Paused', assessed: false, baselineAssessmentScore: null, latestAssessmentScore: null, improvementStatus: 'Not Assessed' },

  // March: +6 enrolled → 21 cumulative (+5 assessed → 17, +3 improved → 11)
  { beneficiaryId: 'B016', enrolmentMonth: 'March', programmeStatus: 'Active', assessed: true, baselineAssessmentScore: 41, latestAssessmentScore: 67, improvementStatus: 'Improved' },
  { beneficiaryId: 'B017', enrolmentMonth: 'March', programmeStatus: 'Active', assessed: true, baselineAssessmentScore: 48, latestAssessmentScore: 49, improvementStatus: 'Stable' },
  { beneficiaryId: 'B018', enrolmentMonth: 'March', programmeStatus: 'Active', assessed: true, baselineAssessmentScore: 39, latestAssessmentScore: 63, improvementStatus: 'Improved' },
  { beneficiaryId: 'B019', enrolmentMonth: 'March', programmeStatus: 'Completed', assessed: true, baselineAssessmentScore: 52, latestAssessmentScore: 81, improvementStatus: 'Improved' },
  { beneficiaryId: 'B020', enrolmentMonth: 'March', programmeStatus: 'Active', assessed: true, baselineAssessmentScore: 57, latestAssessmentScore: 51, improvementStatus: 'Declined' },
  { beneficiaryId: 'B021', enrolmentMonth: 'March', programmeStatus: 'Withdrawn', assessed: false, baselineAssessmentScore: null, latestAssessmentScore: null, improvementStatus: 'Not Assessed' },

  // April: +5 enrolled → 26 cumulative (+5 assessed → 22, +4 improved → 15)
  { beneficiaryId: 'B022', enrolmentMonth: 'April', programmeStatus: 'Active', assessed: true, baselineAssessmentScore: 45, latestAssessmentScore: 73, improvementStatus: 'Improved' },
  { beneficiaryId: 'B023', enrolmentMonth: 'April', programmeStatus: 'Active', assessed: true, baselineAssessmentScore: 50, latestAssessmentScore: 77, improvementStatus: 'Improved' },
  { beneficiaryId: 'B024', enrolmentMonth: 'April', programmeStatus: 'Active', assessed: true, baselineAssessmentScore: 43, latestAssessmentScore: 69, improvementStatus: 'Improved' },
  { beneficiaryId: 'B025', enrolmentMonth: 'April', programmeStatus: 'Active', assessed: true, baselineAssessmentScore: 64, latestAssessmentScore: 66, improvementStatus: 'Stable' },
  { beneficiaryId: 'B026', enrolmentMonth: 'April', programmeStatus: 'Completed', assessed: true, baselineAssessmentScore: 54, latestAssessmentScore: 86, improvementStatus: 'Improved' },

  // May: +5 enrolled → 31 cumulative (+4 assessed → 26, +4 improved → 19)
  { beneficiaryId: 'B027', enrolmentMonth: 'May', programmeStatus: 'Active', assessed: true, baselineAssessmentScore: 40, latestAssessmentScore: 66, improvementStatus: 'Improved' },
  { beneficiaryId: 'B028', enrolmentMonth: 'May', programmeStatus: 'Active', assessed: true, baselineAssessmentScore: 56, latestAssessmentScore: 82, improvementStatus: 'Improved' },
  { beneficiaryId: 'B029', enrolmentMonth: 'May', programmeStatus: 'Active', assessed: true, baselineAssessmentScore: 46, latestAssessmentScore: 72, improvementStatus: 'Improved' },
  { beneficiaryId: 'B030', enrolmentMonth: 'May', programmeStatus: 'Active', assessed: true, baselineAssessmentScore: 62, latestAssessmentScore: 88, improvementStatus: 'Improved' },
  { beneficiaryId: 'B031', enrolmentMonth: 'May', programmeStatus: 'Paused', assessed: false, baselineAssessmentScore: null, latestAssessmentScore: null, improvementStatus: 'Not Assessed' },

  // June: +5 enrolled → 36 cumulative (+4 assessed → 30, +3 improved → 22)
  { beneficiaryId: 'B032', enrolmentMonth: 'June', programmeStatus: 'Active', assessed: true, baselineAssessmentScore: 48, latestAssessmentScore: 75, improvementStatus: 'Improved' },
  { beneficiaryId: 'B033', enrolmentMonth: 'June', programmeStatus: 'Active', assessed: true, baselineAssessmentScore: 59, latestAssessmentScore: 83, improvementStatus: 'Improved' },
  { beneficiaryId: 'B034', enrolmentMonth: 'June', programmeStatus: 'Active', assessed: true, baselineAssessmentScore: 52, latestAssessmentScore: 54, improvementStatus: 'Stable' },
  { beneficiaryId: 'B035', enrolmentMonth: 'June', programmeStatus: 'Active', assessed: true, baselineAssessmentScore: 44, latestAssessmentScore: 70, improvementStatus: 'Improved' },
  { beneficiaryId: 'B036', enrolmentMonth: 'June', programmeStatus: 'Active', assessed: false, baselineAssessmentScore: null, latestAssessmentScore: null, improvementStatus: 'Not Assessed' },
];

/**
 * Fictional demonstration dataset — Programme Summary (January–June).
 * Reconciles cleanly with SAMPLE_ACTIVITIES (sessions conducted),
 * SAMPLE_ATTENDANCE (attendance %), and SAMPLE_BENEFICIARIES (cumulative totals).
 */
export const SAMPLE_PROGRAMME_SUMMARY: ProgrammeSummaryRecord[] = [
  { month: 'January', beneficiariesEnrolled: 8, sessionsConducted: 17, attendancePercent: 82.0, beneficiariesAssessed: 6, beneficiariesImproved: 4 },
  { month: 'February', beneficiariesEnrolled: 15, sessionsConducted: 21, attendancePercent: 84.0, beneficiariesAssessed: 12, beneficiariesImproved: 8 },
  { month: 'March', beneficiariesEnrolled: 21, sessionsConducted: 24, attendancePercent: 76.0, beneficiariesAssessed: 17, beneficiariesImproved: 11 },
  { month: 'April', beneficiariesEnrolled: 26, sessionsConducted: 29, attendancePercent: 89.0, beneficiariesAssessed: 22, beneficiariesImproved: 15 },
  { month: 'May', beneficiariesEnrolled: 31, sessionsConducted: 15, attendancePercent: 87.0, beneficiariesAssessed: 26, beneficiariesImproved: 19 },
  { month: 'June', beneficiariesEnrolled: 36, sessionsConducted: 17, attendancePercent: 90.0, beneficiariesAssessed: 30, beneficiariesImproved: 22 },
];

export const INITIAL_SAMPLE_DATASET: ProgrammeDataset = {
  programmeSummary: SAMPLE_PROGRAMME_SUMMARY.map((record) => ({ ...record })),
  beneficiaries: SAMPLE_BENEFICIARIES.map((record) => ({ ...record })),
  activities: SAMPLE_ACTIVITIES.map((record) => ({ ...record })),
  attendanceRecords: SAMPLE_ATTENDANCE.map((record) => ({ ...record })),
  lastUpdated: '2026-12-19',
  sourceLabel:
    'Fictional demonstration dataset (Activities from attached CSV; Programme Summary, Beneficiaries, and Attendance Monitoring generated to match)',
  isSampleData: true,
};

export const ATTENDANCE_ATTENTION_THRESHOLD = 80;
export const STORAGE_KEY = 'ngo_impacttrack_programme_data_v3';
export const LEGACY_STORAGE_KEYS = [
  'ngo_impacttrack_programme_data_v1',
  'ngo_impacttrack_programme_data_v2',
];
