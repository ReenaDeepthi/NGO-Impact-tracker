import { useEffect, useRef, useState } from 'react';

interface CountUpNumberProps {
  value: number | null;
  decimals?: number;
  suffix?: string;
  durationMs?: number;
  className?: string;
}

/**
 * Gently counts up a real numeric metric when mounted or changed.
 * Never invents missing values — renders "—" when value is null.
 * Honors prefers-reduced-motion immediately.
 */
export function CountUpNumber({
  value,
  decimals = 0,
  suffix = '',
  durationMs = 420,
  className = '',
}: CountUpNumberProps) {
  const [displayValue, setDisplayValue] = useState<number | null>(value);
  const prevValueRef = useRef<number | null>(null);

  useEffect(() => {
    if (value === null || !Number.isFinite(value)) {
      setDisplayValue(null);
      prevValueRef.current = null;
      return;
    }

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      setDisplayValue(value);
      prevValueRef.current = value;
      return;
    }

    const startVal = prevValueRef.current ?? 0;
    const diff = value - startVal;
    if (Math.abs(diff) < 0.001) {
      setDisplayValue(value);
      prevValueRef.current = value;
      return;
    }

    let rafId = 0;
    const startTime = performance.now();

    const step = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / durationMs);
      // Smooth ease-out cubic settling curve
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplayValue(startVal + diff * eased);
      if (progress < 1) {
        rafId = window.requestAnimationFrame(step);
      } else {
        setDisplayValue(value);
        prevValueRef.current = value;
      }
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [value, durationMs]);

  if (displayValue === null) {
    return <span className={className}>—</span>;
  }

  const formatted = displayValue.toLocaleString(undefined, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });

  return (
    <span className={className}>
      {formatted}
      {suffix}
    </span>
  );
}
