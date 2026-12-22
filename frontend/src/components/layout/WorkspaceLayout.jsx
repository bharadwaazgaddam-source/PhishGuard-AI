import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Bot, History, LayoutDashboard, ScanSearch } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useDemoSession } from '../../context/DemoSessionContext';
import SecurityChatbotDrawer from '../chat/SecurityChatbotDrawer';
import { Badge, Button, DemoNoticeBanner } from '../common';
import { AppShell } from './index';

/**
 * Shared authenticated workspace shell with Sidebar navigation synced to React Router.
 */
export default function WorkspaceLayout({
  title,
  subtitle = null,
  topbarRight = null,
  chatScanContext = null,
  children,
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, isDemoSession, logoutUser } = useAuth();
  const { resetDemoScans } = useDemoSession();
  const [chatOpen, setChatOpen] = useState(false);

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
        <div className="flex items-center gap-2">
          {topbarRight ||
            (isDemoSession ? <Badge variant="warn">Simulated Demo</Badge> : null)}
          <Button
            variant="outline"
            size="sm"
            leftIcon={<Bot className="h-4 w-4 text-cyber-accent" />}
            onClick={() => setChatOpen(true)}
          >
            Security Assistant
          </Button>
        </div>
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
      <SecurityChatbotDrawer
        isOpen={chatOpen}
        onClose={() => setChatOpen(false)}
        scanContext={chatScanContext}
      />
    </AppShell>
  );
}
