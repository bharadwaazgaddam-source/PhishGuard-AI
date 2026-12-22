import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  Gauge,
  ScanSearch,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import * as analyticsApi from '../api/analyticsApi';
import * as scanApi from '../api/scanApi';
import TrendChartCard from '../components/analytics/TrendChartCard';
import { Badge, Button, Card, EmptyState, Modal, StatCard } from '../components/common';
import WorkspaceLayout from '../components/layout/WorkspaceLayout';
import ScanHistoryList from '../components/scan/ScanHistoryList';
import ScanResultCard from '../components/scan/ScanResultCard';
import { useAuth } from '../context/AuthContext';
import { useDemoSession } from '../context/DemoSessionContext';
import { SIMULATED_TREND_SERIES } from '../utils/demoData';

export default function DashboardPage() {
  const navigate = useNavigate();
  const { isDemoSession } = useAuth();
  const { demoScans, demoSummary } = useDemoSession();

  const [backendState, setBackendState] = useState({
    loading: false,
    summary: null,
    trends: [],
    scans: [],
    summaryError: null,
    trendsError: null,
    scansError: null,
  });

  const [selectedScan, setSelectedScan] = useState(null);

  useEffect(() => {
    if (isDemoSession) return undefined;

    let cancelled = false;
    setBackendState((prev) => ({
      ...prev,
      loading: true,
      summaryError: null,
      trendsError: null,
      scansError: null,
    }));

    Promise.allSettled([
      analyticsApi.getSummary(),
      analyticsApi.getTrends(),
      scanApi.getScans({ limit: 5 }),
    ]).then(([summaryRes, trendsRes, scansRes]) => {
      if (cancelled) return;

      const summaryData =
        summaryRes.status === 'fulfilled'
          ? summaryRes.value?.summary || summaryRes.value?.data || summaryRes.value
          : null;
      const trendsData =
        trendsRes.status === 'fulfilled'
          ? trendsRes.value?.trends || trendsRes.value?.data || trendsRes.value || []
          : [];
      const scansData =
        scansRes.status === 'fulfilled'
          ? scansRes.value?.scans || scansRes.value?.data || scansRes.value || []
          : [];

      setBackendState({
        loading: false,
        summary: summaryData,
        trends: Array.isArray(trendsData) ? trendsData : [],
        scans: Array.isArray(scansData) ? scansData : [],
        summaryError:
          summaryRes.status === 'rejected'
            ? summaryRes.reason?.message || 'Summary analytics unavailable.'
            : null,
        trendsError:
          trendsRes.status === 'rejected'
            ? trendsRes.reason?.message || 'Trend analytics unavailable.'
            : null,
        scansError:
          scansRes.status === 'rejected'
            ? scansRes.reason?.message || 'Recent scans unavailable.'
            : null,
      });
    });

    return () => {
      cancelled = true;
    };
  }, [isDemoSession]);

  const summary = isDemoSession ? demoSummary : backendState.summary;
  const trends = isDemoSession ? SIMULATED_TREND_SERIES : backendState.trends;
  const recentScans = isDemoSession
    ? demoScans.slice(0, 5)
    : backendState.scans.slice(0, 5);
  const loading = !isDemoSession && backendState.loading;

  return (
    <WorkspaceLayout
      title="Threat Overview"
      chatScanContext={selectedScan}
      subtitle={
        isDemoSession
          ? 'Simulated Phase 1 analyst telemetry'
          : 'Live workspace metrics via /api/v1'
      }
      topbarRight={
        <div className="flex items-center gap-2">
          {isDemoSession && <Badge variant="warn">Simulated Demo</Badge>}
          <Button
            size="sm"
            leftIcon={<ScanSearch className="h-4 w-4" />}
            onClick={() => navigate('/scanner')}
          >
            Scan URL
          </Button>
        </div>
      }
    >
      {/* KPI Cards */}
      {!isDemoSession && backendState.summaryError ? (
        <Card title="Analytics Summary Unavailable">
          <EmptyState
            icon={<AlertTriangle className="h-6 w-6 text-cyber-warn" />}
            title="Unable to load backend summary"
            description={backendState.summaryError}
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <StatCard
            label={isDemoSession ? 'Simulated Total Scans' : 'Total Scans'}
            value={summary?.totalScans ?? 'N/A'}
            tone="accent"
            loading={loading}
            icon={<Activity className="h-5 w-5" />}
          />
          <StatCard
            label={isDemoSession ? 'Simulated Phishing' : 'Phishing Detected'}
            value={summary?.phishingCount ?? 'N/A'}
            tone="danger"
            loading={loading}
            icon={<ShieldAlert className="h-5 w-5" />}
          />
          <StatCard
            label={isDemoSession ? 'Simulated Suspicious' : 'Suspicious Flagged'}
            value={summary?.suspiciousCount ?? 'N/A'}
            tone="warn"
            loading={loading}
            icon={<AlertTriangle className="h-5 w-5" />}
          />
          <StatCard
            label={isDemoSession ? 'Simulated Avg Risk' : 'Average Risk Score'}
            value={
              typeof summary?.avgRiskScore === 'number'
                ? `${summary.avgRiskScore}%`
                : 'N/A'
            }
            tone="safe"
            loading={loading}
            icon={
              isDemoSession ? (
                <Gauge className="h-5 w-5" />
              ) : (
                <ShieldCheck className="h-5 w-5" />
              )
            }
          />
        </div>
      )}

      {/* Trend Visualization */}
      <TrendChartCard
        data={trends}
        isSimulated={isDemoSession}
        loading={loading}
        error={!isDemoSession ? backendState.trendsError : null}
      />

      {/* Recent Scans */}
      <Card
        title="Recent Scans"
        subtitle={
          isDemoSession
            ? 'Simulated in-session history (not permanently saved)'
            : 'Latest submissions from the backend gateway'
        }
        action={
          <div className="flex items-center gap-2">
            {isDemoSession && <Badge variant="warn">Simulated</Badge>}
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigate('/history')}
            >
              View All
            </Button>
          </div>
        }
      >
        {!isDemoSession && backendState.scansError ? (
          <EmptyState
            title="Recent scan history unavailable"
            description={backendState.scansError}
          />
        ) : (
          <ScanHistoryList
            scans={recentScans}
            loading={loading}
            onSelectScan={setSelectedScan}
            emptyAction={
              <Button size="sm" onClick={() => navigate('/scanner')}>
                Inspect a URL
              </Button>
            }
          />
        )}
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
