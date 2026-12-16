import { AlertTriangle, Info, ShieldQuestion } from 'lucide-react';
import { defangUrl } from '../../utils/urlFormatter';
import { getAuthPostureMeta } from '../../utils/verdictHelpers';
import { Badge, Card, RiskGauge } from '../common';

/**
 * Displays passive URL or email scan results with non-clickable defanged URLs
 * and honest authentication posture indicators.
 */
export default function ScanResultCard({ scan }) {
  if (!scan) {
    return null;
  }

  const isSimulated = Boolean(scan.isSimulated);
  const rawUrls = Array.isArray(scan.urls) ? scan.urls : [];
  const defangedUrls = rawUrls.map((u) => defangUrl(u) || u);
  const indicators = Array.isArray(scan.indicators) ? scan.indicators : [];

  const spfMeta = getAuthPostureMeta(scan.authPosture?.spf);
  const dkimMeta = getAuthPostureMeta(scan.authPosture?.dkim);
  const dmarcMeta = getAuthPostureMeta(scan.authPosture?.dmarc);

  return (
    <Card
      title={scan.subject || 'Scan Result'}
      subtitle={
        isSimulated
          ? 'Simulated in-session preview — not persisted and not a live ML verdict'
          : 'Backend gateway inspection result'
      }
      action={
        <div className="flex items-center gap-2">
          {isSimulated && <Badge variant="warn">Simulated</Badge>}
          <Badge verdict={scan.verdict} dot />
        </div>
      }
      className="border-cyber-accent/30"
    >
      <div className="space-y-6">
        {isSimulated && (
          <div
            role="note"
            className="flex items-start gap-2.5 rounded-lg border border-cyber-warn/40 bg-cyber-warn/10 px-3.5 py-2.5 text-xs text-cyber-text"
          >
            <AlertTriangle
              className="h-4 w-4 text-cyber-warn shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <p>
              {scan.disclaimer ||
                'Simulated score only. URL structure alone cannot establish whether a website is malicious.'}
            </p>
          </div>
        )}

        <div className="flex flex-col sm:flex-row items-center sm:items-start gap-6">
          <RiskGauge
            score={scan.riskScore}
            verdict={scan.verdict}
            label={isSimulated ? 'Simulated Score' : 'Risk Score'}
            size="md"
          />

          <div className="flex-1 w-full space-y-4 min-w-0">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-cyber-muted mb-1.5">
                Defanged URL{defangedUrls.length > 1 ? 's' : ''} (Non-clickable)
              </p>
              {defangedUrls.length > 0 ? (
                <ul className="space-y-1.5">
                  {defangedUrls.map((safeUrl, idx) => (
                    <li key={`${safeUrl}-${idx}`}>
                      <code className="block w-full rounded-lg border border-cyber-border bg-cyber-surface px-3 py-2 font-mono text-xs text-cyber-accent break-all select-all">
                        {safeUrl}
                      </code>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-cyber-muted">No URLs recorded.</p>
              )}
            </div>

            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-cyber-muted mb-1.5">
                Email Authentication Posture
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {[
                  { name: 'SPF', meta: spfMeta },
                  { name: 'DKIM', meta: dkimMeta },
                  { name: 'DMARC', meta: dmarcMeta },
                ].map(({ name, meta }) => (
                  <div
                    key={name}
                    className="rounded-lg border border-cyber-border bg-cyber-surface px-3 py-2 text-xs"
                  >
                    <span className="text-cyber-muted mr-1.5">{name}:</span>
                    <span className={`font-medium ${meta.toneClass}`}>
                      {meta.label}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {indicators.length > 0 && (
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-cyber-muted mb-2">
              Passive Structural Signals
            </p>
            <ul className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {indicators.map((indicator) => (
                <li
                  key={indicator.id}
                  className="rounded-lg border border-cyber-border bg-cyber-surface/80 p-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-cyber-text">
                      {indicator.label}
                    </span>
                    <Badge
                      variant={indicator.severity || 'neutral'}
                      size="sm"
                    >
                      {indicator.severity || 'info'}
                    </Badge>
                  </div>
                  {indicator.detail && (
                    <p className="mt-1 text-cyber-muted">{indicator.detail}</p>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="flex items-start gap-2 rounded-lg border border-cyber-border bg-cyber-surface/50 px-3.5 py-2.5 text-xs text-cyber-muted">
          {isSimulated ? (
            <Info className="h-4 w-4 text-cyber-accent shrink-0 mt-0.5" aria-hidden="true" />
          ) : (
            <ShieldQuestion className="h-4 w-4 text-cyber-accent shrink-0 mt-0.5" aria-hidden="true" />
          )}
          <p>
            URL structure alone cannot establish whether a website is malicious.
            Always corroborate with header authentication, domain reputation, and
            human analyst review.
          </p>
        </div>
      </div>
    </Card>
  );
}
