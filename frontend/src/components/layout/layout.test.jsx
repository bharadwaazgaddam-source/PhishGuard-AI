import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { LayoutDashboard, ScanSearch } from 'lucide-react';
import { describe, expect, it, vi } from 'vitest';
import { AppShell, Footer, PublicNavbar } from './index';

describe('Layout components', () => {
  it('PublicNavbar renders links and toggles mobile navigation', () => {
    render(
      <PublicNavbar
        links={[
          { label: 'Features', href: '#features', active: true },
          { label: 'Security', href: '#security' },
        ]}
        actions={<button type="button">Sign In</button>}
      />,
    );

    expect(screen.getByText('PhishGuard AI')).toBeInTheDocument();
    const toggle = screen.getByRole('button', { name: 'Open navigation menu' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(toggle);
    expect(
      screen.getByRole('button', { name: 'Close navigation menu' }),
    ).toHaveAttribute('aria-expanded', 'true');
    expect(
      screen.getByRole('navigation', { name: 'Mobile public navigation' }),
    ).toBeInTheDocument();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(
      screen.getByRole('button', { name: 'Open navigation menu' }),
    ).toHaveAttribute('aria-expanded', 'false');
  });

  it('Footer renders brand, tagline, and links', () => {
    render(
      <Footer
        links={[
          { label: 'Privacy', href: '#privacy' },
          { label: 'Terms', href: '#terms' },
        ]}
      />,
    );
    expect(screen.getByText('PhishGuard AI')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Privacy' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Terms' })).toBeInTheDocument();
  });

  it('AppShell composes Sidebar, Topbar, mobile drawer, and logout action', () => {
    const onLogout = vi.fn();
    const onNavigate = vi.fn();

    render(
      <AppShell
        title="Threat Overview"
        subtitle="Real-time email triage"
        activeItemId="overview"
        onNavigate={onNavigate}
        user={{ name: 'Analyst One', role: 'SOC' }}
        onLogout={onLogout}
        sidebarItems={[
          {
            id: 'overview',
            label: 'Overview',
            icon: <LayoutDashboard className="h-4 w-4" />,
          },
          {
            id: 'scanner',
            label: 'Scanner',
            icon: <ScanSearch className="h-4 w-4" />,
            badge: 'Beta',
          },
        ]}
      >
        <p>Workspace content</p>
      </AppShell>,
    );

    expect(screen.getByRole('link', { name: 'Skip to main content' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Threat Overview' })).toBeInTheDocument();
    expect(screen.getByText('Analyst One')).toBeInTheDocument();

    const overviewBtn = screen.getByRole('button', { name: 'Overview' });
    expect(overviewBtn).toHaveAttribute('aria-current', 'page');

    fireEvent.click(screen.getByRole('button', { name: /Scanner/i }));
    expect(onNavigate).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'scanner', label: 'Scanner' }),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(onLogout).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Open navigation menu' }));
    expect(screen.getByRole('dialog', { name: 'Navigation menu' })).toBeInTheDocument();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Navigation menu' })).not.toBeInTheDocument();
  });
});
