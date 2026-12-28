import { useState } from 'react';
import { FileUp, Link2, Mail, RotateCcw, ScanSearch } from 'lucide-react';
import * as scanApi from '../api/scanApi';
import { Badge, Button, Card, DemoNoticeBanner, Input } from '../components/common';
import WorkspaceLayout from '../components/layout/WorkspaceLayout';
import ScanResultCard from '../components/scan/ScanResultCard';
import { useAuth } from '../context/AuthContext';
import { useDemoSession } from '../context/DemoSessionContext';
import { simulateUrlScan } from '../utils/simulatedScanner';
import { refangUrl } from '../utils/urlFormatter';

const MAX_EML_BYTES = 5 * 1024 * 1024;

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

const SCAN_MODES = [
  { id: 'url', label: 'URL', icon: Link2 },
  { id: 'text', label: 'Email Text', icon: Mail },
  { id: 'eml', label: '.eml File', icon: FileUp },
];

export default function ScannerPage() {
  const { isDemoSession } = useAuth();
  const { addSimulatedScan } = useDemoSession();

  const [mode, setMode] = useState('url');
  const [urlInput, setUrlInput] = useState('');
  const [textSubject, setTextSubject] = useState('');
  const [textSender, setTextSender] = useState('');
  const [textHeaders, setTextHeaders] = useState('');
  const [textBody, setTextBody] = useState('');
  const [emlFile, setEmlFile] = useState(null);

  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [latestScan, setLatestScan] = useState(null);

  const handleModeChange = (nextMode) => {
    setMode(nextMode);
    setError(null);
  };

  const handleUrlScan = async (event) => {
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
        err?.message || 'Backend URL scan service is currently unavailable.',
      );
    } finally {
      setLoading(false);
    }
  };

  const handleTextScan = async (event) => {
    event.preventDefault();
    setError(null);

    if (isDemoSession) {
      setError(
        'Email text inspection requires an authenticated backend session (not simulated Demo Mode).',
      );
      return;
    }

    if (!textBody.trim()) {
      setError('Email body text is required.');
      return;
    }

    setLoading(true);
    try {
      const response = await scanApi.scanText({
        subject: textSubject.trim() || undefined,
        sender: textSender.trim() || undefined,
        rawHeaders: textHeaders.trim() || undefined,
        body: textBody,
      });
      const scanRecord = response?.scan || response?.data || response;
      if (!scanRecord || typeof scanRecord !== 'object') {
        setError('Backend text scan endpoint returned an unexpected response.');
        return;
      }
      setLatestScan(scanRecord);
    } catch (err) {
      setError(
        err?.message || 'Backend email text scan service is currently unavailable.',
      );
    } finally {
      setLoading(false);
    }
  };

  const handleEmlFileChange = (event) => {
    setError(null);
    const selected = event.target.files?.[0] || null;
    if (!selected) {
      setEmlFile(null);
      return;
    }

    const lowerName = String(selected.name || '').trim().toLowerCase();
    if (!lowerName.endsWith('.eml')) {
      setEmlFile(null);
      setError('Only .eml email files are supported.');
      return;
    }

    if (selected.size > MAX_EML_BYTES) {
      setEmlFile(null);
      setError('Selected .eml file exceeds the 5 MiB maximum allowed size.');
      return;
    }

    setEmlFile(selected);
  };

  const handleEmlScan = async (event) => {
    event.preventDefault();
    setError(null);

    if (isDemoSession) {
      setError(
        '.eml file inspection requires an authenticated backend session (not simulated Demo Mode).',
      );
      return;
    }

    if (!emlFile) {
      setError('Select a valid .eml file (max 5 MiB) to inspect.');
      return;
    }

    setLoading(true);
    try {
      const response = await scanApi.scanEmlFile(emlFile);
      const scanRecord = response?.scan || response?.data || response;
      if (!scanRecord || typeof scanRecord !== 'object') {
        setError('Backend .eml scan endpoint returned an unexpected response.');
        return;
      }
      setLatestScan(scanRecord);
    } catch (err) {
      setError(
        err?.message || 'Backend .eml scan service is currently unavailable.',
      );
    } finally {
      setLoading(false);
    }
  };

  const handleReset = () => {
    setUrlInput('');
    setTextSubject('');
    setTextSender('');
    setTextHeaders('');
    setTextBody('');
    setEmlFile(null);
    setError(null);
    setLatestScan(null);
  };

  return (
    <WorkspaceLayout
      title="Threat Scanner"
      chatScanContext={latestScan}
      subtitle={
        isDemoSession
          ? 'Passive URL structural preview (zero-execution, simulated scoring)'
          : 'Passive URL, email text, and .eml inspection via /api/v1/scans'
      }
    >
      <Card
        title="Inspect Target"
        subtitle="Submitted URLs and emails are parsed passively and never fetched, crawled, or executed."
        action={isDemoSession ? <Badge variant="warn">Simulated</Badge> : null}
      >
        <div className="space-y-5">
          <div
            role="tablist"
            aria-label="Scan input mode"
            className="inline-flex flex-wrap gap-1.5 rounded-lg border border-cyber-border bg-cyber-surface p-1"
          >
            {SCAN_MODES.map((item) => {
              const Icon = item.icon;
              const active = mode === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => handleModeChange(item.id)}
                  className={`inline-flex items-center gap-2 rounded-md px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyber-accent ${
                    active
                      ? 'bg-cyber-accent/15 text-cyber-accent border border-cyber-accent/30'
                      : 'text-cyber-muted hover:text-cyber-text border border-transparent'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          {mode === 'url' && (
            <form onSubmit={handleUrlScan} noValidate className="space-y-4">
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
          )}

          {mode === 'text' && (
            <form onSubmit={handleTextScan} noValidate className="space-y-4">
              {isDemoSession && (
                <DemoNoticeBanner
                  title="Backend Required"
                  message="Email text analysis runs on the Express + FastAPI backend and is unavailable in simulated Demo Mode."
                />
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input
                  label="Subject (optional)"
                  name="subject"
                  placeholder="Urgent: Account Verification"
                  value={textSubject}
                  onChange={(e) => setTextSubject(e.target.value)}
                />
                <Input
                  label="Sender (optional)"
                  name="sender"
                  placeholder="notice@corp.example"
                  value={textSender}
                  onChange={(e) => setTextSender(e.target.value)}
                />
              </div>

              <div>
                <label
                  htmlFor="email-body-input"
                  className="block text-sm font-medium text-cyber-text mb-1.5"
                >
                  Email Body <span className="text-cyber-danger">*</span>
                </label>
                <textarea
                  id="email-body-input"
                  rows={5}
                  placeholder="Paste suspicious email body text here..."
                  value={textBody}
                  onChange={(e) => {
                    setTextBody(e.target.value);
                    if (error) setError(null);
                  }}
                  className="w-full rounded-lg bg-cyber-surface border border-cyber-border px-3.5 py-2.5 text-sm text-cyber-text placeholder:text-cyber-muted focus:outline-none focus:border-cyber-accent focus:ring-2 focus:ring-cyber-accent/30"
                />
              </div>

              <div>
                <label
                  htmlFor="email-headers-input"
                  className="block text-sm font-medium text-cyber-text mb-1.5"
                >
                  Raw Headers (optional, e.g. Authentication-Results)
                </label>
                <textarea
                  id="email-headers-input"
                  rows={3}
                  placeholder="Authentication-Results: mx.example; spf=pass; dkim=fail; dmarc=unavailable"
                  value={textHeaders}
                  onChange={(e) => setTextHeaders(e.target.value)}
                  className="w-full rounded-lg bg-cyber-surface border border-cyber-border px-3.5 py-2.5 font-mono text-xs text-cyber-text placeholder:text-cyber-muted focus:outline-none focus:border-cyber-accent focus:ring-2 focus:ring-cyber-accent/30"
                />
              </div>

              {error && (
                <p role="alert" className="text-xs text-cyber-danger">
                  {error}
                </p>
              )}

              <div className="flex justify-end gap-2">
                {(textBody || textSubject || textSender || textHeaders || latestScan) && (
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
                  leftIcon={<Mail className="h-4 w-4" />}
                >
                  Scan Email Text
                </Button>
              </div>
            </form>
          )}

          {mode === 'eml' && (
            <form onSubmit={handleEmlScan} noValidate className="space-y-4">
              {isDemoSession && (
                <DemoNoticeBanner
                  title="Backend Required"
                  message=".eml file inspection runs strictly in memory on the backend and is unavailable in simulated Demo Mode."
                />
              )}

              <div>
                <label
                  htmlFor="eml-file-input"
                  className="block text-sm font-medium text-cyber-text mb-1.5"
                >
                  Upload .eml File (max 5 MiB)
                </label>
                <input
                  id="eml-file-input"
                  type="file"
                  accept=".eml,message/rfc822"
                  onChange={handleEmlFileChange}
                  className="block w-full text-xs text-cyber-muted file:mr-4 file:rounded-lg file:border file:border-cyber-border file:bg-cyber-surface file:px-3.5 file:py-2 file:text-xs file:font-medium file:text-cyber-text hover:file:border-cyber-accent/50"
                />
                <p className="mt-1.5 text-xs text-cyber-muted">
                  Attachments are never opened, extracted, or executed.
                </p>
                {emlFile && (
                  <p className="mt-1 text-xs font-mono text-cyber-accent">
                    Selected: {emlFile.name} ({emlFile.size} bytes)
                  </p>
                )}
              </div>

              {error && (
                <p role="alert" className="text-xs text-cyber-danger">
                  {error}
                </p>
              )}

              <div className="flex justify-end gap-2">
                {(emlFile || latestScan || error) && (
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
                  leftIcon={<FileUp className="h-4 w-4" />}
                >
                  Scan .eml File
                </Button>
              </div>
            </form>
          )}
        </div>
      </Card>

      {latestScan && <ScanResultCard scan={latestScan} />}
    </WorkspaceLayout>
  );
}
