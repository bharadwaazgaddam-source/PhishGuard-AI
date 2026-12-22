import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as chatApi from '../../api/chatApi';
import { AuthProvider, DEMO_ANALYST_USER } from '../../context/AuthContext';
import { DemoSessionProvider } from '../../context/DemoSessionContext';
import ScanResultCard from '../scan/ScanResultCard';
import SecurityChatbotDrawer from './SecurityChatbotDrawer';

const BACKEND_USER = {
  id: 'u-1',
  name: 'Backend Analyst',
  email: 'analyst@corp.example',
  role: 'ANALYST',
  isDemoSession: false,
};

const PERSISTED_SCAN = {
  id: '6767a1b2c3d4e5f60708090a',
  isSimulated: false,
  sourceType: 'url',
  subject: 'URL Inspection: phish.example',
  verdict: 'PHISHING',
  riskScore: 91,
  confidence: 0.91,
  urls: ['hxxps://phish[.]example/login'],
  authPosture: { spf: 'unavailable', dkim: 'unavailable', dmarc: 'unavailable' },
  indicators: [{ id: 'lure', severity: 'high', title: 'Lure keyword', detail: 'login' }],
};

describe('M11 Explain Scan & Security Chatbot UI', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('calls chatApi.explainScan, renders structured explanation, and preserves scan verdict', async () => {
    const explainSpy = vi.spyOn(chatApi, 'explainScan').mockResolvedValue({
      scanId: PERSISTED_SCAN.id,
      verdict: 'PHISHING',
      isAiGenerated: true,
      explanation: {
        summary: 'AI summary: URL contains credential lure tokens.',
        keyFactors: ['ML predicted phishing (91%).'],
        authPostureNote: 'Auth headers unavailable for URL-only scan.',
        recommendations: ['Do not open the link.'],
      },
    });

    render(<ScanResultCard scan={PERSISTED_SCAN} />);

    expect(screen.getAllByText('Phishing').length).toBeGreaterThanOrEqual(1);
    fireEvent.click(screen.getByRole('button', { name: 'Explain Scan' }));

    await waitFor(() => {
      expect(explainSpy).toHaveBeenCalledWith(PERSISTED_SCAN.id);
    });

    expect(
      await screen.findByText('AI summary: URL contains credential lure tokens.'),
    ).toBeInTheDocument();
    expect(screen.getByText('ML predicted phishing (91%).')).toBeInTheDocument();
    expect(screen.getByText('Do not open the link.')).toBeInTheDocument();
    // Deterministic verdict remains unchanged
    expect(screen.getAllByText('Phishing').length).toBeGreaterThanOrEqual(1);
  });

  it('surfaces error state cleanly when AI explanation is unavailable', async () => {
    vi.spyOn(chatApi, 'explainScan').mockRejectedValue({
      status: 503,
      message: 'Gemini AI service is not configured on the backend.',
    });

    render(<ScanResultCard scan={PERSISTED_SCAN} />);
    fireEvent.click(screen.getByRole('button', { name: 'Explain Scan' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Gemini AI service is not configured on the backend.',
    );
  });

  it('handles contextual SecurityChatbotDrawer interaction in backend mode', async () => {
    const chatSpy = vi.spyOn(chatApi, 'sendChatMessage').mockResolvedValue({
      reply: 'SPF is unavailable because this was a URL-only scan.',
      isAiGenerated: true,
      scanContextUsed: true,
      scanId: PERSISTED_SCAN.id,
      model: 'gemini-3.5-flash',
    });

    render(
      <MemoryRouter>
        <AuthProvider initialUser={BACKEND_USER}>
          <DemoSessionProvider>
            <SecurityChatbotDrawer
              isOpen
              onClose={vi.fn()}
              scanContext={PERSISTED_SCAN}
            />
          </DemoSessionProvider>
        </AuthProvider>
      </MemoryRouter>,
    );

    expect(screen.getByRole('dialog', { name: 'Security Chatbot' })).toBeInTheDocument();
    expect(screen.getByText('URL Inspection: phish.example')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Ask security assistant'), {
      target: { value: 'Why is SPF unavailable?' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }));

    await waitFor(() => {
      expect(chatSpy).toHaveBeenCalledWith({
        message: 'Why is SPF unavailable?',
        scanId: PERSISTED_SCAN.id,
        history: [],
      });
    });

    expect(
      await screen.findByText('SPF is unavailable because this was a URL-only scan.'),
    ).toBeInTheDocument();
  });

  it('guards SecurityChatbotDrawer in Demo Analyst Mode without calling backend', async () => {
    const chatSpy = vi.spyOn(chatApi, 'sendChatMessage');

    render(
      <MemoryRouter>
        <AuthProvider initialUser={DEMO_ANALYST_USER}>
          <DemoSessionProvider>
            <SecurityChatbotDrawer isOpen onClose={vi.fn()} />
          </DemoSessionProvider>
        </AuthProvider>
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByLabelText('Ask security assistant'), {
      target: { value: 'Test demo guard' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      /authenticated backend sessions/i,
    );
    expect(chatSpy).not.toHaveBeenCalled();
  });
});
