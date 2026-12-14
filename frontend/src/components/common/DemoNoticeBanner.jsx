import { FlaskConical, X } from 'lucide-react';
import { DEMO_DATA_DISCLAIMER } from '../../utils/demoData';

/**
 * Prominent banner distinguishing simulated demo data from live ML telemetry.
 */
export default function DemoNoticeBanner({
  title = 'Simulated Demo Data',
  message = DEMO_DATA_DISCLAIMER,
  action = null,
  onDismiss = null,
  className = '',
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border border-cyber-warn/40 bg-cyber-warn/10 px-4 py-3 text-sm text-cyber-text ${className}`.trim()}
    >
      <div className="flex items-start sm:items-center gap-3 min-w-0">
        <FlaskConical
          className="h-5 w-5 text-cyber-warn shrink-0 mt-0.5 sm:mt-0"
          aria-hidden="true"
        />
        <div className="min-w-0">
          <span className="font-semibold text-cyber-warn mr-2">{title}:</span>
          <span className="text-cyber-text/90">{message}</span>
        </div>
      </div>
      <div className="flex items-center gap-2 shrink-0 ml-auto">
        {action}
        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss demo notice"
            className="rounded-md p-1 text-cyber-muted hover:text-cyber-text hover:bg-cyber-card/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyber-accent"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}
