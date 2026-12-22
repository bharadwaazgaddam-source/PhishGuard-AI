import { useEffect, useState } from 'react';
import { Bot, Send, Sparkles, Trash2, X } from 'lucide-react';
import * as chatApi from '../../api/chatApi';
import { useAuth } from '../../context/AuthContext';
import { Badge, Button, EmptyState, Input } from '../common';

const SUGGESTED_QUESTIONS = [
  'Why is SPF, DKIM, or DMARC marked unavailable?',
  'How do I spot lookalike or punycode phishing domains?',
  'What should I do if a user clicked a suspicious link?',
];

/**
 * Responsive Security Chatbot drawer for general phishing awareness
 * and contextual questions about an owned scan.
 */
export default function SecurityChatbotDrawer({
  isOpen,
  onClose,
  scanContext = null,
}) {
  const { isDemoSession } = useAuth();
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        onClose?.();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) {
    return null;
  }

  const hasPersistedScan =
    Boolean(scanContext?.id) &&
    !scanContext?.isSimulated &&
    !String(scanContext.id).startsWith('demo-') &&
    !String(scanContext.id).startsWith('sim-');

  const sendMessage = async (text) => {
    const trimmed = text.trim();
    if (!trimmed || loading) return;

    setError(null);

    if (isDemoSession) {
      setError(
        'Live Gemini Security Chatbot is available only in authenticated backend sessions (not simulated Demo Mode).',
      );
      return;
    }

    const historyPayload = messages.slice(-10).map((m) => ({
      role: m.role,
      content: m.content,
    }));

    setMessages((prev) => [...prev, { role: 'user', content: trimmed }]);
    setInput('');
    setLoading(true);

    try {
      const res = await chatApi.sendChatMessage({
        message: trimmed,
        scanId: hasPersistedScan ? scanContext.id : null,
        history: historyPayload,
      });

      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: res.reply,
          model: res.model,
          disclaimer: res.disclaimer,
        },
      ]);
    } catch (err) {
      setError(
        err?.message || 'Security Chatbot is currently unavailable.',
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    sendMessage(input);
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-black/65 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Security Chatbot"
        className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-cyber-border bg-cyber-surface shadow-2xl"
      >
        <header className="flex items-center justify-between gap-3 border-b border-cyber-border px-5 py-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-cyber-accent/15 border border-cyber-accent/30 text-cyber-accent shrink-0">
              <Bot className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-cyber-text truncate">
                Security Assistant
              </h2>
              <p className="text-[11px] text-cyber-muted truncate">
                AI-generated guidance — never alters verdicts
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1">
            {messages.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setMessages([]);
                  setError(null);
                }}
                aria-label="Clear conversation"
                className="rounded-lg p-1.5 text-cyber-muted hover:text-cyber-text hover:bg-cyber-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyber-accent"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close security assistant"
              className="rounded-lg p-1.5 text-cyber-muted hover:text-cyber-text hover:bg-cyber-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyber-accent"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </header>

        {hasPersistedScan && (
          <div className="border-b border-cyber-border bg-cyber-card/70 px-5 py-2.5 flex items-center justify-between gap-2 text-xs">
            <div className="min-w-0">
              <span className="text-cyber-muted mr-1.5">Scan context:</span>
              <span className="font-medium text-cyber-text truncate">
                {scanContext.subject || scanContext.id}
              </span>
            </div>
            <Badge verdict={scanContext.verdict} size="sm" />
          </div>
        )}

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {messages.length === 0 ? (
            <EmptyState
              icon={<Sparkles className="h-5 w-5" />}
              title="Ask PhishGuard AI"
              description="Ask about phishing indicators, email authentication posture, or your selected scan."
              action={
                <div className="flex flex-col gap-2 w-full">
                  {SUGGESTED_QUESTIONS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => sendMessage(q)}
                      className="text-left rounded-lg border border-cyber-border bg-cyber-card px-3 py-2 text-xs text-cyber-muted hover:text-cyber-text hover:border-cyber-accent/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyber-accent"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              }
            />
          ) : (
            messages.map((msg, idx) => (
              <div
                key={idx}
                className={`rounded-xl px-3.5 py-2.5 text-xs leading-relaxed ${
                  msg.role === 'user'
                    ? 'ml-8 bg-cyber-cta/20 border border-cyber-cta/40 text-cyber-text'
                    : 'mr-4 bg-cyber-card border border-cyber-border text-cyber-text'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="font-semibold uppercase tracking-wider text-[10px] text-cyber-muted">
                    {msg.role === 'user' ? 'You' : 'AI Assistant'}
                  </span>
                  {msg.role === 'assistant' && (
                    <Badge variant="accent" size="sm">
                      AI-Generated
                    </Badge>
                  )}
                </div>
                <p className="whitespace-pre-wrap">{msg.content}</p>
              </div>
            ))
          )}

          {loading && (
            <div
              role="status"
              className="rounded-xl bg-cyber-card border border-cyber-border px-3.5 py-2.5 text-xs text-cyber-muted"
            >
              Generating response...
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-cyber-danger/40 bg-cyber-danger/10 px-3.5 py-2.5 text-xs text-cyber-danger"
            >
              {error}
            </div>
          )}
        </div>

        <form
          onSubmit={handleSubmit}
          className="border-t border-cyber-border bg-cyber-card/60 p-4 flex items-center gap-2"
        >
          <Input
            aria-label="Ask security assistant"
            placeholder="Ask a cybersecurity question..."
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={loading}
          />
          <Button
            type="submit"
            size="md"
            loading={loading}
            aria-label="Send message"
            leftIcon={<Send className="h-4 w-4" />}
          >
            Send
          </Button>
        </form>
      </aside>
    </div>
  );
}
