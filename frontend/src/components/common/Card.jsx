const PADDING_CLASSES = {
  none: 'p-0',
  sm: 'p-4',
  md: 'p-5 sm:p-6',
  lg: 'p-6 sm:p-8',
};

/**
 * Dark navy cyber surface container with optional header and action slot.
 */
export default function Card({
  title = null,
  subtitle = null,
  action = null,
  padding = 'md',
  interactive = false,
  className = '',
  children,
  ...props
}) {
  const padClass = PADDING_CLASSES[padding] || PADDING_CLASSES.md;
  const interactiveClass = interactive
    ? 'transition-colors duration-150 hover:border-cyber-accent/50'
    : '';
  const hasHeader = Boolean(title || subtitle || action);

  return (
    <section
      className={`bg-cyber-card border border-cyber-border rounded-xl shadow-lg shadow-black/20 ${interactiveClass} ${padClass} ${className}`.trim()}
      {...props}
    >
      {hasHeader && (
        <header className="flex flex-wrap items-start justify-between gap-3 mb-4">
          <div className="min-w-0">
            {title && (
              <h2 className="text-base sm:text-lg font-semibold text-cyber-text tracking-tight">
                {title}
              </h2>
            )}
            {subtitle && (
              <p className="mt-0.5 text-xs sm:text-sm text-cyber-muted">
                {subtitle}
              </p>
            )}
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </header>
      )}
      {children}
    </section>
  );
}
