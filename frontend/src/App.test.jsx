import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import * as authApi from './api/authApi';
import { AppRoutes } from './App';
import { AuthProvider, DEMO_ANALYST_USER } from './context/AuthContext';
import { DemoSessionProvider } from './context/DemoSessionContext';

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

function renderWithRouter(initialEntries = ['/'], initialUser = null) {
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

describe('M3–M5 Routing, Landing Page & Authentication Shells', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    window.sessionStorage.clear();
  });

  it('renders LandingPage at / with hero, features, CTAs, and footer', async () => {
    renderWithRouter(['/']);

    expect(
      await screen.findByRole(
        'heading',
        { name: /explainable phishing detection/i },
        { timeout: 5000 },
      ),
    ).toBeInTheDocument();
    expect(screen.getByText('Email Header & Auth Triage')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Create Analyst Account' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Try Demo Analyst Mode' }),
    ).toBeInTheDocument();
  });

  it('redirects unauthenticated access to protected routes to /login', async () => {
    renderWithRouter(['/dashboard']);
    expect(
      await screen.findByRole('heading', { name: 'Sign in to PhishGuard AI' }),
    ).toBeInTheDocument();
  });

  it('redirects already-authenticated users away from /login and /register via PublicOnlyRoute', async () => {
    renderWithRouter(['/login'], DEMO_ANALYST_USER);
    expect(
      await screen.findByRole('heading', { name: 'Threat Overview' }, { timeout: 5000 }),
    ).toBeInTheDocument();

    renderWithRouter(['/register'], DEMO_ANALYST_USER);
    expect(
      await screen.findAllByRole('heading', { name: 'Threat Overview' }, { timeout: 5000 }),
    ).not.toHaveLength(0);
  });

  it('preserves return location after redirecting from /scanner to /login', async () => {
    renderWithRouter(['/scanner'], null);
    expect(
      await screen.findByRole('heading', { name: 'Sign in to PhishGuard AI' }),
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole('button', { name: /Continue as Demo Analyst/i }),
    );
    expect(
      await screen.findByRole('heading', { name: 'Threat Scanner' }),
    ).toBeInTheDocument();
  });

  it('restores Demo Analyst session from sessionStorage on AuthProvider mount', async () => {
    window.sessionStorage.setItem(
      'phishguard_demo_analyst_session',
      JSON.stringify({ isDemoSession: true }),
    );

    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <AuthProvider>
          <DemoSessionProvider>
            <AppRoutes />
          </DemoSessionProvider>
        </AuthProvider>
      </MemoryRouter>,
    );

    expect(
      await screen.findByRole('heading', { name: 'Threat Overview' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Simulated Demo Mode/i)).toBeInTheDocument();
  });

  it('redirects unknown routes to /', async () => {
    renderWithRouter(['/non-existent-route']);
    expect(
      await screen.findByRole(
        'heading',
        { name: /explainable phishing detection/i },
        { timeout: 5000 },
      ),
    ).toBeInTheDocument();
  });

  it('supports Demo Analyst Mode from Login and signs out cleanly', async () => {
    renderWithRouter(['/login']);

    fireEvent.click(
      await screen.findByRole('button', { name: /Continue as Demo Analyst/i }),
    );

    expect(
      await screen.findByRole('heading', { name: 'Threat Overview' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Simulated Demo Mode/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(
      await screen.findByRole('heading', { name: 'Sign in to PhishGuard AI' }),
    ).toBeInTheDocument();
  });

  it('validates LoginPage fields and surfaces backend errors without faking auth', async () => {
    vi.spyOn(authApi, 'login').mockRejectedValue({
      status: 503,
      code: 'SERVICE_UNAVAILABLE',
      message: 'Backend auth service not available',
    });

    renderWithRouter(['/login']);

    fireEvent.click(await screen.findByRole('button', { name: 'Sign In' }));
    expect(screen.getByText('Email address is required.')).toBeInTheDocument();
    expect(screen.getByText('Password is required.')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Email Address/i), {
      target: { value: 'analyst@corp.example' },
    });
    fireEvent.change(screen.getByLabelText(/Password/i), {
      target: { value: 'StrongPass123' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Sign In' }));

    await waitFor(() => {
      expect(authApi.login).toHaveBeenCalledWith({
        email: 'analyst@corp.example',
        password: 'StrongPass123',
      });
    });
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Backend auth service not available',
    );
  });

  it('validates RegisterPage fields and calls authApi.register when valid', async () => {
    vi.spyOn(authApi, 'register').mockResolvedValue({
      user: {
        id: 'u-1',
        name: 'Alex Morgan',
        email: 'alex@corp.example',
        role: 'ANALYST',
      },
    });

    renderWithRouter(['/register']);

    fireEvent.click(
      await screen.findByRole('button', { name: 'Create Account' }),
    );
    expect(screen.getByText('Full name is required.')).toBeInTheDocument();
    expect(screen.getByText('Email address is required.')).toBeInTheDocument();
    expect(screen.getByText('Password is required.')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Full Name/i), {
      target: { value: 'Alex Morgan' },
    });
    fireEvent.change(screen.getByLabelText(/Email Address/i), {
      target: { value: 'alex@corp.example' },
    });
    fireEvent.change(screen.getByLabelText(/Password/i), {
      target: { value: 'StrongPass123' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create Account' }));

    await waitFor(() => {
      expect(authApi.register).toHaveBeenCalledWith({
        name: 'Alex Morgan',
        email: 'alex@corp.example',
        password: 'StrongPass123',
      });
    });
    expect(
      await screen.findByRole('heading', { name: 'Threat Overview' }),
    ).toBeInTheDocument();
  });
});
