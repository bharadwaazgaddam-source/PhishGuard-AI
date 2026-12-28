import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import * as analyticsApi from '../api/analyticsApi';
import * as authApi from '../api/authApi';
import * as scanApi from '../api/scanApi';
import { AppRoutes } from '../App';
import { AuthProvider, isDemoModeEnabled } from '../context/AuthContext';
import { DemoSessionProvider } from '../context/DemoSessionContext';

vi.mock('recharts', () => ({
  ResponsiveContainer: ({ children }) => (
    <div data-testid="recharts-responsive-container">{children}</div>
  ),
  AreaChart: ({ children }) => <div data-testid="recharts-area-chart">{children}</div>,
  Area: () => null,
  CartesianGrid: () => null,
  Tooltip: () => null,
  XAxis: () => null,
  YAxis: () => null,
}));

beforeAll(() => {
  if (!globalThis.ResizeObserver) {
    globalThis.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
});

const BACKEND_USER = {
  id: 'u-1',
  name: 'Backend Analyst',
  email: 'analyst@corp.example',
  role: 'analyst',
  isDemoSession: false,
};

function renderWithProviders(
  initialEntries = ['/dashboard'],
  { initialUser = undefined, demoModeEnabled = undefined } = {},
) {
  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <AuthProvider
        initialUser={initialUser}
        demoModeEnabled={demoModeEnabled}
      >
        <DemoSessionProvider>
          <AppRoutes />
        </DemoSessionProvider>
      </AuthProvider>
    </MemoryRouter>,
  );
}

describe('M12.1 Frontend-Backend Integration & Demo Gate', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    window.sessionStorage.clear();
  });

  it('hydrates valid backend session from /auth/me without premature redirect', async () => {
    vi.spyOn(authApi, 'getCurrentUser').mockResolvedValue({ user: BACKEND_USER });
    vi.spyOn(analyticsApi, 'getSummary').mockResolvedValue({
      summary: { totalScans: 3, phishingCount: 1, suspiciousCount: 0, safeCount: 2, avgRiskScore: 30 },
    });
    vi.spyOn(analyticsApi, 'getTrends').mockResolvedValue({ trends: [] });
    vi.spyOn(scanApi, 'getScans').mockResolvedValue({ scans: [] });
    vi.spyOn(analyticsApi, 'getModelMetrics').mockResolvedValue({
      serviceStatus: 'ok',
      modelAvailable: true,
      modelVersion: 'tfidf-logreg-char-v1',
      modelMetadata: {
        model_type: 'TfidfVectorizer + LogisticRegression',
        sample_count: 20,
        evaluation: { accuracy: 0.95, precision: 0.9, recall: 1.0, f1_score: 0.94 },
      },
    });

    renderWithProviders(['/dashboard']);

    expect(screen.getByText('Verifying session...')).toBeInTheDocument();
    expect(
      await screen.findByRole('heading', { name: 'Threat Overview' }, { timeout: 5000 }),
    ).toBeInTheDocument();
    expect(await screen.findByText('tfidf-logreg-char-v1')).toBeInTheDocument();
    expect(screen.getByText('95%')).toBeInTheDocument();
    expect(screen.queryByText(/Simulated Demo Mode/i)).not.toBeInTheDocument();
  });

  it('handles 401 and network failure on /auth/me without silent demo fallback', async () => {
    vi.spyOn(authApi, 'getCurrentUser').mockRejectedValueOnce({
      status: 401,
      message: 'Authentication required.',
    });

    renderWithProviders(['/dashboard']);
    expect(
      await screen.findByRole('heading', { name: 'Sign in to PhishGuard AI' }, { timeout: 5000 }),
    ).toBeInTheDocument();

    vi.spyOn(authApi, 'getCurrentUser').mockRejectedValueOnce(new Error('Network error'));
    renderWithProviders(['/scanner']);
    expect(
      await screen.findAllByRole('heading', { name: 'Sign in to PhishGuard AI' }, { timeout: 5000 }),
    ).not.toHaveLength(0);
  });

  it('supports URL, Email Text, and .eml scanning with validation and attachment metadata', async () => {
    vi.spyOn(scanApi, 'scanText').mockResolvedValue({
      scan: {
        id: 'scan-text-1',
        isSimulated: false,
        sourceType: 'text',
        subject: 'Text Scan',
        verdict: 'UNKNOWN',
        riskScore: null,
        confidence: null,
        urls: ['hxxps://portal[.]example/login'],
        urlAnalyses: [
          {
            defangedUrl: 'hxxps://portal[.]example/login',
            mlAvailable: false,
            mlPrediction: null,
          },
        ],
        authPosture: { spf: 'unavailable', dkim: 'unavailable', dmarc: 'unavailable' },
        indicators: [],
      },
    });

    vi.spyOn(scanApi, 'scanEmlFile').mockResolvedValue({
      scan: {
        id: 'scan-eml-1',
        isSimulated: false,
        sourceType: 'eml',
        subject: 'Payroll Notice',
        verdict: 'UNKNOWN',
        riskScore: null,
        confidence: null,
        urls: ['hxxps://payroll[.]example/verify'],
        urlAnalyses: [
          {
            defangedUrl: 'hxxps://payroll[.]example/verify',
            mlAvailable: true,
            mlPrediction: { predictedLabel: 'phishing', confidence: 0.9 },
          },
        ],
        attachments: [
          { filename: 'invoice.pdf', mimeType: 'application/pdf', sizeBytes: 1024 },
        ],
        authPosture: { spf: 'pass', dkim: 'fail', dmarc: 'unavailable' },
        indicators: [],
      },
    });

    renderWithProviders(['/scanner'], { initialUser: BACKEND_USER });

    // 1. Email Text tab
    fireEvent.click(await screen.findByRole('tab', { name: 'Email Text' }));
    fireEvent.change(screen.getByLabelText(/Email Body/i), {
      target: { value: 'Check https://portal.example/login' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Scan Email Text' }));

    expect(
      await screen.findByText(/Individual URL results do not determine the overall email verdict/i),
    ).toBeInTheDocument();
    expect(
      screen.getAllByText('hxxps://portal[.]example/login').length,
    ).toBeGreaterThanOrEqual(1);

    // 2. .eml File tab: reject invalid file type and >5 MiB file
    fireEvent.click(screen.getByRole('tab', { name: '.eml File' }));
    const fileInput = screen.getByLabelText(/Upload .eml File/i);

    const badFile = new File(['hello'], 'malware.exe', { type: 'application/x-msdownload' });
    fireEvent.change(fileInput, { target: { files: [badFile] } });
    expect(screen.getByRole('alert')).toHaveTextContent('Only .eml email files are supported.');

    const hugeFile = new File(['x'], 'huge.eml', { type: 'message/rfc822' });
    Object.defineProperty(hugeFile, 'size', { value: 5 * 1024 * 1024 + 1 });
    fireEvent.change(fileInput, { target: { files: [hugeFile] } });
    expect(screen.getByRole('alert')).toHaveTextContent(/5 MiB maximum/i);

    const validFile = new File(['Subject: Hi\r\n\r\nBody'], 'sample.eml', {
      type: 'message/rfc822',
    });
    fireEvent.change(fileInput, { target: { files: [validFile] } });
    fireEvent.click(screen.getByRole('button', { name: 'Scan .eml File' }));

    expect(await screen.findByText('Payroll Notice')).toBeInTheDocument();
    expect(screen.getByText('invoice.pdf')).toBeInTheDocument();
    expect(screen.getByText(/Attachment Metadata \(Not Executed or Extracted\)/i)).toBeInTheDocument();
  });

  it('displays honest unavailable state on Dashboard when ML model is unavailable', async () => {
    vi.spyOn(analyticsApi, 'getSummary').mockResolvedValue({
      summary: { totalScans: 0, phishingCount: 0, suspiciousCount: 0, safeCount: 0, avgRiskScore: null },
    });
    vi.spyOn(analyticsApi, 'getTrends').mockResolvedValue({ trends: [] });
    vi.spyOn(scanApi, 'getScans').mockResolvedValue({ scans: [] });
    vi.spyOn(analyticsApi, 'getModelMetrics').mockResolvedValue({
      serviceStatus: 'degraded',
      modelAvailable: false,
      modelVersion: null,
      modelMetadata: null,
    });

    renderWithProviders(['/dashboard'], { initialUser: BACKEND_USER });

    expect(await screen.findByText('No trained ML model loaded')).toBeInTheDocument();
    expect(screen.getByText('Model Unavailable')).toBeInTheDocument();
  });

  it('disables demo mode by default in production and hides demo UI controls', async () => {
    expect(isDemoModeEnabled({ PROD: true })).toBe(false);
    expect(isDemoModeEnabled({ PROD: true, VITE_ENABLE_DEMO_MODE: 'true' })).toBe(true);
    expect(isDemoModeEnabled({ PROD: false })).toBe(true);
    expect(isDemoModeEnabled({ PROD: false, VITE_ENABLE_DEMO_MODE: 'false' })).toBe(false);

    renderWithProviders(['/login'], { initialUser: null, demoModeEnabled: false });

    expect(
      await screen.findByRole('heading', { name: 'Sign in to PhishGuard AI' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /Continue as Demo Analyst/i }),
    ).not.toBeInTheDocument();
  });

  it('enforces strict .eml extension validation regardless of MIME type', async () => {
    const scanEmlSpy = vi.spyOn(scanApi, 'scanEmlFile').mockResolvedValue({
      scan: {
        id: 'scan-eml-strict',
        isSimulated: false,
        sourceType: 'eml',
        subject: 'Strict EML Check',
        verdict: 'UNKNOWN',
        riskScore: null,
        confidence: null,
        urls: [],
        urlAnalyses: [],
        attachments: [],
        authPosture: { spf: 'unavailable', dkim: 'unavailable', dmarc: 'unavailable' },
        indicators: [],
      },
    });

    renderWithProviders(['/scanner'], { initialUser: BACKEND_USER });

    fireEvent.click(await screen.findByRole('tab', { name: '.eml File' }));
    const fileInput = screen.getByLabelText(/Upload .eml File/i);

    // 1. Reject message.txt even with text/plain MIME type
    const txtFile = new File(['hello'], 'message.txt', { type: 'text/plain' });
    fireEvent.change(fileInput, { target: { files: [txtFile] } });
    expect(screen.getByRole('alert')).toHaveTextContent('Only .eml email files are supported.');

    // 2. Reject extensionless file with empty MIME type
    const noExtFile = new File(['hello'], 'message', { type: '' });
    fireEvent.change(fileInput, { target: { files: [noExtFile] } });
    expect(screen.getByRole('alert')).toHaveTextContent('Only .eml email files are supported.');

    // 3. Reject oversized .eml file (> 5 MiB)
    const oversizedEml = new File(['x'], 'oversized.eml', { type: 'message/rfc822' });
    Object.defineProperty(oversizedEml, 'size', { value: 5 * 1024 * 1024 + 1 });
    fireEvent.change(fileInput, { target: { files: [oversizedEml] } });
    expect(screen.getByRole('alert')).toHaveTextContent(/5 MiB maximum/i);

    // 4. Accept message.eml with empty MIME type
    const emptyMimeEml = new File(['Subject: Empty MIME\r\n\r\nBody'], 'message.eml', {
      type: '',
    });
    fireEvent.change(fileInput, { target: { files: [emptyMimeEml] } });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    // 5. Accept message.eml with message/rfc822 and submit
    const validRfcEml = new File(['Subject: Valid RFC\r\n\r\nBody'], 'message.eml', {
      type: 'message/rfc822',
    });
    fireEvent.change(fileInput, { target: { files: [validRfcEml] } });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Scan .eml File' }));
    expect(await screen.findByText('Strict EML Check')).toBeInTheDocument();
    expect(scanEmlSpy).toHaveBeenCalledTimes(1);
    expect(scanEmlSpy).toHaveBeenCalledWith(validRfcEml);
  });
});
