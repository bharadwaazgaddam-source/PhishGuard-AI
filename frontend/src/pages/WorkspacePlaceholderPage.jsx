import { useNavigate } from 'react-router-dom';
import { LayoutDashboard, ShieldCheck } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  DemoNoticeBanner,
  EmptyState,
} from '../components/common';
import { AppShell } from '../components/layout';
import { useAuth } from '../context/AuthContext';

/**
 * Lightweight M3 protected-route shell until M4 Dashboard & Scanner modules are built.
 */
export default function WorkspacePlaceholderPage() {
  const navigate = useNavigate();
  const { user, isDemoSession, logoutUser } = useAuth();

  const handleLogout = async () => {
    await logoutUser();
    navigate('/login', { replace: true });
  };

  return (
    <AppShell
      title="Analyst Workspace"
      subtitle="Protected route & session shell"
      activeItemId="workspace"
      user={user}
      onLogout={handleLogout}
      topbarRight={
        isDemoSession ? <Badge variant="warn">Simulated Demo</Badge> : null
      }
      sidebarItems={[
        {
          id: 'workspace',
          label: 'Workspace Shell',
          icon: <LayoutDashboard className="h-4 w-4" />,
          active: true,
        },
      ]}
      banner={
        isDemoSession ? (
          <DemoNoticeBanner
            title="Demo Analyst Session Active"
            message="You are viewing a simulated Phase 1 session (no JWT issued, no live ML backend connected)."
          />
        ) : null
      }
    >
      <Card
        title="Session Verified"
        subtitle={`Signed in as ${user?.email || 'analyst'}`}
      >
        <EmptyState
          icon={<ShieldCheck className="h-6 w-6" />}
          title="Workspace routing and authentication shell ready"
          description="Dashboard analytics, email scanner, and history views will be connected in M4."
          action={
            <Button variant="outline" onClick={handleLogout}>
              End Session
            </Button>
          }
        />
      </Card>
    </AppShell>
  );
}
