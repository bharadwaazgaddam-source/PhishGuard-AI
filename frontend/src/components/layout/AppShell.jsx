import { useState } from 'react';
import Sidebar from './Sidebar';
import Topbar from './Topbar';

/**
 * Authenticated application shell composing Sidebar, Topbar, optional banner, and main content.
 */
export default function AppShell({
  brandName = 'PhishGuard AI',
  sidebarItems = [],
  activeItemId = null,
  onNavigate = null,
  sidebarFooter = null,
  title = 'Dashboard',
  subtitle = null,
  topbarRight = null,
  user = null,
  onLogout = null,
  banner = null,
  children,
  className = '',
}) {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className={`min-h-screen flex bg-cyber-bg text-cyber-text ${className}`.trim()}>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-cyber-cta focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-white"
      >
        Skip to main content
      </a>

      <Sidebar
        brandName={brandName}
        items={sidebarItems}
        activeItemId={activeItemId}
        onSelectItem={onNavigate}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
        footer={sidebarFooter}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <Topbar
          title={title}
          subtitle={subtitle}
          onMenuClick={() => setMobileOpen(true)}
          isSidebarOpen={mobileOpen}
          rightSlot={topbarRight}
          user={user}
          onLogout={onLogout}
        />

        <main
          id="main-content"
          tabIndex={-1}
          className="flex-1 px-4 sm:px-6 lg:px-8 py-6 space-y-6 focus:outline-none"
        >
          {banner && <div>{banner}</div>}
          {children}
        </main>
      </div>
    </div>
  );
}
