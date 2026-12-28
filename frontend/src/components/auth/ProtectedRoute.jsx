import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

function SessionHydrationFallback() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="min-h-screen bg-cyber-bg text-cyber-muted flex items-center justify-center p-6 text-sm"
    >
      Verifying session...
    </div>
  );
}

/**
 * Guards routes that require an authenticated backend or Demo Analyst session.
 * Waits for initial `/auth/me` hydration before redirecting.
 */
export function ProtectedRoute({ children }) {
  const { isAuthenticated, isHydrating } = useAuth();
  const location = useLocation();

  if (isHydrating) {
    return <SessionHydrationFallback />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  return children;
}

/**
 * Redirects already-authenticated users away from login/register screens.
 */
export function PublicOnlyRoute({ children, redirectTo = '/dashboard' }) {
  const { isAuthenticated, isHydrating } = useAuth();
  const location = useLocation();

  if (isHydrating) {
    return <SessionHydrationFallback />;
  }

  if (isAuthenticated) {
    const target = location.state?.from?.pathname || redirectTo;
    return <Navigate to={target} replace />;
  }

  return children;
}
