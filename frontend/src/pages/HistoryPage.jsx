import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, X } from 'lucide-react';
import * as scanApi from '../api/scanApi';
import { Badge, Button, Card, EmptyState, Input, Modal } from '../components/common';
import WorkspaceLayout from '../components/layout/WorkspaceLayout';
import ScanHistoryList from '../components/scan/ScanHistoryList';
import ScanResultCard from '../components/scan/ScanResultCard';
import { useAuth } from '../context/AuthContext';
import { useDemoSession } from '../context/DemoSessionContext';
import { normalizeVerdict, VERDICTS } from '../utils/verdictHelpers';

const VERDICT_FILTERS = [
  { key: 'ALL', label: 'All' },
  { key: VERDICTS.PHISHING, label: 'Phishing' },
  { key: VERDICTS.SUSPICIOUS, label: 'Suspicious' },
  { key: VERDICTS.SAFE, label: 'Safe' },
];

export default function HistoryPage() {
  const navigate = useNavigate();
  const { isDemoSession } = useAuth();
  const { demoScans } = useDemoSession();

  const [searchQuery, setSearchQuery] = useState('');
  const [verdictFilter, setVerdictFilter] = useState('ALL');
  const [selectedScan, setSelectedScan] = useState(null);

  const [backendState, setBackendState] = useState({
    loading: false,
    scans: [],
    error: null,
  });

  useEffect(() => {
    if (isDemoSession) return undefined;

    let cancelled = false;
    setBackendState((prev) => ({ ...prev, loading: true, error: null }));

    scanApi
      .getScans({
        search: searchQuery.trim() || undefined,
        verdict: verdictFilter !== 'ALL' ? verdictFilter : undefined,
      })
      .then((res) => {
        if (cancelled) return;
        const scans = res?.scans || res?.data || res || [];
        setBackendState({
          loading: false,
          scans: Array.isArray(scans) ? scans : [],
          error: null,
        });
      })
      .catch((err) => {
        if (cancelled) return;
        setBackendState({
          loading: false,
          scans: [],
          error:
            err?.message || 'Unable to retrieve scan history from backend.',
        });
      });

    return () => {
      cancelled = true;
    };
  }, [isDemoSession, searchQuery, verdictFilter]);

  const filteredDemoScans = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return demoScans.filter((scan) => {
      if (
        verdictFilter !== 'ALL' &&
        normalizeVerdict(scan.verdict) !== verdictFilter
      ) {
        return false;
      }
      if (!q) return true;
      const haystack = [
        scan.subject,
        scan.sender,
        ...(Array.isArray(scan.urls) ? scan.urls : []),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [demoScans, searchQuery, verdictFilter]);

  const scans = isDemoSession ? filteredDemoScans : backendState.scans;

  return (
    <WorkspaceLayout
      title="Scan History"
      chatScanContext={selectedScan}
      subtitle={
        isDemoSession
          ? 'In-session simulated scans (not permanently saved)'
          : 'Persisted scan history from /api/v1/scans'
      }
      topbarRight={
        isDemoSession ? <Badge variant="warn">Simulated Demo</Badge> : null
      }
    >
      <Card
        title="Recorded Scans"
        subtitle={
          isDemoSession
            ? 'Showing simulated samples and any checks run during this session.'
            : 'Filter and inspect historical scan records.'
        }
        action={
          <Button size="sm" onClick={() => navigate('/scanner')}>
            New URL Check
          </Button>
        }
      >
        <div className="space-y-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="w-full md:max-w-sm">
              <Input
                aria-label="Search scan history"
                placeholder="Search subject, sender, or URL..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                leftIcon={<Search className="h-4 w-4" />}
                rightElement={
                  searchQuery ? (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label="Clear search"
                      className="rounded p-1 text-cyber-muted hover:text-cyber-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyber-accent"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  ) : null
                }
              />
            </div>

            <div
              role="group"
              aria-label="Filter by verdict"
              className="flex flex-wrap items-center gap-1.5"
            >
              {VERDICT_FILTERS.map((filter) => {
                const active = verdictFilter === filter.key;
                return (
                  <button
                    key={filter.key}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setVerdictFilter(filter.key)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyber-accent ${
                      active
                        ? 'bg-cyber-accent/15 text-cyber-accent border-cyber-accent/40'
                        : 'bg-cyber-surface text-cyber-muted border-cyber-border hover:text-cyber-text'
                    }`}
                  >
                    {filter.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="text-xs text-cyber-muted" aria-live="polite">
            {isDemoSession
              ? `Showing ${scans.length} of ${demoScans.length} simulated scan${demoScans.length === 1 ? '' : 's'}`
              : !backendState.loading && !backendState.error
                ? `Showing ${scans.length} scan${scans.length === 1 ? '' : 's'}`
                : null}
          </div>

          {!isDemoSession && backendState.error ? (
            <EmptyState
              title="Scan history unavailable"
              description={backendState.error}
            />
          ) : (
            <ScanHistoryList
              scans={scans}
              loading={!isDemoSession && backendState.loading}
              onSelectScan={setSelectedScan}
              emptyTitle="No matching scans"
              emptyDescription="Try clearing your search or verdict filter, or run a new URL check."
              emptyAction={
                (searchQuery || verdictFilter !== 'ALL') && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setSearchQuery('');
                      setVerdictFilter('ALL');
                    }}
                  >
                    Reset Filters
                  </Button>
                )
              }
            />
          )}
        </div>
      </Card>

      <Modal
        isOpen={Boolean(selectedScan)}
        onClose={() => setSelectedScan(null)}
        title="Scan Details"
        size="lg"
      >
        <ScanResultCard scan={selectedScan} />
      </Modal>
    </WorkspaceLayout>
  );
}
