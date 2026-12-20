import { useEffect, useState } from 'react';
import { jsPDF } from 'jspdf';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  FileDown,
  Loader2,
  X,
} from 'lucide-react';
import { ATTENDANCE_ATTENTION_THRESHOLD } from '../data/sampleData';
import type { ProgrammeDataset, ProgrammeMetrics } from '../types/programme';
import {
  buildAttendanceTrendCaption,
  formatNumber,
  formatPercent,
} from '../utils/analytics';

interface DashboardReportModalProps {
  open: boolean;
  dataset: ProgrammeDataset;
  metrics: ProgrammeMetrics;
  onClose: () => void;
}

type ChartKey = 'enrolment' | 'attendance' | 'sessions' | 'outcomes';

interface ChartCaptionSet {
  enrolment: string;
  attendance: string;
  sessions: string;
  outcomes: string;
}

interface ChartArtifact {
  key: ChartKey;
  title: string;
  subtitle: string;
  caption: string;
  imageDataUrl: string | null;
  aspectRatio: number; // height / width
  fallbackHeaders: string[];
  fallbackRows: string[][];
}

function getTodayDateString(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function sanitizePdfText(value: string): string {
  return value
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2013/g, '-')
    .replace(/\u2014/g, ' - ')
    .replace(/\u2022/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/[^\x09\x0A\x0D\x20-\xFF]/g, '');
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function shortMonthLabel(month: string): string {
  const trimmed = month.trim();
  const parts = trimmed.split(/\s+/);
  if (parts.length === 1 && trimmed.length > 6) {
    return trimmed.slice(0, 3);
  }
  return trimmed.length > 10 ? `${parts[0].slice(0, 3)} ${parts.slice(1).join(' ')}` : trimmed;
}

function buildPlainLanguageOverview(metrics: ProgrammeMetrics): string {
  const parts: string[] = [];
  if (metrics.beneficiariesEnrolled !== null) {
    parts.push(`reaching ${formatNumber(metrics.beneficiariesEnrolled)} beneficiaries`);
  }
  if (metrics.sessionsConducted !== null) {
    parts.push(`${formatNumber(metrics.sessionsConducted)} sessions delivered`);
  }
  if (metrics.averageAttendance !== null) {
    parts.push(`${formatPercent(metrics.averageAttendance)} average attendance`);
  }
  if (parts.length === 0) {
    return 'Upload a CSV or Excel file to see your programme summary, attendance trends, and learning progress.';
  }
  return `Currently ${parts.join(', ')}${
    metrics.attendanceMonthsCount > 0
      ? ` across ${metrics.attendanceMonthsCount} period${metrics.attendanceMonthsCount === 1 ? '' : 's'}.`
      : '.'
  }`;
}

function buildDashboardCaptions(metrics: ProgrammeMetrics): ChartCaptionSet {
  const enrolment = (() => {
    const pts = metrics.orderedSummary.filter(
      (r): r is typeof r & { beneficiariesEnrolled: number } =>
        r.beneficiariesEnrolled !== null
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

  const attendance = buildAttendanceTrendCaption(
    metrics.attendanceSeries,
    ATTENDANCE_ATTENTION_THRESHOLD
  );

  const showSummarySessionsBar =
    metrics.orderedSummary.length > 0 &&
    metrics.orderedSummary.some((r) => r.sessionsConducted !== null);

  const sessions = (() => {
    if (showSummarySessionsBar) {
      const pts = metrics.orderedSummary.filter(
        (r): r is typeof r & { sessionsConducted: number } =>
          r.sessionsConducted !== null
      );
      if (pts.length === 0) return '';
      const best = pts.reduce((a, b) =>
        b.sessionsConducted > a.sessionsConducted ? b : a
      );
      const total = pts.reduce((s, p) => s + p.sessionsConducted, 0);
      return `${total} total sessions recorded across ${pts.length} month${pts.length === 1 ? '' : 's'}, peaking at ${best.sessionsConducted} in ${best.month}.`;
    }
    if (metrics.monthlyActivities.length === 0) return '';
    const completed = metrics.monthlyActivities.reduce((s, m) => s + m.completed, 0);
    const planned = metrics.monthlyActivities.reduce((s, m) => s + m.planned, 0);
    return `${completed} of ${planned} planned sessions were completed (${formatPercent(metrics.activityCompletionPercent)} overall).`;
  })();

  const outcomes = (() => {
    if (metrics.outcomeSeries.length === 0) return '';
    const latest = metrics.outcomeSeries[metrics.outcomeSeries.length - 1];
    const pct = latest.assessed > 0 ? (latest.improved / latest.assessed) * 100 : null;
    return `In ${latest.month}, ${latest.improved} of ${latest.assessed} assessed beneficiaries showed improvement${
      pct !== null ? ` (${pct.toFixed(1)}%)` : ''
    }.`;
  })();

  return { enrolment, attendance, sessions, outcomes };
}

function niceMax(rawMax: number): number {
  if (rawMax <= 0) return 10;
  const step = Math.pow(10, Math.floor(Math.log10(rawMax)));
  const scaled = rawMax / step;
  const nice = scaled <= 1 ? 1 : scaled <= 2 ? 2 : scaled <= 5 ? 5 : 10;
  return nice * step;
}

/**
 * Draws a crisp, readable 2x PNG chart directly on an offscreen HTML5 canvas
 * so images render consistently across desktop, mobile Safari, Android, and preview iframes.
 */
function renderAreaChartPng(
  labels: string[],
  values: (number | null)[],
  options: {
    seriesLabel: string;
    strokeColor: string;
    fillTop: string;
    fillBottom: string;
    isPercent?: boolean;
    targetLine?: number;
  }
): string | null {
  try {
    const validVals = values.filter((v): v is number => v !== null && Number.isFinite(v));
    if (labels.length === 0 || validVals.length === 0) return null;

    const W = 900;
    const H = 420;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    const padL = 74;
    const padR = 34;
    const padT = 30;
    const padB = 82;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    // White background
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);

    const maxVal = options.isPercent ? 100 : niceMax(Math.max(...validVals) * 1.15);
    const yTicks = 5;

    const xAt = (idx: number) =>
      labels.length === 1 ? padL + plotW / 2 : padL + (idx / (labels.length - 1)) * plotW;
    const yAt = (val: number) => padT + plotH - (Math.max(0, Math.min(maxVal, val)) / maxVal) * plotH;

    // Shaded coral zone below target line (Attendance Trends)
    if (options.targetLine !== undefined) {
      const targetY = yAt(options.targetLine);
      ctx.fillStyle = 'rgba(253, 235, 231, 0.72)';
      ctx.fillRect(padL, targetY, plotW, padT + plotH - targetY);
    }

    // Horizontal gridlines & Y labels
    ctx.font = '500 18px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (let i = 0; i <= yTicks; i += 1) {
      const tickVal = (maxVal / yTicks) * i;
      const y = yAt(tickVal);
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(padL + plotW, y);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = '#475569';
      const label = options.isPercent
        ? `${Math.round(tickVal)}%`
        : Number.isInteger(tickVal)
          ? String(tickVal)
          : tickVal.toFixed(0);
      ctx.fillText(label, padL - 12, y);
    }

    // Baseline X axis
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(padL, padT + plotH);
    ctx.lineTo(padL + plotW, padT + plotH);
    ctx.stroke();

    // Dashed target line (e.g. 80% target)
    if (options.targetLine !== undefined) {
      const ty = yAt(options.targetLine);
      ctx.strokeStyle = '#d9553b';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.moveTo(padL, ty);
      ctx.lineTo(padL + plotW, ty);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = '#b8422b';
      ctx.font = '600 17px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'bottom';
      ctx.fillText(`${options.targetLine}% target`, padL + plotW - 6, ty - 7);
    }

    // Build contiguous valid points
    const pts: { x: number; y: number; val: number; idx: number }[] = [];
    values.forEach((val, idx) => {
      if (val !== null && Number.isFinite(val)) {
        pts.push({ x: xAt(idx), y: yAt(val), val, idx });
      }
    });

    // Area gradient fill
    if (pts.length >= 2) {
      const grad = ctx.createLinearGradient(0, padT, 0, padT + plotH);
      grad.addColorStop(0, options.fillTop);
      grad.addColorStop(1, options.fillBottom);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, padT + plotH);
      pts.forEach((p) => ctx.lineTo(p.x, p.y));
      ctx.lineTo(pts[pts.length - 1].x, padT + plotH);
      ctx.closePath();
      ctx.fill();

      // Line stroke
      ctx.strokeStyle = options.strokeColor;
      ctx.lineWidth = 4;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.beginPath();
      pts.forEach((p, i) => {
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      });
      ctx.stroke();
    }

    // Dots & crisp value labels
    pts.forEach((p) => {
      const isLow = options.targetLine !== undefined && p.val < options.targetLine;
      ctx.beginPath();
      ctx.arc(p.x, p.y, isLow ? 9.5 : 7.5, 0, Math.PI * 2);
      ctx.fillStyle = isLow ? '#d9553b' : options.strokeColor;
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();

      // Value label positioned cleanly above/below dot
      ctx.font = '700 16px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = isLow ? '#b8422b' : '#0f2e4a';
      const valText = options.isPercent ? `${p.val.toFixed(1)}%` : String(p.val);
      const labelY = isLow ? p.y + 24 : Math.max(padT + 14, p.y - 16);
      ctx.textBaseline = isLow ? 'top' : 'bottom';
      ctx.fillText(valText, p.x, labelY);
    });

    // X axis labels
    ctx.font = '500 18px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#475569';
    labels.forEach((lbl, idx) => {
      ctx.fillText(shortMonthLabel(lbl), xAt(idx), padT + plotH + 14);
    });

    // Bottom legend
    const legendY = H - 24;
    ctx.font = '600 17px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    if (options.targetLine !== undefined) {
      ctx.fillStyle = options.strokeColor;
      ctx.fillRect(padL, legendY - 7, 18, 14);
      ctx.fillStyle = '#334155';
      ctx.fillText(`${options.seriesLabel} (at/above ${options.targetLine}%)`, padL + 26, legendY);

      const secondX = padL + 370;
      ctx.beginPath();
      ctx.arc(secondX + 8, legendY, 7, 0, Math.PI * 2);
      ctx.fillStyle = '#d9553b';
      ctx.fill();
      ctx.fillStyle = '#b8422b';
      ctx.fillText(`Below ${options.targetLine}% target`, secondX + 24, legendY);
    } else {
      ctx.fillStyle = options.strokeColor;
      ctx.fillRect(padL, legendY - 7, 18, 14);
      ctx.fillStyle = '#334155';
      ctx.fillText(options.seriesLabel, padL + 26, legendY);
    }

    return canvas.toDataURL('image/png');
  } catch {
    return null;
  }
}

function renderBarChartPng(
  labels: string[],
  series: { label: string; color: string; values: (number | null)[] }[]
): string | null {
  try {
    const allVals = series.flatMap((s) =>
      s.values.filter((v): v is number => v !== null && Number.isFinite(v))
    );
    if (labels.length === 0 || allVals.length === 0) return null;

    const W = 900;
    const H = 420;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    const padL = 68;
    const padR = 28;
    const padT = 30;
    const padB = 82;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);

    const maxVal = niceMax(Math.max(...allVals) * 1.18);
    const yTicks = 5;
    const yAt = (val: number) => padT + plotH - (Math.max(0, Math.min(maxVal, val)) / maxVal) * plotH;

    // Horizontal gridlines & Y ticks
    ctx.font = '500 18px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (let i = 0; i <= yTicks; i += 1) {
      const tickVal = (maxVal / yTicks) * i;
      const y = yAt(tickVal);
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(padL + plotW, y);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = '#475569';
      ctx.fillText(Number.isInteger(tickVal) ? String(tickVal) : tickVal.toFixed(0), padL - 12, y);
    }

    // Baseline X axis
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(padL, padT + plotH);
    ctx.lineTo(padL + plotW, padT + plotH);
    ctx.stroke();

    const groupW = plotW / labels.length;
    const barGap = 8;
    const barW = Math.min(
      series.length === 1 ? 66 : 38,
      Math.max(14, (groupW * 0.72 - barGap * (series.length - 1)) / series.length)
    );
    const clusterW = barW * series.length + barGap * (series.length - 1);

    const drawRoundedTopRect = (x: number, y: number, w: number, h: number, r: number) => {
      const rad = Math.min(r, w / 2, h);
      ctx.beginPath();
      ctx.moveTo(x, y + h);
      ctx.lineTo(x, y + rad);
      ctx.quadraticCurveTo(x, y, x + rad, y);
      ctx.lineTo(x + w - rad, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
      ctx.lineTo(x + w, y + h);
      ctx.closePath();
      ctx.fill();
    };

    labels.forEach((lbl, idx) => {
      const groupCenterX = padL + idx * groupW + groupW / 2;
      const startX = groupCenterX - clusterW / 2;

      series.forEach((s, sIdx) => {
        const val = s.values[idx];
        if (val === null || !Number.isFinite(val)) return;
        const bx = startX + sIdx * (barW + barGap);
        const by = yAt(val);
        const bh = padT + plotH - by;

        ctx.fillStyle = s.color;
        if (bh > 0) {
          drawRoundedTopRect(bx, by, barW, bh, 8);
        }

        // Value label above bar
        ctx.font = '700 15px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillStyle = '#0f2e4a';
        ctx.fillText(String(val), bx + barW / 2, Math.max(padT + 12, by - 5));
      });

      // Month label
      ctx.font = '500 18px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#475569';
      ctx.fillText(shortMonthLabel(lbl), groupCenterX, padT + plotH + 14);
    });

    // Bottom legend
    let lx = padL;
    const legendY = H - 24;
    ctx.font = '600 17px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    series.forEach((s) => {
      ctx.fillStyle = s.color;
      ctx.fillRect(lx, legendY - 7, 18, 14);
      ctx.fillStyle = '#334155';
      ctx.fillText(s.label, lx + 26, legendY);
      lx += ctx.measureText(s.label).width + 64;
    });

    return canvas.toDataURL('image/png');
  } catch {
    return null;
  }
}

/**
 * Fallback live SVG capture in case canvas drawing ever returns null.
 */
async function captureLiveSvgFallback(key: ChartKey): Promise<{ dataUrl: string; aspectRatio: number } | null> {
  try {
    const container = document.querySelector(`[data-dashboard-chart="${key}"]`);
    if (!container) return null;
    const svg = container.querySelector('svg.recharts-surface') ?? container.querySelector('svg');
    if (!svg) return null;

    const rect = svg.getBoundingClientRect();
    const width = Math.round(rect.width);
    const height = Math.round(rect.height);
    if (width < 40 || height < 40) return null;

    const clone = svg.cloneNode(true) as SVGElement;
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    clone.setAttribute('width', String(width));
    clone.setAttribute('height', String(height));
    if (!clone.getAttribute('viewBox')) {
      clone.setAttribute('viewBox', `0 0 ${width} ${height}`);
    }
    clone.querySelectorAll('text').forEach((t) => {
      t.setAttribute('font-family', 'Helvetica, Arial, sans-serif');
    });

    const svgStr = new XMLSerializer().serializeToString(clone);
    const svgUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgStr)}`;

    const dataUrl = await new Promise<string | null>((resolve) => {
      const img = new Image();
      const timer = window.setTimeout(() => resolve(null), 1500);
      img.onload = () => {
        window.clearTimeout(timer);
        try {
          const canvas = document.createElement('canvas');
          canvas.width = width * 2;
          canvas.height = height * 2;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(null);
            return;
          }
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.scale(2, 2);
          ctx.drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL('image/png'));
        } catch {
          resolve(null);
        }
      };
      img.onerror = () => {
        window.clearTimeout(timer);
        resolve(null);
      };
      img.src = svgUrl;
    });

    return dataUrl ? { dataUrl, aspectRatio: height / width } : null;
  } catch {
    return null;
  }
}

async function buildChartArtifacts(
  metrics: ProgrammeMetrics,
  captions: ChartCaptionSet
): Promise<ChartArtifact[]> {
  const showSummarySessionsBar =
    metrics.orderedSummary.length > 0 &&
    metrics.orderedSummary.some((r) => r.sessionsConducted !== null);

  const artifacts: ChartArtifact[] = [];

  // 1. Monthly Beneficiary Enrolment
  if (metrics.orderedSummary.some((r) => r.beneficiariesEnrolled !== null)) {
    const labels = metrics.orderedSummary.map((r) => r.month);
    const values = metrics.orderedSummary.map((r) => r.beneficiariesEnrolled);
    let dataUrl = renderAreaChartPng(labels, values, {
      seriesLabel: 'Beneficiaries Enrolled',
      strokeColor: '#0f2e4a',
      fillTop: 'rgba(15, 46, 74, 0.28)',
      fillBottom: 'rgba(15, 46, 74, 0.03)',
    });
    let aspectRatio = 420 / 900;
    if (!dataUrl) {
      const live = await captureLiveSvgFallback('enrolment');
      dataUrl = live?.dataUrl ?? null;
      if (live) aspectRatio = live.aspectRatio;
    }
    artifacts.push({
      key: 'enrolment',
      title: 'Monthly Beneficiary Enrolment',
      subtitle: 'Number of learners enrolled each month (monthly snapshots).',
      caption: captions.enrolment,
      imageDataUrl: dataUrl,
      aspectRatio,
      fallbackHeaders: ['Month', 'Beneficiaries Enrolled'],
      fallbackRows: metrics.orderedSummary.map((r) => [
        r.month,
        formatNumber(r.beneficiariesEnrolled),
      ]),
    });
  }

  // 2. Attendance Trends (with 80% target line & coral highlights)
  if (metrics.attendanceSeries.some((r) => r.attendancePercent !== null)) {
    const labels = metrics.attendanceSeries.map((r) => r.month);
    const values = metrics.attendanceSeries.map((r) => r.attendancePercent);
    let dataUrl = renderAreaChartPng(labels, values, {
      seriesLabel: 'Attendance %',
      strokeColor: '#0d9488',
      fillTop: 'rgba(13, 148, 136, 0.28)',
      fillBottom: 'rgba(13, 148, 136, 0.03)',
      isPercent: true,
      targetLine: ATTENDANCE_ATTENTION_THRESHOLD,
    });
    let aspectRatio = 420 / 900;
    if (!dataUrl) {
      const live = await captureLiveSvgFallback('attendance');
      dataUrl = live?.dataUrl ?? null;
      if (live) aspectRatio = live.aspectRatio;
    }
    artifacts.push({
      key: 'attendance',
      title: 'Attendance Trends',
      subtitle: `Months below the ${ATTENDANCE_ATTENTION_THRESHOLD}% target are highlighted in warm coral.`,
      caption: captions.attendance,
      imageDataUrl: dataUrl,
      aspectRatio,
      fallbackHeaders: ['Month', 'Attendance %', `vs. ${ATTENDANCE_ATTENTION_THRESHOLD}% Target`],
      fallbackRows: metrics.attendanceSeries.map((r) => [
        r.month,
        formatPercent(r.attendancePercent),
        r.attendancePercent === null
          ? 'No data'
          : r.attendancePercent < ATTENDANCE_ATTENTION_THRESHOLD
            ? 'Below target'
            : 'At or above target',
      ]),
    });
  }

  // 3. Programme Sessions
  if (showSummarySessionsBar || metrics.monthlyActivities.length > 0) {
    const labels = showSummarySessionsBar
      ? metrics.orderedSummary.map((r) => r.month)
      : metrics.monthlyActivities.map((r) => r.month);
    const series = showSummarySessionsBar
      ? [
          {
            label: 'Sessions Conducted',
            color: '#0d9488',
            values: metrics.orderedSummary.map((r) => r.sessionsConducted),
          },
        ]
      : [
          {
            label: 'Sessions Planned',
            color: '#cbd5e1',
            values: metrics.monthlyActivities.map((r) => r.planned),
          },
          {
            label: 'Sessions Completed',
            color: '#0d9488',
            values: metrics.monthlyActivities.map((r) => r.completed),
          },
        ];

    let dataUrl = renderBarChartPng(labels, series);
    let aspectRatio = 420 / 900;
    if (!dataUrl) {
      const live = await captureLiveSvgFallback('sessions');
      dataUrl = live?.dataUrl ?? null;
      if (live) aspectRatio = live.aspectRatio;
    }
    artifacts.push({
      key: 'sessions',
      title: 'Programme Sessions',
      subtitle: showSummarySessionsBar
        ? 'Monthly sessions conducted from Programme Summary.'
        : 'Sessions completed compared with sessions planned each month.',
      caption: captions.sessions,
      imageDataUrl: dataUrl,
      aspectRatio,
      fallbackHeaders: showSummarySessionsBar
        ? ['Month', 'Sessions Conducted']
        : ['Month', 'Sessions Planned', 'Sessions Completed'],
      fallbackRows: showSummarySessionsBar
        ? metrics.orderedSummary.map((r) => [r.month, formatNumber(r.sessionsConducted)])
        : metrics.monthlyActivities.map((r) => [
            r.month,
            String(r.planned),
            String(r.completed),
          ]),
    });
  }

  // 4. Beneficiary Outcomes
  if (metrics.outcomeSeries.length > 0) {
    const labels = metrics.outcomeSeries.map((r) => r.month);
    const series = [
      {
        label: 'Assessed',
        color: '#0f2e4a',
        values: metrics.outcomeSeries.map((r) => r.assessed),
      },
      {
        label: 'Showing Improvement',
        color: '#15803d',
        values: metrics.outcomeSeries.map((r) => r.improved),
      },
    ];
    let dataUrl = renderBarChartPng(labels, series);
    let aspectRatio = 420 / 900;
    if (!dataUrl) {
      const live = await captureLiveSvgFallback('outcomes');
      dataUrl = live?.dataUrl ?? null;
      if (live) aspectRatio = live.aspectRatio;
    }
    artifacts.push({
      key: 'outcomes',
      title: 'Beneficiary Outcomes',
      subtitle: 'Learners assessed vs. showing improvement (observed progress, not causation).',
      caption: captions.outcomes,
      imageDataUrl: dataUrl,
      aspectRatio,
      fallbackHeaders: ['Month', 'Assessed', 'Showing Improvement'],
      fallbackRows: metrics.outcomeSeries.map((r) => [
        r.month,
        String(r.assessed),
        String(r.improved),
      ]),
    });
  }

  return artifacts;
}

function buildDashboardPdf(
  dataset: ProgrammeDataset,
  metrics: ProgrammeMetrics,
  overviewText: string,
  charts: ChartArtifact[],
  modeLabel: string,
  generatedLabel: string
): jsPDF {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const marginTop = 16;
  const marginBottom = 20;
  const contentWidth = pageWidth - marginX * 2;
  let y = marginTop;

  const ensureSpace = (needed: number) => {
    if (y + needed > pageHeight - marginBottom) {
      doc.addPage();
      y = marginTop;
    }
  };

  // 1. Title, date generated, Fictional Demonstration Dataset label
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.setTextColor(15, 46, 74);
  doc.text('NGO ImpactTrack AI - Dashboard Report', marginX, y);
  y += 6.5;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(13, 148, 136);
  doc.text(sanitizePdfText(modeLabel), marginX, y);
  y += 4.5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    sanitizePdfText(`Generated: ${generatedLabel}   |   Updated: ${dataset.lastUpdated}`),
    marginX,
    y
  );
  y += 4.2;

  const sourceLines = doc.splitTextToSize(
    sanitizePdfText(`Source: ${dataset.sourceLabel}`),
    contentWidth
  ) as string[];
  doc.text(sourceLines, marginX, y);
  y += sourceLines.length * 3.8 + 4;

  // 2. Programme overview header text & all summary cards
  doc.setFillColor(241, 246, 250);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.25);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  const overviewLines = doc.splitTextToSize(
    sanitizePdfText(overviewText),
    contentWidth - 8
  ) as string[];
  const overviewBoxH = 11 + overviewLines.length * 4.4;
  doc.roundedRect(marginX, y, contentWidth, overviewBoxH, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 46, 74);
  doc.text('Programme Overview', marginX + 4, y + 6);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(51, 65, 85);
  doc.text(overviewLines, marginX + 4, y + 11);
  y += overviewBoxH + 7;

  // All 6 Dashboard summary cards grouped just like the page (2×3)
  const sessionsPlannedSub =
    metrics.sessionsPlannedTotal !== null
      ? `of ${formatNumber(metrics.sessionsPlannedTotal)} planned (${formatPercent(metrics.activityCompletionPercent)})`
      : formatPercent(metrics.activityCompletionPercent);

  const cards: {
    group: string;
    label: string;
    value: string;
    sub: string;
    color: [number, number, number];
  }[] = [
    {
      group: 'What we did',
      label: 'Programme Sessions Conducted',
      value: formatNumber(metrics.sessionsConducted),
      sub: sessionsPlannedSub,
      color: [15, 46, 74],
    },
    {
      group: 'What we did',
      label: 'Activity Completion',
      value: formatPercent(metrics.activityCompletionPercent),
      sub:
        metrics.sessionsPlannedTotal !== null
          ? `${formatNumber(metrics.monthlyActivities.reduce((s, r) => s + r.completed, 0))} of ${formatNumber(metrics.sessionsPlannedTotal)} planned`
          : 'No planned count',
      color: [13, 148, 136],
    },
    {
      group: 'Who we reached',
      label: 'Beneficiaries Enrolled',
      value: formatNumber(metrics.beneficiariesEnrolled),
      sub: metrics.beneficiariesEnrolledMonth
        ? `Latest: ${metrics.beneficiariesEnrolledMonth}`
        : 'All rows',
      color: [15, 46, 74],
    },
    {
      group: 'Who we reached',
      label: 'Average Attendance',
      value: formatPercent(metrics.averageAttendance),
      sub:
        metrics.averageAttendanceMethod === 'weighted'
          ? `Weighted · ${metrics.attendanceMonthsCount} period${metrics.attendanceMonthsCount === 1 ? '' : 's'}`
          : `${metrics.attendanceMonthsCount} period${metrics.attendanceMonthsCount === 1 ? '' : 's'}`,
      color:
        metrics.averageAttendance !== null &&
        metrics.averageAttendance < ATTENDANCE_ATTENTION_THRESHOLD
          ? [184, 66, 43]
          : [13, 148, 136],
    },
    {
      group: 'What changed',
      label: 'Beneficiaries Assessed',
      value: formatNumber(metrics.beneficiariesAssessed),
      sub: metrics.beneficiariesAssessedMonth
        ? `Latest: ${metrics.beneficiariesAssessedMonth}`
        : 'From beneficiary list',
      color: [15, 46, 74],
    },
    {
      group: 'What changed',
      label: 'Beneficiaries Showing Improvement',
      value: formatNumber(metrics.beneficiariesImproved),
      sub:
        metrics.improvementSharePercent !== null
          ? `${formatPercent(metrics.improvementSharePercent)} of assessed`
          : 'No assessment share',
      color: [21, 128, 61],
    },
  ];

  const cardGap = 3.5;
  const colW = (contentWidth - cardGap * 2) / 3;
  const cardH = 22;

  ensureSpace(cardH * 2 + cardGap + 8);
  for (let r = 0; r < 2; r += 1) {
    const rowCards = cards.slice(r * 3, r * 3 + 3);
    rowCards.forEach((card, cIdx) => {
      const x = marginX + cIdx * (colW + cardGap);
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.25);
      doc.roundedRect(x, y, colW, cardH, 2, 2, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.5);
      doc.setTextColor(13, 148, 136);
      doc.text(sanitizePdfText(card.group.toUpperCase()), x + 3, y + 4.4);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.2);
      doc.setTextColor(51, 65, 85);
      doc.text(sanitizePdfText(card.label), x + 3, y + 8.5);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13);
      doc.setTextColor(card.color[0], card.color[1], card.color[2]);
      doc.text(sanitizePdfText(card.value), x + 3, y + 14.8);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.7);
      doc.setTextColor(100, 116, 139);
      doc.text(sanitizePdfText(card.sub), x + 3, y + 19.2);
    });
    y += cardH + cardGap;
  }
  y += 4;

  // 3. Every Dashboard Chart as an image (never split across pages; small table fallback if unavailable)
  if (charts.length > 0) {
    ensureSpace(14);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(15, 46, 74);
    doc.text('Dashboard Charts', marginX, y);
    y += 5;

    for (const chart of charts) {
      const imgMaxW = contentWidth - 8;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.2);
      const captionLines = chart.caption
        ? (doc.splitTextToSize(sanitizePdfText(chart.caption), imgMaxW) as string[])
        : [];
      const subtitleLines = doc.splitTextToSize(
        sanitizePdfText(chart.subtitle),
        imgMaxW
      ) as string[];

      if (chart.imageDataUrl) {
        const clampedRatio = Math.min(0.6, Math.max(0.36, chart.aspectRatio));
        const imgW = imgMaxW;
        const imgH = imgW * clampedRatio;
        const cardTotalH =
          9 + subtitleLines.length * 3.6 + imgH + (captionLines.length > 0 ? 4 + captionLines.length * 4 : 0) + 5;

        // Start a fresh page rather than ever cutting a chart in half
        ensureSpace(cardTotalH + 4);

        doc.setFillColor(255, 255, 255);
        doc.setDrawColor(203, 213, 225);
        doc.setLineWidth(0.3);
        doc.roundedRect(marginX, y, contentWidth, cardTotalH, 2.5, 2.5, 'FD');

        let cy = y + 6;
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10);
        doc.setTextColor(15, 46, 74);
        doc.text(sanitizePdfText(chart.title), marginX + 4, cy);
        cy += 4;

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.5);
        doc.setTextColor(100, 116, 139);
        doc.text(subtitleLines, marginX + 4, cy);
        cy += subtitleLines.length * 3.6 + 1.5;

        doc.addImage(chart.imageDataUrl, 'PNG', marginX + 4, cy, imgW, imgH);
        cy += imgH + 4;

        if (captionLines.length > 0) {
          doc.setDrawColor(226, 232, 240);
          doc.line(marginX + 4, cy - 2, pageWidth - marginX - 4, cy - 2);
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(8.2);
          doc.setTextColor(
            chart.key === 'attendance' && metrics.attentionMonths.length > 0 ? 184 : 51,
            chart.key === 'attendance' && metrics.attentionMonths.length > 0 ? 66 : 65,
            chart.key === 'attendance' && metrics.attentionMonths.length > 0 ? 43 : 85
          );
          doc.text(captionLines, marginX + 4, cy + 1.5);
        }

        y += cardTotalH + 5;
      } else {
        // Fallback small data table when chart image could not be captured
        const rowH = 5.8;
        const headerH = 6.2;
        const tableH = headerH + chart.fallbackRows.length * rowH;
        const noteText = 'Chart image could not be captured; showing data table instead.';
        const cardTotalH =
          10 + subtitleLines.length * 3.6 + tableH + 6 + captionLines.length * 4 + 6;

        ensureSpace(cardTotalH + 4);
        doc.setFillColor(255, 255, 255);
        doc.setDrawColor(203, 213, 225);
        doc.roundedRect(marginX, y, contentWidth, cardTotalH, 2.5, 2.5, 'FD');

        let cy = y + 6;
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10);
        doc.setTextColor(15, 46, 74);
        doc.text(sanitizePdfText(chart.title), marginX + 4, cy);
        cy += 4;

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.5);
        doc.setTextColor(100, 116, 139);
        doc.text(subtitleLines, marginX + 4, cy);
        cy += subtitleLines.length * 3.6 + 2;

        const cw = imgMaxW / chart.fallbackHeaders.length;
        doc.setFillColor(241, 245, 249);
        doc.rect(marginX + 4, cy, imgMaxW, headerH, 'FD');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.6);
        doc.setTextColor(71, 85, 105);
        chart.fallbackHeaders.forEach((h, idx) => {
          doc.text(
            sanitizePdfText(h),
            idx === 0 ? marginX + 6 : marginX + 4 + (idx + 1) * cw - 2,
            cy + 4.2,
            { align: idx === 0 ? 'left' : 'right' }
          );
        });
        cy += headerH;

        chart.fallbackRows.forEach((row) => {
          doc.setDrawColor(226, 232, 240);
          doc.line(marginX + 4, cy + rowH, marginX + 4 + imgMaxW, cy + rowH);
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(7.6);
          doc.setTextColor(51, 65, 85);
          row.forEach((cell, idx) => {
            doc.text(
              sanitizePdfText(cell),
              idx === 0 ? marginX + 6 : marginX + 4 + (idx + 1) * cw - 2,
              cy + 4,
              { align: idx === 0 ? 'left' : 'right' }
            );
          });
          cy += rowH;
        });
        cy += 4;

        doc.setFont('helvetica', 'italic');
        doc.setFontSize(7.3);
        doc.setTextColor(100, 116, 139);
        doc.text(noteText, marginX + 4, cy);
        cy += 4;

        if (captionLines.length > 0) {
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(8);
          doc.setTextColor(51, 65, 85);
          doc.text(captionLines, marginX + 4, cy);
        }

        y += cardTotalH + 5;
      }
    }
  }

  // 4. Monthly Activity Completion Table (matching all columns on Dashboard)
  if (metrics.monthlyActivities.length > 0) {
    const colWidths = [46, 28, 36, 38, 34]; // sums to 182mm
    const headers = [
      'Month',
      'Activities',
      'Sessions Planned',
      'Sessions Completed',
      'Completion Rate',
    ];
    const alignRight = [false, true, true, true, true];
    const rowH = 6.8;
    const headerH = 7.5;

    ensureSpace(headerH + rowH * (metrics.monthlyActivities.length + 1) + 16);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(15, 46, 74);
    doc.text('Monthly Activity Completion', marginX, y);
    y += 4;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `Calculated from the ${dataset.activities.length} loaded activity records.`,
      marginX,
      y
    );
    y += 4.5;

    const renderHeader = () => {
      doc.setFillColor(241, 245, 249);
      doc.setDrawColor(203, 213, 225);
      doc.rect(marginX, y, contentWidth, headerH, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.8);
      doc.setTextColor(71, 85, 105);
      let cx = marginX;
      headers.forEach((h, i) => {
        const tx = alignRight[i] ? cx + colWidths[i] - 2.5 : cx + 2.5;
        doc.text(h, tx, y + 5, { align: alignRight[i] ? 'right' : 'left' });
        cx += colWidths[i];
      });
      y += headerH;
    };

    renderHeader();

    metrics.monthlyActivities.forEach((row) => {
      if (y + rowH > pageHeight - marginBottom) {
        doc.addPage();
        y = marginTop;
        renderHeader();
      }
      doc.setDrawColor(226, 232, 240);
      doc.line(marginX, y + rowH, marginX + contentWidth, y + rowH);
      const vals = [
        row.month,
        String(row.activityCount),
        String(row.planned),
        String(row.completed),
        formatPercent(row.completionPercent),
      ];
      let cx = marginX;
      vals.forEach((val, i) => {
        const tx = alignRight[i] ? cx + colWidths[i] - 2.5 : cx + 2.5;
        doc.setFont('helvetica', i === 0 || i === 4 ? 'bold' : 'normal');
        doc.setFontSize(8.2);
        if (i === 4 && row.completionPercent !== null) {
          doc.setTextColor(
            row.completionPercent >= 90 ? 21 : row.completionPercent >= 80 ? 13 : 184,
            row.completionPercent >= 90 ? 128 : row.completionPercent >= 80 ? 148 : 66,
            row.completionPercent >= 90 ? 61 : row.completionPercent >= 80 ? 136 : 43
          );
        } else if (i === 0) {
          doc.setTextColor(15, 46, 74);
        } else {
          doc.setTextColor(51, 65, 85);
        }
        doc.text(sanitizePdfText(val), tx, y + 4.7, {
          align: alignRight[i] ? 'right' : 'left',
        });
        cx += colWidths[i];
      });
      y += rowH;
    });

    // Total row matching Dashboard footer
    const totalCompleted = dataset.activities.reduce(
      (sum, item) => sum + (item.sessionsCompleted ?? 0),
      0
    );
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.rect(marginX, y, contentWidth, rowH, 'FD');
    const totals = [
      'Total',
      String(dataset.activities.length),
      formatNumber(metrics.sessionsPlannedTotal),
      formatNumber(totalCompleted),
      formatPercent(metrics.activityCompletionPercent),
    ];
    let txCursor = marginX;
    totals.forEach((val, i) => {
      const tx = alignRight[i] ? txCursor + colWidths[i] - 2.5 : txCursor + 2.5;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.2);
      doc.setTextColor(i === 4 ? 13 : 15, i === 4 ? 148 : 46, i === 4 ? 136 : 74);
      doc.text(sanitizePdfText(val), tx, y + 4.7, {
        align: alignRight[i] ? 'right' : 'left',
      });
      txCursor += colWidths[i];
    });
    y += rowH + 8;
  }

  // 5. Required Non-Causal Note
  const noteText =
    'Assessment score changes show observed progress, not proof that the programme caused it.';
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  const noteLines = doc.splitTextToSize(noteText, contentWidth - 8) as string[];
  const noteBoxH = 6 + noteLines.length * 4;
  ensureSpace(noteBoxH + 4);

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(marginX, y, contentWidth, noteBoxH, 2, 2, 'FD');
  doc.setTextColor(51, 65, 85);
  doc.text(noteLines, marginX + 4, y + 5.2);

  // Page footers
  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i += 1) {
    doc.setPage(i);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.25);
    doc.line(marginX, pageHeight - 13, pageWidth - marginX, pageHeight - 13);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text(
      'Missing values are shown as "No data" or "-" and are never invented. Dashboard data only — no AI analysis included.',
      marginX,
      pageHeight - 8.5
    );
    doc.text(`Page ${i} of ${pageCount}`, pageWidth - marginX, pageHeight - 8.5, {
      align: 'right',
    });
  }

  return doc;
}

function openPrintableDashboardFallbackTab(
  dataset: ProgrammeDataset,
  metrics: ProgrammeMetrics,
  overviewText: string,
  charts: ChartArtifact[],
  modeLabel: string,
  generatedLabel: string
): boolean {
  const popup = window.open('', '_blank');
  if (!popup) return false;
  popup.opener = null;

  const chartsHtml = charts
    .map((c) => {
      if (c.imageDataUrl) {
        return `<div class="chart-card">
          <h4>${escapeHtml(c.title)}</h4>
          <p class="sub">${escapeHtml(c.subtitle)}</p>
          <img src="${c.imageDataUrl}" alt="${escapeHtml(c.title)}" />
          ${c.caption ? `<p class="cap">${escapeHtml(c.caption)}</p>` : ''}
        </div>`;
      }
      return `<div class="chart-card">
        <h4>${escapeHtml(c.title)}</h4>
        <p class="sub">${escapeHtml(c.subtitle)}</p>
        <table>
          <thead><tr>${c.fallbackHeaders.map((h, i) => `<th class="${i === 0 ? '' : 'num'}">${escapeHtml(h)}</th>`).join('')}</tr></thead>
          <tbody>${c.fallbackRows.map((row) => `<tr>${row.map((cell, i) => `<td class="${i === 0 ? '' : 'num'}">${escapeHtml(cell)}</td>`).join('')}</tr>`).join('')}</tbody>
        </table>
        <p class="fallback-note">Chart image could not be captured; showing data table instead.</p>
        ${c.caption ? `<p class="cap">${escapeHtml(c.caption)}</p>` : ''}
      </div>`;
    })
    .join('');

  const totalCompleted = dataset.activities.reduce(
    (sum, item) => sum + (item.sessionsCompleted ?? 0),
    0
  );

  const activityRowsHtml = metrics.monthlyActivities
    .map(
      (r) => `<tr>
        <td><strong>${escapeHtml(r.month)}</strong></td>
        <td class="num">${r.activityCount}</td>
        <td class="num">${r.planned}</td>
        <td class="num">${r.completed}</td>
        <td class="num"><strong>${escapeHtml(formatPercent(r.completionPercent))}</strong></td>
      </tr>`
    )
    .join('');

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>NGO ImpactTrack AI - Dashboard Report</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #fff; color: #0f2e4a; margin: 24px; line-height: 1.45; }
    h1 { font-size: 22px; margin: 0 0 6px; }
    h3 { font-size: 14px; margin: 18px 0 8px; }
    h4 { font-size: 13px; margin: 0 0 3px; }
    .meta { font-size: 12px; color: #475569; margin-bottom: 14px; border-bottom: 1px solid #cbd5e1; padding-bottom: 10px; }
    .overview { background: #f1f6fa; border: 1px solid #cbd5e1; border-radius: 6px; padding: 10px 12px; font-size: 12px; margin-bottom: 14px; }
    .kpis { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-bottom: 16px; }
    .kpi { border: 1px solid #cbd5e1; border-radius: 6px; padding: 10px; background: #f8fafc; break-inside: avoid; }
    .kpi-label { font-size: 10px; font-weight: 600; color: #475569; }
    .kpi-val { font-size: 20px; font-weight: 700; margin: 2px 0; }
    .kpi-sub { font-size: 10px; color: #64748b; }
    .chart-card { border: 1px solid #cbd5e1; border-radius: 6px; padding: 12px; margin-bottom: 12px; break-inside: avoid; page-break-inside: avoid; }
    .chart-card img { width: 100%; height: auto; display: block; margin-top: 6px; }
    .sub { font-size: 10px; color: #64748b; margin: 0 0 4px; }
    .cap { font-size: 11px; color: #334155; border-top: 1px solid #e2e8f0; padding-top: 6px; margin: 8px 0 0; }
    .fallback-note { font-size: 10px; font-style: italic; color: #64748b; margin: 4px 0 0; }
    table { width: 100%; border-collapse: collapse; font-size: 11px; margin-bottom: 8px; }
    th, td { border-bottom: 1px solid #e2e8f0; padding: 6px 8px; text-align: left; }
    th { background: #f1f5f9; color: #475569; }
    tfoot td { background: #f8fafc; font-weight: 700; border-top: 1px solid #cbd5e1; }
    .num { text-align: right; }
    .note { margin-top: 16px; border: 1px solid #cbd5e1; border-radius: 6px; padding: 10px 12px; font-size: 11px; background: #f8fafc; color: #334155; }
    @media print { body { margin: 10mm; } }
  </style>
</head>
<body>
  <h1>NGO ImpactTrack AI - Dashboard Report</h1>
  <div class="meta">
    <strong>${escapeHtml(modeLabel)}</strong> &middot; Updated ${escapeHtml(dataset.lastUpdated)}<br/>
    Generated: ${escapeHtml(generatedLabel)}<br/>
    Source: ${escapeHtml(dataset.sourceLabel)}
  </div>
  <div class="overview"><strong>Programme Overview:</strong> ${escapeHtml(overviewText)}</div>
  <div class="kpis">
    <div class="kpi"><div class="kpi-label">Programme Sessions Conducted</div><div class="kpi-val">${escapeHtml(formatNumber(metrics.sessionsConducted))}</div><div class="kpi-sub">${escapeHtml(metrics.sessionsPlannedTotal !== null ? `of ${formatNumber(metrics.sessionsPlannedTotal)} planned (${formatPercent(metrics.activityCompletionPercent)})` : formatPercent(metrics.activityCompletionPercent))}</div></div>
    <div class="kpi"><div class="kpi-label">Activity Completion</div><div class="kpi-val">${escapeHtml(formatPercent(metrics.activityCompletionPercent))}</div><div class="kpi-sub">${escapeHtml(metrics.sessionsPlannedTotal !== null ? `${formatNumber(totalCompleted)} of ${formatNumber(metrics.sessionsPlannedTotal)} planned` : 'No planned count')}</div></div>
    <div class="kpi"><div class="kpi-label">Beneficiaries Enrolled</div><div class="kpi-val">${escapeHtml(formatNumber(metrics.beneficiariesEnrolled))}</div><div class="kpi-sub">${escapeHtml(metrics.beneficiariesEnrolledMonth ? `Latest: ${metrics.beneficiariesEnrolledMonth}` : 'All rows')}</div></div>
    <div class="kpi"><div class="kpi-label">Average Attendance</div><div class="kpi-val">${escapeHtml(formatPercent(metrics.averageAttendance))}</div><div class="kpi-sub">${metrics.averageAttendanceMethod === 'weighted' ? 'Weighted' : 'Unweighted'}</div></div>
    <div class="kpi"><div class="kpi-label">Beneficiaries Assessed</div><div class="kpi-val">${escapeHtml(formatNumber(metrics.beneficiariesAssessed))}</div><div class="kpi-sub">${escapeHtml(metrics.beneficiariesAssessedMonth ? `Latest: ${metrics.beneficiariesAssessedMonth}` : 'All rows')}</div></div>
    <div class="kpi"><div class="kpi-label">Beneficiaries Showing Improvement</div><div class="kpi-val">${escapeHtml(formatNumber(metrics.beneficiariesImproved))}</div><div class="kpi-sub">${escapeHtml(formatPercent(metrics.improvementSharePercent))} of assessed</div></div>
  </div>
  <h3>Dashboard Charts</h3>
  ${chartsHtml}
  ${metrics.monthlyActivities.length > 0 ? `<h3>Monthly Activity Completion</h3><table><thead><tr><th>Month</th><th class="num">Activities</th><th class="num">Sessions Planned</th><th class="num">Sessions Completed</th><th class="num">Completion Rate</th></tr></thead><tbody>${activityRowsHtml}</tbody><tfoot><tr><td>Total</td><td class="num">${dataset.activities.length}</td><td class="num">${escapeHtml(formatNumber(metrics.sessionsPlannedTotal))}</td><td class="num">${escapeHtml(formatNumber(totalCompleted))}</td><td class="num">${escapeHtml(formatPercent(metrics.activityCompletionPercent))}</td></tr></tfoot></table>` : ''}
  <div class="note">Assessment score changes show observed progress, not proof that the programme caused it.</div>
  <script>window.addEventListener('load', function () { window.focus(); window.print(); });</script>
</body>
</html>`;

  popup.document.open();
  popup.document.write(html);
  popup.document.close();
  return true;
}

export function DashboardReportModal({
  open,
  dataset,
  metrics,
  onClose,
}: DashboardReportModalProps) {
  const [isSaving, setIsSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [previewCharts, setPreviewCharts] = useState<ChartArtifact[]>([]);

  const overviewText = buildPlainLanguageOverview(metrics);
  const captions = buildDashboardCaptions(metrics);
  const modeLabel = dataset.isSampleData
    ? 'Fictional Demonstration Dataset'
    : 'Uploaded Real-World / Edited Dataset';

  useEffect(() => {
    if (!open) return;
    let active = true;
    void buildChartArtifacts(metrics, buildDashboardCaptions(metrics)).then((items) => {
      if (active) setPreviewCharts(items);
    });
    return () => {
      active = false;
    };
  }, [open, metrics]);

  if (!open) return null;

  const totalCompleted = dataset.activities.reduce(
    (sum, item) => sum + (item.sessionsCompleted ?? 0),
    0
  );

  const handleSaveReport = async () => {
    setStatusMessage(null);
    setErrorMessage(null);
    setIsSaving(true);

    // Paint "Preparing your report..." before chart rendering & PDF build
    await new Promise((resolve) => window.setTimeout(resolve, 40));

    const generatedLabel = new Date().toLocaleString();
    const fileName = `NGO_ImpactTrack_Dashboard_Report_${getTodayDateString()}.pdf`;

    const freshCharts = await buildChartArtifacts(metrics, captions);

    try {
      const doc = buildDashboardPdf(
        dataset,
        metrics,
        overviewText,
        freshCharts,
        modeLabel,
        generatedLabel
      );

      const blob = doc.output('blob');
      const blobUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = blobUrl;
      anchor.download = fileName;
      anchor.rel = 'noopener';
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);

      setStatusMessage('Report saved.');
    } catch {
      try {
        const opened = openPrintableDashboardFallbackTab(
          dataset,
          metrics,
          overviewText,
          freshCharts,
          modeLabel,
          generatedLabel
        );
        if (!opened) {
          setErrorMessage('Please allow pop-ups and try again.');
        } else {
          setStatusMessage('Report opened in a printable tab.');
        }
      } catch {
        setErrorMessage('Please allow pop-ups and try again.');
      }
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="print-only-overlay fixed inset-0 z-50 flex items-center justify-center bg-navy-950/60 p-4 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="dashboard-report-modal-title"
    >
      <div className="print-report-sheet relative w-full max-w-4xl max-h-[90vh] overflow-y-auto bg-white rounded-2xl border border-navy-900/10 shadow-2xl">
        {/* Sticky Action Bar */}
        <div className="no-print sticky top-0 z-10 bg-white/95 backdrop-blur-sm border-b border-slate-200/80 px-6 py-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2
                id="dashboard-report-modal-title"
                className="font-display text-base font-bold text-navy-900"
              >
                Dashboard Report
              </h2>
              <p className="text-xs text-slate-500">
                Complete PDF copy of your Dashboard page: summary cards, all charts, and activity completion table (no AI analysis).
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleSaveReport}
                disabled={isSaving}
                className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-teal-600 hover:bg-teal-700 disabled:opacity-65 disabled:cursor-not-allowed rounded-xl transition-colors whitespace-nowrap"
              >
                {isSaving ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Preparing your report...
                  </>
                ) : (
                  <>
                    <FileDown className="w-4 h-4" />
                    Save Report
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close dashboard report preview"
                className="inline-flex items-center justify-center min-w-[40px] min-h-[40px] rounded-xl text-slate-500 hover:bg-slate-100 hover:text-navy-900"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {statusMessage && (
            <div
              role="status"
              className="flex items-center gap-2 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>{statusMessage}</span>
            </div>
          )}

          {errorMessage && (
            <div
              role="alert"
              className="flex items-center gap-2 text-xs font-semibold text-red-900 bg-red-50 border border-red-200 rounded-lg px-3 py-2"
            >
              <AlertCircle className="w-4 h-4 text-red-700 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}
        </div>

        {/* Report Preview Content (Exact Dashboard Page Order) */}
        <div className="p-6 sm:p-8 space-y-7 text-slate-800 bg-white">
          {/* 1. Title, Date Generated & Fictional Demonstration Dataset Label */}
          <header className="pb-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-navy-900">
                NGO ImpactTrack AI - Dashboard Report
              </h1>
              <p className="text-xs font-semibold text-teal-700 mt-1.5">
                {modeLabel}
                <span aria-hidden="true" className="mx-2 text-slate-300">·</span>
                <span className="font-normal text-slate-600">Updated {dataset.lastUpdated}</span>
              </p>
            </div>
            <div className="text-xs text-slate-500 sm:text-right">
              <p>Generated {new Date().toLocaleDateString()}</p>
              <p className="mt-0.5 max-w-xs truncate">{dataset.sourceLabel}</p>
            </div>
          </header>

          {/* 2. Programme Overview Header Text & All Summary Cards */}
          <section className="space-y-4">
            <div className="bg-[#f1f6fa] border border-slate-200 rounded-xl p-4">
              <p className="text-xs font-semibold text-navy-900">Programme Overview</p>
              <p className="text-sm text-slate-700 mt-1 leading-relaxed">{overviewText}</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <div className="border border-slate-200 rounded-xl p-3.5 bg-slate-50/60">
                <p className="text-[11px] font-semibold text-teal-700 uppercase tracking-wide">What we did</p>
                <p className="text-xs font-medium text-slate-700 mt-1">Programme Sessions Conducted</p>
                <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-navy-900">
                  {formatNumber(metrics.sessionsConducted)}
                </p>
                <p className="text-[11px] text-slate-500 mt-1">
                  {metrics.sessionsPlannedTotal !== null
                    ? `of ${formatNumber(metrics.sessionsPlannedTotal)} planned (${formatPercent(metrics.activityCompletionPercent)})`
                    : formatPercent(metrics.activityCompletionPercent)}
                </p>
              </div>
              <div className="border border-slate-200 rounded-xl p-3.5 bg-slate-50/60">
                <p className="text-[11px] font-semibold text-teal-700 uppercase tracking-wide">What we did</p>
                <p className="text-xs font-medium text-slate-700 mt-1">Activity Completion</p>
                <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-teal-700">
                  {formatPercent(metrics.activityCompletionPercent)}
                </p>
                <p className="text-[11px] text-slate-500 mt-1">
                  {metrics.sessionsPlannedTotal !== null
                    ? `${formatNumber(totalCompleted)} of ${formatNumber(metrics.sessionsPlannedTotal)} planned`
                    : 'No planned count'}
                </p>
              </div>
              <div className="border border-slate-200 rounded-xl p-3.5 bg-slate-50/60">
                <p className="text-[11px] font-semibold text-teal-700 uppercase tracking-wide">Who we reached</p>
                <p className="text-xs font-medium text-slate-700 mt-1">Beneficiaries Enrolled</p>
                <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-navy-900">
                  {formatNumber(metrics.beneficiariesEnrolled)}
                </p>
                <p className="text-[11px] text-slate-500 mt-1">
                  {metrics.beneficiariesEnrolledMonth
                    ? `Latest: ${metrics.beneficiariesEnrolledMonth}`
                    : 'All rows'}
                </p>
              </div>
              <div className="border border-slate-200 rounded-xl p-3.5 bg-slate-50/60">
                <p className="text-[11px] font-semibold text-teal-700 uppercase tracking-wide">Who we reached</p>
                <p className="text-xs font-medium text-slate-700 mt-1">Average Attendance</p>
                <p
                  className={`mt-1 text-2xl font-bold font-mono tabular-nums ${
                    metrics.averageAttendance !== null &&
                    metrics.averageAttendance < ATTENDANCE_ATTENTION_THRESHOLD
                      ? 'text-coral-700'
                      : 'text-teal-700'
                  }`}
                >
                  {formatPercent(metrics.averageAttendance)}
                </p>
                <p className="text-[11px] text-slate-500 mt-1">
                  {metrics.averageAttendanceMethod === 'weighted' ? 'Weighted' : 'Unweighted'}
                </p>
              </div>
              <div className="border border-slate-200 rounded-xl p-3.5 bg-slate-50/60">
                <p className="text-[11px] font-semibold text-teal-700 uppercase tracking-wide">What changed</p>
                <p className="text-xs font-medium text-slate-700 mt-1">Beneficiaries Assessed</p>
                <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-navy-900">
                  {formatNumber(metrics.beneficiariesAssessed)}
                </p>
                <p className="text-[11px] text-slate-500 mt-1">
                  {metrics.beneficiariesAssessedMonth
                    ? `Latest: ${metrics.beneficiariesAssessedMonth}`
                    : 'From beneficiary list'}
                </p>
              </div>
              <div className="border border-slate-200 rounded-xl p-3.5 bg-slate-50/60">
                <p className="text-[11px] font-semibold text-teal-700 uppercase tracking-wide">What changed</p>
                <p className="text-xs font-medium text-slate-700 mt-1">Beneficiaries Showing Improvement</p>
                <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-sage-700">
                  {formatNumber(metrics.beneficiariesImproved)}
                </p>
                <p className="text-[11px] text-slate-500 mt-1">
                  {formatPercent(metrics.improvementSharePercent)} of assessed
                </p>
              </div>
            </div>
          </section>

          {/* 3. Every Dashboard Chart Image + Caption */}
          {previewCharts.length > 0 && (
            <section className="space-y-4">
              <h3 className="text-sm font-semibold text-navy-900">Dashboard Charts</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {previewCharts.map((chart) => (
                  <article
                    key={chart.key}
                    className="border border-slate-200 rounded-xl p-4 bg-white space-y-2.5"
                  >
                    <div>
                      <h4 className="text-sm font-semibold text-navy-900">{chart.title}</h4>
                      <p className="text-[11px] text-slate-500">{chart.subtitle}</p>
                    </div>
                    {chart.imageDataUrl ? (
                      <img
                        src={chart.imageDataUrl}
                        alt={chart.title}
                        className="w-full h-auto rounded-lg border border-slate-100"
                      />
                    ) : (
                      <div className="space-y-1.5">
                        <div className="overflow-x-auto border border-slate-200 rounded-lg">
                          <table className="w-full text-[11px] text-left border-collapse">
                            <thead>
                              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                                {chart.fallbackHeaders.map((h, i) => (
                                  <th key={h} className={`py-1.5 px-2.5 ${i === 0 ? '' : 'text-right'}`}>
                                    {h}
                                  </th>
                                ))}
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                              {chart.fallbackRows.map((row, rIdx) => (
                                <tr key={rIdx}>
                                  {row.map((cell, cIdx) => (
                                    <td key={cIdx} className={`py-1.5 px-2.5 ${cIdx === 0 ? 'font-sans' : 'text-right'}`}>
                                      {cell}
                                    </td>
                                  ))}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                        <p className="text-[11px] italic text-slate-500">
                          Chart image could not be captured; showing data table instead.
                        </p>
                      </div>
                    )}
                    {chart.caption && (
                      <p
                        className={`text-xs pt-2 border-t border-slate-100 leading-snug flex items-start gap-1.5 ${
                          chart.key === 'attendance' && metrics.attentionMonths.length > 0
                            ? 'text-coral-700 font-medium'
                            : 'text-slate-700'
                        }`}
                      >
                        {chart.key === 'attendance' &&
                          (metrics.attentionMonths.length > 0 ? (
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                          ) : (
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5 text-sage-700" aria-hidden="true" />
                          ))}
                        <span>{chart.caption}</span>
                      </p>
                    )}
                  </article>
                ))}
              </div>
            </section>
          )}

          {/* 4. Monthly Activity Completion Table (all columns matching Dashboard) */}
          {metrics.monthlyActivities.length > 0 && (
            <section className="space-y-2.5">
              <div>
                <h3 className="text-sm font-semibold text-navy-900">
                  Monthly Activity Completion
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Calculated from the {dataset.activities.length} loaded activity records.
                </p>
              </div>
              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-xs text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                      <th className="py-2.5 px-4">Month</th>
                      <th className="py-2.5 px-3 text-right">Activities</th>
                      <th className="py-2.5 px-3 text-right">Sessions Planned</th>
                      <th className="py-2.5 px-3 text-right">Sessions Completed</th>
                      <th className="py-2.5 px-4 text-right">Completion Rate</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                    {metrics.monthlyActivities.map((row) => {
                      const pct = row.completionPercent;
                      return (
                        <tr key={row.month}>
                          <td className="py-2 px-4 font-sans font-medium text-navy-900 whitespace-nowrap">
                            {row.month}
                          </td>
                          <td className="py-2 px-3 text-right">{row.activityCount}</td>
                          <td className="py-2 px-3 text-right">{row.planned}</td>
                          <td className="py-2 px-3 text-right">{row.completed}</td>
                          <td
                            className={`py-2 px-4 text-right font-semibold ${
                              pct !== null && pct >= 90
                                ? 'text-sage-700'
                                : pct !== null && pct >= 80
                                  ? 'text-teal-700'
                                  : 'text-coral-700'
                            }`}
                          >
                            {formatPercent(pct)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot className="bg-slate-50 border-t border-slate-200 font-semibold text-navy-900 font-mono tabular-nums">
                    <tr>
                      <td className="py-2.5 px-4 font-sans">Total</td>
                      <td className="py-2.5 px-3 text-right">{dataset.activities.length}</td>
                      <td className="py-2.5 px-3 text-right">{formatNumber(metrics.sessionsPlannedTotal)}</td>
                      <td className="py-2.5 px-3 text-right">{formatNumber(totalCompleted)}</td>
                      <td className="py-2.5 px-4 text-right text-teal-700">
                        {formatPercent(metrics.activityCompletionPercent)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </section>
          )}

          {/* 5. Required Non-Causal Note */}
          <footer className="pt-4 border-t border-slate-200 text-xs text-slate-600 leading-relaxed">
            Assessment score changes show observed progress, not proof that the programme caused it.
          </footer>
        </div>
      </div>
    </div>
  );
}
