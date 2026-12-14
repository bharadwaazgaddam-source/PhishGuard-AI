import { useEffect, useId, useState } from 'react';
import { Menu, Shield, X } from 'lucide-react';

/**
 * Responsive public navigation bar with mobile menu drawer.
 */
export default function PublicNavbar({
  brandName = 'PhishGuard AI',
  brandHref = '/',
  onBrandClick = null,
  links = [],
  actions = null,
  className = '',
}) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const mobileMenuId = useId();

  useEffect(() => {
    if (!mobileOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setMobileOpen(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [mobileOpen]);

  const handleLinkClick = (link, event) => {
    if (link.onClick) {
      link.onClick(event);
    }
    setMobileOpen(false);
  };

  return (
    <header
      className={`sticky top-0 z-40 border-b border-cyber-border bg-cyber-bg/90 backdrop-blur-md ${className}`.trim()}
    >
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <a
          href={brandHref}
          onClick={onBrandClick}
          className="inline-flex items-center gap-2.5 text-cyber-text font-semibold tracking-tight focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyber-accent rounded-md px-1"
        >
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-cyber-accent/15 border border-cyber-accent/30 text-cyber-accent">
            <Shield className="h-4 w-4" aria-hidden="true" />
          </span>
          <span>{brandName}</span>
        </a>

        {links.length > 0 && (
          <nav aria-label="Public navigation" className="hidden md:flex items-center gap-1">
            {links.map((link) => (
              <a
                key={link.label}
                href={link.href || '#'}
                onClick={(event) => handleLinkClick(link, event)}
                aria-current={link.active ? 'page' : undefined}
                className={`px-3 py-2 rounded-lg text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyber-accent ${
                  link.active
                    ? 'text-cyber-accent bg-cyber-accent/10'
                    : 'text-cyber-muted hover:text-cyber-text hover:bg-cyber-card/70'
                }`}
              >
                {link.label}
              </a>
            ))}
          </nav>
        )}

        <div className="hidden md:flex items-center gap-2.5">{actions}</div>

        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-expanded={mobileOpen}
          aria-controls={mobileMenuId}
          aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          className="md:hidden inline-flex items-center justify-center rounded-lg p-2 text-cyber-muted hover:text-cyber-text hover:bg-cyber-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyber-accent"
        >
          {mobileOpen ? (
            <X className="h-5 w-5" aria-hidden="true" />
          ) : (
            <Menu className="h-5 w-5" aria-hidden="true" />
          )}
        </button>
      </div>

      {mobileOpen && (
        <div
          id={mobileMenuId}
          className="md:hidden border-t border-cyber-border bg-cyber-surface px-4 py-4 space-y-3"
        >
          {links.length > 0 && (
            <nav aria-label="Mobile public navigation" className="flex flex-col gap-1">
              {links.map((link) => (
                <a
                  key={link.label}
                  href={link.href || '#'}
                  onClick={(event) => handleLinkClick(link, event)}
                  aria-current={link.active ? 'page' : undefined}
                  className={`px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                    link.active
                      ? 'text-cyber-accent bg-cyber-accent/10'
                      : 'text-cyber-muted hover:text-cyber-text hover:bg-cyber-card'
                  }`}
                >
                  {link.label}
                </a>
              ))}
            </nav>
          )}
          {actions && (
            <div className="pt-2 border-t border-cyber-border flex flex-wrap items-center gap-2">
              {actions}
            </div>
          )}
        </div>
      )}
    </header>
  );
}
