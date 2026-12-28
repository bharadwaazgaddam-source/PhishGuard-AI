import { useNavigate } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  FlaskConical,
  Link2,
  Lock,
  MailCheck,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { Badge, Button, Card, RiskGauge } from '../components/common';
import { Footer, PublicNavbar } from '../components/layout';
import { useAuth } from '../context/AuthContext';

const FEATURES = [
  {
    icon: <MailCheck className="h-5 w-5 text-cyber-accent" />,
    title: 'Email Header & Auth Triage',
    description:
      'Inspect SPF, DKIM, and DMARC alignment alongside sender anomalies while keeping missing header evidence clearly distinguished.',
  },
  {
    icon: <Link2 className="h-5 w-5 text-cyber-teal" />,
    title: 'Zero-Execution URL Defanging',
    description:
      'Automatically defang suspicious links for safe analyst review, extracting domain indicators without triggering live payloads.',
  },
  {
    icon: <ShieldAlert className="h-5 w-5 text-cyber-warn" />,
    title: 'Explainable Risk Scoring',
    description:
      'Combine deterministic heuristic checks with ML risk signals to surface clear SAFE, SUSPICIOUS, or PHISHING verdicts.',
  },
  {
    icon: <Activity className="h-5 w-5 text-blue-400" />,
    title: 'SOC Analyst Telemetry',
    description:
      'Track verdict distributions, recent triage history, and recurring phishing patterns from a unified dark-navy workspace.',
  },
];

export default function LandingPage() {
  const navigate = useNavigate();
  const { isAuthenticated, isDemoModeAllowed, enterDemoMode } = useAuth();

  const handleDemoLaunch = () => {
    const demoUser = enterDemoMode();
    if (demoUser) {
      navigate('/dashboard');
    }
  };

  const navLinks = [
    { label: 'Features', href: '#features' },
    { label: 'Workflow', href: '#workflow' },
    { label: 'Architecture', href: '#architecture' },
  ];

  const navActions = isAuthenticated ? (
    <Button size="sm" onClick={() => navigate('/dashboard')}>
      Open Workspace
    </Button>
  ) : (
    <>
      <Button variant="ghost" size="sm" onClick={() => navigate('/login')}>
        Sign In
      </Button>
      <Button size="sm" onClick={() => navigate('/register')}>
        Get Started
      </Button>
    </>
  );

  return (
    <div className="min-h-screen flex flex-col bg-cyber-bg text-cyber-text">
      <PublicNavbar
        links={navLinks}
        actions={navActions}
        onBrandClick={(e) => {
          e.preventDefault();
          navigate('/');
        }}
      />

      <main className="flex-1">
        {/* Hero Section */}
        <section className="relative overflow-hidden border-b border-cyber-border">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,_rgba(6,182,212,0.12),_transparent_55%),radial-gradient(ellipse_at_bottom_left,_rgba(59,130,246,0.12),_transparent_55%)]"
          />
          <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16 sm:py-24 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-7 space-y-6">
              <Badge variant="accent" dot>
                AI-Assisted Phishing Triage &amp; Threat Intelligence
              </Badge>

              <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-cyber-text leading-tight">
                Defend your inbox with{' '}
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-cyber-cta via-cyber-accent to-cyber-teal">
                  explainable phishing detection
                </span>
              </h1>

              <p className="text-base sm:text-lg text-cyber-muted max-w-2xl leading-relaxed">
                PhishGuard AI helps security analysts and teams inspect suspicious emails,
                defang embedded URLs safely, and evaluate authentication posture without
                executing untrusted links.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Button
                  size="lg"
                  rightIcon={<ArrowRight className="h-4 w-4" />}
                  onClick={() => navigate(isAuthenticated ? '/dashboard' : '/register')}
                >
                  {isAuthenticated ? 'Go to Workspace' : 'Create Analyst Account'}
                </Button>
                {isDemoModeAllowed && (
                  <Button
                    variant="outline"
                    size="lg"
                    leftIcon={<FlaskConical className="h-4 w-4 text-cyber-warn" />}
                    onClick={handleDemoLaunch}
                  >
                    Try Demo Analyst Mode
                  </Button>
                )}
                {!isAuthenticated && (
                  <Button
                    variant="ghost"
                    size="lg"
                    onClick={() => navigate('/login')}
                  >
                    Sign In
                  </Button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-2 text-xs text-cyber-muted">
                <span className="inline-flex items-center gap-1.5">
                  <Lock className="h-3.5 w-3.5 text-cyber-safe" aria-hidden="true" />
                  Zero-execution URL defanging
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5 text-cyber-accent" aria-hidden="true" />
                  Honest SPF / DKIM / DMARC posture
                </span>
              </div>
            </div>

            {/* Illustrative Preview Card */}
            <div className="lg:col-span-5">
              <Card
                title="Illustrative Triage Preview"
                subtitle="Simulated sample — not live telemetry"
                action={<Badge variant="warn">Simulated</Badge>}
                className="border-cyber-accent/30"
              >
                <div className="flex flex-col sm:flex-row items-center gap-6">
                  <RiskGauge score={92} verdict="PHISHING" size="md" />
                  <div className="flex-1 space-y-3 w-full">
                    <div className="rounded-lg bg-cyber-surface border border-cyber-border p-3">
                      <p className="text-[11px] uppercase tracking-wider text-cyber-muted">
                        Defanged Target
                      </p>
                      <p className="mt-1 font-mono text-xs text-cyber-accent break-all">
                        hxxps://login-payroll-verify[.]example/session
                      </p>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-center">
                      {['SPF: Fail', 'DKIM: Fail', 'DMARC: Fail'].map((item) => (
                        <div
                          key={item}
                          className="rounded-md bg-cyber-danger/10 border border-cyber-danger/30 px-2 py-1.5 text-[11px] font-mono text-cyber-danger"
                        >
                          {item}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </Card>
            </div>
          </div>
        </section>

        {/* Feature Highlights */}
        <section id="features" className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16 sm:py-20">
          <div className="max-w-2xl mb-10">
            <h2 className="text-2xl sm:text-3xl font-bold text-cyber-text tracking-tight">
              Built for disciplined threat triage
            </h2>
            <p className="mt-2 text-sm sm:text-base text-cyber-muted">
              Every signal is surfaced with transparent evidence so analysts never have to
              guess why an email was flagged.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {FEATURES.map((feature) => (
              <Card key={feature.title} interactive>
                <div className="flex items-start gap-4">
                  <div className="h-10 w-10 rounded-lg bg-cyber-surface border border-cyber-border flex items-center justify-center shrink-0">
                    {feature.icon}
                  </div>
                  <div>
                    <h3 className="text-base font-semibold text-cyber-text">
                      {feature.title}
                    </h3>
                    <p className="mt-1.5 text-sm text-cyber-muted leading-relaxed">
                      {feature.description}
                    </p>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        </section>

        {/* Workflow / Architecture Summary */}
        <section
          id="workflow"
          className="border-t border-cyber-border bg-cyber-surface/40"
        >
          <div
            id="architecture"
            className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-14 flex flex-col md:flex-row items-start md:items-center justify-between gap-6"
          >
            <div className="space-y-2 max-w-2xl">
              <Badge variant="info">3-Tier Security Architecture</Badge>
              <h2 className="text-xl sm:text-2xl font-bold text-cyber-text">
                Ready to explore the analyst workspace?
              </h2>
              <p className="text-sm text-cyber-muted">
                Sign in with your backend account once connected, or launch Demo Analyst Mode
                to preview the interface with clearly labelled simulated data.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <Button variant="secondary" onClick={() => navigate('/login')}>
                Sign In
              </Button>
              {isDemoModeAllowed && (
                <Button onClick={handleDemoLaunch}>Launch Demo Session</Button>
              )}
            </div>
          </div>
        </section>
      </main>

      <Footer
        links={[
          { label: 'Sign In', href: '/login', onClick: (e) => { e.preventDefault(); navigate('/login'); } },
          { label: 'Register', href: '/register', onClick: (e) => { e.preventDefault(); navigate('/register'); } },
          { label: 'Features', href: '#features' },
        ]}
      />
    </div>
  );
}
