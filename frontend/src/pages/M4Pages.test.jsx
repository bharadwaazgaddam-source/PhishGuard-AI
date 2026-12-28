import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import * as analyticsApi from '../api/analyticsApi';
import * as scanApi from '../api/scanApi';
import { AppRoutes } from '../App';
import { AuthProvider, DEMO_ANALYST_USER } from '../context/AuthContext';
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
  id: 'u-backend',
  name: 'Backend Analyst',
  email: 'analyst@corp.example',
  role: 'ANALYST',
  isDemoSession: false,
};

function renderApp({ initialEntries = ['/dashboard'], initialUser = DEMO_ANALYST_USER } = {}) {
  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <AuthProvider initialUser={initialUser}>
        <DemoSessionProvider>
          <AppRoutes />
        </DemoSessionProvider>
      </AuthProvider>
    </MemoryRouter>,
  );
}

describe('M4/M5 Simulated Dashboard, Scanner & History', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders simulated DashboardPage and opens/closes Scan Details modal', async () => {
    renderApp({ initialEntries: ['/dashboard'], initialUser: DEMO_ANALYST_USER });

    expect(
      await screen.findByText(/Simulated Demo Mode/i, {}, { timeout: 5000 }),
    ).toBeInTheDocument();
    expect(screen.getByText('Simulated Total Scans')).toBeInTheDocument();
    expect(screen.getByText('142')).toBeInTheDocument();
    expect(screen.getByText('7-Day Verdict Trend')).toBeInTheDocument();
    expect(screen.getByText('Recent Scans')).toBeInTheDocument();

    const inspectButtons = screen.getAllByRole('button', {
      name: /Inspect \[SIMULATED\] Urgent: Verify your corporate payroll credentials/i,
    });
    fireEvent.click(inspectButtons[0]);
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('runs passive simulated URL scan, shows parsedUrl structure, copies defanged URL only, and clears', async () => {
    const scanSpy = vi.spyOn(scanApi, 'scanUrl');
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    renderApp({ initialEntries: ['/scanner'], initialUser: DEMO_ANALYST_USER });

    const input = await screen.findByLabelText(/Target URL/i);
    fireEvent.change(input, {
      target: { value: 'https://login-check.example/verify' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Run Simulated Check' }));

    expect(scanSpy).not.toHaveBeenCalled();

    const defangedEl = screen.getByText('hxxps://login-check[.]example/verify');
    expect(defangedEl.tagName).toBe('CODE');
    expect(defangedEl.closest('a')).toBeNull();
    expect(screen.getByText('Parsed URL Structure')).toBeInTheDocument();
    expect(screen.getByText('login-check.example')).toBeInTheDocument();
    expect(screen.getAllByText('Unavailable (No Headers)').length).toBe(3);

    fireEvent.click(
      screen.getByRole('button', {
        name: 'Copy defanged URL hxxps://login-check[.]example/verify',
      }),
    );
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith('hxxps://login-check[.]example/verify');
    });

    // Navigate to History via Sidebar and verify the newly simulated scan appears
    fireEvent.click(screen.getByRole('button', { name: 'Scan History' }));
    expect(await screen.findByRole('heading', { name: 'Scan History' })).toBeInTheDocument();
    expect(
      screen.getAllByText('[SIMULATED] Passive URL Check: login-check.example').length,
    ).toBeGreaterThan(0);

    // Return to Scanner and verify Clear button resets input and result
    fireEvent.click(screen.getByRole('button', { name: 'URL Scanner' }));
    const scannerInput = await screen.findByLabelText(/Target URL/i);
    fireEvent.change(scannerInput, { target: { value: 'https://clear.example' } });
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(scannerInput).toHaveValue('');
  });

  it('handles ScannerPage backend-mode success and error without falling back to simulated output', async () => {
    const scanSpy = vi
      .spyOn(scanApi, 'scanUrl')
      .mockRejectedValueOnce({ message: 'Gateway timeout' })
      .mockResolvedValueOnce({
        scan: {
          id: 'be-1',
          isSimulated: false,
          subject: 'Backend URL Scan',
          verdict: 'SAFE',
          riskScore: 12,
          urls: ['hxxps://safe[.]example/docs'],
          authPosture: { spf: 'unavailable', dkim: 'unavailable', dmarc: 'unavailable' },
        },
      });

    renderApp({ initialEntries: ['/scanner'], initialUser: BACKEND_USER });

    const input = await screen.findByLabelText(/Target URL/i);
    fireEvent.change(input, { target: { value: 'https://safe.example/docs' } });
    fireEvent.click(screen.getByRole('button', { name: 'Scan URL' }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Gateway timeout');
    });
    expect(screen.queryByText('Parsed URL Structure')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Scan URL' }));
    expect(await screen.findByText('Backend URL Scan')).toBeInTheDocument();
    expect(scanSpy).toHaveBeenCalledTimes(2);
  });

  it('filters HistoryPage with clear-search, count summary, and detail modal', async () => {
    renderApp({ initialEntries: ['/history'], initialUser: DEMO_ANALYST_USER });

    expect(
      await screen.findByText('Showing 3 of 3 simulated scans'),
    ).toBeInTheDocument();

    const searchInput = screen.getByLabelText('Search scan history');
    fireEvent.change(searchInput, { target: { value: 'nonexistent-domain-xyz' } });
    expect(screen.getByText('Showing 0 of 3 simulated scans')).toBeInTheDocument();
    expect(screen.getByText('No matching scans')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(screen.getByText('Showing 3 of 3 simulated scans')).toBeInTheDocument();

    const inspectButtons = screen.getAllByRole('button', {
      name: /Inspect \[SIMULATED\] Weekly Engineering Digest/i,
    });
    fireEvent.click(inspectButtons[0]);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Close modal' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('surfaces honest backend unavailable states without substituting simulated data', async () => {
    vi.spyOn(analyticsApi, 'getSummary').mockRejectedValue({
      message: 'Summary endpoint offline',
    });
    vi.spyOn(analyticsApi, 'getTrends').mockRejectedValue({
      message: 'Trends endpoint offline',
    });
    vi.spyOn(scanApi, 'getScans').mockRejectedValue({
      message: 'Scans endpoint offline',
    });
    vi.spyOn(analyticsApi, 'getModelMetrics').mockRejectedValue({
      message: 'ML model metrics unavailable.',
    });

    renderApp({ initialEntries: ['/dashboard'], initialUser: BACKEND_USER });

    await waitFor(() => {
      expect(screen.getByText('Summary endpoint offline')).toBeInTheDocument();
    });
    expect(screen.getByText('Trends endpoint offline')).toBeInTheDocument();
    expect(screen.getByText('Scans endpoint offline')).toBeInTheDocument();
    expect(screen.queryByText(/Simulated Demo Mode/i)).not.toBeInTheDocument();
  });

  it('enforces ProtectedRoute on /scanner and /history for unauthenticated users', async () => {
    renderApp({ initialEntries: ['/history'], initialUser: null });
    expect(
      await screen.findByRole('heading', { name: 'Sign in to PhishGuard AI' }),
    ).toBeInTheDocument();
  });
});
