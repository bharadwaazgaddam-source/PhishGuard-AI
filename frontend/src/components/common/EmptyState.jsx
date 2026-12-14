import { Inbox } from 'lucide-react';

/**
 * Centered empty state placeholder for tables, feeds, and search results.
 */
export default function EmptyState({
  icon = null,
  title = 'Nothing here yet',
  description = null,
  action = null,
  className = '',
}) {
  return (
    <div
      className={`flex flex-col items-center justify-center text-center rounded-xl border border-dashed border-cyber-border bg-cyber-surface/50 px-6 py-10 sm:py-12 ${className}`.trim()}
    >
      <div
        className="h-12 w-12 rounded-xl bg-cyber-card border border-cyber-border flex items-center justify-center text-cyber-accent mb-4"
        aria-hidden="true"
      >
        {icon || <Inbox className="h-6 w-6" />}
      </div>
      <h3 className="text-base font-semibold text-cyber-text">{title}</h3>
      {description && (
        <p className="mt-1.5 max-w-md text-sm text-cyber-muted">{description}</p>
      )}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
