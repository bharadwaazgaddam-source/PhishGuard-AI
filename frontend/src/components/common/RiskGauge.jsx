import { getVerdictFromScore, getVerdictMeta } from '../../utils/verdictHelpers';
import Badge from './Badge';

const SIZE_CONFIG = {
  sm: { svgSize: 96, strokeWidth: 8, textClass: 'text-lg' },
  md: { svgSize: 128, strokeWidth: 10, textClass: 'text-2xl' },
  lg: { svgSize: 160, strokeWidth: 12, textClass: 'text-3xl' },
};

function normalizeScore(score) {
  if (typeof score !== 'number' || Number.isNaN(score) || !Number.isFinite(score)) {
    return null;
  }
  const pct = score > 0 && score <= 1 ? score * 100 : score;
  return Math.max(0, Math.min(100, Math.round(pct)));
}

/**
 * Circular SVG risk gauge that honestly renders 'N/A' when score is missing.
 */
export default function RiskGauge({
  score = null,
  verdict = null,
  label = 'Risk Score',
  size = 'md',
  showVerdict = true,
  className = '',
}) {
  const normalized = normalizeScore(score);
  const resolvedVerdict = verdict || getVerdictFromScore(score);
  const meta = getVerdictMeta(resolvedVerdict);
  const cfg = SIZE_CONFIG[size] || SIZE_CONFIG.md;

  const radius = (cfg.svgSize - cfg.strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset =
    normalized === null
      ? circumference
      : circumference - (normalized / 100) * circumference;

  return (
    <div
      className={`inline-flex flex-col items-center gap-2 ${className}`.trim()}
    >
      <div
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={normalized ?? undefined}
        aria-valuetext={normalized === null ? 'Unavailable' : `${normalized}% (${meta.label})`}
        className="relative inline-flex items-center justify-center"
        style={{ width: cfg.svgSize, height: cfg.svgSize }}
      >
        <svg
          width={cfg.svgSize}
          height={cfg.svgSize}
          viewBox={`0 0 ${cfg.svgSize} ${cfg.svgSize}`}
          className="-rotate-90"
          aria-hidden="true"
        >
          <circle
            cx={cfg.svgSize / 2}
            cy={cfg.svgSize / 2}
            r={radius}
            fill="none"
            stroke="#243047"
            strokeWidth={cfg.strokeWidth}
          />
          <circle
            cx={cfg.svgSize / 2}
            cy={cfg.svgSize / 2}
            r={radius}
            fill="none"
            stroke={meta.accentHex}
            strokeWidth={cfg.strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            className="transition-all duration-300 ease-out"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span
            className={`font-mono font-semibold ${cfg.textClass} ${meta.textClass}`}
          >
            {normalized === null ? 'N/A' : `${normalized}%`}
          </span>
          <span className="text-[11px] text-cyber-muted uppercase tracking-wider mt-0.5">
            {label}
          </span>
        </div>
      </div>
      {showVerdict && <Badge verdict={resolvedVerdict} dot />}
    </div>
  );
}
