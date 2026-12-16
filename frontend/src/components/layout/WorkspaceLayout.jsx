import { useLocation, useNavigate } from 'react-router-dom';
import { History, LayoutDashboard, ScanSearch } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useDemoSession } from '../../context/DemoSessionContext';
import { Badge, DemoNoticeBanner } from '../common';
import { AppShell } from './index';

/**
 * Shared authenticated workspace shell with Sidebar navigation synced to React Router.
 */
export default function WorkspaceLayout({
  title,
  subtitle = null,
  topbarRight = null,
  children,
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, isDemoSession, logoutUser } = useAuth();
  const { resetDemoScans } = useDemoSession();

  const handleLogout = async () => {
    resetDemoScans();
    await logoutUser();
    navigate('/login', { replace: true });
  };

  const sidebarItems = [
    {
      id: 'dashboard',
      label: 'Dashboard',
      icon: <LayoutDashboard className="h-4 w-4" />,
      active: location.pathname === '/dashboard',
      onClick: () => navigate('/dashboard'),
    },
    {
      id: 'scanner',
      label: 'URL Scanner',
      icon: <ScanSearch className="h-4 w-4" />,
      active: location.pathname === '/scanner',
      onClick: () => navigate('/scanner'),
    },
    {
      id: 'history',
      label: 'Scan History',
      icon: <History className="h-4 w-4" />,
      active: location.pathname === '/history',
      onClick: () => navigate('/history'),
    },
  ];

  return (
    <AppShell
      title={title}
      subtitle={subtitle}
      sidebarItems={sidebarItems}
      user={user}
      onLogout={handleLogout}
      topbarRight={
        topbarRight ||
        (isDemoSession ? <Badge variant="warn">Simulated Demo</Badge> : null)
      }
      banner={
        isDemoSession ? (
          <DemoNoticeBanner
            title="Simulated Demo Mode"
            message="All metrics, charts, and URL scan results are simulated in-session only. They are not live ML predictions and are not permanently saved."
          />
        ) : null
      }
    >
      {children}
    </AppShell>
  );
}
