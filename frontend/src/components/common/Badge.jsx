import { getVerdictMeta } from '../../utils/verdictHelpers';

const VARIANT_CLASSES = {
  neutral: 'bg-slate-500/10 text-cyber-muted border-slate-500/30',
  safe: 'bg-cyber-safe/10 text-cyber-safe border-cyber-safe/30',
  warn: 'bg-cyber-warn/10 text-cyber-warn border-cyber-warn/30',
  danger: 'bg-cyber-danger/10 text-cyber-danger border-cyber-danger/30',
  accent: 'bg-cyber-accent/10 text-cyber-accent border-cyber-accent/30',
  info: 'bg-cyber-cta/15 text-blue-300 border-cyber-cta/40',
};

const SIZE_CLASSES = {
  sm: 'px-2 py-0.5 text-xs gap-1',
  md: 'px-2.5 py-1 text-xs gap-1.5',
};

/**
 * Semantic status pill. Supports verdict-driven styling via `verdict` or generic `variant`.
 */
export default function Badge({
  verdict = null,
  variant = 'neutral',
  size = 'md',
  dot = false,
  icon = null,
  className = '',
  children,
  ...props
}) {
  const verdictMeta = verdict ? getVerdictMeta(verdict) : null;
  const colorClass = verdictMeta
    ? verdictMeta.badgeClass
    : VARIANT_CLASSES[variant] || VARIANT_CLASSES.neutral;
  const sizeClass = SIZE_CLASSES[size] || SIZE_CLASSES.md;
  const content = children ?? verdictMeta?.label ?? '';

  return (
    <span
      className={`inline-flex items-center rounded-full border font-medium leading-none whitespace-nowrap ${colorClass} ${sizeClass} ${className}`.trim()}
      {...props}
    >
      {dot && (
        <span
          className="h-1.5 w-1.5 rounded-full bg-current shrink-0"
          aria-hidden="true"
        />
      )}
      {icon && <span className="shrink-0 inline-flex">{icon}</span>}
      <span>{content}</span>
    </span>
  );
}
