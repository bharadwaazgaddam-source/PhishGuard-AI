import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FlaskConical, Lock, Mail, User, UserPlus } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  DemoNoticeBanner,
  Input,
} from '../components/common';
import { Footer, PublicNavbar } from '../components/layout';
import { useAuth } from '../context/AuthContext';

function validateRegisterForm({ name, email, password }) {
  const errors = {};
  if (!name.trim()) {
    errors.name = 'Full name is required.';
  } else if (name.trim().length < 2) {
    errors.name = 'Name must be at least 2 characters.';
  }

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

export default function RegisterPage() {
  const navigate = useNavigate();
  const {
    registerUser,
    enterDemoMode,
    isDemoModeAllowed,
    isLoading,
    authError,
    clearError,
  } = useAuth();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});

  const handleSubmit = async (event) => {
    event.preventDefault();
    clearError();

    const errors = validateRegisterForm({ name, email, password });
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      return;
    }

    try {
      await registerUser({
        name: name.trim(),
        email: email.trim(),
        password,
      });
      navigate('/dashboard', { replace: true });
    } catch {
      // authError is surfaced by AuthContext
    }
  };

  const handleDemoSession = () => {
    clearError();
    const demoUser = enterDemoMode();
    if (demoUser) {
      navigate('/dashboard', { replace: true });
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
          <Button variant="ghost" size="sm" onClick={() => navigate('/login')}>
            Sign In
          </Button>
        }
      />

      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-md space-y-5">
          <div className="text-center space-y-2">
            <Badge variant="accent" dot>
              New Analyst Account
            </Badge>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-cyber-text">
              Create your workspace account
            </h1>
            <p className="text-sm text-cyber-muted">
              Register against the backend API gateway or preview in Demo Analyst Mode.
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
                label="Full Name"
                type="text"
                name="name"
                autoComplete="name"
                placeholder="Alex Morgan"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (fieldErrors.name) {
                    setFieldErrors((prev) => ({ ...prev, name: null }));
                  }
                }}
                error={fieldErrors.name}
                leftIcon={<User className="h-4 w-4" />}
                required
              />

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
                autoComplete="new-password"
                placeholder="At least 8 characters"
                helperText="Minimum 8 characters."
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
                leftIcon={<UserPlus className="h-4 w-4" />}
              >
                Create Account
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
                    Preview with Demo Analyst Mode
                  </Button>
                  <DemoNoticeBanner
                    title="Simulated Session"
                    message="Use Demo Analyst Mode to explore the UI without a running backend or fake JWT tokens."
                  />
                </div>
              </>
            )}
          </Card>

          <p className="text-center text-sm text-cyber-muted">
            Already registered?{' '}
            <Link
              to="/login"
              className="font-medium text-cyber-accent hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyber-accent rounded"
            >
              Sign in here
            </Link>
          </p>
        </div>
      </main>

      <Footer />
    </div>
  );
}
