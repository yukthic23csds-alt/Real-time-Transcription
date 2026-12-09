import { THRESHOLDS } from "../../lib/metrics";

interface PaceGaugeProps {
  wpm: number | null;
  compact?: boolean;
}

export function getPaceLabel(wpm: number | null): {
  label: string;
  colorClass: string;
} {
  if (wpm === null) {
    return { label: "Waiting", colorClass: "text-slate-400" };
  }
  if (wpm < THRESHOLDS.pace.cautionLow) {
    return { label: "Too slow", colorClass: "text-rose-400" };
  }
  if (wpm < THRESHOLDS.pace.idealMin) {
    return { label: "Fair", colorClass: "text-amber-400" };
  }
  if (wpm <= THRESHOLDS.pace.idealMax) {
    return { label: "Ideal", colorClass: "text-emerald-400" };
  }
  if (wpm <= THRESHOLDS.pace.cautionHigh) {
    return { label: "Fair", colorClass: "text-amber-400" };
  }
  return { label: "Fast", colorClass: "text-rose-400" };
}

export function PaceGauge({ wpm, compact = false }: PaceGaugeProps) {
  const max = THRESHOLDS.pace.scaleMax;
  const clamped = wpm !== null ? Math.max(0, Math.min(max, wpm)) : 0;
  const ratio = clamped / max;

  const size = compact ? 132 : 210;
  const strokeWidth = compact ? 11 : 16;
  const radius = (size - strokeWidth) / 2;
  const cx = size / 2;
  const cy = size / 2 + (compact ? 6 : 10);
  const circumference = Math.PI * radius;
  const dashOffset = circumference * (1 - ratio);
  const { label, colorClass } = getPaceLabel(wpm);

  return (
    <div className="flex flex-col items-center">
      <svg
        width={size}
        height={size * 0.62}
        viewBox={`0 0 ${size} ${size * 0.62}`}
        className="overflow-visible"
        role="img"
        aria-label={`Speaking pace gauge: ${wpm ?? 0} words per minute`}
      >
        <path
          d={`M ${cx - radius} ${cy} A ${radius} ${radius} 0 0 1 ${cx + radius} ${cy}`}
          fill="none"
          stroke="#1F2937"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
        />
        <path
          d={`M ${cx - radius} ${cy} A ${radius} ${radius} 0 0 1 ${cx + radius} ${cy}`}
          fill="none"
          stroke="#F59E0B"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          style={{ transition: "stroke-dashoffset 300ms ease" }}
        />
      </svg>
      <div className={compact ? "-mt-8 text-center" : "-mt-14 text-center"}>
        <div
          className={`font-bold text-white ${compact ? "text-2xl" : "text-4xl"}`}
        >
          {wpm !== null ? wpm : "—"}
        </div>
        <div className="text-xs text-slate-400">WPM</div>
        <div className={`mt-0.5 text-xs font-semibold ${colorClass}`}>
          {label}
        </div>
      </div>
    </div>
  );
}
