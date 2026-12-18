import { Eye } from 'lucide-react';
import { defangUrl, truncateUrl } from '../../utils/urlFormatter';
import { Badge, Button, EmptyState, Skeleton } from '../common';

function formatTimestamp(iso) {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * Responsive scan history list (desktop table + mobile cards) with defanged URLs.
 */
export default function ScanHistoryList({
  scans = [],
  loading = false,
  onSelectScan = null,
  emptyTitle = 'No scans found',
  emptyDescription = 'Run a scan or adjust your filters to view scan records.',
  emptyAction = null,
}) {
  if (loading) {
    return (
      <div className="space-y-3">
        <Skeleton variant="rect" height="3rem" />
        <Skeleton variant="rect" height="3rem" />
        <Skeleton variant="rect" height="3rem" />
      </div>
    );
  }

  if (!Array.isArray(scans) || scans.length === 0) {
    return (
      <EmptyState
        title={emptyTitle}
        description={emptyDescription}
        action={emptyAction}
      />
    );
  }

  return (
    <>
      {/* Desktop Table */}
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full text-left border-collapse text-sm">
          <thead>
            <tr className="border-b border-cyber-border text-xs uppercase tracking-wider text-cyber-muted">
              <th className="py-3 pr-4 font-medium">Target / Subject</th>
              <th className="py-3 px-4 font-medium">Verdict</th>
              <th className="py-3 px-4 font-medium">Score</th>
              <th className="py-3 px-4 font-medium">Recorded</th>
              {onSelectScan && (
                <th className="py-3 pl-4 text-right font-medium">Details</th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-cyber-border/70">
            {scans.map((scan) => {
              const firstUrl =
                Array.isArray(scan.urls) && scan.urls[0]
                  ? defangUrl(scan.urls[0]) || scan.urls[0]
                  : null;
              const inspectLabel = `Inspect ${scan.subject || 'scan'}`;

              return (
                <tr
                  key={scan.id}
                  className="hover:bg-cyber-surface/60 transition-colors"
                >
                  <td className="py-3.5 pr-4 max-w-sm">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-cyber-text truncate">
                        {scan.subject || 'Untitled Scan'}
                      </span>
                      {scan.sourceType && (
                        <Badge variant="neutral" size="sm">
                          {String(scan.sourceType).toUpperCase()}
                        </Badge>
                      )}
                      {scan.isSimulated && (
                        <Badge variant="warn" size="sm">
                          Simulated
                        </Badge>
                      )}
                    </div>
                    {scan.sender && (
                      <p className="mt-0.5 text-xs text-cyber-muted truncate">
                        From: {scan.sender}
                      </p>
                    )}
                    {firstUrl && (
                      <p className="mt-0.5 font-mono text-xs text-cyber-accent truncate">
                        {truncateUrl(firstUrl, 58)}
                      </p>
                    )}
                  </td>
                  <td className="py-3.5 px-4">
                    <Badge verdict={scan.verdict} dot size="sm" />
                  </td>
                  <td className="py-3.5 px-4 font-mono text-xs text-cyber-text">
                    {typeof scan.riskScore === 'number' ? `${scan.riskScore}%` : 'N/A'}
                  </td>
                  <td className="py-3.5 px-4 text-xs text-cyber-muted whitespace-nowrap">
                    {formatTimestamp(scan.createdAt)}
                  </td>
                  {onSelectScan && (
                    <td className="py-3.5 pl-4 text-right">
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label={inspectLabel}
                        leftIcon={<Eye className="h-3.5 w-3.5" />}
                        onClick={() => onSelectScan(scan)}
                      >
                        Inspect
                      </Button>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile Cards */}
      <div className="md:hidden space-y-3">
        {scans.map((scan) => {
          const firstUrl =
            Array.isArray(scan.urls) && scan.urls[0]
              ? defangUrl(scan.urls[0]) || scan.urls[0]
              : null;
          const inspectLabel = `Inspect ${scan.subject || 'scan'}`;

          return (
            <article
              key={scan.id}
              className="rounded-xl border border-cyber-border bg-cyber-surface/70 p-4 space-y-2.5"
            >
              <div className="flex items-start justify-between gap-2">
                <p className="text-sm font-medium text-cyber-text">
                  {scan.subject || 'Untitled Scan'}
                </p>
                <div className="flex items-center gap-1.5 shrink-0">
                  {scan.sourceType && (
                    <Badge variant="neutral" size="sm">
                      {String(scan.sourceType).toUpperCase()}
                    </Badge>
                  )}
                  {scan.isSimulated && (
                    <Badge variant="warn" size="sm">
                      Simulated
                    </Badge>
                  )}
                </div>
              </div>
              {scan.sender && (
                <p className="text-xs text-cyber-muted truncate">
                  From: {scan.sender}
                </p>
              )}
              {firstUrl && (
                <p className="font-mono text-xs text-cyber-accent break-all">
                  {truncateUrl(firstUrl, 64)}
                </p>
              )}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex items-center gap-2">
                  <Badge verdict={scan.verdict} dot size="sm" />
                  <span className="font-mono text-xs text-cyber-muted">
                    {typeof scan.riskScore === 'number' ? `${scan.riskScore}%` : 'N/A'}
                  </span>
                </div>
                {onSelectScan && (
                  <Button
                    variant="outline"
                    size="sm"
                    aria-label={inspectLabel}
                    onClick={() => onSelectScan(scan)}
                  >
                    Inspect
                  </Button>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </>
  );
}
