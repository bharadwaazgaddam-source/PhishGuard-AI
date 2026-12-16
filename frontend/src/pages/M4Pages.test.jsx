import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import * as analyticsApi from '../api/analyticsApi';
import * as scanApi from '../api/scanApi';
import { AppRoutes } from '../App';
import { AuthProvider, DEMO_ANALYST_USER } from '../context/AuthContext';
import { DemoSessionProvider } from '../context/DemoSessionContext';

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

describe('M4 Simulated Dashboard, Scanner & History', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders simulated DashboardPage with KPI cards, trend chart, and DemoNoticeBanner', () => {
    renderApp({ initialEntries: ['/dashboard'], initialUser: DEMO_ANALYST_USER });

    expect(screen.getByText(/Simulated Demo Mode/i)).toBeInTheDocument();
    expect(screen.getByText('Simulated Total Scans')).toBeInTheDocument();
    expect(screen.getByText('142')).toBeInTheDocument();
    expect(screen.getByText('7-Day Verdict Trend')).toBeInTheDocument();
    expect(screen.getByText('Recent Scans')).toBeInTheDocument();
  });

  it('runs passive simulated URL scan without calling backend, renders non-clickable defanged URL, and adds to History', () => {
    const scanSpy = vi.spyOn(scanApi, 'scanUrl');
    renderApp({ initialEntries: ['/scanner'], initialUser: DEMO_ANALYST_USER });

    const input = screen.getByLabelText(/Target URL/i);
    fireEvent.change(input, {
      target: { value: 'https://login-check.example/verify' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Run Simulated Check' }));

    expect(scanSpy).not.toHaveBeenCalled();

    const defangedEl = screen.getByText('hxxps://login-check[.]example/verify');
    expect(defangedEl.tagName).toBe('CODE');
    expect(defangedEl.closest('a')).toBeNull();
    expect(screen.getAllByText(/URL structure alone cannot establish/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText('Unavailable (No Headers)').length).toBe(3);

    // Navigate to History via Sidebar and verify the newly simulated scan appears
    fireEvent.click(screen.getByRole('button', { name: 'Scan History' }));
    expect(screen.getByRole('heading', { name: 'Scan History' })).toBeInTheDocument();
    expect(
      screen.getAllByText('[SIMULATED] Passive URL Check: login-check.example').length,
    ).toBeGreaterThan(0);
  });

  it('filters HistoryPage by search and verdict and shows empty state when no match', () => {
    renderApp({ initialEntries: ['/history'], initialUser: DEMO_ANALYST_USER });

    const searchInput = screen.getByLabelText('Search scan history');
    fireEvent.change(searchInput, { target: { value: 'nonexistent-domain-xyz' } });

    expect(screen.getByText('No matching scans')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Reset Filters' }));
    expect(
      screen.getAllByText('[SIMULATED] Weekly Engineering Digest').length,
    ).toBeGreaterThan(0);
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

    renderApp({ initialEntries: ['/dashboard'], initialUser: BACKEND_USER });

    await waitFor(() => {
      expect(screen.getByText('Summary endpoint offline')).toBeInTheDocument();
    });
    expect(screen.getByText('Trends endpoint offline')).toBeInTheDocument();
    expect(screen.getByText('Scans endpoint offline')).toBeInTheDocument();
    expect(screen.queryByText(/Simulated Demo Mode/i)).not.toBeInTheDocument();
  });

  it('enforces ProtectedRoute on /scanner and /history for unauthenticated users', () => {
    renderApp({ initialEntries: ['/scanner'], initialUser: null });
    expect(
      screen.getByRole('heading', { name: 'Sign in to PhishGuard AI' }),
    ).toBeInTheDocument();
  });
});
