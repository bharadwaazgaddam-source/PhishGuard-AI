import { useState } from 'react';
import { Link2, RotateCcw, ScanSearch } from 'lucide-react';
import * as scanApi from '../api/scanApi';
import { Badge, Button, Card, Input } from '../components/common';
import WorkspaceLayout from '../components/layout/WorkspaceLayout';
import ScanResultCard from '../components/scan/ScanResultCard';
import { useAuth } from '../context/AuthContext';
import { useDemoSession } from '../context/DemoSessionContext';
import { simulateUrlScan } from '../utils/simulatedScanner';
import { refangUrl } from '../utils/urlFormatter';

const SAMPLE_URLS = [
  {
    label: 'High-risk lure sample',
    value: 'hxxps://login-payroll-verify[.]example/session',
  },
  {
    label: 'Raw IP HTTP sample',
    value: 'http://192.0.2.42/verify?account=demo',
  },
  {
    label: 'Low-signal internal sample',
    value: 'hxxps://intranet[.]example/digest',
  },
];

export default function ScannerPage() {
  const { isDemoSession } = useAuth();
  const { addSimulatedScan } = useDemoSession();

  const [urlInput, setUrlInput] = useState('');
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [latestScan, setLatestScan] = useState(null);

  const handleScan = async (event) => {
    event.preventDefault();
    setError(null);

    if (isDemoSession) {
      const result = simulateUrlScan(urlInput);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      addSimulatedScan(result.scan);
      setLatestScan(result.scan);
      return;
    }

    const cleaned = refangUrl(urlInput);
    if (!cleaned) {
      setError('Enter a URL string to inspect.');
      return;
    }

    setLoading(true);
    try {
      const response = await scanApi.scanUrl({ url: cleaned });
      const scanRecord = response?.scan || response?.data || response;
      if (!scanRecord || typeof scanRecord !== 'object') {
        setError('Backend scan endpoint returned an unexpected response.');
        return;
      }
      setLatestScan(scanRecord);
    } catch (err) {
      setError(
        err?.message ||
          'Backend URL scan service is currently unavailable.',
      );
    } finally {
      setLoading(false);
    }
  };

  const handleReset = () => {
    setUrlInput('');
    setError(null);
    setLatestScan(null);
  };

  return (
    <WorkspaceLayout
      title="URL Scanner"
      chatScanContext={latestScan}
      subtitle={
        isDemoSession
          ? 'Passive structural preview (zero-execution, simulated scoring)'
          : 'Passive URL inspection via /api/v1/scans/url'
      }
    >
      <Card
        title="Inspect URL Structure"
        subtitle="Submitted URLs are parsed passively and never fetched, crawled, or executed."
        action={isDemoSession ? <Badge variant="warn">Simulated</Badge> : null}
      >
        <form onSubmit={handleScan} noValidate className="space-y-4">
          <Input
            label="Target URL"
            name="url"
            type="text"
            placeholder="hxxps://example[.]com/login or https://example.com"
            value={urlInput}
            onChange={(e) => {
              setUrlInput(e.target.value);
              if (error) setError(null);
            }}
            error={error}
            helperText="Supports standard or defanged (hxxps://, [.]) URLs. URLs are never opened or fetched."
            leftIcon={<Link2 className="h-4 w-4" />}
            required
          />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-cyber-muted">Samples:</span>
              {SAMPLE_URLS.map((sample) => (
                <button
                  key={sample.label}
                  type="button"
                  onClick={() => {
                    setUrlInput(sample.value);
                    setError(null);
                  }}
                  className="rounded-md border border-cyber-border bg-cyber-surface px-2.5 py-1 text-xs text-cyber-muted hover:text-cyber-text hover:border-cyber-accent/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyber-accent"
                >
                  {sample.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              {(urlInput || latestScan || error) && (
                <Button
                  type="button"
                  variant="ghost"
                  leftIcon={<RotateCcw className="h-4 w-4" />}
                  onClick={handleReset}
                >
                  Clear
                </Button>
              )}
              <Button
                type="submit"
                loading={loading}
                leftIcon={<ScanSearch className="h-4 w-4" />}
              >
                {isDemoSession ? 'Run Simulated Check' : 'Scan URL'}
              </Button>
            </div>
          </div>
        </form>
      </Card>

      {latestScan && <ScanResultCard scan={latestScan} />}
    </WorkspaceLayout>
  );
}
