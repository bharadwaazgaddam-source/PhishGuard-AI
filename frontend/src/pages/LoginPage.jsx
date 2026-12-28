import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { FlaskConical, Lock, Mail, ShieldCheck } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  DemoNoticeBanner,
  Input,
} from '../components/common';
import { Footer, PublicNavbar } from '../components/layout';
import { useAuth } from '../context/AuthContext';

function validateLoginForm({ email, password }) {
  const errors = {};
  const trimmedEmail = email.trim();
  if (!trimmedEmail) {
    errors.email = 'Email address is required.';
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
    errors.email = 'Enter a valid email address.';
  }

  if (!password) {
    errors.password = 'Password is required.';
  } else if (password.length < 8) {
    errors.password = 'Password must be at least 8 characters.';
  }
  return errors;
}

export default function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const {
    loginUser,
    enterDemoMode,
    isDemoModeAllowed,
    isLoading,
    authError,
    clearError,
  } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});

  const redirectTarget = location.state?.from?.pathname || '/dashboard';

  const handleSubmit = async (event) => {
    event.preventDefault();
    clearError();

    const errors = validateLoginForm({ email, password });
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      return;
    }

    try {
      await loginUser({ email: email.trim(), password });
      navigate(redirectTarget, { replace: true });
    } catch {
      // authError is surfaced by AuthContext
    }
  };

  const handleDemoSession = () => {
    clearError();
    const demoUser = enterDemoMode();
    if (demoUser) {
      navigate(redirectTarget, { replace: true });
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-cyber-bg text-cyber-text">
      <PublicNavbar
        onBrandClick={(e) => {
          e.preventDefault();
          navigate('/');
        }}
        actions={
          <Button variant="ghost" size="sm" onClick={() => navigate('/register')}>
            Create Account
          </Button>
        }
      />

      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-md space-y-5">
          <div className="text-center space-y-2">
            <Badge variant="accent" dot>
              Analyst Authentication
            </Badge>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-cyber-text">
              Sign in to PhishGuard AI
            </h1>
            <p className="text-sm text-cyber-muted">
              Access your phishing triage workspace or preview with Demo Analyst Mode.
            </p>
          </div>

          <Card>
            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              {authError && (
                <div
                  role="alert"
                  className="rounded-lg border border-cyber-danger/40 bg-cyber-danger/10 px-3.5 py-2.5 text-xs text-cyber-danger"
                >
                  {authError}
                </div>
              )}

              <Input
                label="Email Address"
                type="email"
                name="email"
                autoComplete="email"
                placeholder="analyst@corp.example"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (fieldErrors.email) {
                    setFieldErrors((prev) => ({ ...prev, email: null }));
                  }
                }}
                error={fieldErrors.email}
                leftIcon={<Mail className="h-4 w-4" />}
                required
              />

              <Input
                label="Password"
                type="password"
                name="password"
                autoComplete="current-password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (fieldErrors.password) {
                    setFieldErrors((prev) => ({ ...prev, password: null }));
                  }
                }}
                error={fieldErrors.password}
                leftIcon={<Lock className="h-4 w-4" />}
                required
              />

              <Button
                type="submit"
                loading={isLoading}
                className="w-full"
                leftIcon={<ShieldCheck className="h-4 w-4" />}
              >
                Sign In
              </Button>
            </form>

            {isDemoModeAllowed && (
              <>
                <div className="my-5 flex items-center gap-3">
                  <div className="h-px flex-1 bg-cyber-border" />
                  <span className="text-xs uppercase tracking-wider text-cyber-muted">
                    or
                  </span>
                  <div className="h-px flex-1 bg-cyber-border" />
                </div>

                <div className="space-y-3">
                  <Button
                    variant="outline"
                    className="w-full"
                    leftIcon={<FlaskConical className="h-4 w-4 text-cyber-warn" />}
                    onClick={handleDemoSession}
                  >
                    Continue as Demo Analyst
                  </Button>
                  <DemoNoticeBanner
                    title="Simulated Session"
                    message="Demo Analyst Mode unlocks the Phase 1 UI preview without issuing a fake JWT or connecting to a live backend."
                  />
                </div>
              </>
            )}
          </Card>

          <p className="text-center text-sm text-cyber-muted">
            Need an analyst account?{' '}
            <Link
              to="/register"
              className="font-medium text-cyber-accent hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyber-accent rounded"
            >
              Register here
            </Link>
          </p>
        </div>
      </main>

      <Footer />
    </div>
  );
}
