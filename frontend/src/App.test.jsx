import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import * as authApi from './api/authApi';
import { AppRoutes } from './App';
import { AuthProvider } from './context/AuthContext';
import { DemoSessionProvider } from './context/DemoSessionContext';

beforeAll(() => {
  if (!globalThis.ResizeObserver) {
    globalThis.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
});

function renderWithRouter(initialEntries = ['/']) {
  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <AuthProvider initialUser={null}>
        <DemoSessionProvider>
          <AppRoutes />
        </DemoSessionProvider>
      </AuthProvider>
    </MemoryRouter>,
  );
}

describe('M3/M4 Routing, Landing Page & Authentication Shells', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    window.sessionStorage.clear();
  });

  it('renders LandingPage at / with hero, features, CTAs, and footer', () => {
    renderWithRouter(['/']);

    expect(
      screen.getByRole('heading', { name: /explainable phishing detection/i }),
    ).toBeInTheDocument();
    expect(screen.getByText('Email Header & Auth Triage')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Create Analyst Account' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Try Demo Analyst Mode' }),
    ).toBeInTheDocument();
  });

  it('redirects unauthenticated access to protected routes to /login', () => {
    renderWithRouter(['/dashboard']);
    expect(
      screen.getByRole('heading', { name: 'Sign in to PhishGuard AI' }),
    ).toBeInTheDocument();
  });

  it('supports Demo Analyst Mode from Login and signs out cleanly', () => {
    renderWithRouter(['/login']);

    fireEvent.click(
      screen.getByRole('button', { name: /Continue as Demo Analyst/i }),
    );

    expect(
      screen.getByRole('heading', { name: 'Threat Overview' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Simulated Demo Mode/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(
      screen.getByRole('heading', { name: 'Sign in to PhishGuard AI' }),
    ).toBeInTheDocument();
  });

  it('validates LoginPage fields and surfaces backend errors without faking auth', async () => {
    vi.spyOn(authApi, 'login').mockRejectedValue({
      status: 503,
      code: 'SERVICE_UNAVAILABLE',
      message: 'Backend auth service not available',
    });

    renderWithRouter(['/login']);

    fireEvent.click(screen.getByRole('button', { name: 'Sign In' }));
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

    fireEvent.click(screen.getByRole('button', { name: 'Create Account' }));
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
