import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

/**
 * Guards routes that require an authenticated backend or Demo Analyst session.
 */
export function ProtectedRoute({ children }) {
  const { isAuthenticated } = useAuth();
  const location = useLocation();

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  return children;
}

/**
 * Redirects already-authenticated users away from login/register screens.
 */
export function PublicOnlyRoute({ children, redirectTo = '/dashboard' }) {
  const { isAuthenticated } = useAuth();
  const location = useLocation();

  if (isAuthenticated) {
    const target = location.state?.from?.pathname || redirectTo;
    return <Navigate to={target} replace />;
  }

  return children;
}
