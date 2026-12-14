import { Minus, TrendingDown, TrendingUp } from 'lucide-react';
import Skeleton from './Skeleton';

const TONE_CLASSES = {
  default: 'text-cyber-text bg-cyber-surface border-cyber-border',
  accent: 'text-cyber-accent bg-cyber-accent/10 border-cyber-accent/30',
  safe: 'text-cyber-safe bg-cyber-safe/10 border-cyber-safe/30',
  warn: 'text-cyber-warn bg-cyber-warn/10 border-cyber-warn/30',
  danger: 'text-cyber-danger bg-cyber-danger/10 border-cyber-danger/30',
};

const TREND_META = {
  up: { icon: TrendingUp, color: 'text-cyber-safe' },
  down: { icon: TrendingDown, color: 'text-cyber-danger' },
  neutral: { icon: Minus, color: 'text-cyber-muted' },
};

/**
 * KPI metric card with icon, monospace value, optional trend, and loading skeleton.
 */
export default function StatCard({
  label,
  value,
  icon = null,
  trend = null,
  tone = 'default',
  loading = false,
  className = '',
}) {
  if (loading) {
    return <Skeleton variant="card" className={className} />;
  }

  const iconToneClass = TONE_CLASSES[tone] || TONE_CLASSES.default;
  const trendMeta = trend ? TREND_META[trend.direction] || TREND_META.neutral : null;
  const TrendIcon = trendMeta?.icon;

  return (
    <article
      className={`bg-cyber-card border border-cyber-border rounded-xl p-5 shadow-lg shadow-black/20 ${className}`.trim()}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs sm:text-sm font-medium text-cyber-muted truncate">
            {label}
          </p>
          <p className="mt-2 text-2xl sm:text-3xl font-semibold font-mono text-cyber-text tracking-tight">
            {value ?? '—'}
          </p>
        </div>
        {icon && (
          <div
            className={`h-10 w-10 rounded-lg border flex items-center justify-center shrink-0 ${iconToneClass}`}
            aria-hidden="true"
          >
            {icon}
          </div>
        )}
      </div>
      {trend && TrendIcon && (
        <div className="mt-3 flex items-center gap-1.5 text-xs">
          <span className={`inline-flex items-center gap-1 font-medium ${trendMeta.color}`}>
            <TrendIcon className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{trend.value}</span>
          </span>
          {trend.label && (
            <span className="text-cyber-muted">{trend.label}</span>
          )}
        </div>
      )}
    </article>
  );
}
