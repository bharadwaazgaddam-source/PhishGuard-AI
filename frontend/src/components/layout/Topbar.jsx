import { LogOut, Menu } from 'lucide-react';

/**
 * Sticky application topbar with mobile menu trigger, page title, and user/action slots.
 */
export default function Topbar({
  title = 'Dashboard',
  subtitle = null,
  onMenuClick = null,
  isSidebarOpen = false,
  rightSlot = null,
  user = null,
  onLogout = null,
  className = '',
}) {
  return (
    <header
      className={`sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-cyber-border bg-cyber-surface/90 backdrop-blur-md px-4 sm:px-6 ${className}`.trim()}
    >
      <div className="flex items-center gap-3 min-w-0">
        {onMenuClick && (
          <button
            type="button"
            onClick={onMenuClick}
            aria-label="Open navigation menu"
            aria-expanded={isSidebarOpen}
            className="lg:hidden inline-flex items-center justify-center rounded-lg p-2 text-cyber-muted hover:text-cyber-text hover:bg-cyber-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyber-accent"
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
          </button>
        )}
        <div className="min-w-0">
          <h1 className="text-base sm:text-lg font-semibold text-cyber-text truncate">
            {title}
          </h1>
          {subtitle && (
            <p className="text-xs text-cyber-muted truncate hidden sm:block">
              {subtitle}
            </p>
          )}
        </div>
      </div>

      <div className="flex items-center gap-3 shrink-0">
        {rightSlot}
        {user && (
          <div className="hidden sm:flex items-center gap-2.5 rounded-lg border border-cyber-border bg-cyber-card px-3 py-1.5">
            <div className="text-right leading-tight">
              <p className="text-xs font-medium text-cyber-text">
                {user.name || user.email}
              </p>
              {user.role && (
                <p className="text-[11px] text-cyber-muted uppercase tracking-wider">
                  {user.role}
                </p>
              )}
            </div>
          </div>
        )}
        {onLogout && (
          <button
            type="button"
            onClick={onLogout}
            aria-label="Sign out"
            className="inline-flex items-center gap-1.5 rounded-lg border border-cyber-border bg-cyber-card px-3 py-1.5 text-xs font-medium text-cyber-muted hover:text-cyber-text hover:border-cyber-accent/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyber-accent"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Sign out</span>
          </button>
        )}
      </div>
    </header>
  );
}
