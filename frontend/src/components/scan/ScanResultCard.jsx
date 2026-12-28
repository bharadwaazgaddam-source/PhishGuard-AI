import { useEffect, useState } from 'react';
import { AlertTriangle, Check, Copy, Info, Paperclip, ShieldQuestion, Sparkles } from 'lucide-react';
import * as chatApi from '../../api/chatApi';
import { defangUrl } from '../../utils/urlFormatter';
import { formatConfidence, getAuthPostureMeta } from '../../utils/verdictHelpers';
import { Badge, Button, Card, RiskGauge } from '../common';

function getHostTypeLabel(parsedUrl) {
  if (!parsedUrl) return 'Domain';
  if (parsedUrl.isIpHost) return 'IP Address';
  if (parsedUrl.hasPunycode) return 'Punycode Domain';
  return 'Standard Domain';
}

/**
 * Displays passive URL or email scan results with non-clickable defanged URLs
 * and honest authentication posture indicators.
 */
export default function ScanResultCard({ scan, onAskAssistant = null }) {
  const [copyStatus, setCopyStatus] = useState(null);
  const [aiState, setAiState] = useState({
    loading: false,
    error: null,
    data: scan?.aiExplanation || null,
  });

  useEffect(() => {
    setCopyStatus(null);
    setAiState({
      loading: false,
      error: null,
      data: scan?.aiExplanation || null,
    });
  }, [scan?.id, scan?.aiExplanation]);

  if (!scan) {
    return null;
  }

  const isSimulated = Boolean(scan.isSimulated);
  const canExplain =
    !isSimulated &&
    Boolean(scan.id) &&
    !String(scan.id).startsWith('demo-') &&
    !String(scan.id).startsWith('sim-');

  const handleExplainScan = async () => {
    if (!canExplain || aiState.loading) return;
    setAiState((prev) => ({ ...prev, loading: true, error: null }));
    try {
      const res = await chatApi.explainScan(scan.id);
      setAiState({
        loading: false,
        error: null,
        data: res?.explanation || null,
      });
    } catch (err) {
      setAiState((prev) => ({
        ...prev,
        loading: false,
        error: err?.message || 'AI explanation is currently unavailable.',
      }));
    }
  };
  const rawUrls = Array.isArray(scan.urls) ? scan.urls : [];
  const defangedUrls = rawUrls.map((u) => defangUrl(u) || u);
  const indicators = Array.isArray(scan.indicators) ? scan.indicators : [];
  const urlAnalyses = Array.isArray(scan.urlAnalyses) ? scan.urlAnalyses : [];
  const attachments = Array.isArray(scan.attachments) ? scan.attachments : [];

  const spfMeta = getAuthPostureMeta(scan.authPosture?.spf);
  const dkimMeta = getAuthPostureMeta(scan.authPosture?.dkim);
  const dmarcMeta = getAuthPostureMeta(scan.authPosture?.dmarc);

  const handleCopyDefanged = async (safeUrl, idx) => {
    try {
      if (!navigator?.clipboard?.writeText) {
        setCopyStatus({ idx, state: 'error', text: 'Clipboard unavailable' });
        return;
      }
      await navigator.clipboard.writeText(safeUrl);
      setCopyStatus({ idx, state: 'copied', text: 'Copied' });
    } catch {
      setCopyStatus({ idx, state: 'error', text: 'Copy failed' });
    }
  };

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
          <div className="flex flex-col items-center gap-1.5">
            <RiskGauge
              score={scan.riskScore}
              verdict={scan.verdict}
              label={isSimulated ? 'Simulated Score' : 'Risk Score'}
              size="md"
            />
            {typeof scan.confidence === 'number' && (
              <span className="text-[11px] font-mono text-cyber-muted">
                Confidence: {formatConfidence(scan.confidence)}
              </span>
            )}
          </div>

          <div className="flex-1 w-full space-y-4 min-w-0">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-cyber-muted mb-1.5">
                Defanged URL{defangedUrls.length > 1 ? 's' : ''} (Non-clickable)
              </p>
              {defangedUrls.length > 0 ? (
                <ul className="space-y-2">
                  {defangedUrls.map((safeUrl, idx) => {
                    const isCopied =
                      copyStatus?.idx === idx && copyStatus?.state === 'copied';
                    const isCopyErr =
                      copyStatus?.idx === idx && copyStatus?.state === 'error';

                    return (
                      <li
                        key={`${safeUrl}-${idx}`}
                        className="flex flex-col sm:flex-row sm:items-center gap-2"
                      >
                        <code className="flex-1 block w-full rounded-lg border border-cyber-border bg-cyber-surface px-3 py-2 font-mono text-xs text-cyber-accent break-all select-all">
                          {safeUrl}
                        </code>
                        <Button
                          variant="outline"
                          size="sm"
                          aria-label={`Copy defanged URL ${safeUrl}`}
                          leftIcon={
                            isCopied ? (
                              <Check className="h-3.5 w-3.5 text-cyber-safe" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )
                          }
                          onClick={() => handleCopyDefanged(safeUrl, idx)}
                        >
                          {isCopied
                            ? 'Copied'
                            : isCopyErr
                              ? copyStatus.text
                              : 'Copy Defanged'}
                        </Button>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="text-xs text-cyber-muted">No URLs recorded.</p>
              )}
            </div>

            {scan.parsedUrl && (
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-cyber-muted mb-1.5">
                  Parsed URL Structure
                </p>
                <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-xs">
                  <div className="rounded-lg border border-cyber-border bg-cyber-surface px-3 py-2">
                    <dt className="text-cyber-muted">Protocol</dt>
                    <dd className="mt-0.5 font-mono text-cyber-text">
                      {scan.parsedUrl.protocol || '—'}
                    </dd>
                  </div>
                  <div className="rounded-lg border border-cyber-border bg-cyber-surface px-3 py-2">
                    <dt className="text-cyber-muted">Hostname</dt>
                    <dd className="mt-0.5 font-mono text-cyber-text break-all">
                      {scan.parsedUrl.hostname || '—'}
                    </dd>
                  </div>
                  <div className="rounded-lg border border-cyber-border bg-cyber-surface px-3 py-2">
                    <dt className="text-cyber-muted">Path</dt>
                    <dd className="mt-0.5 font-mono text-cyber-text break-all">
                      {scan.parsedUrl.pathname || '/'}
                    </dd>
                  </div>
                  <div className="rounded-lg border border-cyber-border bg-cyber-surface px-3 py-2">
                    <dt className="text-cyber-muted">Host Type</dt>
                    <dd className="mt-0.5 font-medium text-cyber-text">
                      {getHostTypeLabel(scan.parsedUrl)}
                    </dd>
                  </div>
                </dl>
              </div>
            )}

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

        {urlAnalyses.length > 0 && (
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <p className="text-xs font-medium uppercase tracking-wider text-cyber-muted">
                Extracted URL Analyses ({urlAnalyses.length}
                {typeof scan.totalUrlsDetected === 'number' &&
                scan.totalUrlsDetected > urlAnalyses.length
                  ? ` of ${scan.totalUrlsDetected} detected`
                  : ''}
                )
              </p>
              <span className="text-[11px] text-cyber-muted">
                Individual URL results do not determine the overall email verdict
              </span>
            </div>
            <ul className="space-y-2">
              {urlAnalyses.map((item, idx) => (
                <li
                  key={`${item.defangedUrl}-${idx}`}
                  className="rounded-lg border border-cyber-border bg-cyber-surface/80 p-3 text-xs space-y-1.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <code className="font-mono text-cyber-accent break-all">
                      {defangUrl(item.defangedUrl) || item.defangedUrl}
                    </code>
                    {item.mlAvailable && item.mlPrediction?.predictedLabel ? (
                      <Badge verdict={item.mlPrediction.predictedLabel} size="sm" />
                    ) : (
                      <Badge variant="neutral" size="sm">
                        ML Unavailable
                      </Badge>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}

        {attachments.length > 0 && (
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-cyber-muted mb-2">
              Attachment Metadata (Not Executed or Extracted)
            </p>
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {attachments.map((att, idx) => (
                <li
                  key={`${att.filename}-${idx}`}
                  className="flex items-center gap-2.5 rounded-lg border border-cyber-border bg-cyber-surface px-3 py-2 text-xs"
                >
                  <Paperclip className="h-3.5 w-3.5 text-cyber-muted shrink-0" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="font-mono text-cyber-text truncate">{att.filename}</p>
                    <p className="text-[11px] text-cyber-muted">
                      {att.mimeType}
                      {typeof att.sizeBytes === 'number' ? ` · ${att.sizeBytes} B` : ''}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}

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

        {(canExplain || onAskAssistant) && (
          <div className="border-t border-cyber-border pt-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-cyber-accent" aria-hidden="true" />
                <span className="text-xs font-semibold uppercase tracking-wider text-cyber-text">
                  AI Threat Explanation
                </span>
                <Badge variant="accent" size="sm">
                  Explanation Only
                </Badge>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {canExplain && (
                  <Button
                    variant="secondary"
                    size="sm"
                    loading={aiState.loading}
                    leftIcon={<Sparkles className="h-3.5 w-3.5" />}
                    onClick={handleExplainScan}
                  >
                    {aiState.data ? 'Refresh Explanation' : 'Explain Scan'}
                  </Button>
                )}
                {onAskAssistant && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => onAskAssistant(scan)}
                  >
                    Ask AI Assistant
                  </Button>
                )}
              </div>
            </div>

            {aiState.error && (
              <div
                role="alert"
                className="rounded-lg border border-cyber-danger/40 bg-cyber-danger/10 px-3.5 py-2.5 text-xs text-cyber-danger"
              >
                {aiState.error}
              </div>
            )}

            {aiState.data && (
              <div className="rounded-xl border border-cyber-accent/30 bg-cyber-surface/80 p-4 space-y-3 text-xs">
                <p className="text-cyber-text leading-relaxed">
                  {aiState.data.summary}
                </p>

                {Array.isArray(aiState.data.keyFactors) &&
                  aiState.data.keyFactors.length > 0 && (
                    <div>
                      <p className="font-semibold text-cyber-muted uppercase tracking-wider text-[11px] mb-1">
                        Key Factors
                      </p>
                      <ul className="list-disc list-inside space-y-1 text-cyber-text/90">
                        {aiState.data.keyFactors.map((factor, i) => (
                          <li key={i}>{factor}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                {aiState.data.authPostureNote && (
                  <p className="text-cyber-muted">
                    <span className="font-semibold text-cyber-text">Auth Note: </span>
                    {aiState.data.authPostureNote}
                  </p>
                )}

                {Array.isArray(aiState.data.recommendations) &&
                  aiState.data.recommendations.length > 0 && (
                    <div>
                      <p className="font-semibold text-cyber-muted uppercase tracking-wider text-[11px] mb-1">
                        Recommendations
                      </p>
                      <ul className="list-disc list-inside space-y-1 text-cyber-text/90">
                        {aiState.data.recommendations.map((rec, i) => (
                          <li key={i}>{rec}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                <p className="text-[11px] text-cyber-muted pt-1 border-t border-cyber-border/60">
                  AI-generated interpretation — deterministic scan verdict and indicators remain unchanged.
                </p>
              </div>
            )}
          </div>
        )}
      </div>
    </Card>
  );
}
