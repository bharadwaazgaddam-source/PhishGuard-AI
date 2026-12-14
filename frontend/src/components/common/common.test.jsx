import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  Badge,
  Button,
  Card,
  DemoNoticeBanner,
  EmptyState,
  Input,
  Modal,
  RiskGauge,
  Skeleton,
  StatCard,
} from './index';

describe('Common UI components', () => {
  it('Button handles clicks and loading state', () => {
    const onClick = vi.fn();
    const { rerender } = render(<Button onClick={onClick}>Scan Email</Button>);

    const btn = screen.getByRole('button', { name: 'Scan Email' });
    fireEvent.click(btn);
    expect(onClick).toHaveBeenCalledTimes(1);

    rerender(
      <Button loading onClick={onClick}>
        Scanning
      </Button>,
    );
    const loadingBtn = screen.getByRole('button', { name: 'Scanning' });
    expect(loadingBtn).toBeDisabled();
    expect(loadingBtn).toHaveAttribute('aria-busy', 'true');
  });

  it('Card renders title, subtitle, action, and children', () => {
    render(
      <Card
        title="Threat Overview"
        subtitle="Last 7 days"
        action={<button type="button">Export</button>}
      >
        <p>Card body</p>
      </Card>,
    );
    expect(screen.getByRole('heading', { name: 'Threat Overview' })).toBeInTheDocument();
    expect(screen.getByText('Last 7 days')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Export' })).toBeInTheDocument();
    expect(screen.getByText('Card body')).toBeInTheDocument();
  });

  it('Badge renders verdict-based and custom-variant pills', () => {
    render(
      <>
        <Badge verdict="PHISHING" dot />
        <Badge variant="accent">ML v2</Badge>
      </>,
    );
    expect(screen.getByText('Phishing')).toBeInTheDocument();
    expect(screen.getByText('ML v2')).toBeInTheDocument();
  });

  it('Input associates label and surfaces accessible error state', () => {
    render(
      <Input
        label="Email Address"
        placeholder="analyst@corp.example"
        error="Invalid email format"
        required
      />,
    );
    const input = screen.getByLabelText(/Email Address/i);
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('alert')).toHaveTextContent('Invalid email format');
  });

  it('DemoNoticeBanner displays disclaimer and supports dismissal', () => {
    const onDismiss = vi.fn();
    render(<DemoNoticeBanner onDismiss={onDismiss} />);
    expect(screen.getByRole('status')).toHaveTextContent(/Simulated Demo Data/i);
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss demo notice' }));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('RiskGauge renders score meter and handles missing scores honestly', () => {
    const { rerender } = render(<RiskGauge score={88} />);
    const meter = screen.getByRole('meter', { name: 'Risk Score' });
    expect(meter).toHaveAttribute('aria-valuenow', '88');
    expect(screen.getByText('88%')).toBeInTheDocument();
    expect(screen.getByText('Phishing')).toBeInTheDocument();

    rerender(<RiskGauge score={null} />);
    expect(screen.getByText('N/A')).toBeInTheDocument();
    expect(screen.getByText('Unavailable')).toBeInTheDocument();
  });

  it('StatCard renders metric with trend and supports loading skeleton', () => {
    const { rerender, container } = render(
      <StatCard
        label="Phishing Blocked"
        value={38}
        trend={{ value: '+12%', direction: 'up', label: 'vs last week' }}
      />,
    );
    expect(screen.getByText('Phishing Blocked')).toBeInTheDocument();
    expect(screen.getByText('38')).toBeInTheDocument();
    expect(screen.getByText('+12%')).toBeInTheDocument();

    rerender(<StatCard label="Phishing Blocked" value={38} loading />);
    expect(container.querySelector('.animate-pulse')).toBeInTheDocument();
  });

  it('Skeleton and EmptyState render expected structure', () => {
    const { container } = render(
      <>
        <Skeleton lines={2} />
        <EmptyState
          title="No scans yet"
          description="Submit an email to inspect threat signals."
          action={<Button>New Scan</Button>}
        />
      </>,
    );
    expect(container.querySelectorAll('.animate-pulse').length).toBe(2);
    expect(screen.getByText('No scans yet')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'New Scan' })).toBeInTheDocument();
  });

  it('Modal opens, closes on Escape, backdrop, and close button, and restores focus', () => {
    const onClose = vi.fn();
    const trigger = document.createElement('button');
    trigger.textContent = 'Open';
    document.body.appendChild(trigger);
    trigger.focus();

    const { rerender } = render(
      <Modal isOpen onClose={onClose} title="Confirm Quarantine">
        <p>Proceed with quarantine?</p>
      </Modal>,
    );
    const dialog = screen.getByRole('dialog');
    expect(dialog).toBeInTheDocument();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Close modal' }));
    expect(onClose).toHaveBeenCalledTimes(2);

    // Clicking the backdrop wrapper (parent of dialog) triggers onClose
    fireEvent.click(dialog.parentElement);
    expect(onClose).toHaveBeenCalledTimes(3);

    rerender(
      <Modal isOpen={false} onClose={onClose} title="Confirm Quarantine">
        <p>Proceed with quarantine?</p>
      </Modal>,
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(document.activeElement).toBe(trigger);
    trigger.remove();
  });
});
